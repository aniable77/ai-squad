# Account deletion implementation — draft

**INTERNAL ENGINEERING DRAFT — NOT DEPLOYED OR APPROVED FOR PRODUCTION**

This branch adds a guarded self-service account-deletion path. A dedicated staging-only Worker is now deployed; the production router, production database, and production secrets remain untouched. No account deletion request has been executed and no user account data has been deleted.

## Request flow

1. The signed-in user must type the exact phrase `DELETE MY ACCOUNT`.
2. The Worker accepts the request only from the Combinze Pages origin. It requires explicit `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` Worker bindings for a dedicated non-production Supabase project; it refuses the live Combinze project URL rather than falling back to a hardcoded production endpoint. The bearer token is verified against that configured project.
3. The Worker checks the signed token's `auth_time` claim and requires authentication within the previous five minutes. An older session must sign out and sign in again.
4. A per-user rate-limit check runs before account data cleanup.
5. The Worker checks the authenticated user's own `admin_members` row. Administrator accounts are blocked until administrator access is transferred or removed separately; this prevents accidental deletion of the final administrator.
6. D1 cleanup runs as one batch and deletes only `account_daily_messages` rows with `account_key = user:<verified user id>` and `feedback_submissions` rows for the verified user.
7. Only after D1 cleanup succeeds does the Worker call the Supabase Auth Admin API using the server-side `SUPABASE_SERVICE_ROLE_KEY` secret to delete the verified Auth user. Existing Supabase foreign-key cascades then remove that user's conversations, projects, squad memories, and admin membership (the admin case is blocked before this step).

The client cannot select a target user ID. Any extra `userId` body field is ignored. Guest-IP rows, global aggregate usage, global budget settings, unlinked operational errors, platform backups, and provider logs are not described as per-user erased.

## Live schema/policy inspection (read-only, 2026-12-20)

A live Supabase catalog inspection confirmed that `conversations.user_id`, `projects.user_id`, `squad_memories.user_id`, and `admin_members.user_id` each reference `auth.users.id` with `ON DELETE CASCADE`. The Auth user deletion is therefore expected to cascade through those four application tables in the current schema. The catalog also showed that `admin_members` has an authenticated SELECT policy restricted to `auth.uid() = user_id`, so the Worker’s membership lookup can inspect only the verified caller's own row. Conversations, Projects, and Squad Memories have authenticated per-user ownership policies for their normal client operations.

This is a read-only schema/policy inspection, not an end-to-end deletion test. It does not prove backup/provider log erasure, D1 cleanup in production, immediate token revocation, or that a live Auth Admin DELETE succeeds. Recheck after any schema change and before enabling the endpoint.

## Browser-local cleanup

After the server confirms Auth deletion, the browser clears the account-scoped chat, project, saved-memory, memory-migration, and saved-prompt keys. It removes the deleted user's matching email/username from the remembered sign-in list and invalidates the active account scope before clearing storage, so background sync tasks that check the account scope can stop writing under the deleted account. The browser then signs out locally. This is client-side cleanup; it does not erase other browser profiles or devices.

## Failure handling

- Origin, bearer, fresh-auth, administrator, rate-limit, body-size, and confirmation checks occur before destructive operations.
- If D1 cleanup fails, Auth deletion is not attempted. The handler releases its own pre-Auth operation lock only when the D1 batch has thrown and the release is confirmed; if release fails or reports zero changed rows, the response includes the operation reference and explicitly tells the user to contact support before retrying. This also covers a lost batch response after D1 committed: the lock has already advanced to `auth_delete_pending`, so the conditional release changes zero rows and the operation reference is returned. The Auth DELETE is not attempted after an unconfirmed batch outcome.
- After the Auth DELETE is attempted, only the documented HTTP 200 success response or an idempotent 404 is accepted as completion. A 202 Accepted or any other response is treated as an uncertain or unsuccessful cross-service outcome, even though some such statuses are in the 2xx range. The handler records `needs_reconciliation` where possible, keeps the durable per-account lock, returns a support reference, and does **not** invite an automatic user retry. An authorized operator must reconcile the Supabase Auth account and D1 state before a manual retry or lock release.
- If the Auth Admin request reports 404 after the caller was verified and D1 cleanup committed, the route treats the already-absent Auth user as idempotent success and attempts to mark the operation `complete`. If Auth deletion returns success but the final D1 completion marker fails, the API still reports the confirmed account deletion with `reconciliationRequired` and a support reference; the browser clears local account data only after verifying both `success` and `deleted`, then displays the reconciliation warning.
- No application-level transactional guarantee exists across D1 and Supabase.

