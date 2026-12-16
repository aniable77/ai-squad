# Account recovery and deletion — current implementation plan

Updated: 2026-12-16
Status: recovery code flow is drafted in PR #110 but is not deployed. Account deletion is design-only. This document records a read-only production schema audit; no account data was changed.

## Recovery

### Current draft

PR #110 contains:
- Eight independently generated 128-bit recovery codes for username/password accounts.
- HMAC-SHA256 keyed hashes only in the database; raw codes are returned once for display.
- Authenticated enrollment from account settings, requiring a valid session and a fresh current-password check.
- A sign-in recovery screen accepting username, one-time code, and a new password.
- Service-role-only SQL functions for code replacement, internal username-alias lookup, and rate-limit reservation.
- Per-IP and per-account rate limits, exact-origin checks, bounded request bodies, generic responses for unknown usernames/invalid codes, and no-store responses.
- Static CI checks; the PR's validation job passed.

### Not production-ready

- PR #110 is a draft and is not merged or deployed.
- The migration and both Edge Functions are absent from the production project. Only `username-signup` is currently deployed.
- `RECOVERY_CODE_PEPPER` is not configured. It must be generated and stored as an Edge Function secret, never in Git, frontend code, SQL, or chat.
- Enrollment is opt-in for existing username/password accounts; signup does not automatically issue codes.
- Codes do not expire automatically. Each is single-use; generating a replacement set invalidates every prior code.
- The reset endpoint consumes the code before calling the Auth Admin password-update API. If that API fails, the code remains consumed. This is fail-closed but creates a support/re-enrollment requirement; test and document this failure path.
- Global session revocation is unresolved. The documented server-side sign-out API requires a user's JWT, but a recovery-code request has no authenticated user session. Access tokens may remain valid until expiry after refresh-token revocation. Do not claim immediate global logout without a verified solution.
- Google OAuth accounts are not covered.

### Required gates before production

1. Resolve and test the post-reset session-revocation behavior using supported Supabase Auth APIs.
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

No custom non-system schema or Supabase Storage buckets were found in this inventory. Supabase-managed Auth tables have their own relationships; do not directly modify them. Re-run this inventory immediately before implementation.

**Last-admin safeguard:** deleting the final row in `admin_members` would leave the project with no administrator. A deletion flow must block deletion of the final admin until another authorized admin is added or ownership is transferred.

### Safe implementation sequence

1. Add a clearly labeled account-deletion flow in account settings, separate from sign-out. Explain permanent consequences and what data is removed.
2. Require fresh reauthentication. Username/password accounts must verify the current password. Google OAuth accounts need a tested provider reauthentication/recent-login flow; do not treat an old session as sufficient.
3. Call a dedicated Edge Function with the caller's bearer token. Verify it using `auth.getUser(token)`; derive the target user ID only from the verified result. Never accept a target user ID from the browser.
4. Require an explicit confirmation value. Enforce POST, exact origin, JSON content type, bounded streaming body reads, and per-user/per-IP rate limits.
5. Guard the last-admin case server-side and re-check the count transactionally before deletion.
6. Delete only the verified user's application-owned records and files. Preserve global records and shared/system data. Confirm cascade behavior and retention requirements first.
7. Delete the Auth user through the server-side Admin API. Never expose the service-role key.
8. Make retries safe where possible. If a partial failure occurs, return a safe status and retain only the minimum operational metadata needed to resolve it.
9. After confirmed deletion, clear that account's local caches and session. Do not clear another account's data during account switching.
10. Test with disposable username and Google accounts, including failure/rollback, RLS isolation, and final-admin protection.

## Launch status

Account recovery and account deletion remain production launch blockers. Recovery is a tested-at-CI draft, not a live feature. Deletion has not been implemented. No production users, accounts, Auth settings, or recovery data have been changed.