# Account recovery and deletion — current implementation plan

Updated: 2026-12-19
Status: account-recovery implementation is drafted in PR #143 and includes a separate authenticated Cloudflare proxy design, but it is not deployed. Account deletion remains design-only. This document records earlier read-only Supabase and Cloudflare D1 audits; no account data was changed.

## Recovery

### Current draft

PR #143 contains:
- Eight independently generated 128-bit recovery codes for username/password accounts.
- HMAC-SHA256 keyed hashes only in the database; raw codes are returned once for display.
- Authenticated enrollment from account settings, requiring a valid session and a fresh current-password check.
- A sign-in recovery screen accepting username, one-time code, and a new password.
- Service-role-only SQL functions for code replacement, internal username-alias lookup, and rate-limit reservation.
- Per-IP and per-account rate limits, exact-origin checks, bounded request bodies, generic responses for unknown usernames/invalid codes, and no-store responses.
- A dedicated Cloudflare Worker, separate from the production AI router. It accepts only the recovery enrollment/reset routes, validates Origin/method/content type/body size and upstream configuration, forwards the validated Origin and (for enrollment) bearer token, and has a bounded upstream timeout.
- A shared Supabase HMAC verifier that binds method, function-relative path, timestamp, unique nonce, body digest, the SHA-256 digest of the exact Authorization header, and visitor-IP value.
- Atomic, one-time proxy nonce consumption through a service-role-only SQL RPC, with a unique nonce constraint and no direct service-role table access.
- A frontend endpoint selector that fails closed until the reviewed proxy is deployed; it never falls back to direct Supabase endpoints.
- A rollout/rollback runbook using a fixed pool of 256 SQLite-backed Durable Object shards to enforce a strict rolling 20-request/hour per-IP limit across both recovery routes.

### Not production-ready

- PR #143 remains a draft and is not merged or deployed.
- The recovery-code and proxy-nonce migrations have only been applied to isolated PostgreSQL CI. Neither migration has been applied to the production Supabase project.
- The two Edge Functions and shared verifier are source-controlled but have not been deployed to a hosted Supabase project.
- Wrangler now enables the stable workers.dev endpoint `combinze-account-recovery-proxy.reedyjhaddon.workers.dev` and disables Preview URLs. The connected Cloudflare account has no DNS zones attached; an owner/operator should explicitly accept workers.dev or attach a suitable zone before release.
- The frontend proxy base URL remains empty and fails closed, so the recovery UI cannot call undeployed endpoints.
- Neither `RECOVERY_CODE_PEPPER` nor the separate `RECOVERY_PROXY_HMAC_SECRET` is configured. These must be generated and stored only through approved secret-management interfaces; never put secret values in Git, frontend code, SQL, logs, or chat.
- The Worker source now uses a fixed pool of 256 SQLite-backed Durable Object shards. Each IP's domain-separated HMAC-SHA256 pseudonym (keyed with `RECOVERY_PROXY_HMAC_SECRET`) deterministically selects a shard, and the full keyed digest is the per-IP SQL key. The pool avoids per-IP object growth and a single global hot object while enforcing the strict shared 20-per-hour allowance across enroll and reset. It fails closed if the selected shard is unavailable or over quota and has not been deployed or runtime-tested yet.
- Verify that workers.dev requests reach the intended Worker, that `CF-Connecting-IP` is platform-supplied at ingress, and that no alternate preview/version route bypasses the Worker. Origin/CORS is not caller authentication.
- The shared verifier accepts both function-relative and public gateway pathname forms, but the actual managed Supabase Edge Runtime pathname has not been verified. Because a separate staging environment has been waived, verify it on the intended project with an authorized disposable account after backup/restore readiness and operator approval.
- A separate Supabase staging branch is not a release requirement; the project owner waived staging. No paid branch or plan upgrade will be requested. Use a dedicated disposable test account on the intended project after backup and authorized operator approval.
- Enrollment is opt-in for existing username/password accounts; signup does not automatically issue codes.
- Codes do not expire automatically. Each is single-use; generating a replacement set invalidates every prior code.
- The reset endpoint consumes the code before calling the Auth Admin password-update API. If that API fails, the code remains consumed. This is fail-closed, but no support-assisted re-enrollment procedure is implemented or verified. Define an audited identity-verification and re-enrollment process before release; do not promise an unsupported support recovery path.
- Session behavior requires disposable-account verification. Verify refresh-token reuse and the residual lifetime of already-issued access JWTs after recovery. Do not claim immediate global logout without evidence. If necessary, check JWT `session_id` against `auth.sessions` on sensitive routes.
- Google OAuth accounts are not covered by this username/password recovery flow.