## Configuration required before any non-production deployment

- Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as non-secret Worker variables for the dedicated disposable Supabase project. The deletion handler rejects the live Combinze project URL and does not contain a production URL/key fallback.
- Configure `SUPABASE_SERVICE_ROLE_KEY` as a Cloudflare Worker secret for that same disposable project using the approved secret manager. Never put it in Git, browser code, or chat.
- Verify the live `admin_members` self-select policy and the Supabase Auth Admin delete endpoint in a disposable non-production project.
- Confirm that the deployed D1 binding includes the two inventoried cleanup tables and the operation-ledger table.
- Apply `migrations/0005_account_deletion_operations.sql` only to an approved non-production D1 database first; this migration has not been applied to production.
- Review the five-minute `auth_time` policy against the deployed Supabase Auth configuration and both Google OAuth and username/password sign-in.

## Not included / release blockers

- No production Worker deployment or secret configuration.
- No production Supabase Auth deletion, database changes, or user account test.
- No automatic deletion of guest rows or unlinked operational logs; retention periods require operator approval.
- No deletion of accounts with admin membership; an approved admin-transfer/removal workflow is still required.
- No guarantee of immediate revocation of already-issued access JWTs or erasure from provider backups/logs.
- Responsible adult/operator approval and a disposable-account end-to-end test in an eligible non-production environment are required before release.

## Deployed D1 schema inspection (read-only, 2026-12-20)

A read-only inspection of the deployed `combinze-usage-ledger` database confirmed that it contains both `account_daily_messages` and `feedback_submissions`. Its catalog definitions match the Worker cleanup statements: `account_daily_messages` is keyed by `(account_key, usage_day, request_id)`, and `feedback_submissions` has the expected `user_id`, `category`, `rating`, `message`, and `created_at` fields. The inspection queried SQLite catalog metadata only; it did not read or modify user rows and does not prove that a deployed Worker can execute the cleanup batch successfully.

The deployed `combinze-agent-router` currently has no Cloudflare Worker secret bindings listed, so `SUPABASE_SERVICE_ROLE_KEY` is not configured there. This PR's account-deletion handler is not deployed. Keep the route fail-closed; only configure the privileged secret as part of an approved deployment after disposable-account acceptance and rollback readiness are verified.

The new `migrations/0005_account_deletion_operations.sql` is a draft D1 migration and has **not** been applied to the deployed database. Until an operator approves and applies it in an eligible test environment, the updated handler fails closed when it cannot create an operation record. No production migration or setting was changed.

## Durable operation state and current acceptance gaps

The handler now reserves one durable D1 operation row per purpose-prefixed SHA-256 digest of the verified Supabase user ID. The database primary key serializes competing requests: only the request whose `INSERT ... ON CONFLICT DO NOTHING RETURNING` creates the row may proceed. The browser-supplied user ID is never used as authority, and the operation table stores no email, bearer token, password, or confirmation text.

The D1 cleanup deletes and transition from `started` to `auth_delete_pending` run in one D1 `batch()` transaction. If that transaction throws before Auth deletion, the handler attempts to remove only its own still-`started` lock so a safe retry remains possible. If it cannot confirm that exactly one owned lock row was removed, the response includes that operation support reference so the user can contact an operator rather than being left with an untraceable blocked retry. After the Supabase Auth DELETE is attempted, an unsuccessful or uncertain result moves the operation to `needs_reconciliation` and leaves the lock in place. A documented HTTP 200 success response or idempotent 404 moves it to `complete`. A 202 Accepted and other unexpected statuses remain locked for operator reconciliation. A later duplicate request is rejected while any operation record exists and returns the existing operation ID as a support reference. If Auth deletion succeeds but the final D1 completion write fails, the API still reports the confirmed deletion while setting `reconciliationRequired` and returning the same support reference; the browser verifies both `success` and `deleted` before clearing local data, then displays the reconciliation warning.

