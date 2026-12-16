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
console.log("Signup trusted-client-IP checks passed.");
