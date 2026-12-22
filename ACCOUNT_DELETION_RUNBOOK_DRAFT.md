# Account deletion — implementation runbook draft

**INTERNAL DESIGN ONLY — IMPLEMENTATION IS DRAFTED IN PR #185; NOT DEPLOYED OR APPROVED FOR PRODUCTION**

Prepared 2026-12-18 and rechecked 2026-12-20 against the current read-only Supabase inventory and the latest draft implementation in PR #185 (head `0f66594105da687acfe7b5ef1522e42f79081005`). The Worker is not deployed and the D1 operation-ledger migration is not applied. No production data, configuration, database schema, or Worker was changed.

## 1. Data inventory to cover

### Supabase
- `auth.users`: delete only through the supported Supabase Auth Admin API after verifying the caller and authorization. Do not directly mutate Supabase-managed Auth tables.
- `conversations`, `projects`, `squad_memories`, and `admin_members`: inspected user foreign keys use `ON DELETE CASCADE`; verify the live schema again immediately before implementation.
- `admin_members`: the current prototype blocks self-service deletion for **any** account with an administrator-membership row, not only the final administrator. Transfer or remove administrator access through the approved process before deletion.
- `username_signup_attempts`: IP-based rate-limit ledger without a user foreign key; handle under a documented retention schedule, not by guessing which rows belong to a user.
- `app_control`: global emergency-control record; never delete as part of an individual account.
- The 2026-12-20 read-only inventory found no configured Supabase Storage buckets and no current rows in `auth.scim_users` or `auth.sso_providers`. The managed `auth.scim_users.user_id` foreign key is `ON DELETE SET NULL`, not CASCADE. If SCIM is introduced later, Auth deletion may leave provider-managed SCIM metadata/resource fields with the user ID cleared. Recheck provider lifecycle behavior and disclose any retention before claiming complete erasure for an account that used SCIM.

### Cloudflare D1
- `account_daily_messages`: delete rows where `account_key` exactly matches `user:<verified Supabase user ID>`.
- `feedback_submissions`: delete rows for the verified user ID.
- `usage_daily` and `budget_settings`: global aggregate/configuration data; do not delete per user.
- `analytics_errors`: no user identity was found in the inspected schema; manage through operational log retention.
- Guest usage rows use a hashed IP key and are not directly attributable to a signed-in account. Do not claim account deletion removes them.

Recheck the deployed schema and every current data store (including any newly added object storage, analytics, logs, backups, or external integrations) before release.

## 2. Proposed server-side sequence

1. Require an authenticated Supabase bearer token. Validate it server-side and derive the user ID from the verified token. Never accept a user ID or account key supplied by the browser as authority.
2. Require a fresh confirmation step appropriate to the account's sign-in method. The current prototype requires `auth_time` within five minutes; validate this policy with Google OAuth and username/password acceptance tests before release.
3. Check administrator membership. The current prototype blocks **all** administrator accounts; do not describe it as only a last-admin check.
4. Acquire a per-account operation lock in D1 using a deterministic SHA-256 digest of a purpose-prefixed, server-verified Supabase user ID. Insert an operation row with a random operation ID and `started` state using `INSERT ... ON CONFLICT(user_key) DO NOTHING RETURNING operation_id`. The table primary key serializes concurrent requests. Store no passwords, access tokens, emails, or confirmation text.
5. In one D1 `batch()` transaction, delete only the verified user's `account_daily_messages` and `feedback_submissions` rows and transition the same operation from `started` to `auth_delete_pending`. Require all three statement results and the state transition to be confirmed before calling Supabase.
6. Only after the D1 batch succeeds, call the Supabase Auth Admin API to delete the verified Auth user. Supabase foreign-key cascades should remove the inspected user-owned Supabase rows; verify the live foreign keys before relying on this.
7. Mark the operation `complete` after the documented Auth HTTP **200** success response or an idempotent **404** (already absent), but only after the caller was verified and D1 cleanup committed. A 202 Accepted or any other unexpected status is not proof of deletion.
8. The browser clears account-scoped local data and signs out locally only after the API confirms both `success` and `deleted`. This does not erase other browser profiles/devices or prove immediate invalidation of every previously issued access JWT. Measure residual token lifetime and document supported session behavior before release.
9. Return a random support reference for any unresolved operation. Duplicate requests return the existing operation's reference. The reference is a correlation ID only—not identity, authorization, or proof of deletion. Never expose another user's existence or raw user ID.

