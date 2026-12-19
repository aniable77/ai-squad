import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const migration = readFileSync("migrations/20261216213000_account_recovery_codes.sql", "utf8");
const proxyMigration = readFileSync("migrations/20261218120000_account_recovery_proxy_nonces.sql", "utf8");
const proxy = readFileSync("cloudflare/account-recovery-proxy/src/index.ts", "utf8");
const proxyVerifier = readFileSync("supabase/functions/_shared/recovery-proxy.ts", "utf8");
const enroll = readFileSync("supabase/functions/account-recovery-enroll/index.ts", "utf8");
const reset = readFileSync("supabase/functions/account-recovery-reset/index.ts", "utf8");
const signup = readFileSync("supabase/functions/username-signup/index.ts", "utf8");
const frontend = readFileSync("index.html", "utf8");
const config = readFileSync("supabase/config.toml", "utf8");
const wrangler = readFileSync("cloudflare/account-recovery-proxy/wrangler.toml", "utf8");
const rollout = readFileSync("cloudflare/account-recovery-proxy/ROLLOUT.md", "utf8");
const proxyReadme = readFileSync("cloudflare/account-recovery-proxy/README.md", "utf8");
const fail = (message) => { throw new Error("Account recovery validation failed: " + message); };
for (const path of ["supabase/functions/account-recovery-enroll/index.ts", "supabase/functions/account-recovery-reset/index.ts"]) {
  try {
    execFileSync(process.execPath, ["--experimental-strip-types", "--check", path], { stdio: "pipe" });
  } catch {
    fail("TypeScript syntax check failed in " + path);
  }
}

const has = (source, pattern, message) => { if (!pattern.test(source)) fail(message); };

// Gateway JWT verification is part of the recovery authentication boundary.
has(config, /\[functions\.account-recovery-enroll\][\s\S]*?verify_jwt\s*=\s*true/i, "enrollment must require a valid user JWT at the gateway");
has(config, /\[functions\.account-recovery-reset\][\s\S]*?verify_jwt\s*=\s*false/i, "password reset must allow code-authenticated requests through the gateway");
has(config, /\[functions\.username-signup\][\s\S]*?verify_jwt\s*=\s*false/i, "username signup gateway behavior must remain explicitly configured");

has(migration, /create table if not exists public\.account_recovery_codes[\s\S]*references auth\.users\(id\) on delete cascade/i, "recovery codes must be scoped to Auth users and cascade on deletion");
has(migration, /alter table public\.account_recovery_codes enable row level security/i, "recovery codes table must enable RLS");
has(migration, /create table if not exists public\.account_recovery_attempts[\s\S]*alter table public\.account_recovery_attempts enable row level security/i, "recovery attempt ledger must exist with RLS enabled");
has(migration, /revoke all on table public\.account_recovery_attempts from public, anon, authenticated/i, "recovery attempt ledger must be inaccessible to client roles");
has(migration, /grant select, insert, delete on table public\.account_recovery_attempts to service_role/i, "only the service role may access the recovery attempt ledger");
for (const signature of ["reserve_account_recovery_attempt(text, text)", "replace_account_recovery_codes(uuid, text[], boolean)", "lookup_username_auth_user(text)"]) {
  if (!migration.includes("revoke all on function public." + signature + " from public, anon, authenticated;")) fail("privileged recovery function must revoke client execution: " + signature);
  if (!migration.includes("grant execute on function public." + signature + " to service_role;")) fail("privileged recovery function must grant service-role execution: " + signature);
}
has(migration, /revoke all on table public\.account_recovery_codes from public, anon, authenticated/i, "recovery codes must not be accessible to client roles");
has(migration, /cardinality\(p_code_hashes\) <> 8/i, "replacement must require exactly eight recovery codes");
has(migration, /count\(distinct code_hash\)[\s\S]*<> 8/i, "replacement must reject duplicate recovery code hashes");
if (!migration.includes("grant execute on function public.replace_account_recovery_codes(uuid, text[], boolean) to service_role;")) fail("only service_role may replace recovery codes");
has(migration, /lookup_username_auth_user[\s\S]*auth\.users[\s\S]*u-\[0-9a-f\]\{64\}/i, "username lookup must be restricted to the internal alias format");
has(migration, /grant execute on function public\.lookup_username_auth_user\(text\) to service_role/i, "only service_role may look up username Auth users");
has(migration, /v_ip_count >= 20 or v_account_count >= 5/i, "recovery attempts must be rate limited by IP and account");
has(migration, /pg_advisory_xact_lock/i, "recovery rate limits must serialize concurrent attempts");
has(migration, /account_recovery_attempts_created_at_idx[\s\S]*on public\.account_recovery_attempts\(created_at\)/i, "recovery attempt expiry cleanup must use a timestamp index");
has(migration, /limit 100[\s\S]*for update skip locked/i, "recovery attempt cleanup must be bounded and avoid cross-request lock contention");

