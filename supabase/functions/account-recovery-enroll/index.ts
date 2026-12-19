import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://aniable77.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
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
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(all);
}

async function hmacHex(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(signed)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function verifyRecoveryProxy(req: Request, rawBody: string): Promise<{ ip: string } | null> {
  const secret = Deno.env.get("RECOVERY_PROXY_HMAC_SECRET");
  const timestamp = req.headers.get("x-recovery-proxy-timestamp") || "";
  const nonce = req.headers.get("x-recovery-proxy-nonce") || "";
  const ip = req.headers.get("x-recovery-proxy-ip") || "";
  const signature = req.headers.get("x-recovery-proxy-signature") || "";
  const seconds = Number(timestamp);
  const path = new URL(req.url).pathname;
  const allowedPaths = new Set([
    "/functions/v1/account-recovery-enroll",
    "/functions/v1/account-recovery-reset",
  ]);
  if (!secret || new TextEncoder().encode(secret).length < 32 ||
      !allowedPaths.has(path) || !/^\\d{10}$/.test(timestamp) ||
      !Number.isSafeInteger(seconds) || Math.abs(Math.floor(Date.now() / 1000) - seconds) > 60 ||
      !/^[0-9a-f]{48}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(signature) ||
      !ip || ip.length > 64 || /[ ,\\t\\r\\n\\u0000]/.test(ip)) return null;
  const bodyHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawBody)));
  const bodyHashHex = [...bodyHash].map(x => x.toString(16).padStart(2, "0")).join("");
  const canonical = ["POST", path, timestamp, nonce, bodyHashHex, ip].join("\\n");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sigBytes = new Uint8Array(signature.match(/../g)!.map(x => parseInt(x, 16)));
  const valid = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(canonical));
  if (!valid) return null;
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return null;
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: consumed, error } = await admin.rpc("consume_account_recovery_proxy_nonce", {
    p_nonce: nonce,
    p_expires_at: new Date((seconds + 120) * 1000).toISOString(),
  });
  if (error || consumed !== true) return null;
  return { ip };
}

function makeCodes() {
  return Array.from({ length: 8 }, () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return [...bytes].map(x => x.toString(16).padStart(2, "0")).join("");
  });
}
function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 72;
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

  const authorization = req.headers.get("authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  const currentPassword = body.current_password;
  if (!token || !validPassword(currentPassword)) return json({ error: "Sign in again and enter your current password." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const pepper = Deno.env.get("RECOVERY_CODE_PEPPER");
  if (!url || !anonKey || !serviceKey || !pepper || pepper.length < 32) return json({ error: "Recovery enrollment is not configured yet." }, 503);

  try {
    const caller = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: authData, error: authError } = await caller.auth.getUser(token);
    const user = authData.user;
    if (authError || !user?.id || !user.email || !user.email.endsWith("@users.combinze.invalid") || user.user_metadata?.auth_method !== "username") {
      return json({ error: "Recovery codes are currently available for username/password accounts only." }, 403);
    }

    // Hosted Supabase API Gateway exposes Cloudflare visitor-IP metadata.
    // Missing or ambiguous visitor-IP metadata must not share a global bucket.
    const proxy = await verifyRecoveryProxy(req, raw);
    if (!proxy) return json({ error: "Recovery request could not be authenticated." }, 403);
    const ip = proxy.ip;
    const [ipHash, accountHash] = await Promise.all([
      hmacHex(pepper, "ip:" + ip),
      hmacHex(pepper, "account:" + user.email),
    ]);
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: allowed, error: rateError } = await admin.rpc("reserve_account_recovery_attempt", { p_ip_hash: ipHash, p_account_hash: accountHash });
    if (rateError || typeof allowed !== "boolean") return json({ error: "Recovery enrollment is temporarily unavailable." }, 503);
    if (!allowed) return json({ error: "Too many recovery attempts. Try again later." }, 429);

    const verifier = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: verified, error: passwordError } = await verifier.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (passwordError || verified.user?.id !== user.id) return json({ error: "Current password could not be verified." }, 401);
    // This verifier has no persistent storage; clear its temporary local session immediately.
    await verifier.auth.signOut({ scope: "local" });

    const codes = makeCodes();
    const hashes = await Promise.all(codes.map(code => hmacHex(pepper, "code:" + user.id + ":" + code)));
    const { data: replaced, error: replaceError } = await admin.rpc("replace_account_recovery_codes", {
      p_user_id: user.id,
      p_code_hashes: hashes,
      p_replace_existing: body.replace_existing === true,
    });
    if (replaceError) return json({ error: "Unable to save recovery codes. Your previous codes have not been changed." }, 503);
    if (replaced !== true) {
      return json({ error: "Recovery codes already exist. Confirm replacement to invalidate all previously issued codes.", requires_confirmation: true }, 409);
    }

    return json({ success: true, recovery_codes: codes, message: "Save these codes somewhere private. They are shown only once." });
  } catch {
    return json({ error: "Unable to enroll recovery codes right now." }, 500);
  }
});
