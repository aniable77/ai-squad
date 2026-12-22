import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync("supabase/functions/username-signup/index.ts", "utf8");

assert.match(source, /req\\.headers\\.get\\("cf-connecting-ip"\\) \\|\\| "unknown"/,
  "signup rate limiting must use Cloudflare's trusted client IP header");
assert.doesNotMatch(source, /x-forwarded-for/i,
  "signup rate limiting must not trust client-supplied forwarded-IP headers");
assert.match(source, /sha256\\(serviceKey \\+ ":" \\+ ip\\)/,
  "signup must continue hashing the IP with the server-side secret");
assert.match(source, /reserve_username_signup_attempt/,
  "signup must retain its database-backed rate limit");

assert.match(source, /const USERNAME_SIGNUPS_ENABLED = false;/,
  "username/password signup must remain disabled server-side");
assert.match(source, /if \\(!USERNAME_SIGNUPS_ENABLED\\) \\{[\\s\\S]*?return json\\(\\{ error: "Username\\/password account creation is paused during this beta\\.[\\s\\S]*?\\}, 403\\);/,
  "the disabled-signup guard must return 403 before privileged account creation");
const pauseGuard = source.indexOf("if (!USERNAME_SIGNUPS_ENABLED)");
const adminCreate = source.indexOf("admin.auth.admin.createUser");
assert.ok(pauseGuard >= 0 && adminCreate > pauseGuard,
  "the signup pause must execute before the privileged Auth Admin createUser call");

assert.match(source, /const functionProjectUrl = Deno\\.env\\.get\\("SUPABASE_URL"\\) \\|\\| "";/,
  "signup CORS must be selected from the function's own Supabase project");
assert.match(source, /const isStagingProject = functionProjectUrl === "https:\\/\\/dkpxnlfzmpbszodjfljl\\.supabase\\.co";/,
  "the dedicated staging project must be identified explicitly");
assert.match(source, /const isProductionProject = functionProjectUrl === "https:\\/\\/xijmhboevhtjqlirdsoc\\.supabase\\.co";/,
  "the production project must be identified explicitly");
assert.match(source, /const allowedOrigins = isStagingProject[\\s\\S]*?: isProductionProject\\s*\\? \\[\\"https:\\/\\/aniable77\\.github\\.io\\"\\]\\s*:\\s*\\[\\];/,
  "unknown or missing project URLs must receive an empty origin allowlist");
assert.match(source, /"http:\\/\\/127\\.0\\.0\\.1:4173"/,
  "local preview origin must remain limited to staging");
assert.match(source, /"https:\\/\\/combinze-staging\\.pages\\.dev"/,
  "the stable staging Pages origin must remain allowed in staging");
assert.match(source, /"https:\\/\\/a4636c34\\.combinze-staging\\.pages\\.dev"/,
  "the preview staging Pages origin must remain allowed in staging");
assert.match(source, /if \\(!allowedOrigins\\.includes\\(origin\\)\\)/,
  "the server must enforce the project-specific origin allowlist");
assert.match(source, /"Access-Control-Allow-Origin": origin/,
  "the server must echo only the exact allowed requesting origin");

console.log("Signup trusted-client-IP, pause guard, and fail-closed project Origin checks passed.");
