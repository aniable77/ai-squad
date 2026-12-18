# Username account recovery — implementation notes

Status: implementation draft in PR #143 (`port/account-recovery-onto-current-main`) against current `main`. On PR head `dcae9089e6337a33857e7ad05c9010b994ce9a0f`, frontend validation, isolated PostgreSQL migration/security assertions, concurrent rate-limit reservation and one-time-code consumption race tests, and Chromium browser smoke tests all passed. These checks do not constitute disposable-Supabase-account end-to-end testing or verification of the managed IP-header trust boundary. The migration and Edge Functions are not deployed and the feature is not live.

## What is included

- A private `account_recovery_codes` table. It stores only HMAC-SHA256 hashes, never raw recovery codes.
- A private attempt ledger with separate per-IP and per-account hourly limits keyed by the immutable internal Auth alias.
- Service-role-only SQL functions for atomic code replacement, safe username-alias lookup, and rate-limit reservation.
- `account-recovery-enroll`: requires a valid bearer session, a username/password account, and a fresh current-password check. It returns eight 128-bit one-time codes exactly once. Replacing existing codes requires an explicit confirmation flag. The SQL replacement routine takes a per-user advisory lock, so two simultaneous enrollments cannot silently invalidate one another; replacement of an existing set is rejected unless explicitly confirmed.
- `account-recovery-reset`: accepts username, one recovery code, and a new password. It uses generic responses for unknown usernames/invalid codes, consumes a matching code with an atomic conditional update, then updates only the matching Auth user.
- Request body limits, exact-origin checks, JSON content-type checks, no-store response headers, and fail-closed secret/config checks.
- A static CI validator for the important security invariants.
- Isolated PostgreSQL CI that executes both concurrency race tests as an explicit workflow step.

## Required secret

Before either Edge Function can run, configure `RECOVERY_CODE_PEPPER` as an Edge Function secret. Use a cryptographically random value with at least 32 bytes of entropy. Keep it out of Git, browser code, SQL, logs, and chat. If the pepper is lost, previously issued recovery codes cannot be verified; plan secure backup/rotation before production enrollment.

The functions also use Supabase's standard `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` environment values. The service-role key must remain server-side.

## Deployment order (not performed)

1. Configure the pepper using the Supabase Edge Function secrets interface.
2. Apply `20261216213000_account_recovery_codes.sql` to a non-production project.
3. Deploy both Edge Functions with JWT verification enabled for `account-recovery-enroll`; deploy `account-recovery-reset` without requiring a caller JWT because it authenticates via one-time codes and performs its own rate limiting. Do not disable JWT verification for enrollment.
4. Test on disposable username accounts: enrollment, one-time display, explicit regeneration, valid reset, invalid code, reused code, wrong password, unknown username, concurrent code reuse, rate limits, and wrong-origin rejection.
5. The sign-in and account-settings UI are already wired in this draft PR, but must remain unreleased until the backend is configured and all disposable-account tests pass. The UI must never save codes in browser storage, analytics, URLs, or logs; show them once with a clear copy action and a save acknowledgement.
6. Re-run Supabase security issues and verify the table is invisible to anon/authenticated roles.

## Known follow-ups

- The frontend recovery UI is integrated but remains unreleased until the backend is configured, deployed, and tested.
- Session behavior remains a release gate. Verify refresh-token reuse and the residual lifetime of already-issued access JWTs after recovery using disposable accounts; do not claim immediate global logout without evidence. If necessary, design and test JWT `session_id` checks against `auth.sessions` on sensitive routes.
- The reset endpoint consumes a code before calling the Auth Admin password-update API. If the password update fails, the code remains consumed. This is fail-closed, but **no support-assisted re-enrollment procedure is implemented or verified**. Do not promise a support recovery path until an authorized support identity-verification process, operator permissions, audit trail, and safe re-enrollment steps are documented and tested. Never restore a consumed code or bypass the recovery checks manually.
- Signup does not automatically issue recovery codes. Existing username/password users must opt in through authenticated settings after the feature is released.
- Recovery codes do not expire automatically; each code is single-use and regeneration invalidates the old set.
- Google OAuth accounts are intentionally excluded from this username-password recovery flow.
- The Auth leaked-password protection project setting remains a separate dashboard/Management API task and has not been changed.
- Current PR #143 CI: frontend validation passed; isolated PostgreSQL migration/security assertions passed; the workflow's concurrent rate-limit and one-time-code race test step passed; Chromium browser smoke tests passed. These are useful CI checks, not production acceptance. Do not deploy this draft until the secret is configured and all acceptance tests pass on disposable accounts. The separate `ACCOUNT_RECOVERY_SECURITY_REVIEW.md` records an additional release blocker: verify that the IP rate-limit header cannot be forged by direct callers of the Supabase Function URL.
