# Account recovery and deletion — current implementation plan

Updated: 2026-12-18
Status: recovery code flow is drafted in PR #143 but is not deployed. Account deletion is design-only. This document records a read-only production schema audit; no account data was changed.

## Recovery

### Current draft

PR #143 contains:
- Eight independently generated 128-bit recovery codes for username/password accounts.
- HMAC-SHA256 keyed hashes only in the database; raw codes are returned once for display.
- Authenticated enrollment from account settings, requiring a valid session and a fresh current-password check.
- A sign-in recovery screen accepting username, one-time code, and a new password.
- Service-role-only SQL functions for code replacement, internal username-alias lookup, and rate-limit reservation.
- Per-IP and per-account rate limits, exact-origin checks, bounded request bodies, generic responses for unknown usernames/invalid codes, and no-store responses.
- Static CI checks and isolated PostgreSQL tests, including executed concurrent rate-limit reservation and one-time-code consumption race tests.

### Not production-ready

- PR #143 is a draft and is not merged or deployed.
- The migration and both Edge Functions are absent from the production project. Only `username-signup` is currently deployed. A temporary Supabase hosted branch could not be created because database branching requires Pro or above; no branch was created and no branch charge started. Continue with isolated CI tests until an eligible non-production environment is available.
- `RECOVERY_CODE_PEPPER` is not configured. It must be generated and stored as an Edge Function secret, never in Git, frontend code, SQL, or chat.
- Enrollment is opt-in for existing username/password accounts; signup does not automatically issue codes.
- Codes do not expire automatically. Each is single-use; generating a replacement set invalidates every prior code.
- The reset endpoint consumes the code before calling the Auth Admin password-update API. If that API fails, the code remains consumed. This is fail-closed but creates a support/re-enrollment requirement; test and document this failure path.
- Session behavior requires disposable-account verification. Supabase's Sessions guide says a password change terminates a session, but the Admin `updateUserById` reference does not specify every existing-session effect. Verify refresh-token reuse and the residual lifetime of already-issued access JWTs after recovery; do not claim immediate global logout without evidence. If necessary, check JWT `session_id` against `auth.sessions` on sensitive routes.
- Google OAuth accounts are not covered.

### Required gates before production

1. Verify post-reset session behavior using disposable accounts, including refresh-token reuse and the residual lifetime of already-issued access JWTs. If immediate invalidation is required, design and test `session_id` checks on sensitive routes.
2. Review the consumed-code/password-update failure path and define a safe recovery support process.
3. Configure a strong random pepper through Supabase Edge Function secrets, with a secure backup/rotation plan.
4. Apply the migration only to a non-production project first.
5. Deploy functions only to a test project. Keep JWT verification enabled for enrollment; reset must perform its own validation and rate limiting.
6. Test enrollment, one-time display, regeneration confirmation, valid/invalid/reused codes, concurrent reuse, wrong password, unknown username, rate limits, wrong origin, oversized bodies, and Auth update failure.
7. Test on disposable accounts. Do not enroll or change production users as part of validation.
8. Re-run Supabase security checks and verify both recovery tables and all privileged functions are inaccessible to anon/authenticated roles.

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
11. Test with disposable username and Google accounts, including failure/rollback, RLS isolation, D1 cleanup, and final-admin protection.

## Launch status

Account recovery and account deletion remain production launch blockers. Recovery PR #143 is a draft, not a live feature. On PR head `dcae9089e6337a33857e7ad05c9010b994ce9a0f`, frontend validation, isolated PostgreSQL migration/security assertions, the explicit concurrent rate-limit and one-time-code race test step, and Chromium browser smoke tests all passed; these checks do not replace hosted Supabase acceptance testing. Deletion has not been implemented. The Cloudflare D1 audit is documented in the merged account-lifecycle audit. No production users, accounts, Auth settings, or recovery data have been changed.

The deployed Router source currently contains no D1 deletion statements for `account_daily_messages` or `feedback_submissions`, and no `scheduled()` cleanup handler was found. Therefore neither per-user deletion nor age-based cleanup of guest usage rows, feedback, analytics errors, or daily aggregates is currently automated. Define retention periods and implement verified cleanup before treating account deletion or data minimization as complete.