### Required gates before production

1. Obtain project-owner and authorized adult/operator approval for the production change window; a separate staging branch is not required and no plan upgrade is requested. Verify a backup/restore checkpoint.
2. Configure a strong random `RECOVERY_CODE_PEPPER` and a separate random `RECOVERY_PROXY_HMAC_SECRET` through approved secret-management interfaces. Do not reuse the pepper as the HMAC secret.
3. Apply both migrations to the intended Supabase project and verify RLS, grants/revokes, and the service-role nonce RPC.
4. Deploy the Edge Functions first from the same reviewed revision and verify the actual Supabase Edge Runtime pathname, gateway JWT behavior, Origin forwarding, body bytes, bearer-token binding, and nonce RPC.
5. Deploy the Worker with the verified workers.dev origin and SQLite Durable Object migration. Test the shared rolling 20-per-hour per-IP limit and confirm it fails closed. Then test proxied requests and confirm direct calls without a valid signed envelope are rejected.
7. Test enrollment, one-time display, regeneration confirmation, valid/invalid/reused codes, concurrent reuse, wrong password, unknown username, rate limits, wrong origin, oversized bodies, proxy outage, forged/stale/tampered/replayed signatures, and Auth password-update failure using disposable accounts.
8. Verify post-reset session behavior, including refresh-token reuse and residual access-token lifetime.
9. Define and test the safe support process for a code consumed when the Auth password update fails.
10. Re-run Supabase security checks and verify both recovery tables and every privileged function are inaccessible to anon/authenticated roles.
11. Complete the coordinated Worker/frontend/Edge Function rollout and rollback in `cloudflare/account-recovery-proxy/ROLLOUT.md`. Do not merge or deploy until all gates pass.

The implementation, security review, Worker guide, and operator runbook are maintained in PR #143. Passing isolated CI is not hosted acceptance testing.

## Account deletion

### Live inventory (read-only, 2026-12-16)

The application-owned schema currently has six tables, all with RLS enabled:

| Table | Ownership / deletion behavior |
|---|---|
| `conversations` | User-owned; FK to Auth user with ON DELETE CASCADE |
| `projects` | User-owned; FK to Auth user with ON DELETE CASCADE |
| `squad_memories` | User-owned; FK to Auth user with ON DELETE CASCADE |
| `admin_members` | Admin membership; FK to Auth user with ON DELETE CASCADE |
| `app_control` | Global emergency-control record; never delete for one user |
| `username_signup_attempts` | IP-based rate-limit ledger without user FK; define short retention/cleanup separately |

No custom non-system schema or Supabase Storage buckets were found in the Supabase inventory. A separate Cloudflare D1 audit found the `combinze-usage-ledger` database with `account_daily_messages`, `feedback_submissions`, `usage_daily`, `budget_settings`, and `analytics_errors`. Per-user deletion must remove only the verified user's `user:<Auth user ID>` usage rows and `feedback_submissions` rows. Preserve global aggregates/configuration and handle guest-hash usage rows and identity-free operational logs under explicit retention policies. The deployed Router currently has no per-user D1 deletion operation or scheduled retention cleanup. Re-run both inventories immediately before implementation.

A separate read-only Cloudflare D1 audit found the `combinze-usage-ledger` database with five application tables:

