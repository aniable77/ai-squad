# Account deletion — implementation runbook draft

**INTERNAL DESIGN ONLY — IMPLEMENTATION IS DRAFTED IN PR #185; NOT DEPLOYED OR APPROVED FOR PRODUCTION**

Prepared 2026-12-18 and updated 2026-12-20 from the existing Supabase/D1 inventory, source review, and draft PR #185. The repository now contains a guarded prototype, but the Worker is not deployed and the D1 operation-ledger migration is not applied. No user data, production configuration, database schema, or Worker was changed.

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
4. Acquire a per-account operation lock in D1 using a deterministic SHA-256 digest of a purpose-prefixed, server-verified Supabase user ID. Insert an operation row with a random operation ID and `started` state using `INSERT ... ON CONFLICT(user_key) DO NOTHING RETURNING operation_id`. The table primary key serializes concurrent requests. Store no passwords, access tokens, emails, or confirmation text.
5. In one D1 `batch()` transaction, delete only the verified user's `account_daily_messages` and `feedback_submissions` rows and transition the same operation from `started` to `auth_delete_pending`. Require all three statement results and the state transition to be confirmed before calling Supabase.
6. Only after the D1 batch succeeds, call the Supabase Auth Admin API to delete the verified Auth user. Supabase foreign-key cascades should remove the inspected user-owned Supabase rows; verify the live foreign keys before relying on this.
7. Mark the operation `complete` after a confirmed Auth 204 or idempotent 404. If Auth returns an error or times out, mark `needs_reconciliation` and keep the lock. A successful Auth deletion followed by a failed completion-marker write must still report deletion success plus a reconciliation warning and reference.
8. Revoke/expire sessions using supported Supabase behavior and document the residual lifetime of already-issued access JWTs. Do not claim instant global logout without testing.
9. Return a generic response and a random support reference for any unresolved operation. Duplicate requests return the existing operation's reference. Never expose another user's existence or raw user ID.

Supabase Auth and Cloudflare D1 do not share a transaction. D1 batches are transactional, but the cross-service sequence remains a saga with explicit state and operator reconciliation. The D1 operation table and handler are draft-only; the table migration is not deployed.

## 3. Failure and retry rules

- D1 batch throws before Auth: rely on the D1 transaction rollback; release only the request's own operation row if it is still `started`. Do not call Auth.
- D1 returns an ambiguous or unsuccessful result: mark `needs_reconciliation` where possible, keep the lock, and do not call Auth.
- Auth DELETE returns 204 or 404 after the caller was verified and D1 cleanup committed: mark `complete`. A 404 is idempotent success only in this verified sequence.
- Auth DELETE returns a non-success response or times out: mark `needs_reconciliation`, keep the lock, and return a support reference. Do not auto-retry because the provider may have committed before the timeout.
- Auth succeeds but D1 cannot record `complete`: report the confirmed account deletion and return a support reference for the pending operation row.
- Duplicate/concurrent request: reject it with 409 and return the existing operation's support reference. Do not auto-expire an old lock by age.
- An operator must reconcile the Auth user's existence and D1 operation state before manually releasing or retaining a stuck row.
- Last admin: block before any destructive step.
- Unknown/guest caller: do not accept a browser-supplied account identifier to initiate deletion.

## 4. Operator reconciliation procedure (draft)

The random operation ID returned by the UI is a correlation reference only. It is not proof of identity, permission to delete, or a substitute for the normal operator access controls. Keep the reference in the restricted support case; do not ask the user to send a bearer token, password, email address, or raw Supabase user ID in a public issue.

An authorized adult/project operator should use the approved Cloudflare and Supabase admin consoles, with credentials held only in the designated secret manager:

1. Look up the operation row by its exact random reference and inspect only `operation_id`, `status`, `created_at`, and `updated_at`. Do not include raw user identifiers in support notes.
2. Establish the Auth account state through the approved Supabase administrative view. Treat this as a privileged check; do not infer Auth completion from the D1 status alone.
3. Apply the state-specific handling below. Record who approved the reconciliation and the resulting state in the restricted operational case.

