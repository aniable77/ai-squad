# Account recovery session and deployment review — 2026-12-16

Status: internal engineering note. Read-only review; no production configuration, Auth users, secrets, migrations, or Edge Functions were changed.

## Production state verified

- Supabase project status: `ACTIVE_HEALTHY`, region `us-east-2`, PostgreSQL 17.
- The only deployed application Edge Function is `username-signup`, ACTIVE version 3.
- The production migration list does not contain `20261216213000_account_recovery_codes`.
- Neither `account-recovery-enroll` nor `account-recovery-reset` is deployed.
- `RECOVERY_CODE_PEPPER` is not configured, per the existing deployment audit; no secret was read or changed during this review.
- The Supabase security checks completed. The only warning is disabled leaked-password protection. The informational `rls_enabled_no_policy` finding applies to `public.username_signup_attempts`, whose client access is intentionally revoked and whose service-role Edge Function access is intentional.

## Session revocation finding

Supabase's current sign-out documentation (updated 2026-12-02) states that global sign-out revokes refresh tokens for the user's sessions, but already-issued access JWTs remain valid until their encoded expiry. The JavaScript reference also says server-side revocation requires the user's JWT.

The recovery-code reset request is unauthenticated by design and has no user's current JWT. Therefore the current draft cannot claim immediate global logout after a recovery reset. Before release, the design must explicitly decide whether access-token validity until expiry is acceptable for this app, or whether sensitive operations need a tested server-side session check (for example, validating the token's session identifier against active Auth sessions). Do not add an untested or client-controlled bypass.

References:
- https://supabase.com/docs/guides/auth/signout
- https://supabase.com/docs/reference/javascript/auth-signout

## Draft PR #116 review state

- PR #116 remains open and draft.
- Its branch `feature/account-recovery-rebased-dec-16` is diverged from `main`: 18 commits ahead and 6 behind at review time.
- A successful static validator run is not an end-to-end security test.
- The reset implementation consumes a code before calling the Auth Admin password-update API. If that update fails, the code remains consumed; this failure mode is surfaced in the response and requires a safe support/re-enrollment path.
- No production rollout is authorized by this review. Keep the PR draft until it is safely reconciled with current `main`, reviewed, tested with disposable accounts, and all secret/session/failure-path gates are resolved.

## Next required gates

1. Reconcile the recovery branch with current `main` without overwriting unrelated changes.
2. Decide and test the session-revocation policy, including the residual access-JWT lifetime.
3. Test enrollment, one-time display, replacement confirmation, valid/invalid/reused codes, concurrent use, rate limits, wrong-origin rejection, and password-update failure on disposable accounts.
4. Configure the recovery pepper only through an authorized secure secret-management flow, after an adult account owner approves the release plan.
5. Apply the migration and deploy functions to a non-production project first; verify RLS and security checks there.
6. Do not deploy to production until the full acceptance review is complete.
