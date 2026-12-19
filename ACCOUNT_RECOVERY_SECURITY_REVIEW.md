# Account recovery — security review

Status: source-level review of PR #143 only. The authenticated Cloudflare proxy and shared Supabase verifier are now present in source, but neither is deployed. No secret values have been configured, no migration has been applied to a live Supabase project, no Worker route is active, and no hosted disposable-account acceptance tests have run. This document is not a substitute for runtime security testing.

## Current protection design in source

### Browser and Worker boundary

- The frontend continues to use direct Supabase recovery endpoints because ACCOUNT_RECOVERY_PROXY_BASE_URL is intentionally empty. This avoids switching browsers to an undeployed Worker.
- When configured, the browser calls only /recovery/enroll or /recovery/reset on a dedicated HTTPS Worker origin.
- The Worker has an explicit route allowlist; it rejects other paths, non-POST methods, wrong Origin, non-JSON requests, oversized streamed bodies, invalid or missing Cloudflare ingress IP values, short/missing secrets, and unsafe Supabase upstream URLs.
- It does not trust client-supplied X-Forwarded-For or caller-supplied apikey values. It sets the configured Supabase publishable key itself, forwards the validated Origin, and forwards Authorization only when supplied. Enrollment requires a bearer token.
- The Worker does not follow upstream redirects and aborts upstream requests after 10 seconds.
- Wrangler explicitly sets `workers_dev = false` and `preview_urls = false` and has no route. Operators must verify the dashboard has no alternate Preview, Version, or Deployment URL enabled. A reviewed custom route must be configured by an authorized operator; no production AI router is reused.

### Signed Worker-to-Edge Function envelope

The Worker signs a newline-delimited canonical message that binds:
1. HTTP method (POST).
2. Function-relative Edge Function path.
3. Timestamp.
4. 24-byte random nonce encoded as 48 lowercase hex characters.
5. SHA-256 digest of the exact request-body bytes.
6. SHA-256 digest of the exact forwarded Authorization header (empty string when absent).
7. Visitor-IP value received at Worker ingress.

Both Edge Functions use a shared verifier. It accepts the function-relative runtime path and also normalizes the public /functions/v1 prefix if present in req.url. It rejects a non-POST request, missing/short HMAC secret, timestamps outside ±60 seconds, malformed nonce/signature, invalid IP string, or HMAC mismatch. It uses crypto.subtle.verify rather than a string comparison. The bearer-token digest prevents a captured enrollment envelope from being reused with a substituted Authorization header.

After signature verification, each function consumes the nonce through a service-role RPC. The nonce table has RLS enabled, unique nonce constraint, and no direct privileges for anon, authenticated, or service_role; the service role receives only execute permission on the SECURITY DEFINER consume RPC. The RPC validates nonce/expiry and inserts with ON CONFLICT DO NOTHING so concurrent replay permits at most one consumer.

The Edge Functions still independently enforce the exact site Origin, JSON content type, bounded body reads, enrollment JWT/current-password checks, code validity, account/IP rate limits, atomic code consumption, and generic invalid-account responses. CORS and Origin checks are defense-in-depth, not authentication.

### Rate limiting

The database per-IP and per-account checks remain the authoritative recovery-attempt limits. The new Worker itself has no in-process/global rate limiter. Because Origin is not authentication, an external caller can send a forged Origin header to a public Worker route. Therefore, a Cloudflare WAF/edge rate-limit rule or equivalent upstream limiter is a hard deployment gate: one shared per-source-IP counter must cover both recovery paths and reject abusive traffic before the Worker signs requests and inserts nonce rows. The target is the application's 20-request/hour IP ceiling where the account's plan supports that period. If not, an equivalent upstream control is required. Start in Log mode, review normal traffic, then enforce an appropriate block/challenge action. Cloudflare WAF rule availability and supported periods vary by plan; see https://developers.cloudflare.com/waf/rate-limiting-rules/ and https://developers.cloudflare.com/waf/rate-limiting-rules/best-practices/.

## Remaining security gates

### 1. Verify the actual Worker ingress and route

