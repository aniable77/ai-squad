# Account deletion — implementation runbook draft

**INTERNAL DESIGN ONLY — NOT IMPLEMENTED OR APPROVED FOR PRODUCTION**

Prepared 2026-12-18 from the existing Supabase/D1 inventory and source review. This is a proposed engineering sequence, not a claim that deletion currently works. No user data, production configuration, database schema, or Worker was changed.

## 1. Data inventory to cover

### Supabase
- auth.users: delete only through the supported Supabase Auth Admin API after verifying the caller and authorization.
- conversations, projects, squad_memories: inspected user foreign keys use ON DELETE CASCADE; verify the live schema again immediately before implementation.
- admin_members: user-linked; protect the last remaining administrator.
- username_signup_attempts: IP-based rate-limit ledger without a user foreign key; handle under a short, documented retention schedule, not by guessing which rows belong to a user.
- app_control: global emergency-control record; never delete as part of an individual account.

### Cloudflare D1
- account_daily_messages: delete rows where account_key exactly matches user:<verified Supabase user ID>.
- feedback_submissions: delete rows for the verified user_id.
- usage_daily and budget_settings: global aggregate/configuration data; do not delete per user.
- analytics_errors: no user identity was found in the inspected schema; manage through operational log retention.
- Guest usage rows use a hashed IP key and are not directly attributable to a signed-in account. Do not claim account deletion removes them.

Recheck the deployed schema and every current data store (including any newly added object storage, analytics, logs, backups, or external integrations) before release.

## 2. Proposed server-side sequence

1. Require an authenticated Supabase bearer token. Validate it server-side and derive the user ID from the verified token. Never accept a user ID or account key supplied by the browser as authority.
2. Require a fresh confirmation step appropriate to the account's sign-in method. Define a safe reauthentication policy for Google OAuth and username/password accounts.
3. Check whether the user is the final administrator. If so, block deletion until admin ownership is transferred or another authorized administrator exists.
4. Create or record an idempotent deletion request with a random operation ID and a non-sensitive state. Do not store passwords, access tokens, or recovery codes in the operation record.
5. Delete D1 user-linked rows using parameterized statements and the verified user ID: account_daily_messages and feedback_submissions.
6. Only after the D1 cleanup succeeds, call the Supabase Auth Admin API to delete the verified Auth user. Supabase foreign-key cascades should remove the inspected user-owned Supabase rows; verify the live foreign keys before relying on this.
7. Record completion using the operation ID without retaining unnecessary personal data. Ensure retries are safe if D1 cleanup succeeded but Auth deletion failed.
8. Revoke/expire sessions using supported Supabase behavior and document the residual lifetime of already-issued access JWTs. Do not claim instant global logout without testing.
9. Return a generic completion response and provide a support path for partial failures. Never expose whether another user's account exists.

A cross-service transaction is not available. The workflow must be designed as a retry-safe saga with explicit states and reconciliation.

## 3. Failure and retry rules

- D1 cleanup fails: do not delete the Auth user. Return a retryable failure and retain a minimal operation state.
- D1 cleanup succeeds, Auth deletion fails: keep the operation in a retryable state. Repeating D1 deletes must be harmless. Do not report full deletion.
- Auth deletion succeeds, final bookkeeping fails: reconcile from the operation ID without restoring the account or user data.
- Concurrent requests: use an idempotency key and per-user lock/state so duplicate requests cannot race or produce misleading success.
- Last admin: block before any destructive step.
- Unknown/guest caller: do not accept a browser-supplied account identifier to initiate deletion.

## 4. Retention and disclosure decisions required

Before implementation, the operator must approve actual retention periods for signup abuse/rate-limit records, guest usage records, operational error/request logs, global aggregate usage/cost records, backups and provider-managed copies, and future analytics/support records.

Define which records are deleted immediately, which expire on a schedule, and which may be retained for security, accounting, or legal reasons. Disclose those limits accurately in the approved Privacy Notice. Do not invent periods or promise total erasure from third-party backups/logs.

## 5. Required acceptance tests

Use disposable accounts and non-production resources only:
- normal username/password deletion after reauthentication;
- normal Google OAuth deletion after reauthentication;
- invalid/expired token and mismatched account identity;
- last-admin deletion is blocked;
- D1 rows for the verified user are removed and unrelated users' rows remain;
- Supabase user-owned rows cascade as expected;
- failure before D1 deletion, during D1 deletion, and after D1 cleanup but before Auth deletion;
- duplicate and concurrent deletion requests;
- retry after partial failure;
- session revocation and residual access-token behavior;
- generic responses and no sensitive identifiers in logs;
- retention cleanup behavior for unlinked abuse/guest/operational records.

## 6. Release gates

- [ ] Responsible adult/operator approves the deletion and retention policy.
- [ ] Re-read live Supabase and D1 schemas and all deployed data stores.
- [ ] Implement a server-side, authenticated, idempotent deletion operation.
- [ ] Implement last-admin protection and retry/reconciliation states.
- [ ] Run the full disposable-account acceptance suite in staging.
- [ ] Confirm privacy notice accurately describes deletion limits and retention.
- [ ] Obtain explicit production-change approval before migrations, Worker deployment, or production deletion.

**Current state:** account deletion remains unimplemented and must remain a launch blocker until all release gates pass.
