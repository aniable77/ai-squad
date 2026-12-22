# Account recovery — security review

Status: source-level review of PR #143 only. The Worker, Edge Functions, migrations, and secrets are not deployed; no hosted disposable-account acceptance tests have run. The frontend proxy URL is blank and the selector fails closed. This document is not a substitute for runtime security testing.

## Current protection design in source

### Browser and Worker boundary

- The frontend selector fails closed because ACCOUNT_RECOVERY_PROXY_BASE_URL is intentionally empty. It does not fall back to direct Supabase calls; the live project currently has no recovery Edge Functions deployed.
- When configured, the browser calls only /recovery/enroll or /recovery/reset on a dedicated HTTPS Worker origin.
- The Worker has an explicit route allowlist; it rejects other paths, non-POST methods, wrong Origin, non-JSON requests, oversized streamed bodies, invalid or missing Cloudflare ingress IP values, short/missing secrets, and unsafe Supabase upstream URLs.
- It does not trust client-supplied X-Forwarded-For or caller-supplied apikey values. It sets the configured Supabase publishable key itself, forwards the validated Origin, and forwards Authorization only when supplied. Enrollment requires a bearer token.
- The Worker does not follow upstream redirects and aborts upstream requests after 10 seconds.
- Wrangler enables the account's stable `workers.dev` endpoint (`combinze-account-recovery-proxy.reedyjhaddon.workers.dev`) and explicitly disables `preview_urls`. The connected Cloudflare account has no DNS zones attached. Verify no alternate Preview, Version, or Deployment URL is enabled; no production AI router is reused. Cloudflare recommends a custom domain/route for business-critical services, so an authorized operator must explicitly accept workers.dev or attach an appropriate zone.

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

The database per-IP and per-account limits remain authoritative application limits. The Worker now routes requests through a fixed pool of 256 SQLite-backed Durable Object shards. A domain-separated HMAC-SHA256 of Cloudflare's ingress `CF-Connecting-IP`, keyed with `RECOVERY_PROXY_HMAC_SECRET`, selects a shard using its first two hex characters; the full keyed digest is the per-IP SQL key. A synchronous transaction prunes expired rows, counts only that IP's events, and inserts the accepted request. This enforces a strict rolling ceiling of 20 accepted requests per hour per IP across both recovery routes without creating per-IP Durable Objects or bottlenecking all visitors on one global object. Rejected requests do not reach HMAC signing, proxy nonce insertion, or Supabase. If the selected shard is unavailable/invalid or its quota is exhausted, the Worker fails closed with 503.

The fixed 256-shard pool avoids the single-object hot spot identified in Cloudflare's Durable Object guidance while retaining bounded namespace size. It is unlike Cloudflare's ordinary Workers Rate Limiting binding, whose counters are approximate and location-local with only 10- or 60-second periods. The Durable Object runs after the Worker is invoked, so it protects Supabase and nonce storage but does not prevent all edge Worker execution. The stable workers.dev route still receives requests through Cloudflare; a custom zone/WAF rule can provide additional upstream filtering if one is attached later. Cloudflare documents SQLite-backed Durable Objects on Workers Free; published Free limits include 100,000 Durable Object requests/day, 13,000 GB-s/day, 5 million SQLite rows read/day, 100,000 rows written/day, 5 GB aggregate SQLite storage. Workers Free also has a separate 100,000 incoming Worker-request/day limit and 10 ms CPU per invocation. Each recovery request consumes a Worker request and one Durable Object request, plus SQLite read/write quota. Verify actual subscription and available quota before release. Quota exhaustion makes the limiter fail closed. Do not upgrade to Workers Paid without separate approval. See [Durable Objects](https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/) and [SQLite storage transactions](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).

## Remaining security gates

### 0. Secure operator access before handling recovery secrets

The connected Cloudflare account reports account-wide two-factor enforcement disabled; this does not reveal whether individual members have enabled MFA. Before configuring the recovery HMAC secret or deploying the Worker, verify that every authorized Cloudflare and Supabase operator has MFA enabled and can access their recovery method. An account owner should coordinate account-wide enforcement only after all collaborators are prepared, to avoid accidental lockout. Do not change this account-wide setting as part of an automated recovery deployment.

### 1. Verify the actual Worker ingress and route

The design trusts CF-Connecting-IP only at the ordinary incoming Cloudflare Worker request boundary. This is not a credential by itself. Before release:
- Verify the stable workers.dev URL resolves to this Worker and confirm no Preview, Version, Deployment, or alternate URL bypass is enabled.
- Send a request containing forged CF-Connecting-IP and X-Forwarded-For values through the deployed Worker; confirm it uses the platform-supplied visitor IP and ignores the caller-controlled forwarded header.
- Verify both /recovery/enroll and /recovery/reset map the same source IP to the same deterministic Durable Object shard and that the 21st request in a rolling hour is rejected before proxy signing or Supabase access.
- Confirm the deployed Worker uses the same reviewed source and only the intended environment secrets.

### 2. Verify the real Supabase Edge Runtime

The shared verifier is unit-tested with both possible pathname forms, but the actual managed Edge Runtime URL representation has not been verified. A separate staging project is not a release prerequisite; after backup and owner/operator approval, verify against the intended project with an authorized disposable account:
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

These are valuable source and isolated-CI checks. They do not prove the deployed Durable Object runtime behavior, actual Cloudflare ingress IP behavior, real Supabase Edge Runtime path behavior, hosted Auth behavior, refresh-token invalidation, or full recovery against a disposable live account.

## Current deployment state

The frontend proxy URL is empty and fails closed; Wrangler enables the stable workers.dev endpoint and disables preview URLs; no Durable Object namespace has been deployed; no HMAC or recovery-code secret has been set; neither migration has been applied to the live project; and neither recovery Edge Function has been deployed. Production remains unchanged.
