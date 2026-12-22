# Production account deletion — internal design and acceptance review

> **DESIGN ONLY / NOT IMPLEMENTED / NOT FOR PUBLICATION.** This document turns the observed production data inventory into a reviewable design. It is not authorization to change production, not a completed account-deletion feature, and not a promise that all copies can be erased.

**Scope:** Account-wide deletion only. Account recovery remains a separate parked project and is intentionally outside this design.

## 1. Current production capability

The public production frontend does not provide a complete account-wide deletion control. A separate Cloudflare Worker named `combinze-account-deletion-staging` is a staging-only acceptance implementation; it is locked to the staging Supabase project and is not a production user control. Do not point it at production or reuse its service-role configuration.

The current production router has no per-user D1 deletion operation for `account_daily_messages` or `feedback_submissions`, and no scheduled cleanup handler was found. The production flow must not claim that account-wide deletion is available until it is implemented, reviewed, tested with disposable accounts, deployed through the approved release process, and verified.

## 2. Current data inventory relevant to deletion

This table is based on the latest connected read-only checks recorded in `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`. Re-run all inventories immediately before implementation.

### Supabase application data

| Object | Current relationship / handling | Proposed deletion behavior |
|---|---|---|
| `auth.users` | Supabase Auth identity | Delete only the identity verified from the caller's current bearer token, through the server-side Supabase Auth Admin API. Never accept a browser-supplied target user ID. |
| `public.conversations` | User-owned; Auth user FK uses ON DELETE CASCADE | Confirm final FK and policy state, then rely on verified Auth deletion cascade or explicitly delete within a documented transaction strategy. |
| `public.projects` | User-owned; Auth user FK uses ON DELETE CASCADE | Same verified cascade approach. |
| `public.squad_memories` | User-owned; Auth user FK uses ON DELETE CASCADE | Same verified cascade approach. |
| `public.admin_members` | Admin membership; Auth user FK uses ON DELETE CASCADE | Protect the final-admin case. Transfer admin responsibility or add another authorized admin before removing the final admin identity. |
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
2. **Require recent authentication.** Verify the current bearer token server-side using the Supabase Auth API. If policy requires fresh reauthentication, test the current-password path for username/password accounts and a recent-login/provider-reauthentication path for Google OAuth. An old session alone should not silently satisfy a fresh-auth requirement.
3. **Derive identity on the server.** Obtain the target Auth user ID only from the verified caller session. Ignore/reject any client-supplied user ID, account key or target email.
4. **Enforce request protections.** Use POST, strict JSON content type, bounded streaming body reads, a narrow browser-origin policy, per-user and per-IP rate limits, no-store responses, and generic errors that do not reveal whether an account exists. Origin validation is not authentication.
5. **Check admin ownership.** If the user is the final administrator, stop safely and require an approved transfer/additional admin process. Recheck this condition at the point of deletion so concurrent requests cannot bypass it.
6. **Create an idempotent operation state.** Decide whether a server-side operation record is required. It should not store raw passwords, bearer tokens, prompts, attachment payloads or unnecessary account identifiers. Any pseudonymous key and its retention need explicit review.
7. **Remove the user's production D1 records.** Using server-side authority and only the verified identity, delete `account_daily_messages` rows for exactly `user:<verified-id>` and `feedback_submissions` rows for that user. Preserve `usage_daily` and `budget_settings`. Do not delete guest IP hashes or aggregate error records as if they were user-specific.
8. **Delete the Auth identity.** Use the Supabase Auth Admin API from a protected server-side function. Supabase FK cascades should remove the verified user's conversations, projects, squad memories and admin membership, subject to the separately reviewed last-admin safeguard. Never expose the service-role key to the browser.
9. **Handle partial failures and retries.** If D1 cleanup succeeds but Auth deletion fails, the account remains and a retry must safely repeat the D1 cleanup. Do not report success until both required stores confirm completion. If the Auth request outcome is uncertain, reconcile via a minimal operation state without exposing account enumeration.
10. **Clear the current device.** Once deletion is confirmed, clear that account's local conversation/project/memory caches and sign-in session. Test account switching to ensure a different user's local data is not removed.
11. **Handle provider requests honestly.** Where PostHog, provider logs or other service copies support a deletion request, define and test the API/process. Disclose exceptions and provider retention limits accurately.
12. **Return a neutral completion result.** Avoid including the user ID, email, deletion token, provider response body or raw exception in the response or logs.

This sequence is a proposal, not a reviewed migration or executable implementation. Transaction boundaries, exact endpoints, SQL, operation-ledger schema, retries and authentication freshness requirements still require engineering and operator review.

## 4. Acceptance test matrix — disposable accounts only

| Test | Expected result |
|---|---|
| No bearer token, invalid token or expired token | Request denied; no D1 or Auth deletion. |
| Client supplies another user's ID/email/account key | Target is ignored/rejected; only verified caller identity can be acted on. |
| Valid disposable username account with required recent reauthentication | Only that account's user-key D1 rows and feedback rows are removed; only that Auth identity is deleted. |
| Valid disposable Google account | Fresh provider reauthentication works as designed; otherwise deletion fails closed with a clear recovery/support instruction. |
| D1 cleanup fails | Auth user remains; no success response; safe retry possible. |
| D1 cleanup succeeds and Auth deletion fails | Auth user remains; retry safely repeats cleanup and completes only after confirmed deletion. |
| Auth deletion outcome uncertain | Flow reconciles before claiming success; no duplicate harmful action. |
| Final admin attempts deletion | Operation is blocked until authorized admin transfer/addition is complete. |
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
