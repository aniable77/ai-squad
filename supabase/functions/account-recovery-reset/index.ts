import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://aniable77.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const generic = { success: true, message: "If the username and recovery code are valid, the password has been updated." };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function readLimited(req: Request, maxBytes = 4096): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > maxBytes) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(all);
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function hmacHex(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(signed)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function verifyRecoveryProxy(req: Request, rawBody: string): Promise<{ ip: string } | null> {
 const secret=Deno.env.get("RECOVERY_PROXY_HMAC_SECRET"),timestamp=req.headers.get("x-recovery-proxy-timestamp")||"",nonce=req.headers.get("x-recovery-proxy-nonce")||"",ip=req.headers.get("x-recovery-proxy-ip")||"",signature=req.headers.get("x-recovery-proxy-signature")||"",seconds=Number(timestamp),path=new URL(req.url).pathname;
 if(!secret||new TextEncoder().encode(secret).length<32||path!=="/functions/v1/account-recovery-reset"||!/^\\d{10}$/.test(timestamp)||!Number.isSafeInteger(seconds)||Math.abs(Math.floor(Date.now()/1000)-seconds)>60||!/^[0-9a-f]{48}$/.test(nonce)||!/^[0-9a-f]{64}$/.test(signature)||!ip||ip.length>64||/[ ,\\t\\r\\n\\u0000]/.test(ip))return null;
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(rawBody))),bodyHash=[...digest].map(x=>x.toString(16).padStart(2,"0")).join(""),canonical=["POST",path,timestamp,nonce,bodyHash,ip].join("\\n");
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]),sig=new Uint8Array(signature.match(/../g)!.map(x=>parseInt(x,16)));
 if(!await crypto.subtle.verify("HMAC",key,sig,new TextEncoder().encode(canonical)))return null;
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!service)return null;
 const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data,error}=await admin.rpc("consume_account_recovery_proxy_nonce",{p_nonce:nonce,p_expires_at:new Date((seconds+120)*1000).toISOString()});
 return !error&&data===true?{ip}:null;
}
Deno.serve(async (req: Request) => {
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") || "")) return json({ error: "Content-Type must be application/json." }, 415);

  const raw = await readLimited(req);
  if (raw === null) return json({ error: "Request too large." }, 413);
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad body");
    body = parsed as Record<string, unknown>;
  } catch { return json({ error: "Request body must be a JSON object." }, 400); }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const code = typeof body.recovery_code === "string" ? body.recovery_code.trim().toLowerCase() : "";
  const newPassword = body.new_password;
  if (!/^[a-z0-9_]{3,20}$/.test(username) || !/^[0-9a-f]{32}$/.test(code) || typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 72) {
    return json({ error: "Enter a valid username, recovery code, and new password (8–72 characters)." }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const pepper = Deno.env.get("RECOVERY_CODE_PEPPER");
  if (!url || !anonKey || !serviceKey || !pepper || pepper.length < 32) return json({ error: "Password recovery is not configured yet." }, 503);

  try {
    // Hosted Supabase API Gateway exposes Cloudflare visitor-IP metadata.
    // Missing or ambiguous visitor-IP metadata must not share a global bucket.
    const proxy = await verifyRecoveryProxy(req, raw);
    if (!proxy) return json({ error: "Recovery request could not be authenticated." }, 403);
    const ip = proxy.ip;
    const usernameDigest = await sha256(username);
    const internalEmail = "u-" + usernameDigest + "@users.combinze.invalid";
    const [ipHash, accountHash] = await Promise.all([
      hmacHex(pepper, "ip:" + ip),
      hmacHex(pepper, "account:" + internalEmail),
    ]);
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: allowed, error: rateError } = await admin.rpc("reserve_account_recovery_attempt", { p_ip_hash: ipHash, p_account_hash: accountHash });
    if (rateError || typeof allowed !== "boolean") return json({ error: "Password recovery is temporarily unavailable." }, 503);
    if (!allowed) return json({ error: "Too many recovery attempts. Try again later." }, 429);

    const { data: userId, error: lookupError } = await admin.rpc("lookup_username_auth_user", { p_internal_email: internalEmail });
    if (lookupError || typeof userId !== "string") return json(generic);

    const { data: lookup, error: userError } = await admin.auth.admin.getUserById(userId);
    if (userError || !lookup.user?.id || lookup.user.user_metadata?.auth_method !== "username") return json(generic);
    const user = lookup.user;
    const codeHash = await hmacHex(pepper, "code:" + user.id + ":" + code);
    const { data: consumed, error: consumeError } = await admin
      .from("account_recovery_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("code_hash", codeHash)
      .is("consumed_at", null)
      .select("id")
      .maybeSingle();
    if (consumeError || !consumed?.id) return json(generic);

    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
    if (updateError) return json({ error: "The recovery code was used, but the password update did not complete. This code cannot be reused, and recovery is currently unavailable. Do not retry this code." }, 503);
    return json(generic);
  } catch {
    return json({ error: "Password recovery is temporarily unavailable." }, 503);
  }
});
