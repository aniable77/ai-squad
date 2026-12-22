import { createClient } from "npm:@supabase/supabase-js@2";

// The same function source is used in both projects. Keep browser origins
// project-scoped so the staging endpoint never needs to permit the production app.
const functionProjectUrl = Deno.env.get("SUPABASE_URL") || "";
const isStagingProject = functionProjectUrl === "https://dkpxnlfzmpbszodjfljl.supabase.co";
const isProductionProject = functionProjectUrl === "https://xijmhboevhtjqlirdsoc.supabase.co";
const allowedOrigins = isStagingProject
  ? [
      "http://127.0.0.1:4173",
      "https://combinze-staging.pages.dev",
      "https://a4636c34.combinze-staging.pages.dev"
    ]
  : isProductionProject
    ? ["https://aniable77.github.io"]
    : [];

const USERNAME_SIGNUPS_ENABLED = false;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (!allowedOrigins.includes(origin)) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { "Vary": "Origin", "Content-Type": "application/json" }
    });
  }
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" }
    });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!USERNAME_SIGNUPS_ENABLED) {
    return json({ error: "Username/password account creation is paused during this beta. Use Google sign-in or guest mode." }, 403);
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return json({ error: "Content-Type must be application/json." }, 415);
    }
    const raw = await req.text();
    if (raw.length > 4096) return json({ error: "Request too large" }, 413);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Request body must be a JSON object." }, 400);
    }
    const payload = body as Record<string, unknown>;
    const username = String(payload.username ?? "").trim().toLowerCase();
    const password = String(payload.password ?? "");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return json({ error: "Username must be 3–20 characters using letters, numbers, or underscores." }, 400);
    }
    if (password.length < 8 || password.length > 72) {
      return json({ error: "Password must be between 8 and 72 characters." }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

    const ip = req.headers.get("cf-connecting-ip") || "unknown";
    const ipHash = await sha256(serviceKey + ":" + ip);
    const { data: allowed, error: limitError } = await admin.rpc("reserve_username_signup_attempt", {
      p_ip_hash: ipHash,
    });
    if (limitError || typeof allowed !== "boolean") {
      return json({ error: "Sign-up is temporarily unavailable. Please try again later." }, 503);
    }
    if (!allowed) return json({ error: "Too many account attempts. Please try again in an hour." }, 429);

    const digest = await sha256(username);
    const internalEmail = "u-" + digest + "@users.combinze.invalid";
    const { data, error } = await admin.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: { username, auth_method: "username" },
    });
    if (error || !data.user) {
      return json({ error: "That username may already be taken. Try another username or log in." }, 409);
    }
    return json({ success: true, username });
  } catch (_error) {
    return json({ error: "Unable to create the account right now. Please try again." }, 500);
  }
});