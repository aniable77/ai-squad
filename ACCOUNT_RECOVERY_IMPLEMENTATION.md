# Username account recovery — implementation notes

Status: isolated implementation draft on `feature/account-recovery-clean-port-dec16`, ported from draft PR #116 onto current `main`. The current branch's frontend validation workflow passed in run 49948398845; this is static CI validation only, not browser-level or disposable-account end-to-end testing. The sign-in recovery screen and account-settings enrollment UI are now ported onto this branch; browser-level testing remains outstanding. The migration and Edge Functions are not deployed and the feature is not live.

## What is included

- A private `account_recovery_codes` table. It stores only HMAC-SHA256 hashes, never raw recovery codes.
- A private attempt ledger with separate per-IP and per-account hourly limits keyed by the immutable internal Auth alias.
- Service-role-only SQL functions for atomic code replacement, safe username-alias lookup, and rate-limit reservation.
- `account-recovery-enroll`: requires a valid bearer session, a username/password account, and a fresh current-password check. It returns eight 128-bit one-time codes exactly once. Replacing existing codes requires an explicit confirmation flag. The SQL replacement routine takes a per-user advisory lock, so two simultaneous enrollments cannot silently invalidate one another; replacement of an existing set is rejected unless explicitly confirmed.
- `account-recovery-reset`: accepts username, one recovery code, and a new password. It uses generic responses for unknown usernames/invalid codes, consumes a matching code with an atomic conditional update, then updates only the matching Auth user.
- Request body limits, exact-origin checks, JSON content-type checks, no-store response headers, and fail-closed secret/config checks.
- A static CI validator for the important security invariants.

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
- Session behavior requires disposable-account verification. Supabase's Sessions guide says a password change terminates a session, but the Admin `updateUserById` reference does not specify every existing-session effect. Verify refresh-token reuse and the residual lifetime of already-issued access JWTs after recovery; do not claim immediate global logout without evidence. If necessary, check JWT `session_id` against `auth.sessions` on sensitive routes.
- The reset endpoint consumes a code before calling the Auth Admin password-update API. If the password update fails, the code remains consumed. This is fail-closed; support-assisted re-enrollment must be planned and the failure path tested.
- Signup does not automatically issue recovery codes. Existing username/password users must opt in through authenticated settings after the feature is released.
- Recovery codes do not expire automatically; each code is single-use and regeneration invalidates the old set.
- Google OAuth accounts are intentionally excluded from this username-password recovery flow.
- The Auth leaked-password protection project setting remains a separate dashboard/Management API task and has not been changed.
- Do not deploy this draft until the secret is configured and all acceptance tests pass on disposable accounts. The latest static CI pass does not satisfy these runtime gates. The separate `ACCOUNT_RECOVERY_SECURITY_REVIEW.md` records an additional release blocker: verify that the IP rate-limit header cannot be forged by direct callers of the Supabase Function URL.