There is deliberately no automatic expiry for `auth_delete_pending` or `needs_reconciliation`: expiring a lock based only on age could allow a second destructive request while the first request is still completing. An authorized operator must reconcile the Supabase Auth account state and D1 operation row before any manual release or retention cleanup. Completed and unresolved rows contain a deterministic pseudonymous key and require an approved retention period; none has been invented. When an Auth outcome is uncertain, the API response also returns the random operation ID as a support reference; the browser displays that reference so an operator can locate the D1 row without the user sharing an account ID or token.

The new `migrations/0005_account_deletion_operations.sql` is not deployed. The updated route fails closed if that table is absent. The 33 Worker tests and static validator checks (45 safeguards plus 21 regression-test presence guards) are isolated mocks/source checks; they do not replace a live D1 transaction/uniqueness test or disposable Supabase Auth acceptance.

The Chromium browser smoke suite verifies that guest mode does not expose the delete-account action and now also exercises the signed-in deletion UI with a synthetic Supabase session. The signed-in test intercepts all Supabase and Worker requests; it checks the exact confirmation and bearer header, displays a mocked reconciliation support reference, and verifies account-scoped local cleanup while preserving another valid remembered username. This is isolated UI coverage only: it does not exercise a disposable hosted Supabase account, the real Auth Admin DELETE, D1 transaction/uniqueness behavior, or actual server-side deletion. Before any release, verify D1 concurrent insert behavior and rollback in an approved non-production database; test Auth deletion timeouts and manual reconciliation; verify the five-minute `auth_time` rule with Google OAuth and username/password sessions; measure residual access-token lifetime; and approve operation-row retention. Keep the endpoint disabled and PR in draft until those gates are closed.


## Disposable non-production acceptance checklist

**Owner/operator gate:** A responsible adult/operator must approve and operate this checklist. Use a separately provisioned Supabase project, Worker, and D1 database that have been verified not to share production data or privileged credentials. Do not use an existing personal account, a production account, or real customer data. Keep the service-role secret in the approved secret manager; never copy it into source control, logs, screenshots, or chat.

1. **Prepare isolated fixtures.** Confirm the disposable D1 database has the existing cleanup tables and the operation-ledger migration. Create two synthetic, non-admin Auth users. Seed clearly distinguishable account-linked usage and feedback rows for both users, and synthetic linked Supabase rows for the target user. Record baseline row counts without exporting personal data.
2. **Verify rejection paths.** With the target user's disposable session, test a missing or wrong Origin, invalid bearer token, stale or future auth_time, wrong confirmation phrase, rate-limit rejection, and an administrator fixture. Each must stop before any destructive cleanup or Auth DELETE. The actual production admin account must never be used as a test fixture.
3. **Verify the successful path.** Reauthenticate the disposable target, submit the exact confirmation, and confirm the Supabase Auth Admin DELETE returns the documented HTTP 200 response. Verify the target user's D1 usage and feedback rows are gone, the other synthetic user's rows remain unchanged, the operation reaches complete, and the browser clears only the target account's local data and local Supabase session.
4. **Verify uniqueness and concurrency.** Submit two requests concurrently for the same disposable user. Confirm that exactly one request acquires the lock, exactly one cleanup batch and one Auth DELETE occur, and the other request receives a conflict with the same support reference. Confirm no second deletion can proceed while an unresolved operation remains.
5. **Verify D1 transaction rollback.** In the isolated D1 database only, use a controlled test-only failure to make a statement within the cleanup batch fail. Confirm earlier statements in that batch roll back together, the Auth DELETE is not called, and the pre-Auth operation lock is released only when the batch failure is known to have rolled back. Do not simulate this on production.
6. **Verify uncertain cross-service outcomes.** In the test harness or isolated environment, simulate HTTP 202, HTTP 503, and a network timeout from Auth. Confirm none is reported as successful deletion, the operation is held in needs_reconciliation, the response includes its support reference, and the UI does not invite an automatic retry. Separately simulate a confirmed Auth 200 followed by a failed final D1 completion write; confirm the API reports confirmed deletion with reconciliationRequired and the same support reference.
7. **Verify recovery and cleanup.** An authorized operator reconciles each unresolved state against the Auth user and D1 ledger before any manual state change. Confirm the target account cannot sign in again, note the residual lifetime of any previously issued access JWT, and record the approved retention decision for the pseudonymous operation row. Remove the disposable fixtures/resources using the environment's approved cleanup procedure and retain only the minimum non-secret test evidence.

