import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync("supabase/functions/username-signup/index.ts", "utf8");
assert.match(source, /req\.headers\.get\("cf-connecting-ip"\) \|\| "unknown"/,
  "signup rate limiting must use Cloudflare's trusted client IP header");
assert.doesNotMatch(source, /x-forwarded-for/i,
  "signup rate limiting must not trust client-supplied forwarded-IP headers");
assert.match(source, /sha256\(serviceKey \+ ":" \+ ip\)/,
  "signup must continue hashing the IP with the server-side secret");
assert.match(source, /reserve_username_signup_attempt/,
  "signup must retain its database-backed rate limit");

assert.match(source, /const USERNAME_SIGNUPS_ENABLED = false;/,
  "username/password signups must be disabled in the server-side function, not only hidden in the UI");
assert.match(source, /if \(!USERNAME_SIGNUPS_ENABLED\) \{[\s\S]*?return json\(\{ error: "Username\/password account creation is paused during this beta\.[\s\S]*?\}, 403\);/,
  "the disabled-signup guard must reject requests before any privileged account creation work");
const pauseGuard = source.indexOf("if (!USERNAME_SIGNUPS_ENABLED)");
const adminCreate = source.indexOf("admin.auth.admin.createUser");
assert.ok(pauseGuard >= 0 && adminCreate > pauseGuard,
  "the signup pause must execute before the privileged Auth Admin createUser call");
console.log("Signup trusted-client-IP checks passed.");