The design trusts CF-Connecting-IP only at the ordinary incoming Cloudflare Worker request boundary. This is not a credential by itself. Before release:
- Configure the custom hostname and route in the intended Cloudflare zone.
- Keep `workers_dev` and `preview_urls` disabled and confirm there is no dashboard-configured Preview, Version, Deployment, or alternate hostname that bypasses the intended Cloudflare edge.
- Send a request containing a forged CF-Connecting-IP and X-Forwarded-For value through a disposable test route; confirm the Worker sees the platform-supplied visitor IP and signs that value, not the forged header.
- Verify the WAF rate-limit counter covers both /recovery/enroll and /recovery/reset together and triggers before Worker execution.
- Confirm the deployed Worker uses the same reviewed source and only the intended environment secrets.

### 2. Verify the real Supabase Edge Runtime

The shared verifier is unit-tested with both possible pathname forms, but the actual managed Edge Runtime URL representation has not been verified. On a disposable Supabase project:
- Deploy both Edge Functions with the shared verifier and nonce migration.
- Confirm the real req.url pathname is accepted and the same canonical function-relative path is signed by the Worker.
- Confirm enrollment gateway JWT verification still works and reset gateway JWT behavior matches supabase/config.toml.
- Verify the function receives the forwarded Origin and unchanged body bytes.
- Send direct calls with missing, forged, stale, wrong-path, tampered-body, substituted-bearer, and replayed signatures. Every direct bypass attempt must fail before rate-limit reservation, username lookup, or recovery-code consumption.
- Confirm a valid Worker request succeeds and concurrent replays allow exactly one nonce consumer.

### 3. Configure secrets only through approved interfaces

- Generate a new random RECOVERY_CODE_PEPPER with at least 32 bytes of entropy.
- Generate a separate random RECOVERY_PROXY_HMAC_SECRET with at least 32 random bytes. Never reuse the recovery-code pepper.
- Configure the HMAC secret on both the Worker and both Edge Functions through secret-management interfaces. Do not commit values, expose them as public Worker vars, log them, or paste them into chat.
- Preserve the existing Supabase service-role secret only in the Edge Function environment.

### 4. Run disposable-account acceptance tests

- Enroll eight codes after a fresh current-password check.
- Verify one-time display, explicit replacement confirmation, and invalidation of the previous set.
- Reset with one valid code; confirm a second attempt with the same code fails.
- Test invalid username/code non-disclosure, wrong password, malformed values, wrong Origin, oversized bodies, per-IP/per-account limits, and concurrent replay.
- Verify Google OAuth accounts remain outside the username/password recovery path.
- Verify refresh-token reuse and the residual lifetime of existing access JWTs after recovery. Do not claim immediate global logout without evidence.

### 5. Resolve the consumed-code/Auth-update failure path

The reset endpoint consumes the recovery code before calling Supabase Auth Admin updateUserById. If that Auth call fails, the code remains consumed and cannot be retried. This prevents replay but can leave the user without a working reset. The function deliberately returns the same generic response for this failure as for invalid usernames/codes, so Auth update failure cannot become a code-validity oracle. The user is advised to try another unused code; if no codes remain, the unresolved support-recovery gate applies.

No support-assisted recovery or code reactivation workflow is implemented. Before release, an authorized support owner must define a safe identity-verification and audited re-enrollment procedure, including operator permissions, audit trail, and recovery steps. Never restore a consumed code or promise a support path that is not implemented and verified.

## Test evidence and limits

The PR CI currently includes:
- Worker-to-shared-verifier integration tests for the exact generated request, including bearer-token binding.
- Negative signature tests for body/header/path/method/timestamp/nonce/IP/secret tampering.
- Isolated PostgreSQL tests for RLS, grants/revokes, expiry, replay, and concurrent nonce/rate/code consumption.
- Chromium tests for the recovery panel's hidden states, client-side rejection of invalid input without a request, and a valid-shaped submission intercepted by a fake response.

These are valuable source and isolated-CI checks. They do not prove Cloudflare WAF configuration, the actual Cloudflare route/IP behavior, real Supabase Edge Runtime path behavior, hosted Auth behavior, refresh-token invalidation, or full recovery against a disposable live account.

## Current deployment state

The frontend proxy URL is empty; the Worker has no custom route; `workers_dev` and `preview_urls` are explicitly false; edge rate limiting is not configured; no HMAC or recovery-code secret has been set; no nonce migration has been applied to a live project; and no Edge Function has been deployed from this PR. Production remains unchanged.