**Stop conditions:** Stop before deployment or any data mutation if the environment is not demonstrably isolated, the migration state is unclear, the service-role secret is not available through the approved secret manager, or an adult/operator has not approved the test. Passing mocked tests or Chromium UI interception is not a substitute for this checklist.


## Supabase account-data inventory recheck (read-only, 2026-12-20)

A fresh read-only catalog inspection of the connected Combinze Supabase project confirmed the current application-owned public tables are `conversations`, `projects`, `admin_members`, `app_control`, `username_signup_attempts`, and `squad_memories`. The user foreign keys on `conversations`, `projects`, `admin_members`, and `squad_memories` all use `ON DELETE CASCADE`; Auth deletion therefore removes those records for the verified user. `app_control` is global emergency configuration and must never be deleted per user. `username_signup_attempts` is an IP-hash signup-rate-limit ledger, not a per-user table, and requires its own retention policy.

The deployed project currently has no rows in `storage.buckets`, so there are no configured Supabase Storage buckets in this recheck. It also currently has no rows in `auth.scim_users` or `auth.sso_providers`. However, the Supabase-managed `auth.scim_users.user_id` foreign key is `ON DELETE SET NULL`, not CASCADE. If SCIM/SSO provisioning is introduced later, deleting an Auth user may leave a provider-managed SCIM row (including its resource/profile fields) with its `user_id` cleared. Do not directly mutate Supabase-managed Auth tables. Recheck the provider's documented lifecycle behavior and disclose any retained SCIM/SSO metadata before claiming complete erasure for an account that used those features.

This inspection read catalog metadata and aggregate existence/count information only; it did not read or modify user rows, delete data, apply migrations, change Auth settings, or deploy code. Guest-IP usage rows, global D1 aggregates/configuration, signup-attempt hashes, analytics/operational errors, provider logs, and backups remain outside the per-user cleanup implemented here and require separate retention rules.

## Non-production environment availability check (read-only, 2026-12-20)

A fresh inventory of the resources visible through the connected provider accounts found only the Combinze Supabase project with its `main` branch, and only one Cloudflare D1 database, `combinze-usage-ledger`, marked production. No separate disposable Supabase project/branch and D1 database pair is currently visible in these connected resources.

No Auth Admin deletion request, D1 write, migration, test-account creation, secret change, Worker deployment, or production mutation was performed during this check. The real acceptance checklist above is therefore **not executable safely with the currently visible resources**. The mock Worker tests and intercepted Chromium tests remain useful regression coverage, but they are not a substitute for hosted acceptance.

Before running the checklist, a responsible adult/operator must provision and approve a dedicated non-production Supabase project, a separate D1 database, and a test Worker configured only with those resources. Confirm that no production data or privileged production credentials are shared, keep the service-role secret in the approved secret manager, and obtain any required cost approval before provisioning. Apply migration `0005_account_deletion_operations.sql` only to that isolated D1 database. Do not use the live Combinze project or production D1 database for synthetic deletion tests.


## Staging D1 binding requirement

The Worker handler currently uses the generic `USAGE_DB` binding for the D1 cleanup and operation ledger. For any future staging acceptance run, the disposable test Worker must bind `USAGE_DB` to the separately provisioned non-production D1 database. Do not copy the production Worker's `USAGE_DB` binding into the test Worker, and do not add staging Supabase credentials to the production Worker. The current connected inventory has no separate D1 database, so this requirement is not satisfied yet.

