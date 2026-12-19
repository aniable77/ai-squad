# Username account recovery — implementation notes

Status: implementation draft in PR #143 (port/account-recovery-onto-current-main), rebased onto main at commit 58c06d7a7fb5d699f53d93aa764bcfd8a9885815. The previous tested revision b2c4e5c769152a09faea0e51e68cbee645654900 passed frontend/security validation, isolated PostgreSQL migration and privilege assertions, and Chromium browser smoke tests on 2026-12-19. The current rebase head d0a1d14533f3505224b81047bd7beec82ebe8c75 has not yet received a fresh CI run; in particular, the later bounded nonce-cleanup SQL/test changes were not covered by that prior run. This remains source-level and isolated-CI verification only: no Supabase migration or Edge Function is deployed, no Worker route or secrets are configured, and the browser recovery submission is mocked. The feature is not live.

## What is included

- A private account_recovery_codes table. It stores only HMAC-SHA256 hashes, never raw recovery codes.
- A private attempt ledger with separate per-IP and per-account hourly limits keyed by the immutable internal Auth alias.
- Service-role-only SQL functions for atomic code replacement, safe username-alias lookup, and rate-limit reservation.
- account-recovery-enroll: requires a valid bearer session, a username/password account, and a fresh current-password check. It returns eight 128-bit one-time codes exactly once. Replacing existing codes requires explicit confirmation. The SQL replacement routine takes a per-user advisory lock, so two simultaneous enrollments cannot silently invalidate one another.
- account-recovery-reset: accepts username, one recovery code, and a new password. It uses generic responses for unknown usernames/invalid codes, consumes a matching code with an atomic conditional update, then updates only the matching Auth user.
- A dedicated Cloudflare Worker in cloudflare/account-recovery-proxy, separate from the production AI router. It accepts only two recovery routes, checks the exact configured Origin, POST, JSON content type, a 4 KiB streamed body limit, Cloudflare's ingress visitor-IP header, HTTPS-only Supabase origin configuration, and a 10-second upstream timeout. It forwards the validated Origin and, for enrollment, the caller's bearer token.
- A shared Supabase HMAC verifier. The signed envelope binds method, function-relative path, timestamp, unique nonce, body digest, SHA-256 digest of the exact Authorization header, and visitor-IP value. The verifier accepts either the function-relative pathname or the public /functions/v1 prefix, checks a 60-second timestamp window, validates header formats, and uses Web Crypto HMAC verification.
- One-time proxy nonce storage protected by RLS, unique nonce constraint, and a SECURITY DEFINER RPC. The service role can execute the RPC but has no direct nonce-table privileges. Nonces are consumed atomically before sensitive recovery work.
- Explicit Supabase gateway settings: enrollment requires a JWT; reset allows the recovery-code credential to reach the handler; existing username-signup behavior remains unchanged.
- A frontend endpoint selector. Its proxy base URL is intentionally empty, so the live browser continues to call the existing Supabase recovery functions until a reviewed Worker route is deployed and tested.
- A proxy README and rollout/rollback runbook. The runbook makes a pre-Worker, shared per-IP edge rate limit a deployment gate.

## CI and test coverage

The PR workflows cover:
- Frontend syntax, source-level recovery security invariants, endpoint selection, Worker request/response behavior, and shared HMAC verification.
- Cloudflare Worker output checked directly against the shared Supabase verifier, including the forwarded bearer-token hash.
- Forged signatures, body and header tampering, altered IP/nonce/timestamp, wrong path/method, missing or malformed signature, stale/future timestamps, and bearer-token substitution.
- Isolated PostgreSQL application of both recovery migrations, role grants/revokes, RLS, malformed/expired/replayed nonce checks, and concurrent rate-limit, one-time-code, and nonce consumption races. The nonce concurrency test runs under service_role.
- Chromium browser coverage for recovery link/panel hidden-state behavior, client-side invalid-input rejection without network traffic, and a valid-shaped recovery submission intercepted with a fake response. It does not contact the real Supabase recovery endpoint or change a real account.