Supabase Auth and Cloudflare D1 do not share a transaction. D1 batches are transactional, but the cross-service sequence remains a saga with explicit state and operator reconciliation. The D1 operation table and handler are draft-only; the table migration is not deployed.

## 3. Failure and retry rules

- D1 batch throws before Auth: Auth DELETE is not attempted. The handler tries to delete only its own operation row while it is still `started`. It treats the lock as released only when D1 confirms exactly one row was removed. If release fails or reports zero changes, the response includes the operation reference and tells the user to contact support before retrying.
- Lost D1 batch response after the batch committed: the operation may already be `auth_delete_pending`; the conditional `started`-only lock release cannot remove it. The handler does not call Auth and returns the support reference for reconciliation.
- D1 returns an unsuccessful or unconfirmable batch result: the handler attempts to record `needs_reconciliation`, keeps the operation reference, and does not call Auth. If recording the state also fails, the operator must inspect the actual D1 state; do not infer rollback or commit from the HTTP response alone.
- Auth DELETE returns HTTP 200 or an idempotent 404 after the caller was verified and D1 cleanup committed: mark `complete`. A 404 is idempotent success only in this verified sequence.
- Auth DELETE returns a non-success response or times out: mark `needs_reconciliation` where possible, keep the lock, and return a support reference. Do not auto-retry because the provider may have committed before the timeout.
- Auth succeeds but D1 cannot record `complete`: report the confirmed account deletion and return `reconciliationRequired` plus a support reference for the pending operation row.
- Duplicate/concurrent request: reject it with 409 and return the existing operation's support reference. Do not auto-expire an old lock by age.
- An operator must reconcile the Auth user's existence and D1 operation state before manually releasing or retaining a stuck row.
- Administrator account: block before any destructive step.
- Unknown/guest caller: do not accept a browser-supplied account identifier to initiate deletion.

## 4. Operator reconciliation procedure (draft)

The random operation ID returned by the UI is a correlation reference only. It is not proof of identity, permission to delete, or a substitute for normal operator access controls. Keep the reference in the restricted support case; do not ask the user to send a bearer token, password, email address, or raw Supabase user ID in a public issue.

An authorized adult/project operator should use the approved Cloudflare and Supabase admin consoles, with credentials held only in the designated secret manager:

1. Look up the operation row by its exact random reference and inspect only `operation_id`, `status`, `created_at`, and `updated_at`. Do not include raw user identifiers in support notes.
2. Establish the Auth account state through the approved Supabase administrative view. Treat this as a privileged check; do not infer Auth completion from the D1 status alone.
3. Apply the state-specific handling below. Record who approved the reconciliation and the resulting state in the restricted operational case.

| D1 state | Meaning at the handler boundary | Required operator handling |
|---|---|---|
| `started` | The D1 cleanup/state-transition batch did not confirm success. The handler did not proceed to the Auth DELETE. It may have released its own lock, or a failed/ambiguous release may have left this row behind. | Confirm the D1 transaction outcome and whether the handler released its own lock. Do not assume cleanup happened. Reconcile the account and D1 state before an approved retry or manual lock release. |
| `auth_delete_pending` | The D1 cleanup and pending transition committed. The Auth DELETE may not have started, may still be in flight, or may have completed before a worker interruption/lost response. | Treat Auth outcome as unknown. Check the Auth account state using the approved admin view. Do not start a second deletion until the account state and D1 cleanup are reconciled. |
| `needs_reconciliation` | The handler recorded an unsuccessful/unconfirmed D1 result or an uncertain Auth result. | Check Auth account state and confirm linked D1 cleanup. If Auth still exists, follow an explicitly approved admin-assisted retry procedure; if absent, verify cleanup and then record completion. Keep the lock until the case is resolved. |
| `complete` | The handler confirmed Auth HTTP 200 or idempotent 404 after the verified request and recorded completion. | Treat as complete. Retain the pseudonymous operation record only for the operator-approved retention period. |