## Staging-target isolation hardening (draft branch)

The account-deletion handler now requires an explicit `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the Worker environment. It accepts only a hosted Supabase project URL and explicitly refuses the connected production Combinze project ref `xijmhboevhtjqlirdsoc`. It no longer falls back to a production URL or publishable key. The disposable Worker must bind a matching test-project service-role secret and a separately provisioned non-production D1 database.

Regression coverage verifies that missing staging configuration and the production project URL both fail closed before any upstream Auth request or D1 operation, and that a successful mocked request uses only the configured staging host and publishable key. This is code-level isolation hardening, not proof that a staging project/database exists or that live Auth/D1 acceptance has passed. The hosted destructive checklist remains blocked until an authorized adult/operator provisions and verifies isolated resources.


## Latest draft-branch CI verification (2026-12-20)

At commit `5cd52f7c23f0200abac5a173d012b2cd2cf8b6b4`, GitHub Actions completed successfully:
- Frontend validation run `50700601451`: 33 Worker tests, 45 static safeguards, and 21 regression-test presence guards passed.
- Chromium browser-smoke run `50700601335`: passed, including the synthetic signed-in deletion UI and account-scoped local cleanup. Supabase and Worker requests were intercepted; this does not exercise hosted Auth or D1 deletion.

A local SQLite sanity check of migration `0005_account_deletion_operations.sql` also passed for schema creation, one-lock-per-user uniqueness, duplicate-lock rejection, conditional state transition, and status CHECK constraints. This is not a Cloudflare D1 transaction test.

The draft remains blocked from hosted acceptance because the connected accounts still expose no disposable Supabase project and no separate D1 database. Keep PR #185 in draft and do not deploy or apply this migration to production.


## Disposable staging infrastructure provisioned (2026-12-20)

The following isolated resources were provisioned for the account-deletion acceptance work:
- Supabase project `combinze-staging`, ref `dkpxnlfzmpbszodjfljl`, in the existing Free-tier Combinze organization, region `us-east-1`. It is `ACTIVE_HEALTHY`.
- Staging Supabase schema migration `account_deletion_staging_schema` was applied only to this project. It creates the four user-owned tables (`admin_members`, `conversations`, `projects`, `squad_memories`) with RLS policies and Auth-user foreign keys using `ON DELETE CASCADE`. No user fixtures were copied or created.
- Cloudflare D1 database `combinze-account-deletion-staging`, UUID `c1814892-8d9e-494c-8bed-81c4cc19098d`, with US jurisdiction and read replication disabled.
- D1 migrations `0001_account_daily_messages.sql`, `0002_feedback_submissions.sql`, `0003_admin_analytics.sql`, and `0005_account_deletion_operations.sql` were applied to that new D1 database only. The file `0004_atomic_username_signup_rate_limit.sql` contains PostgreSQL/PLpgSQL and is not a D1 migration, so it was not applied to D1.
- Dedicated Cloudflare Worker `combinze-account-deletion-staging` was deployed with the staging D1 binding and staging Supabase URL/publishable key. Its workers.dev subdomain is enabled and preview URLs are disabled. The current Worker source is an intentionally fail-closed placeholder: `GET /health` reports staging configuration, while `POST /account/delete` returns HTTP 503 and does not call Auth or write data.
- A schema-only staging fixture is committed at `staging/account-deletion-schema.sql`; the fail-closed Worker placeholder is at `staging/account-deletion-worker.js`.

Read-only verification after setup confirmed:
- All four Supabase app tables have RLS enabled, the expected owner/admin SELECT policies, and Auth-user foreign keys with `ON DELETE CASCADE`.
- Supabase staging currently has zero app rows and no warnings in the project issue checks.
- The four D1 operational tables exist and each has zero rows.
- The staging Worker is bound to only the new D1 database for `USAGE_DB`, plus the staging Supabase URL and publishable key. It has no `SUPABASE_SERVICE_ROLE_KEY` binding.

**Still blocked:** the staging Worker cannot perform real account deletion until a responsible adult/account owner securely configures the staging project's service-role secret in Cloudflare's secret manager. Do not paste this secret into chat, GitHub, source code, or screenshots. The Cloudflare Worker is currently fail-closed; it has no active deletion capability. Disposable Auth users, successful Auth Admin deletion, real D1 cleanup/rollback/concurrency checks, and OAuth acceptance have not been run. No production Worker binding, secret, migration, table, or data was changed.


## Current isolated staging deployment status (2026-12-20)

- A separate healthy Supabase project, `combinze-staging` (`dkpxnlfzmpbszodjfljl`), is configured at `https://dkpxnlfzmpbszodjfljl.supabase.co`. The staged public schema contains `admin_members`, `conversations`, `projects`, and `squad_memories`; the tables were empty at the last inventory check. No production data was copied.
- A separate Cloudflare D1 database, `combinze-account-deletion-staging` (`c1814892-8d9e-494c-8bed-81c4cc19098d`), contains the account-linked cleanup tables and operation ledger. The staging-only rate-limit table was added by `migrations/0006_account_deletion_rate_limits.sql`; this migration was applied only to that staging D1 database.
- The dedicated Worker `combinze-account-deletion-staging` was deployed from `staging/account-deletion-worker.js`. It exposes only `/health`, `/account/delete`, and CORS preflight handling; it has no chat or admin routes. Its D1 binding targets the staging database. Its Supabase URL is pinned to the exact staging project; the handler refuses any other Supabase project.
- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are configured as Worker variables. `SUPABASE_SERVICE_ROLE_KEY` is configured as a Cloudflare Worker secret; its value is not stored in source control, logs, screenshots, or chat. Updating script content preserved all bindings.
- The staging handler uses a D1-backed per-user rate limiter, with a five-attempt fixed 60-second window anchored to the first attempt keyed by a purpose-prefixed SHA-256 digest. This avoids relying on the production Worker's `CHAT_LIMITER` binding and avoids changing the staging Worker's secret/binding configuration.
- The latest GitHub Actions `validate` and `browser-smoke` jobs passed on commit `93fc6a0831a512d53b433e101c7de04f713221ce`. A dedicated staging Worker test suite and CI step have since been added; their results must be read from the newer workflow run before marking those checks passed.
- Cloudflare settings inspection after deployment confirmed the staging Worker still has the staging Supabase URL, publishable key, protected service-role secret binding, and staging D1 binding. A read-only D1 check returned zero operation rows and zero rate-limit rows. No deletion endpoint was invoked during that inspection.
- The live `/health` URL could not be reached through the available network inspection path in this session. A CI unit harness now tests health configuration and the route's request/cleanup behavior without making real Auth deletion requests.