| D1 state | Meaning at the handler boundary | Required operator handling |
|---|---|---|
| `started` | The D1 cleanup/state-transition batch did not confirm a commit. The handler has not proceeded to the Auth DELETE. | Confirm D1 transaction outcome and whether the handler could release its own lock. Do not assume cleanup happened. Reconcile the account and D1 state before an approved retry or manual lock release. |
| `auth_delete_pending` | The D1 cleanup and pending transition committed. The Auth DELETE may not have started, may still be in flight, or may have completed before a worker interruption. | Treat Auth outcome as unknown. Check the Auth account state using the approved admin view. Do not start a second deletion until the account state and D1 cleanup are reconciled. |
| `needs_reconciliation` | The handler recorded a non-success or uncertain Auth result, or an ambiguous cleanup result. | Check Auth account state and confirm the linked D1 cleanup. If Auth still exists, follow an explicitly approved admin-assisted retry procedure; if absent, verify cleanup and then record completion. Keep the lock until the case is resolved. |
| `complete` | The handler confirmed Auth deletion (or verified idempotent absence after the signed-in request) and recorded completion. | Treat as complete. Retain the pseudonymous operation record only for the operator-approved retention period. |

Never auto-expire `started`, `auth_delete_pending`, or `needs_reconciliation` records based only on age. Never release a lock solely because a user repeats the request. A support reference identifies the record; it does not authorize changing it. Do not claim total erasure from backups, provider logs, guest rows, or unlinked operational records.

## 5. Retention and disclosure decisions required

Before implementation, the operator must approve actual retention periods for signup abuse/rate-limit records, guest usage records, operational error/request logs, global aggregate usage/cost records, backups and provider-managed copies, and future analytics/support records.

Define which records are deleted immediately, which expire on a schedule, and which may be retained for security, accounting, or legal reasons. Disclose those limits accurately in the approved Privacy Notice. Do not invent periods or promise total erasure from third-party backups/logs.

## 6. Required acceptance tests

Use disposable accounts and non-production resources only:
- normal username/password deletion after reauthentication;
- normal Google OAuth deletion after reauthentication;
- invalid/expired token and mismatched account identity;
- last-admin deletion is blocked;
- D1 rows for the verified user are removed and unrelated users' rows remain;
- Supabase user-owned rows cascade as expected;
- failure before D1 deletion, during D1 deletion, and after D1 cleanup but before Auth deletion;
- apply the D1 operation-ledger migration in staging and test its primary-key uniqueness under concurrent inserts;
- verify the D1 batch rolls back cleanup if its operation-state transition fails;
- duplicate and concurrent deletion requests return 409 and the same support reference;
- Auth success, 404, explicit failure, network timeout, and completion-marker failure each produce the documented durable state;
- manual reconciliation safely resolves `started`, `auth_delete_pending`, and `needs_reconciliation` rows;
- session revocation and residual access-token behavior;
- generic responses and no sensitive identifiers in logs;
- retention cleanup behavior for unlinked abuse/guest/operational records.

## 7. Release gates

- [ ] Responsible adult/operator approves the deletion and retention policy.
- [ ] Re-read live Supabase and D1 schemas and all deployed data stores.
- [ ] Apply `migrations/0005_account_deletion_operations.sql` to an approved non-production D1 database and verify uniqueness, transaction rollback, and state transitions.
- [ ] Implement and verify the server-side, authenticated deletion operation, last-admin protection, duplicate lock, and manual reconciliation workflow.
- [ ] Run the full disposable-account acceptance suite in staging.
- [ ] Confirm privacy notice accurately describes deletion limits and retention.
- [ ] Obtain explicit production-change approval before migrations, Worker deployment, or production deletion.

**Current state:** a guarded implementation prototype exists in draft PR #185 with 27 isolated Worker tests, 41 static safeguards, and 15 regression-test presence guards. Its Chromium suite now includes a synthetic signed-in account-deletion UI test: all Supabase and Worker endpoints are intercepted while the test checks confirmation, support-reference display, and account-scoped local cleanup. This is not a hosted disposable-account acceptance test and does not prove live Auth Admin deletion or D1 transaction behavior. The D1 operation-ledger migration is not applied, the privileged service secret is not configured, and the Worker is not deployed. Account deletion remains a launch blocker until the non-production migration and acceptance gates pass.
