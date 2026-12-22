# Production account deletion — internal design and acceptance review

> **DESIGN ONLY / NOT IMPLEMENTED / NOT FOR PUBLICATION.** This document turns the observed production data inventory into a reviewable design. It is not authorization to change production, not a completed account-deletion feature, and not a promise that all copies can be erased.

**Scope:** Account-wide deletion only. Account recovery remains a separate parked project and is intentionally outside this design.

## 1. Current production capability

The public production frontend does not provide a complete account-wide deletion control. A guarded self-service implementation is prepared in draft [PR #185](https://github.com/aniable77/ai-squad/pull/185), including Settings UI, production-router source changes, D1 operation-ledger migrations and tests. PR #185 is open, draft, targets the beta branch `polish/first-public-beta-ui` rather than `main`, and is not a production release. Its production route is not deployed; production has not received the deletion migrations, Supabase URL/publishable-key configuration, or protected service-role secret binding.

A separate Cloudflare Worker named `combinze-account-deletion-staging` provides isolated hosted acceptance. It is pinned to the staging Supabase project and uses a staging-only D1 database and protected staging service-role binding. It must never be pointed at production or have staging credentials reused.

**Staging evidence:** PR #185 records a successful hosted deletion using a fresh disposable non-admin staging identity against the strict session-bound authentication policy, followed by independent read-only checks of staging Auth, user-owned Supabase tables, D1 usage/feedback and operation-ledger state. A separate real Google OAuth sign-in/deletion acceptance has not happened; Google provider credentials and callback allowlisting remain unconfigured. CI and hosted staging evidence do not authorize production changes.

The production `combinze-agent-router` still has no live `/account/delete` capability or deletion-specific Supabase configuration, and production D1 has not received migration `0005_account_deletion_operations.sql`. No production account, secret, binding, schema or row has been changed. The feature must not be described as available until the exact PR, migrations, production configuration, acceptance evidence, privacy disclosures and release approval are all complete.

## 2. Current data inventory relevant to deletion

This table is based on the latest connected read-only checks recorded in `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`. Re-run all inventories immediately before implementation.

### Supabase application data

| Object | Current relationship / handling | Proposed deletion behavior |
|---|---|---|
| `auth.users` | Supabase Auth identity | Delete only the identity verified from the caller's current bearer token, through the server-side Supabase Auth Admin API. Never accept a browser-supplied target user ID. |
| `public.conversations` | User-owned; Auth user FK uses ON DELETE CASCADE | Confirm final FK and policy state, then rely on verified Auth deletion cascade or explicitly delete within a documented transaction strategy. |
| `public.projects` | User-owned; Auth user FK uses ON DELETE CASCADE | Same verified cascade approach. |
| `public.squad_memories` | User-owned; Auth user FK uses ON DELETE CASCADE | Same verified cascade approach. |
| `public.admin_members` | Admin membership; Auth user FK uses ON DELETE CASCADE | The current PR #185 prototype blocks every account with an admin-membership row, not only the final administrator. Admin access must be transferred or removed through the separately approved operator process before self-service deletion. |
| `public.app_control` | Global emergency-control record | Never delete for an individual account. |
| `public.username_signup_attempts` | Pseudonymous IP-derived rate-limit ledger, not joined to a user ID | Do not delete based on a guessed user↔IP relationship. Define a separate retention/cleanup policy; current cleanup is request-triggered rather than scheduled. |

Read-only catalog inspection found owner-scoped RLS policies on conversations, projects and saved memories, but RLS is not forced and privileged roles can bypass it. RLS is not a substitute for server-side identity verification or complete-copy deletion.

### Production Cloudflare D1 usage ledger

| Table | Relevant fields / relationship | Proposed deletion behavior |
|---|---|---|
| `account_daily_messages` | Signed-in key is `user:<Auth user ID>`; guest key is a SHA-256 digest of request IP | Remove only rows matching the verified `user:<id>` key. Do not delete guest hashes as if they belonged to the account. |
| `feedback_submissions` | Stores `user_id`, category, rating, free-text message and timestamp | Delete rows for the verified user unless the operator/legal reviewer approves a documented retention exception. |
| `usage_daily` | Global daily estimated-cost/request aggregates | Preserve. Not keyed to an individual user. |
| `budget_settings` | Global budget configuration | Preserve. |
| `analytics_errors` | Endpoint, status and timestamp; no user ID in inspected schema | Not individually attributable by the inspected schema. Apply the approved aggregate/log retention policy; do not claim per-user deletion from this table. |

The production database does not contain the staging Worker's `account_deletion_operations` or `account_deletion_rate_limits` tables. A future production design may need an idempotent operation ledger, but its purpose, fields, pseudonymous identifiers and retention must be explicitly approved. Do not copy staging operation records into production without a separate privacy review.

### Other copies and systems

- **Browser local storage:** local sessions, conversations, projects, saved memories and preference/app state may remain on the user's device. A confirmed deletion flow should clear the current account's known local caches and session without accidentally clearing another account's data.
- **Cloudflare invocation logs:** relevant Workers have persistent invocation logging. The account-wide static audit found 111 caught-exception arguments across deployed Worker source. Redaction work is in draft PRs #188 and #189; no deployed Worker has been changed by those drafts. Existing log copies and exact retention remain to be verified.
- **PostHog:** the frontend source identifies signed-in users using the Supabase user ID and sends product analytics events. The final deletion workflow and public disclosure must establish whether/how provider-side person/event deletion is requested and what provider retention/backup limits remain. Do not claim deletion from PostHog without test evidence.
- **AI processing:** chat prompts, context and attachments are forwarded to Cloudflare Workers AI for processing. A Combinze account deletion request cannot be described as erasing data already processed by a provider unless the applicable terms and deletion behavior are confirmed.
- **Supabase Auth logs and provider backups:** audit/log copies and backup retention may have provider-defined retention. Exact expiry behavior has not been verified. Do not promise immediate erasure from backups or logs.
- **Guest usage hashes:** guest keys are not directly attributable to a signed-in account. Keep them under a separately approved retention and cleanup schedule.
- **Supabase Storage:** the inspected inventory found no application storage buckets at the time of review. Recheck before implementation.

## 3. Proposed workflow — for operator and engineering review

1. **Explain the consequences before confirmation.** Clearly distinguish account deletion from sign-out, local clearing, and per-conversation deletion. Describe which app-owned data is planned for removal and the verified exceptions/residual copies.
2. **Require session-bound recent authentication.** The current PR #185 implementation requires a signed token with a matching verified `sub`, a non-empty `session_id`, and a recent authentication event within five minutes. It accepts a valid numeric `auth_time` claim or an approved session-bound `amr[].timestamp`; timestamps must be positive safe-integer JSON numbers. Its explicit interactive-method allowlist is `password`, `oauth`, `otp`, `totp`, `sso/saml`, and `magiclink`. It rejects recovery, invite, signup/email-change, token-refresh, anonymous and unknown methods, and does not use account-wide `last_sign_in_at` or JWT `iat` as a fallback. Keep this exact freshness policy aligned between production and staging Worker source.
3. **Derive identity on the server.** Obtain the target Auth user ID only from the verified caller session. Ignore/reject any client-supplied user ID, account key or target email.
4. **Enforce request protections.** Use POST, strict JSON content type, bounded streaming body reads, a narrow browser-origin policy, per-user and per-IP rate limits, no-store responses, and generic errors that do not reveal whether an account exists. Origin validation is not authentication.
5. **Block all admin accounts in the current prototype.** PR #185 checks the verified user's `admin_members` row and blocks self-service deletion for any administrator, not merely the final administrator. Transfer or remove administrator membership through a separately authorized owner process. Do not weaken this to a last-admin-only guard without a new reviewed decision.
6. **Create a durable idempotent operation lock.** PR #185 proposes `account_deletion_operations` with a unique SHA-256 hash of the purpose-prefixed verified user ID as its primary key, a random unique operation reference, and states `started`, `auth_delete_pending`, `needs_reconciliation`, and `complete`. Do not store passwords, bearer tokens, emails, prompts, attachment payloads or raw Auth IDs in that ledger. The operation ID is a correlation reference only; it is not identity, permission or proof of deletion.
7. **Atomically clean the user's D1 records and advance state.** Using server-side authority and only the verified identity, run one D1 `batch()` that removes exactly `account_daily_messages` rows for `user:<verified-id>`, removes matching `feedback_submissions` rows, and conditionally transitions the operation from `started` to `auth_delete_pending`. Require every batch statement and the one-row state transition to report success before calling Auth. Preserve `usage_daily` and `budget_settings`; do not delete guest IP hashes or aggregate error records as if they were user-specific.
8. **Delete the verified Auth identity.** Use the Supabase Auth Admin API from the protected Worker using a server-side `SUPABASE_SERVICE_ROLE_KEY` secret. Only a documented HTTP 200 success response or an idempotent 404 after caller verification and committed D1 cleanup can confirm completion. A 202 Accepted, timeout, network failure or other unexpected status is not proof of deletion and must be held for reconciliation. Supabase FK cascades should remove the verified user's conversations, projects, saved memories and admin membership; all admin accounts are blocked before this step in the current prototype. Never expose the service-role key to the browser.
9. **Handle partial failures and reconciliation durably.** Keep an operation reference for uncertain states. If D1 cleanup succeeds but Auth deletion is unconfirmed, retain the account lock and set or preserve `needs_reconciliation`; do not automatically retry an uncertain Auth DELETE. If Auth deletion is confirmed but the completion marker cannot be written, return a confirmed deletion with a reconciliation-required indicator and reference. Never release an unresolved lock based only on age or a repeated user request.
10. **Clear the current device only after confirmed deletion.** The PR #185 UI clears that account's local chats, projects, saved memories, memory preferences, migration markers, saved prompts and remembered sign-in entry, then invalidates the active account scope and signs out locally. Test account switching and in-flight sync cancellation to ensure another account's data is not removed or repopulated.
11. **Handle provider requests honestly.** Determine whether PostHog person/event deletion is available and appropriate, and define the provider request process. Disclose that provider backups/logs, AI processing, other devices, guest hashes and non-attributable aggregates may fall outside the feature's scope.
12. **Return a neutral result and support reference.** Do not expose the user ID, email, deletion token, provider response body or raw exception. A support reference is only a correlation ID—not identity, authorization or proof of deletion.

This sequence is a proposal, not a reviewed migration or executable implementation. Transaction boundaries, exact endpoints, SQL, operation-ledger schema, retries and authentication freshness requirements still require engineering and operator review.

## 4. Acceptance test matrix — disposable accounts only

| Test | Expected result |
|---|---|
| No bearer token, invalid token or expired token | Request denied; no D1 or Auth deletion. |
| Client supplies another user's ID/email/account key | Target is ignored/rejected; only verified caller identity can be acted on. |
| Valid disposable username account with required recent reauthentication | Only that account's user-key D1 rows and feedback rows are removed; only that Auth identity is deleted. |
| Valid disposable Google account | The five-minute freshness policy accepts only a recent session-bound OAuth AMR claim or equivalent supported auth_time; the current hosted page has a Google PKCE path but a real hosted Google provider sign-in/deletion is still unverified. |
| D1 cleanup fails | Auth user remains; no success response; safe retry possible. |
| D1 cleanup succeeds and Auth deletion fails | Auth user remains; retry safely repeats cleanup and completes only after confirmed deletion. |
| Auth deletion outcome uncertain | Flow reconciles before claiming success; no duplicate harmful action. |
| Any account with an admin-membership row attempts deletion | Current PR #185 prototype blocks all admin accounts before any D1 cleanup or Auth DELETE; admin transfer/removal is handled separately. |
| Two concurrent deletion requests | At most one valid operation completes; the other receives a safe idempotent result. |
| User deletes one account while another account has local data | Only the selected account's local cache/session is cleared. |
| User had conversations, projects and saved memories | Verified Auth deletion cascades to the correct rows; no other user's rows change. |
| User has D1 usage and feedback rows | Only `user:<verified-id>` and the matching feedback rows are removed. |
| Global usage, budget settings, guest hashes and endpoint error aggregates | Preserved; governed by their own retention schedules. |
| PostHog/provider logs/backups | Deletion requests and residual limits are verified and documented; no unsupported full-erasure claim. |
| Repeated request after completion | Safe neutral result; no unrelated account is affected. |
| All error branches | Static operation-specific log messages only; no exception objects, tokens, request headers, prompts or user content. |

## 5. Required evidence before production release

- [ ] Re-run Supabase table/FK/RLS/grant and Storage inventory in production and staging.
- [ ] Re-run Cloudflare D1 schema and deployed Worker/source inventory.
- [ ] Approve the exact account-deletion scope, retained data and provider-side request plan.
- [ ] Approve a defined retention schedule for guest usage hashes, feedback, error records and operation metadata.
- [ ] Approve final-admin transfer/blocking behavior.
- [ ] Review the exact Edge Function, router operation, SQL and rollback/reconciliation plan.
- [ ] Implement and test in staging only, using disposable username and Google test accounts.
- [ ] Test D1/Auth partial failure, idempotency, concurrent requests and local account-switch isolation.
- [ ] Verify no service-role key is present in browser assets or public repository source.
- [ ] Verify log redaction and actual provider-side log retention.
- [ ] Obtain explicit authorization for the exact production change set; a general agreement to help is not sufficient.
- [ ] Verify the deployed user controls and public privacy wording only after an authorized release.

## 6. Current disposition

**D3 remains pending.** The current public production app does not provide account-wide deletion. This design is a review aid only. No production user, Auth identity, database row, Worker setting, provider configuration or deployment was changed while preparing it.

Do not mark this design implemented or describe account-wide deletion as available until the full workflow has passed the acceptance tests and the authorized production release has been independently verified.


## 7. Existing prototype and staging acceptance — PR #185

The current guarded implementation is in draft [PR #185](https://github.com/aniable77/ai-squad/pull/185), based on the beta branch `polish/first-public-beta-ui`. Review it with its [implementation dossier](https://github.com/aniable77/ai-squad/blob/feature/account-deletion-v1/ACCOUNT_DELETION_IMPLEMENTATION.md), [reconciliation identity proposal](https://github.com/aniable77/ai-squad/blob/feature/account-deletion-v1/ACCOUNT_DELETION_RECONCILIATION_DESIGN.md), and older [runbook PR #145](https://github.com/aniable77/ai-squad/pull/145). The dossier is the latest operational status; some older runbook statements predate the current hosted acceptance.

### Draft implementation scope

- Settings UI and a dedicated POST `/account/delete` route in production-router source. The source pins deletion to the exact production Supabase project and fails closed unless matching URL/publishable-key configuration, protected service-role secret and D1 binding exist.
- Server verification of the bearer token; target identity comes only from the verified user response.
- Five-minute session-bound freshness: matching `sub`, non-empty `session_id`, valid signed `auth_time` and/or approved `amr[].timestamp`; strict numeric claims and explicit interactive-method allowlist. No use of account-wide `last_sign_in_at` or JWT `iat` fallback.
- Blocks all accounts with an `admin_members` row. Uses per-user request limiting and a durable hashed D1 operation lock with `started`, `auth_delete_pending`, `needs_reconciliation` and `complete` states.
- D1 batch removes only the verified user's linked usage and feedback rows and transitions to `auth_delete_pending`. Auth completion is accepted only for HTTP 200 or idempotent 404 after verification and committed D1 cleanup. Other/uncertain outcomes require operator reconciliation.
- Browser cleanup occurs only after confirmed deletion and is scoped to the initiating account.

### Hosted staging evidence and CI

- A fresh disposable non-admin staging identity completed deletion through the isolated staging acceptance page and deployed staging Worker under the strict session-bound freshness policy.
- Independent read-only checks recorded zero staging Auth users, zero rows in staging conversations/projects/squad_memories/admin_members, zero staging D1 account-linked usage/feedback rows, and completed operation-ledger state with no unresolved operations at the time of the check.
- Synthetic D1 tests cover account isolation, concurrent lock acquisition, state transitions, limiter behavior and transaction rollback.
- Latest checked PR #185 head `c612807460d36fe8cb49c7a302204e9b441bf714` passed Frontend validation run `50759586078` and Chromium browser smoke run `50759586023`. The UI browser suite is mocked; the real disposable-account deletion is separately evidenced by the hosted staging acceptance.
- A Google OAuth PKCE flow and regression tests exist on the staging acceptance page, but no real hosted Google provider sign-in/deletion has been completed because provider credentials and callback allowlisting are still unconfigured.

### Remaining production gates

1. Complete hosted Google OAuth sign-in/deletion acceptance after the operator configures the Google provider credentials and callback allowlist.
2. Approve retention for completed pseudonymous operation records and rate-limit state. Unresolved operations must never expire based on age.
3. Select and approve a privacy-reviewed reconciliation identity design. The current ledger hash cannot resolve an operation reference to an Auth subject by itself; the separate PR #185 reconciliation proposal is unapproved.
4. Review production migration `0005_account_deletion_operations.sql`, exact Worker configuration and protected service-role secret provisioning. Do not apply staging-only `0006_account_deletion_rate_limits.sql` to production; the draft production source uses existing `CHAT_LIMITER`.
5. Review the shared production `CHAT_LIMITER` policy (observed 60 requests per 60 seconds) or approve a dedicated deletion limiter.
6. Confirm an independent production backup/snapshot, rollback plan, reconciliation ownership and support coverage.
7. Obtain explicit authorization for the exact production migration, Worker deployment and frontend release.

**Current status:** PR #185 is open and draft, not deployed to production. It is based on the beta branch, while production still has no live deletion route, production deletion migration, production deletion configuration or production service-role secret. PR #145 is a separate older draft runbook. No production account, Auth record, D1 schema/row, secret, binding, Worker deployment or Pages release was changed during this review.

## 8. Worker logging and branch-integration guard

The current PR #185 source branch was re-audited after adding the account-deletion route. Its `worker.js` now contains 46 `console.error` calls, with 42 raw caught-exception arguments removed, one allowlisted `ph.status` metadata argument retained, and three static-message-only calls. The 11 additional exception arguments introduced by the account-deletion route are included in this redaction.

PR #185 now includes the same static Worker error-log validator used by PR #188 and invokes it from the Frontend validation workflow. This is draft-source hardening only; it did not update the deployed production Worker or the staging Worker.

The latest inspected PR #185 head at this recheck is `00f51c8726752ff8ead7a6d1311455cd1cd00277`. A read-only re-audit of that exact Worker source still finds 46 `console.error` calls and zero invalid argument lists under the static-message/allowlisted-status rule; the validator file and workflow invocation are present. The connected GitHub workflow query returned no run for this head, so the new validator is **not independently CI-verified**. GitHub currently reports PR #185 as not mergeable; resolve its mergeability/base-branch state before integration.

**Branch integration:** PR #188 changes the router source based on `main`; PR #185 changes the same router source from its beta branch and adds the deletion route. When the branches are integrated, compare the exact `worker.js` diff and preserve both the deletion implementation and the static-only logging guard. Do not replace the newer deletion-route source with the older PR #188 file or accidentally restore exception-object logs.


PR #185's branch divergence has now been separately documented in [PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md). The current comparison reports the beta target 367 commits ahead of the feature branch's common merge base (feature head ahead by 229); compared with main, the feature branch is 293 commits ahead while main is 2 commits ahead. The beta branch itself is 429 commits ahead of main. GitHub reports PR #185 as not mergeable. The compare API did not identify exact conflict paths. Do not retarget or merge it as-is; decide the intended release base and port only the account-deletion changes to a fresh integration branch.