## Outstanding acceptance boundary

The staging code, D1 schema, secrets, and deployment are configured. This does **not** yet equal a hosted end-to-end deletion acceptance test. No real staging bearer session or disposable test-account credentials are available to this session, so no Supabase Auth Admin DELETE has been sent. Do not use a real personal or production account as a test fixture. The remaining acceptance requires a disposable staging user with a freshly authenticated session, followed by verification of the hosted Supabase Auth deletion, D1 cleanup/isolation, and recovery of synthetic test fixtures. Until that is completed and documented, PR #185 remains a draft and production remains untouched.


## Verified staging implementation update (2026-12-21)

This section supersedes earlier staging-status notes above where they say the service-role secret is absent or the staging Worker is still a fail-closed placeholder.

- The dedicated Supabase project `combinze-staging` (`dkpxnlfzmpbszodjfljl`) is healthy. Its staged application schema contains `admin_members`, `conversations`, `projects`, and `squad_memories`, all with RLS enabled. A read-only Auth inventory returned **zero Auth users**; no test user has been deleted.
- The dedicated D1 database `combinze-account-deletion-staging` (`c1814892-8d9e-494c-8bed-81c4cc19098d`) contains `account_daily_messages`, `feedback_submissions`, `account_deletion_operations`, and `account_deletion_rate_limits`. The latter was added through `migrations/0006_account_deletion_rate_limits.sql`, applied only to this staging D1 database. The inspected operation and rate-limit tables contained zero rows.
- The dedicated staging Worker `combinze-account-deletion-staging` now runs `staging/account-deletion-worker.js`. Its only application routes are `/health` and `/account/delete` (plus CORS preflight); it has no chat or admin routes. The handler is pinned to the exact staging Supabase URL and refuses any other project. Its `USAGE_DB` binding points to the staging D1 database.
- Worker settings inspection confirmed `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` staging variables and a protected `SUPABASE_SERVICE_ROLE_KEY` secret binding. The secret value was never read, returned, or placed in source control. Script-content deployment preserved the binding configuration. Worker Previews remain disabled.
- The staging handler implements a D1-backed five-attempt fixed 60-second per-user limit anchored to the first attempt keyed by a purpose-prefixed SHA-256 digest. If the rate-limit table is unavailable, it fails closed before D1 cleanup or Auth deletion.
- A staging-specific automated test suite covers the isolated route set, exact-origin enforcement, exact staging-project pinning, service-role configuration, fresh authentication, admin-account protection, D1 cleanup ordering, the rate limiter, and a fully mocked successful path. GitHub Actions `validate` passed on branch head `874d9666e848ff469a32b3d25c5610f4c422baf1`; that workflow fetched the deployed `/health` endpoint and verified the staging-only status, Supabase variables, protected secret presence, D1 database, rate limiter, and production-project block. It also sent safe live rejection requests and verified HTTP 403 for a foreign origin, HTTP 400 for an incorrect confirmation, and HTTP 401 when the bearer session was missing. Those cases stop before account cleanup and Auth deletion.
- The browser-smoke workflow is separate and was still running at the last status check. Its browser tests use intercepted/synthetic service responses and are not a hosted Auth deletion test.
- **Hosted disposable-account acceptance is still outstanding.** The staging Auth project currently has zero users, so no real staging bearer session exists in the environment. No Supabase Auth Admin DELETE request has been sent, and no account data has been deleted. The next acceptance requires creation of a disposable, non-admin staging Auth user through the approved staging sign-up process, followed by a fresh session and verification of Auth deletion, D1 cleanup/isolation, concurrency/rollback, and recovery. Never use a personal or production account.
- No production Worker, production Supabase project, production D1 database, production secret, or production user record was changed. PR #185 remains draft and must remain unmerged until hosted acceptance and operator reconciliation/retention decisions are complete.


