# Account recovery and deletion — safe implementation plan

Status: recovery implementation draft exists in PR #106; it is not deployed. Account deletion remains design-only. No production account, recovery schema, or Edge Function was changed.
Updated: 2026-12-16

## Existing behavior and constraints

- Username/password signup creates a Supabase Auth user with an internal `.invalid` email alias derived from the username.
- Username login derives that same alias locally. Replacing the Auth email with a real recovery email would therefore break the current username-to-alias login path unless the login design is migrated deliberately.
- Username-only accounts do not currently have a verified recovery factor or password-reset flow.
- Google OAuth accounts have a provider-backed sign-in path, but account recovery still needs to be tested against the configured provider and redirect settings.
- The production frontend supports account switching and data export, but not whole-account deletion. The recovery UI exists only on the unreleased PR #106 branch.
- The existing username signup Edge Function uses a service-role client and a database-backed rate-limit reservation. New privileged account lifecycle operations must stay server-side and preserve that boundary.

## Recovery implementation status (2026-12-16)

A separate draft pull request (#106) now contains an implementation of the one-time-code direction:

- Eight independently generated 128-bit codes, with only keyed HMAC hashes stored in Postgres.
- Service-role-only SQL functions for username alias lookup, atomic code replacement, and per-IP/per-account rate-limit reservations.
- Authenticated enrollment for existing username accounts with current-password verification.
- A password-reset Edge Function using generic responses and atomic single-use code consumption.
- A sign-in recovery screen and account-settings enrollment UI on the feature branch.
- CI security-invariant checks; the latest recovery branch check passed.

This is **not live**: the migration and Edge Functions are not deployed, the recovery pepper is not configured, and no production user has been enrolled or changed. The signup flow does not yet issue codes automatically; users must opt in through authenticated settings after release. Session revocation after password reset remains unresolved and must be implemented and tested before production release.

## Recovery design

### Preferred direction: one-time recovery codes

Recovery codes avoid changing the internal Auth email alias and do not require inventing an email provider or asking users to expose an email address.

1. Generate a small set of high-entropy, independently random codes on the server when a new username account is created. Do not derive codes from usernames, passwords, timestamps, or client-side randomness.
2. Return the codes only in the successful signup response and show them once in the UI with a clear save/print/download step. Never log them, send them to analytics, put them in URLs, or store them in browser local storage.
3. Store only keyed hashes of codes server-side. Keep the pepper in an Edge Function secret; never put it in SQL, the repository, or frontend code.
4. Add a service-role-only, atomic database operation that consumes exactly one unused code. It must serialize competing attempts and never disclose whether a username exists.
5. A recovery Edge Function accepts username, code, and a new password; validates request size/content type, rate-limits by both source and account key, consumes one code atomically, then updates only the mapped Auth user with the service-role client.
6. Revoke existing sessions after a successful password reset where supported, return a generic success response, and record only minimal security metadata (no code or password).
7. Provide an authenticated enrollment flow for existing username users. Require a fresh password check before issuing codes; display them once. Do not claim an existing account is recoverable until enrollment has completed.
8. Offer a regeneration flow that requires current authentication, invalidates all previous codes atomically, and clearly warns that previously saved codes stop working.

### Recovery acceptance tests

- A newly created account can sign in with its original username and password after codes are issued.
- A valid code resets only its associated account and works once.
- A reused, malformed, expired, or incorrect code fails safely.
- Concurrent submissions cannot consume the same code twice.
- Rate limits apply without revealing whether the username exists.
- Codes and passwords never appear in logs, analytics, URLs, or client persistence.
- Existing accounts remain unchanged until their owner explicitly enrolls.
- A failed Auth password update does not permit code reuse; provide a safe re-enrollment path.

## Account deletion design

1. Add a clearly labeled, deliberately separated account-deletion flow in account settings. Explain the consequences before the final confirmation.
2. Require fresh reauthentication for password accounts. For Google accounts, use a verified provider reauthentication/recent-login path; do not treat a stale session alone as sufficient.
3. Call a dedicated Supabase Edge Function with the caller's bearer token. The function must call `auth.getUser(token)` and derive the target user ID exclusively from that verified result. Never accept a target user ID from the browser.
4. Require an explicit confirmation value and enforce method, origin, JSON content type, and a small streaming body limit. Apply per-user and per-IP rate limits.
5. Inventory all user-owned tables, Storage buckets, scheduled jobs, and third-party records before implementing deletion. Confirm foreign-key cascade behavior and distinguish user-owned content from shared/system data.
6. Delete only the verified caller's user-owned records and files according to the published retention policy, then delete that Auth user through the service-role client. Do not expose the service-role key.
7. Make the operation idempotent where possible. If deletion partially fails, return a safe generic status and retain an auditable server-side recovery path without retaining unnecessary personal data.
8. Revoke sessions and clear local account-scoped caches on the client after confirmed deletion. Do not delete another signed-in account's local data during account switching.

## Required implementation gates

- Inspect the live schema, foreign keys, RLS policies, Storage buckets, and Auth provider settings before writing migrations.
- Build and test against disposable test accounts and a non-production project first.
- Add migrations and Edge Functions on a separate branch; do not deploy them automatically.
- Test Google OAuth, username/password login, account switching, data export, recovery enrollment/reset, deletion, RLS isolation, and failure/rollback behavior.
- Update the privacy and retention disclosures only after the actual behavior is implemented and reviewed.
- Do not enable paid plans, change account-wide Auth settings, or change existing users' recovery data without explicit account-owner authorization.

## Explicitly out of scope

- Changing the internal username email alias format.
- Automatically assigning recovery addresses to existing users.
- Password resets without a verified recovery factor.
- Client-side use of the Supabase service-role key.
- Deleting accounts based on a browser-supplied user ID.
- Publishing legal/privacy text as approved legal advice.

## Current launch status

Account recovery and account deletion remain launch blockers in production. Recovery code implementation is drafted but not deployed or end-to-end tested; account deletion has not been implemented. This plan is a safe implementation sequence, not a claim that either feature is live.


## Live schema audit (read-only, 2026-12-16)

The connected Combinze Supabase project was checked without changing data or settings:

- Project status: `ACTIVE_HEALTHY`; PostgreSQL 17.
- The six current `public` tables are `conversations`, `projects`, `admin_members`, `app_control`, `username_signup_attempts`, and `squad_memories`. All six currently have RLS enabled.
- Four tables have Auth-user foreign keys with `ON DELETE CASCADE`: `conversations.user_id`, `projects.user_id`, `squad_memories.user_id`, and `admin_members.user_id`. Therefore deleting an Auth user would also remove that user's conversations, projects, memories, and admin-membership row.
- `app_control` is a global emergency-control record, not user-owned data; it must not be deleted as part of account deletion.
- `username_signup_attempts` is a rate-limit ledger without a user foreign key; decide a short retention/cleanup policy separately rather than treating it as user content.
- The Storage bucket query returned no buckets at this audit. Re-check before implementation because future features may add buckets.
- Current RLS policies on conversations, projects, and squad memories scope CRUD to `auth.uid() = user_id`. `admin_members` only allows a signed-in user to read their own membership. `app_control` allows public status reads and admin-only updates.
- The active Edge Function list currently contains only `username-signup` (version 2). No recovery or deletion Edge Function exists.

This audit narrows the initial deletion inventory but is not a complete guarantee: re-run the table, foreign-key, RLS, Storage, and Edge Function inventory immediately before implementing deletion.


## Admin RPC security recheck (read-only, 2026-12-16)

A separate live function-definition and privilege check clarified the current Supabase warning:

- `public.combinze_is_admin()` is now `SECURITY INVOKER`, uses an empty search path, and is executable by authenticated users and service_role. Its membership lookup is covered by RLS on `admin_members`.
- `public.combinze_admin_overview()` remains `SECURITY DEFINER`. It sets an empty search path and explicitly checks that `auth.uid()` is present in `public.admin_members` before counting Auth users, conversations, and projects.
- Its current execute ACL lists only `authenticated`, `service_role`, and `postgres`; it is not granted to `anon` or `PUBLIC`.
- The existing migration named `make_combinze_is_admin_security_invoker` changes only `combinze_is_admin()`. It does not change `combinze_admin_overview()`. The remaining linter warning is therefore expected for the overview function and should not be described as a failed application of that migration.
- Do not simply change the overview function to invoker or revoke authenticated execution: the dashboard currently depends on it to read aggregate counts, including Auth user counts that ordinary authenticated users cannot query.

A future hardening option is to move the aggregate overview behind a dedicated authenticated Edge Function: verify the caller with `auth.getUser(token)`, confirm membership server-side, invoke the privileged query only after that check, and keep the service-role credential exclusively in the function environment. Implement only after a non-production test proves that normal admin dashboard behavior and non-admin denial both work. Keep the current membership guard and restricted execute ACL intact until then.

The separate `auth_leaked_password_protection` warning remains an Auth project setting, not a database migration. It was not changed in this audit.