These checks do not constitute hosted Supabase Edge Runtime verification or disposable-account end-to-end testing.

## Required secrets (not configured)

Before either Edge Function can run, configure RECOVERY_CODE_PEPPER as an Edge Function secret. Use a cryptographically random value with at least 32 bytes of entropy. Keep it out of Git, browser code, SQL, logs, and chat. If the pepper is lost, previously issued recovery codes cannot be verified; plan secure backup and rotation before production enrollment.

The functions also use Supabase's standard SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY environment values. The service-role key must remain server-side.

The proxy requires a separate, independently generated RECOVERY_PROXY_HMAC_SECRET with at least 32 random bytes. Do not reuse RECOVERY_CODE_PEPPER. It must be configured only through the Cloudflare and Supabase secret-management interfaces.

## Current rollout state

- Wrangler explicitly sets `workers_dev = false` and `preview_urls = false`, with no custom route. No recovery hostname has been selected or deployed. Operators must also confirm no dashboard-configured alternate URL is active.
- The frontend proxy base URL remains empty. Direct Supabase calls remain in use until a coordinated cutover.
- The nonce migration has not been applied to any live Supabase project.
- The Edge Functions have not been deployed with HMAC enforcement.
- No recovery secrets have been configured.
- A Cloudflare WAF/edge rate-limit rule has not been configured. Before publishing the Worker route, both recovery paths must share a per-source-IP counter so abusive requests are blocked before the Worker creates signed nonces or invokes Supabase. Target the application's 20-per-hour IP ceiling where the plan supports it; otherwise configure an equivalent upstream control. Log first, then enforce after reviewing normal traffic. Availability and supported periods vary by plan.
- The proxy route must be reachable only through the intended Cloudflare edge. Verify the platform-supplied CF-Connecting-IP value and prevent workers.dev or direct route bypass.
- A Supabase staging branch could not be created because database branching requires Pro or above. The organization is currently on the Free plan; no upgrade or paid resource was authorized. Continue with isolated CI until an eligible non-production environment is available.

## Required release gates

1. Obtain approval from the project owner and an authorized adult/operator for a non-production environment and any plan changes or paid resources. Do not use production users for validation.
2. Create or obtain an eligible non-production Supabase project, configure the two separate secrets, and apply both migrations there.
3. Deploy the Worker only after selecting a recovery hostname, configuring the edge rate limit, adding the custom route, and confirming workers_dev remains disabled.
4. Verify the real Supabase Edge Runtime pathname, gateway JWT behavior, Origin forwarding, signed bearer hash, and service-role nonce RPC using disposable accounts.
5. Test enrollment and reset end-to-end: current-password verification, one-time display, explicit regeneration, valid/invalid/reused codes, wrong password, unknown username, wrong origin, oversized bodies, direct-call rejection, replay, concurrency, and rate limits.
6. Verify post-reset session behavior using disposable accounts, including refresh-token reuse and residual access-token lifetime of already-issued access JWTs. Do not claim immediate global logout without evidence.
7. Define and verify an audited support process for the case where a recovery code is consumed but the Auth password update fails. No support-assisted re-enrollment procedure is implemented.
8. Complete the coordinated Worker/frontend/Edge Function rollout and rollback steps in cloudflare/account-recovery-proxy/ROLLOUT.md. Do not merge or deploy this draft until all gates pass.

## Known limitations

- Signup does not automatically issue recovery codes. Existing username/password users must opt in through authenticated settings after release.
- Recovery codes do not expire automatically; each code is single-use and regeneration invalidates the old set.
- Google OAuth accounts are intentionally excluded from this username-password recovery flow.
- The reset endpoint consumes a code before calling the Auth Admin password-update API. If that API fails, the code remains consumed. The function deliberately returns the same generic response used for invalid recovery details so the failure cannot reveal whether a submitted code was valid. The user should try another unused code; the application still has no audited support-recovery workflow for exhausted codes.
- Auth session and access-token invalidation after recovery remains unverified.
- Auth leaked-password protection is a separate dashboard/Management API task and has not been changed.