## Final production-isolation recheck (2026-12-21)

Read-only provider checks confirmed the production `combinze-agent-router` still has only its existing `AI`, `CHAT_LIMITER`, `IMAGE_LIMITER`, and production `USAGE_DB` bindings. It has no `SUPABASE_SERVICE_ROLE_KEY` binding and no staging Supabase URL. The production D1 database does not contain `account_deletion_operations` or `account_deletion_rate_limits`. The production Supabase migration history does not contain the staging schema migration. These checks read configuration/catalog metadata only; they did not change production settings, schema, or data.


## Live staging D1 acceptance checks (2026-12-21)

A synthetic-only acceptance run against the isolated staging D1 database passed and cleaned up every fixture:

- The exact Worker cleanup statements removed the generated target account's `account_daily_messages` and `feedback_submissions` rows while preserving both peer-account rows.
- Two parallel `INSERT ... ON CONFLICT(user_key) DO NOTHING RETURNING` requests for the same synthetic operation key produced exactly one winner. The winning operation transitioned from `started` to `auth_delete_pending`.
- The deployed rate-limit UPSERT counted attempts 1 through 6 in the fixed 60-second window and reset the counter to 1 at the next window boundary.
- A deliberately invalid operation status triggered a CHECK-constraint failure in a D1 batch; the preceding delete in that same batch rolled back, and the fixture row remained until explicit cleanup.
- The cleanup verification found zero remaining synthetic usage, feedback, operation, or rate-limit rows.

These tests used generated D1 fixtures only. They did not call Supabase Auth, create or delete an Auth user, or access production resources. They verify D1 cleanup scoping, uniqueness, rate-limit SQL, and batch rollback, but do not replace the outstanding hosted Supabase Auth deletion acceptance.

## Latest CI verification (2026-12-20 local; GitHub Actions completed 2026-12-21 UTC)

