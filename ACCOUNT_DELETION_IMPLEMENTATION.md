# Account deletion implementation — draft

**INTERNAL ENGINEERING DRAFT — NOT DEPLOYED OR APPROVED FOR PRODUCTION**

This branch adds a fail-closed self-service account-deletion path. It is not live. The production router has not been updated, no secret has been configured, no migration has been applied, and no user data has been changed.

## Request flow

1. The signed-in user must type the exact phrase `DELETE MY ACCOUNT`.
2. The Worker accepts the request only from the Combinze Pages origin and verifies the bearer token with Supabase Auth.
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
- If D1 cleanup fails, Auth deletion is not attempted.
- If Auth deletion fails after D1 cleanup, the route returns a retryable error; the D1 statements are idempotent, so the user can retry while the account still exists.
- If the Auth Admin request reports 404 after the user was verified and D1 cleanup succeeded, the route treats the already-absent account as idempotent success. If the request times out after the provider commits deletion, completion may still be uncertain; the UI tells the user to check whether sign-in still works before retrying. Operational reconciliation and support procedures remain required before production.
- No application-level transactional guarantee exists across D1 and Supabase.

## Configuration required before any non-production deployment

- Configure `SUPABASE_SERVICE_ROLE_KEY` as a Cloudflare Worker secret using the approved secret manager. Never put it in Git, browser code, or chat.
- Verify the live `admin_members` self-select policy and the Supabase Auth Admin delete endpoint in a disposable non-production project.
- Confirm that the deployed D1 binding includes the two inventoried tables.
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

## Explicit remaining gaps against the deletion runbook

This implementation draft does **not** yet persist a durable deletion-operation ID/state or use a per-user lock to serialize concurrent requests. The rate limiter reduces repeated attempts but is not a concurrency lock. The sequential D1 deletes are repeatable, but concurrent requests, an Auth timeout after provider-side completion, and cross-service reconciliation have not been proven safe by the current mocked tests.

The current browser smoke coverage verifies that guest mode does not expose the delete-account action. It does not exercise the complete signed-in deletion UI against a disposable Supabase account. The 21 Worker tests are isolated mocks, not a live Auth/D1 acceptance suite.

Before any release, either implement and test durable operation tracking plus per-user serialization, or have the responsible operator approve a reviewed alternative with equivalent duplicate-request and timeout-reconciliation guarantees. Also verify the five-minute `auth_time` rule with both supported sign-in methods and measure the residual lifetime of already-issued access tokens. Until those tests and approvals exist, keep the endpoint disabled and the PR in draft.