- `account_daily_messages(account_key, usage_day, request_id, created_at, call_count)`. Signed-in identities are keyed as `user:<Auth user ID>`; guest identities use a SHA-256 hash of the source IP. Account deletion should remove only the verified user's `user:<id>` rows. Guest rows are not directly attributable to an account and need a documented retention/cleanup window.
- `feedback_submissions(id, user_id, category, rating, message, created_at)`. This stores user-linked feedback text and must be deleted for the verified user or handled under a clearly disclosed retention exception.
- `usage_daily(day, estimated_usd, chat_requests, image_requests, blocked_requests)` and `budget_settings` are global aggregates/configuration, not per-user records; preserve them.
- `analytics_errors(id, endpoint, status, created_at)` has no user ID; retain only under the operational log-retention policy.
- `_cf_KV` is Cloudflare-managed internal storage, not application-owned data.

The current Supabase deletion design alone is therefore incomplete: before deleting the Auth user, a server-side Cloudflare Router operation must remove that user's D1 `account_daily_messages` and `feedback_submissions` rows using the verified identity. Do not accept a browser-supplied account key or user ID for this cleanup. The D1 cleanup and Supabase Auth deletion need a documented retry/partial-failure strategy.

**Last-admin safeguard:** deleting the final row in `admin_members` would leave the project with no administrator. A deletion flow must block deletion of the final admin until another authorized admin is added or ownership is transferred.

### Safe implementation sequence

1. Add a clearly labeled account-deletion flow in account settings, separate from sign-out. Explain permanent consequences and what data is removed.
2. Require fresh reauthentication. Username/password accounts must verify the current password. Google OAuth accounts need a tested provider reauthentication/recent-login flow; do not treat an old session as sufficient.
3. Call a dedicated Edge Function with the caller's bearer token. Verify it using `auth.getUser(token)`; derive the target user ID only from the verified result. Never accept a target user ID from the browser.
4. Require an explicit confirmation value. Enforce POST, exact origin, JSON content type, bounded streaming body reads, and per-user/per-IP rate limits.
5. Guard the last-admin case server-side and re-check the count transactionally before deletion.
6. Delete the verified user's D1 `account_daily_messages` rows (`account_key = 'user:' || verified_user_id`) and `feedback_submissions` rows using a server-side Router operation that verifies the same bearer identity. Do not delete global usage aggregates or anonymous hashed guest records as if they belonged to this account.
7. Delete only the verified user's Supabase application records and files. Preserve global records and shared/system data. Confirm cascade behavior and retention requirements first.
8. Delete the Auth user through the server-side Admin API. Never expose the service-role key.
9. Make the cross-service sequence retry-safe. If D1 cleanup succeeds but Auth deletion fails, allow a safe retry; do not report success until both systems confirm completion.
10. After confirmed deletion, clear that account's local chat, project, and memory caches plus its local session. Do not clear another account's data during account switching.
11. Test with authorized disposable username and Google accounts, including failure/rollback, RLS isolation, D1 cleanup, and final-admin protection.

## Launch status

Account recovery and account deletion remain production launch blockers. Recovery PR #143 is a draft and is not a live feature. The source includes a dedicated Cloudflare proxy, shared HMAC verification, bearer-token binding, one-time nonce replay protection, and CI coverage for database concurrency, Worker/verifier integration, and browser recovery UI behavior. The Worker route, edge rate limit, secrets, migrations, and Edge Function deployment remain unconfigured. Latest PR workflow results must be checked against the current head before release; CI does not replace hosted Supabase acceptance testing. Deletion has not been implemented. The Cloudflare D1 audit is documented in the merged account-lifecycle audit. No production users, accounts, Auth settings, or recovery data have been changed.

The deployed Router source previously audited contains no D1 deletion statements for `account_daily_messages` or `feedback_submissions`, and no `scheduled()` cleanup handler was found. Therefore neither per-user deletion nor age-based cleanup of guest usage rows, feedback, analytics errors, or daily aggregates is currently automated. Re-run the live inventories and define retention periods before treating account deletion or data minimization as complete.