At PR head `ae93b76e7ebff1465b5acd4a6fefdf5671ad06d7`, both required workflow jobs completed successfully:

- Frontend validation run `50714936576`: all 33 core Worker tests and 17 staging Worker tests passed; 45 account-deletion static safeguards and 21 regression-test presence guards passed. The live staging `/health` check confirmed the isolated Supabase project, protected service-role secret binding, D1 database, and rate limiter. Three non-destructive live requests were rejected before cleanup with the expected HTTP 403 (foreign Origin), 400 (incorrect confirmation), and 401 (missing bearer session).
- Chromium browser-smoke run `50714936471`: passed. This suite exercises the mobile UI, guest and mocked returning-user flows, and the signed-in account-deletion UI using a synthetic session. Supabase and Worker requests are intercepted. It verifies the exact confirmation phrase and bearer header are sent to the mocked delete endpoint, a mocked confirmed-deletion/reconciliation response is displayed, and only the synthetic account's browser-local data and session are cleared while another remembered username is retained.

**Scope of the browser check:** it is UI/regression coverage only. It does not create a hosted Auth user, send a real Supabase Auth Admin DELETE, or prove a hosted Auth deletion and D1 cleanup end to end. The staging Auth inventory still reports zero users. No real deletion request was sent, no staging or production user account was deleted, and production configuration/data remain untouched.

PR #185 must remain draft until a disposable non-admin staging Auth user is created and used with a fresh staging session to complete the hosted acceptance checklist above, and the operator decisions for unresolved-operation reconciliation and pseudonymous operation-row retention are documented.


## Hosted staging Auth deletion acceptance completed (2026-12-21)

This section supersedes prior statements above that say hosted disposable-account acceptance has not been completed.

A disposable non-admin account was created in the isolated Supabase project `combinze-staging` (`dkpxnlfzmpbszodjfljl`) and authenticated through the dedicated staging Worker acceptance page. The page keeps the access token in memory only. The first attempt exposed a freshness-check incompatibility: the access token did not include an `auth_time` claim. The Worker was corrected to prefer `auth_time` when present and otherwise use `last_sign_in_at` returned by the server-verified Supabase `/auth/v1/user` response. It does not fall back to JWT `iat`, which could incorrectly treat a refreshed old session as a new sign-in.

The updated branch added tests for fresh and stale server-verified `last_sign_in_at` fallback. GitHub Actions on PR head `a46b4612986e340ca3a67d1b39daecb5183911b7` completed successfully:
- Frontend validation: 33/33 core Worker tests and 21/21 regression guards passed; live staging health and route-guard checks passed.
- Browser smoke: passed, including signed-in deletion UI and reconciliation handling with intercepted synthetic service responses.

The disposable hosted acceptance page then reported **“Staging disposable account deletion was confirmed.”** Independent read-only verification immediately afterward confirmed:
- Staging Supabase `auth.users` count: **0** (the disposable user is absent).
- Staging Supabase `conversations`, `projects`, `squad_memories`, and `admin_members` row counts: **0** each.
- Staging D1 `account_daily_messages` and `feedback_submissions` row counts: **0** each.
- Staging D1 operation ledger: **1** row with status `complete`.
- Staging D1 rate-limit ledger: **1** row remains for the fixed-window rate limit; this is operational rate-limit state, not user conversation/content data.

The successful operation status is written only after the Worker confirms the Auth Admin deletion response and its D1 completion transition. This is the first hosted end-to-end disposable Auth deletion acceptance for this branch. It does not establish erasure from backups, provider logs, or already-issued access tokens, and it does not test every failure/recovery path against hosted Supabase. D1 concurrency and rollback have separate synthetic-only acceptance evidence above.

A read-only production Auth inventory still reports **2** production Auth users. No production account was targeted or deleted; the production Worker, Supabase schema/configuration, D1 database, and secrets were not changed by this acceptance run.

PR #185 remains open and in draft. Do not merge or deploy to production until the responsible adult/operator reviews the evidence, confirms the unresolved-operation reconciliation procedure and operation-row retention period, and approves the production release/rollback plan.