Never auto-expire `started`, `auth_delete_pending`, or `needs_reconciliation` records based only on age. Never release a lock solely because a user repeats the request. A support reference identifies the record; it does not authorize changing it. Do not claim total erasure from backups, provider logs, guest rows, or unlinked operational records.

## 5. Retention and disclosure decisions required

Before implementation, the operator must approve actual retention periods for signup abuse/rate-limit records, guest usage records, operational error/request logs, global aggregate usage/cost records, backups and provider-managed copies, and future analytics/support records.

Define which records are deleted immediately, which expire on a schedule, and which may be retained for security, accounting, or legal reasons. Disclose those limits accurately in the approved Privacy Notice. Do not invent periods or promise total erasure from third-party backups/logs.

## 6. Required acceptance tests

Use disposable accounts and non-production resources only:
- normal username/password deletion after reauthentication;
- normal Google OAuth deletion after reauthentication;
- invalid/expired token, future or stale `auth_time`, and mismatched account identity;
- administrator-account deletion is blocked;
- D1 rows for the verified user are removed and unrelated users' rows remain;
- Supabase user-owned rows cascade as expected, with any future SCIM/provider-specific retention separately verified;
- failure before D1 deletion, D1 batch rollback, unsuccessful batch result, and lost batch acknowledgment after commit;
- apply the D1 operation-ledger migration in staging and test its primary-key uniqueness under concurrent inserts;
- verify the D1 batch rolls back cleanup if its operation-state transition fails;
- failed/zero-row lock release returns a support reference and does not call Auth;
- duplicate and concurrent deletion requests return 409 and the same support reference;
- Auth HTTP 200, idempotent 404, explicit failure, 202, network timeout, and completion-marker failure each produce the documented durable state;
- manual reconciliation safely resolves `started`, `auth_delete_pending`, and `needs_reconciliation` rows;
- session revocation and residual access-token behavior;
- generic responses and no sensitive identifiers in logs;
- retention cleanup behavior for unlinked abuse/guest/operational records.

## 7. Release gates

- [ ] Responsible adult/operator approves the deletion and retention policy.
- [ ] Re-read live Supabase and D1 schemas and all deployed data stores.
- [ ] Apply `migrations/0005_account_deletion_operations.sql` to an approved non-production D1 database and verify uniqueness, transaction rollback, and state transitions.
- [ ] Verify the actual Supabase Auth Admin DELETE response and supported session behavior using disposable non-production accounts.
- [ ] Run the full disposable-account acceptance suite in staging, including Google OAuth and username/password reauthentication.
- [ ] Confirm the Privacy Notice accurately describes deletion limits and retention.
- [ ] Obtain explicit production-change approval before migrations, Worker deployment, or production deletion.

**Current state (rechecked 2026-12-20):** PR #185 is open and draft. Its latest reviewed head is `0f66594105da687acfe7b5ef1522e42f79081005`. The guarded implementation has 31 isolated Worker tests, 42 static safeguards, and 19 regression-test presence guards. The latest frontend validation run `50678536334` and Chromium browser-smoke run `50678536299` passed on that head. The Chromium suite includes a synthetic signed-in deletion UI test: Supabase and Worker requests are intercepted while the test checks confirmation, support-reference display, account-scoped local cleanup, and local Supabase session removal. These checks are mocked/source-level coverage only; they do not prove live Auth Admin deletion, D1 transactions, or concurrency.

The D1 operation-ledger migration is not applied, the privileged service secret is not configured for this route, and the Worker is not deployed. A disposable non-production Supabase/D1 environment and responsible adult/operator approval are still required for live acceptance. Keep the endpoint disabled and PR in draft until those gates are closed.
