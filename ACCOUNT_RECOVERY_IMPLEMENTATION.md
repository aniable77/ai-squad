# Username account recovery — implementation notes

Status: source implementation remains a draft in PR #143. The current revision contains the recovery code/database design, authenticated signed proxy, one-time nonce replay protection, and a Cloudflare Durable Object enforcing a shared rolling 20-requests-per-hour limit per visitor IP. Recent source commits added fail-closed frontend endpoint selection and the Durable Object binding; CI must be checked against the latest PR head before this document is treated as current. No live migrations, Edge Functions, Worker, secrets, or frontend cutover have been deployed. The feature is not live.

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
- A frontend endpoint selector that fails closed while its proxy base URL is empty. It does not send direct requests to Supabase; the live project currently has no account-recovery Edge Functions deployed. Set the URL only after the Worker and Edge Functions are deployed and acceptance-tested.
- A proxy README and rollout/rollback runbook. The Worker uses a fixed 256-shard SQLite Durable Object pool to enforce a strict rolling 20-per-hour per-IP count across both recovery paths before signing or forwarding.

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

- The connected Cloudflare account has no DNS zones attached. Its verified workers.dev subdomain is `reedyjhaddon`; Wrangler now enables the stable Worker URL `https://combinze-account-recovery-proxy.reedyjhaddon.workers.dev` and disables Preview URLs.
- The Worker uses a fixed pool of 256 SQLite-backed Durable Object shards. The Worker routes each domain-separated HMAC-SHA256 source-IP pseudonym by its first two hex characters; the full keyed digest and timestamps are stored in the selected shard. A synchronous transaction prunes expired rows, counts that IP's active events, and inserts accepted requests. This avoids both per-IP namespace growth and a single global hot object. Each IP maps to one shard across both routes, and each shard fails closed if unavailable or over quota. This is an application-layer limiter before HMAC signing, nonce consumption, and Supabase requests; it is not a WAF rule.
- The frontend proxy base URL remains empty and now fails closed instead of calling direct Supabase URLs. Do not merge the frontend while this value is empty.
- The live Supabase project has only the existing `username-signup` Edge Function. Neither recovery Edge Function nor either recovery migration is deployed.
- No recovery secrets have been configured. `RECOVERY_CODE_PEPPER` and `RECOVERY_PROXY_HMAC_SECRET` must be independently generated and set through approved secret-management interfaces.
- The account's workers.dev subdomain is available, but Cloudflare's documentation recommends custom domains/routes for business-critical services. There is currently no Cloudflare DNS zone in this account; an authorized owner/operator should explicitly accept this stable workers.dev origin or attach a suitable zone before release.
- The actual managed Supabase Edge Runtime pathname and gateway behavior remain unverified. Because a separate staging environment has been waived, this must be verified against the intended project using an authorized disposable account after backup/restore readiness and operator approval.
- No support-assisted re-enrollment procedure exists for the case where a recovery code is consumed but the Auth password update fails. This remains a release gate.
- Auth leaked-password protection is disabled in the connected project's security inventory; it is a separate dashboard setting and has not been changed.
- The Cloudflare account currently reports account-wide two-factor enforcement disabled. Individual operator MFA status is unknown; confirm MFA for every authorized Cloudflare/Supabase operator before configuring recovery secrets. Have the account owner coordinate account-wide enforcement only after all collaborators are ready.

## Required release gates

1. Obtain approval from the project owner and an authorized adult/operator for the production change window. A separate staging project/branch is not required; no paid branch or plan upgrade will be requested. This does not waive backup, rollback, or acceptance testing.
2. Take and verify the normal Supabase database backup/restore checkpoint. Confirm project IDs and re-check that the recovery migrations and functions are not already deployed.
3. Generate and configure independent `RECOVERY_CODE_PEPPER` and `RECOVERY_PROXY_HMAC_SECRET` values through approved Supabase/Cloudflare secret-management interfaces. Never paste secret values into code, tickets, logs, chat, or CI.
4. Apply both recovery migrations to the intended Supabase project and verify RLS, grants/revokes, and the service-role nonce RPC.
5. Deploy both Edge Functions with the matching `supabase/config.toml` settings and HMAC enforcement. Verify the real Edge Runtime pathname, gateway JWT behavior, Origin forwarding, body bytes, bearer-token binding, and nonce RPC.
6. Deploy the Worker with its SQLite Durable Object migration and secrets. Verify the stable workers.dev URL, Cloudflare ingress IP, deterministic per-IP shard bucket, strict 20/hour behavior, and fail-closed handling.
7. Complete hosted enrollment/reset acceptance tests using an authorized disposable account: current-password verification, one-time display, regeneration confirmation, valid/invalid/reused codes, concurrent reuse, wrong password, unknown username, Origin/body restrictions, direct-call rejection, replay, rate limits, proxy outage, and Auth password-update failure.
8. Verify post-reset session behavior, including refresh-token reuse and residual access-token lifetime. Do not claim immediate global logout without evidence.
9. Define and verify an audited support process for a code consumed when the Auth password update fails. No support-assisted re-enrollment procedure is implemented.
10. Re-run Supabase security checks and verify both recovery tables and every privileged function are inaccessible to anon/authenticated roles.
11. Set `ACCOUNT_RECOVERY_PROXY_BASE_URL` to the verified Worker origin, run the endpoint-selection tests, then mark PR #143 ready and merge/deploy the frontend. Do not merge the UI while the proxy URL remains empty. Follow the coordinated rollout and rollback in `cloudflare/account-recovery-proxy/ROLLOUT.md`.

## Known limitations

- Signup does not automatically issue recovery codes. Existing username/password users must opt in through authenticated settings after release.
- Recovery codes do not expire automatically; each code is single-use and regeneration invalidates the old set.
- Google OAuth accounts are intentionally excluded from this username-password recovery flow.
- The reset endpoint consumes a code before calling the Auth Admin password-update API. If that API fails, the code remains consumed. The function deliberately returns the same generic response used for invalid recovery details so the failure cannot reveal whether a submitted code was valid. The user should try another unused code; the application still has no audited support-recovery workflow for exhausted codes.
- Auth session and access-token invalidation after recovery remains unverified.
- Auth leaked-password protection is a separate dashboard/Management API task and has not been changed.
