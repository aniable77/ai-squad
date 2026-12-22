import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync("supabase/functions/username-signup/index.ts", "utf8");

assert.ok(source.includes('req.headers.get("cf-connecting-ip") || "unknown"'),
  "signup rate limiting must use Cloudflare's trusted client IP header");
assert.doesNotMatch(source, /x-forwarded-for/i,
  "signup rate limiting must not trust client-supplied forwarded-IP headers");
assert.ok(source.includes('sha256(serviceKey + ":" + ip)'),
  "signup must continue hashing the IP with the server-side secret");
assert.ok(source.includes("reserve_username_signup_attempt"),
  "signup must retain its database-backed rate limit");

assert.ok(source.includes("const USERNAME_SIGNUPS_ENABLED = false;"),
  "username/password signup must remain disabled server-side");
const pauseText = 'return json({ error: "Username/password account creation is paused during this beta. Use Google sign-in or guest mode." }, 403);';
assert.ok(source.includes(pauseText),
  "the disabled-signup guard must return the beta pause response");
const pauseGuard = source.indexOf("if (!USERNAME_SIGNUPS_ENABLED)");
const adminCreate = source.indexOf("admin.auth.admin.createUser");
assert.ok(pauseGuard >= 0 && adminCreate > pauseGuard,
  "the signup pause must execute before the privileged Auth Admin createUser call");

assert.ok(source.includes('const functionProjectUrl = Deno.env.get("SUPABASE_URL") || "";'),
  "signup CORS must be selected from the function's own Supabase project");
assert.ok(source.includes('const isStagingProject = functionProjectUrl === "https://dkpxnlfzmpbszodjfljl.supabase.co";'),
  "the dedicated staging project must be identified explicitly");
assert.ok(source.includes('const isProductionProject = functionProjectUrl === "https://xijmhboevhtjqlirdsoc.supabase.co";'),
  "the production project must be identified explicitly");

const originConfigStart = source.indexOf("const allowedOrigins = ");
const originConfigEnd = source.indexOf(";\n\nconst USERNAME_SIGNUPS_ENABLED", originConfigStart);
assert.ok(originConfigStart >= 0 && originConfigEnd > originConfigStart,
  "the project-specific origin configuration must be present");
const originConfig = source.slice(originConfigStart, originConfigEnd);
assert.ok(originConfig.includes("isStagingProject") && originConfig.includes("isProductionProject"),
  "only explicitly recognized staging and production projects may receive origins");
assert.ok(originConfig.trimEnd().endsWith(": []"),
  "unknown or missing project URLs must receive an empty origin allowlist");
assert.ok(originConfig.includes('"http://127.0.0.1:4173"'),
  "local preview origin must remain limited to staging");
assert.ok(originConfig.includes('"https://combinze-staging.pages.dev"'),
  "the stable staging Pages origin must remain allowed in staging");
assert.ok(originConfig.includes('"https://a4636c34.combinze-staging.pages.dev"'),
  "the preview staging Pages origin must remain allowed in staging");
assert.ok(originConfig.includes('["https://aniable77.github.io"]'),
  "the production Pages origin must remain limited to the production project");
assert.ok(source.includes("if (!allowedOrigins.includes(origin))"),
  "the server must enforce the project-specific origin allowlist");
assert.ok(source.includes('"Access-Control-Allow-Origin": origin'),
  "the server must echo only the exact allowed requesting origin");

console.log("Signup trusted-client-IP, pause guard, and fail-closed project Origin checks passed.");
