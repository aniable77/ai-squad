# Username account recovery — implementation notes

Status: implementation draft on a feature branch. The sign-in recovery screen and account-settings enrollment UI are wired in this branch, but the migration and Edge Functions are not deployed and the feature is not live.

## What is included

- A private `account_recovery_codes` table. It stores only HMAC-SHA256 hashes, never raw recovery codes.
- A private attempt ledger with separate per-IP and per-account hourly limits.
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
2. Apply `20261216090000_account_recovery_codes.sql` to a non-production project.
3. Deploy both Edge Functions with JWT verification enabled for `account-recovery-enroll`; deploy `account-recovery-reset` without requiring a caller JWT because it authenticates via one-time codes and performs its own rate limiting. Do not disable JWT verification for enrollment.
4. Test on disposable username accounts: enrollment, one-time display, explicit regeneration, valid reset, invalid code, reused code, wrong password, unknown username, concurrent code reuse, rate limits, and wrong-origin rejection.
5. Keep the UI behind this draft PR until backend tests pass on disposable accounts. The current branch displays codes once and offers a copy action; it does not save codes in localStorage, analytics, URLs, or logs. Test clipboard behavior on mobile browsers before release.
6. Re-run Supabase security issues and verify the table is invisible to anon/authenticated roles.

## Known follow-ups

- The frontend UI is wired on this feature branch but must not be released before the backend is configured, deployed, and tested.
- Session revocation after a password reset still needs a supported, tested implementation.
- Recovery codes do not expire automatically; each code is single-use and regeneration invalidates the old set.
- Google OAuth accounts are intentionally excluded from this username-password recovery flow.
- The Auth leaked-password protection project setting remains a separate dashboard/Management API task and has not been changed.
- Do not deploy this draft until the secret is configured and all acceptance tests pass on disposable accounts.