for (const [name, source] of [["enrollment", enroll], ["reset", reset]]) {
  has(source, /const ORIGIN = "https:\/\/aniable77\.github\.io"/i, name + " must define the exact site origin");
  has(source, /"Access-Control-Allow-Origin": ORIGIN/i, name + " must bind CORS to the exact site origin");
  has(source, /req\.headers\.get\("origin"\) !== ORIGIN/i, name + " must reject unapproved origins");
  has(source, /readLimited\(req/i, name + " must bound request-body reads");
  has(source, /RECOVERY_CODE_PEPPER/i, name + " must require a server-side pepper");
  has(source, /reserve_account_recovery_attempt/i, name + " must enforce the database-backed rate limit");
  has(source, /verifyRecoveryProxySignature/i, name + " must use the shared authenticated proxy verifier");
  const expectedRuntimePath = name === "enrollment" ? "/account-recovery-enroll" : "/account-recovery-reset";
  if (!source.includes(expectedRuntimePath)) fail(name + " must bind verification to the function-relative runtime path");
  has(source, /consume_account_recovery_proxy_nonce/i, name + " must atomically consume a one-time proxy nonce");
  if (/cf-connecting-ip|x-forwarded-for/i.test(source)) fail(name + " must not trust an unsigned client IP header");
  if (/x-forwarded-for/i.test(source)) fail(name + " must not trust a client-supplied forwarded-IP header for rate limiting");
  if (/console\.(log|info|debug)\(/i.test(source)) fail(name + " must not log sensitive account data");
}

has(enroll, /auth\.getUser\(token\)/i, "enrollment must verify the caller's bearer token");
const enrollProxyVerification = enroll.indexOf("verifyRecoveryProxy(req, raw)");
const enrollAuthLookup = enroll.indexOf("caller.auth.getUser(token)");
if (enrollProxyVerification < 0 || enrollAuthLookup < 0 || enrollProxyVerification > enrollAuthLookup) {
  fail("enrollment must authenticate the proxy envelope and consume its nonce before any Supabase Auth lookup");
}
has(enroll, /signInWithPassword\(\{ email: user\.email, password: currentPassword \}\)/i, "enrollment must reverify the current password");
if (!enroll.includes("const internalUsernameEmail =") || !enroll.includes("/^u-[0-9a-f]{64}@users\\.combinze\\.invalid$/")) fail("enrollment must allow only canonical internal username aliases");
if (!reset.includes("lookup.user.email !== internalEmail")) fail("reset must require the exact internally derived username alias");
if (enroll.includes("user.user_metadata?.auth_method") || reset.includes("lookup.user.user_metadata?.auth_method")) fail("recovery eligibility must not depend on user-editable user_metadata");
has(enroll, /crypto\.getRandomValues/i, "recovery codes must use cryptographically secure randomness");
has(enroll, /replace_account_recovery_codes/i, "enrollment must replace hashes atomically");
has(migration, /pg_advisory_xact_lock[\s\S]*p_replace_existing/i, "concurrent recovery enrollments must require explicit replacement");
has(enroll, /recovery_codes: codes/i, "raw codes must be returned for one-time display");


has(signup, /const digest = await sha256\(username\)[\s\S]*"u-" \+ digest \+ "@users\.combinze\.invalid"/i, "recovery username resolution must match the signup alias format");
has(reset, /const usernameDigest = await sha256\(username\)[\s\S]*"u-" \+ usernameDigest \+ "@users\.combinze\.invalid"/i, "reset must resolve the exact same username alias used at signup");
has(signup, /user_metadata: \{ username, auth_method: "username" \}/i, "signup must mark username accounts for the recovery eligibility check");

has(reset, /lookup_username_auth_user/i, "reset must use the service-only username lookup");
const resetProxyVerification = reset.indexOf("verifyRecoveryProxy(req, raw)");
const resetAccountLookup = reset.indexOf("lookup_username_auth_user");
if (resetProxyVerification < 0 || resetAccountLookup < 0 || resetProxyVerification > resetAccountLookup) {
  fail("reset must authenticate the proxy envelope and consume its nonce before username lookup");
}
has(reset, /reserve_account_recovery_attempt/i, "reset must rate limit attempts");
has(enroll, /"account:" \+ user\.email/, "enrollment rate limit must use the immutable internal Auth alias");
has(reset, /"account:" \+ internalEmail/, "reset rate limit must use the same internal Auth alias");
has(reset, /\.is\("consumed_at", null\)/i, "reset must consume codes only once with an atomic conditional update");
has(reset, /updateUserById\(user\.id, \{ password: newPassword \}\)/i, "reset must update only the resolved Auth user");
has(reset, /if \(updateError\) \{[\s\S]*?return json\(generic\);[\s\S]*?\}/i, "Auth password-update failures must use the same generic response as invalid recovery attempts");
has(reset, /const generic = \{ success: true, message: "Your recovery attempt was received/i, "recovery outcomes must not imply a password update succeeded or expose code validity");
has(frontend, /Your recovery attempt was received\. Try signing in with your new password/i, "frontend must use non-confirming recovery outcome guidance");
if (/Contact support for safe re-enrollment/i.test(reset)) fail("reset must not promise an unimplemented support recovery path");

has(reset, /const generic = \{ success: true/i, "invalid usernames and codes must not reveal account existence");
has(reset, /Cache-Control.*no-store/i, "recovery responses must not be cached");
if (!frontend.includes('id="forgotPasswordLink"')) fail("sign-in screen must expose the recovery path");
if (!frontend.includes('id="recoveryResetPanel"')) fail("sign-in screen must provide the recovery reset panel");
if (!frontend.includes('const ACCOUNT_RECOVERY_PROXY_BASE_URL=""')) fail("live recovery calls must remain on Supabase until the proxy is deployed");
if (!frontend.includes("function accountRecoveryEndpoint(action)")) fail("frontend must centralize recovery endpoint selection");
if (!frontend.includes('if(!base)throw new Error("Account recovery is not available yet.")')) fail("selector must fail closed until the proxy is configured");
if (!frontend.includes('proxy.origin+"/recovery/"+action')) fail("selector must construct the dedicated Worker route");
if (!frontend.includes('fetch(accountRecoveryEndpoint("reset")')) fail("sign-in reset must use the centralized recovery endpoint selector");
if (!frontend.includes('fetch(accountRecoveryEndpoint("enroll")')) fail("settings enrollment must use the centralized recovery endpoint selector");
if (!frontend.includes("function accountRecoveryHeaders(extra)")) fail("recovery request headers must be centralized");
if (!frontend.includes('if(!ACCOUNT_RECOVERY_PROXY_BASE_URL.trim())throw new Error("Account recovery is not available yet.");')) fail("recovery headers must fail closed until the proxy is configured");
if (!frontend.includes("headers:accountRecoveryHeaders()")) fail("reset must use least-privilege recovery headers");
if (!frontend.includes("headers:accountRecoveryHeaders(auth)")) fail("enrollment must use least-privilege recovery headers and preserve its bearer token");

if (!frontend.includes('row("Security and login","Manage recovery codes for username accounts"')) fail("account settings must link to recovery controls");
if (!frontend.includes('output.value=data.recovery_codes.join')) fail("recovery codes must be displayed as a one-time list");
if (/(?:localStorage|sessionStorage)\.(?:setItem|getItem)\([^\n]*recovery/i.test(frontend)) fail("recovery codes or recovery credentials must never be stored in browser storage");


has(proxyVerifier, /crypto\.subtle\.verify\("HMAC"/i, "shared verifier must authenticate the HMAC");
has(proxyVerifier, /Math\.abs\(nowSeconds - seconds\) > 60/i, "shared verifier must reject stale timestamps");
has(proxyVerifier, /\.join\("\\n"\)/i, "shared verifier must use newline-delimited canonicalization");
has(proxyVerifier, /path !== expectedPath/i, "shared verifier must bind the signature to the expected function path");
has(proxyVerifier, /requestPath\.startsWith\("\/functions\/v1\/"\)[\s\S]*requestPath\.slice\("\/functions\/v1"\.length\)/i, "shared verifier must normalize the optional public gateway prefix");
has(proxy, /const signaturePath\s*=\s*path\.startsWith/i, "proxy must derive a function-relative signature path");
has(proxy, /\["POST",\s*signaturePath,\s*timestamp,\s*nonce,\s*bodyHash,\s*authorizationHash,\s*ip\]/i, "proxy must sign the normalized function-relative path and bearer-token digest");
has(proxy, /authorizationHash\s*=\s*await sha\(enc\.encode\(auth\s*\|\|\s*""\)\)/i, "proxy must hash the exact forwarded authorization header");
has(proxyVerifier, /const authorization = req\.headers\.get\("authorization"\) \|\| ""/i, "verifier must read the forwarded authorization header");
has(proxyVerifier, /authorizationDigest[\s\S]*crypto\.subtle\.digest[\s\S]*authorization\)/i, "verifier must hash the exact forwarded authorization header");
has(proxyVerifier, /bodyHash, authorizationHash, ip/i, "verifier canonical message must bind authorization hash");
has(proxyVerifier, /req\.method !== "POST"/i, "shared verifier must reject non-POST methods");
has(proxyMigration, /account_recovery_proxy_nonces[\s\S]*primary key[\s\S]*expires_at/i, "proxy nonce storage must enforce unique one-time nonces");
has(proxyMigration, /alter table public\.account_recovery_proxy_nonces enable row level security/i, "proxy nonce storage must enable RLS");
has(proxyMigration, /revoke all on table public\.account_recovery_proxy_nonces from public, anon, authenticated/i, "client roles must not access proxy nonce storage");
has(proxyMigration, /revoke all on table public\.account_recovery_proxy_nonces from public, anon, authenticated, service_role/i, "service_role must use only the nonce-consumption RPC, not direct table privileges");
has(proxyMigration, /consume_account_recovery_proxy_nonce[\s\S]*on conflict\(nonce\) do nothing[\s\S]*return found/i, "nonce consumption must be atomic and reject replays");
has(proxy, /CF-Connecting-IP/i, "proxy must use the Cloudflare edge visitor-IP header");
has(proxy, /"Origin"\s*:\s*origin/i, "proxy must forward the validated site origin to Supabase");
has(proxy, /RECOVERY_PROXY_HMAC_SECRET/i, "proxy must require a dedicated signing secret");
has(proxy, /redirect\s*:\s*"manual"/i, "proxy must not follow upstream redirects");
has(proxy, /AbortSignal\.timeout\(10_000\)/i, "proxy must bound its upstream request duration");
has(wrangler, /^workers_dev\s*=\s*true$/m, "recovery Worker must expose a stable workers.dev API origin because this account has no DNS zone");
has(wrangler, /class_name\s*=\s*"RecoveryIpRateLimiter"/, "recovery Worker must bind the strict Durable Object IP limiter");
has(wrangler, /new_sqlite_classes\s*=\s*\["RecoveryIpRateLimiter"\]/, "recovery Worker must create the SQLite Durable Object namespace");
has(proxy, /const shardId = "recovery-ip-shard-" \+ ipKey\.slice\(0, 2\)/i, "hashed source IPs must map deterministically into the fixed 256-shard Durable Object pool");
has(proxy, /idFromName\(shardId\)/i, "the derived fixed shard ID must select the Durable Object");
has(proxy, /X-Recovery-IP-Hash/i, "Worker must pass only a hashed source-IP rate-limit key");
has(proxy, /await hmac\([\s\S]*?recovery-ip-rate-limit:/i, "source-IP rate-limit identifiers must use a domain-separated HMAC pseudonym");
has(proxy, /ip_hash TEXT NOT NULL[\s\S]*created_at INTEGER NOT NULL/i, "shared limiter storage must partition event rows by hashed IP");
has(proxy, /WHERE ip_hash = \? AND created_at > \?/i, "shared limiter must enforce a separate rolling-hour window per IP");
has(proxy, /transactionSync\([\s\S]*?SELECT COUNT\(\*\)[\s\S]*?INSERT INTO recovery_ip_events/i, "IP rate-limit read-modify-write must be transactional");
if (/idFromName\(ipKey\)/.test(proxy) || /idFromName\("shared-recovery-ip-limiter"\)/.test(proxy)) fail("rate-limit Durable Object namespace must remain fixed and sharded");
has(wrangler, /^preview_urls\s*=\s*false$/m, "recovery Worker scaffold must disable preview/version URLs");
has(rollout, /Durable Object/i, "rollout must require the fixed sharded Durable Object rate limiter");
has(rollout, /20[- ]requests[- ]per[- ]hour/i, "rollout must specify the shared 20-per-hour source-IP ceiling");
has(rollout, /audited support process/i, "rollout must require an approved audited support process for consumed-code failures");
has(rollout, /MFA is active/i, "rollout must require MFA on authorized operators before handling recovery secrets");
has(proxyReadme, /Durable Object/i, "deployment guide must describe the strict shared Durable Object rate limiter");
has(proxy, /function safeSupabaseOrigin[\s\S]*url\.protocol[\s\S]*url\.pathname/i, "proxy must validate its HTTPS Supabase origin and reject path-bearing URLs");

console.log("Account recovery security checks passed.");
