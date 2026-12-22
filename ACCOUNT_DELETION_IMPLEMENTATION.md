# Combinze account deletion — release dossier

**Status: repeat hosted staging deletion against the strict session-bound policy has passed, with independent staging Auth, Supabase data-table, D1 cleanup, and operation-ledger checks captured. The latest staging acceptance page now includes a Google OAuth PKCE path and regression coverage, but a real hosted Google provider sign-in remains unverified pending owner-managed provider configuration. The privacy-reviewed operator-reconciliation proposal remains unapproved, and completed-operation retention still needs a decision. Production release is NOT enabled or approved. Keep PR #185 in draft.**

This document is the current authoritative status for PR #185. Older draft notes that said hosted acceptance had not happened are superseded by the dated results below.

## What the feature does

A signed-in user can request permanent deletion from Combinze Settings. The browser requires an initial confirmation and the exact phrase `DELETE MY ACCOUNT`. The Worker then:

1. Accepts requests only from the Combinze web origin.
2. Requires an explicit, exact Supabase project URL and publishable key in Worker configuration, and verifies the bearer session with that project's `/auth/v1/user` endpoint.
3. Requires a recent authentication event (within five minutes) from only the first (most recent) entry in the signed token's `amr` array. That entry must use the explicit interactive-method allowlist and contain a positive safe-integer timestamp. It requires a matching non-empty `session_id` and the verified caller's `sub`. It does not use `auth_time`, account-wide `last_sign_in_at`, JWT `iat`, or older AMR entries as fallbacks.
4. Applies per-user request limiting and checks the verified user's own `admin_members` row. Admin accounts are blocked.
5. Claims a durable D1 operation lock keyed by a purpose-prefixed SHA-256 digest of the verified user ID.
6. In one D1 batch, removes only that account's `account_daily_messages` rows and `feedback_submissions` rows, and advances the operation to `auth_delete_pending`.
7. Calls Supabase Auth Admin DELETE using a server-side `SUPABASE_SERVICE_ROLE_KEY` secret. Only HTTP 200 or an idempotent 404 is treated as a confirmed Auth deletion. An uncertain status, timeout, or failed completion write is held for operator reconciliation.
8. Returns a confirmed-deletion result only after the Auth result is accepted. The browser then clears only the deleted account's local chat, project, saved-memory, memory-preference, migration-marker, and saved-prompt keys; removes that identity from the remembered sign-in list; invalidates the active account scope; and signs out locally.

The target user ID is obtained from the server-verified Supabase session, never from the request body. The operation ledger stores a pseudonymous hash and operation metadata, not email addresses, passwords, bearer tokens, or confirmation text.

## Authentication freshness fix

Both the dedicated staging Worker (`staging/account-deletion-worker.js`) and the production Worker source (`worker.js`) now use the same freshness policy:

- Use only `amr[0]`, which Supabase documents as the most recent authentication-method entry. Its method must be in the explicit allowlist and its timestamp must be a positive safe-integer JSON number. Ignore `auth_time`; a fresh-looking `auth_time` must not override an excluded latest AMR method.
- Require the token's `session_id` and ensure its `sub` matches the user verified by Supabase `/auth/v1/user`.
- Accept only the explicit interactive-method allowlist: `password`, `oauth`, `otp`, `totp`, `sso/saml`, `magiclink`. Exclude `recovery`, `invite`, `email/signup`, `email_change`, `token_refresh`, `anonymous`, and unknown method strings as proof of fresh authentication.
- Reject missing, invalid, future-dated, or older-than-five-minute timestamps with HTTP 428.
- Never use account-wide `last_sign_in_at` or JWT `iat` as a fallback.

The staging hosted test exposed that some access tokens omit `auth_time`. The current implementation now requires the first signed AMR entry and does not use `auth_time` as an alternative signal. This avoids older allowed AMR entries or an auth_time value overriding a newer recovery, signup, invitation, or token-refresh event. Tests cover those mixed-claim cases in both production-source and staging Worker suites. The production source remains undeployed.

## Environments

### Isolated staging

- Supabase project: `combinze-staging`, ref `dkpxnlfzmpbszodjfljl`, URL `https://dkpxnlfzmpbszodjfljl.supabase.co`.
- Cloudflare D1: `combinze-account-deletion-staging`, ID `c1814892-8d9e-494c-8bed-81c4cc19098d`.
- Cloudflare Worker: `combinze-account-deletion-staging`, URL `https://combinze-account-deletion-staging.reedyjhaddon.workers.dev`.
- The staging Worker is pinned to the exact staging Supabase URL. It has the staging publishable key, a protected staging service-role secret binding, and the staging D1 binding. It exposes only the staging acceptance page, `/health`, `/account/delete`, and CORS preflight; it has no chat or admin routes.
- Worker Previews are disabled. Staging acceptance keeps the bearer token in page memory only and does not persist it to local storage.

### Production readiness configuration

The production Worker source now pins deletion to exactly `https://xijmhboevhtjqlirdsoc.supabase.co`. It fails closed unless the Worker explicitly has:
- `SUPABASE_URL` set to that exact production URL;
- `SUPABASE_PUBLISHABLE_KEY` set for that same project;
- `SUPABASE_SERVICE_ROLE_KEY` configured as a protected Cloudflare secret;
- the existing production `USAGE_DB` binding with the account-deletion operation migration applied.

At the last read-only production settings check, `combinze-agent-router` had only its existing `AI`, `CHAT_LIMITER`, `IMAGE_LIMITER`, and `USAGE_DB` bindings. It had no Supabase URL variable, no account-deletion publishable-key variable, and no service-role secret binding. The production D1 database `combinze-usage-ledger` had not received migration `0005_account_deletion_operations.sql`. The production Worker was not updated by this work.

The production Worker uses its existing `CHAT_LIMITER` namespace for per-user deletion-attempt limiting, with the distinct key prefix `account-delete:` plus the verified user ID. At the last read-only settings check, that namespace was configured for **60 requests per 60 seconds**; this is the existing shared binding policy, not a deletion-specific cap. The owner/operator must explicitly review whether that limit is appropriate or provision a dedicated deletion limiter before release. The separate D1 rate-limit table in staging-only file `staging/account-deletion-rate-limits.sql` is used by the staging Worker only; do not apply or bind the staging rate-limit setup to production without a separately reviewed design.

## Initial hosted staging acceptance — historical interim policy (2026-12-21)

An initial disposable, non-admin staging account was deleted through the isolated acceptance page and the real staging Worker/Supabase Auth Admin API. That first attempt exposed that the access token could omit `auth_time`. An interim revision then used the server-verified `last_sign_in_at` value as a fallback and completed a hosted run. **That fallback was later rejected and removed** because `last_sign_in_at` is account-wide rather than bound to the exact session; it is not part of the current security policy. Treat this section as historical evidence only. The release-relevant repeat acceptance is the later run against the strict session-bound policy documented in “Latest-source staging deployment status” below.

Independent read-only checks immediately afterward found:

| Check | Result |
|---|---:|
| Staging Supabase Auth users | 0 |
| Staging conversations | 0 |
| Staging projects | 0 |
| Staging squad memories | 0 |
| Staging admin membership rows | 0 |
| Staging D1 account-linked usage rows | 0 |
| Staging D1 feedback rows | 0 |
| Staging D1 deletion operation rows with status `complete` | 1 |
| Staging D1 rate-limit rows | 1 |

The one retained rate-limit row is operational throttling state, not chat or account-content data. The completed operation row contains pseudonymous operation metadata and needs an approved retention period.

The production Auth inventory remained at **2 users** during the follow-up check. No production account was targeted or deleted. Production Worker settings, secrets, D1 schema/data, and Supabase schema/configuration were not changed.

## Automated and D1 verification

The synthetic-only staging D1 acceptance run passed:
- Target account usage/feedback cleanup preserved peer-account fixture rows.
- Parallel operation-lock inserts produced exactly one winner.
- The operation advanced from `started` to `auth_delete_pending`.
- The fixed-window rate limiter counted attempts and reset at the window boundary.
- A controlled batch constraint failure rolled back the earlier delete in that batch.
- Generated fixtures were removed afterward.

Latest GitHub Actions on PR head `d856a735665e1e4bd4ff86bcb177143f51dfbf50` completed successfully:
- Frontend validation run `50720966886`: **38/38** core Worker tests and **22/22** staging Worker tests passed; **45** static safeguards and **25** regression-test presence guards passed. Live staging health, exact-origin/deletion-route guards, and acceptance-page security checks passed.
- Chromium browser-smoke run `50720966985`: passed, including synthetic signed-in deletion UI/reconciliation handling and the wider mobile/tablet/desktop regression suite. Supabase and Worker requests in this browser suite were intercepted.

The checks cover the current session-bound freshness logic, exact production Supabase URL pin, and fail-closed release configuration. Browser smoke remains synthetic UI coverage; the first real hosted Auth deletion used the prior freshness fallback. A second hosted staging deletion using the updated session-bound policy is now recorded below. Follow-up tests also cover an OAuth-method AMR timestamp, missing session_id, and a mismatched JWT subject; these are claim-level tests, not a real hosted Google OAuth provider sign-in.

## Scope and limits of deletion

Included in the current implementation:
- Supabase Auth account deletion for the verified caller.
- Supabase foreign-key cascades for that user's `conversations`, `projects`, `squad_memories`, and `admin_members` records. Admin accounts are blocked before deletion.
- Account-linked D1 usage and feedback rows only.
- Account-scoped browser-local data and the local session on the device that initiated deletion.

Not claimed to be erased by this feature:
- Provider backups, provider logs, analytics/operational records, or other platform-retained data.
- Guest-IP or aggregate usage rows that are not linked to the Auth user.
- Data in other browsers/devices that are not present in the initiating browser's storage.
- Previously issued access tokens before their natural expiry.

The current staging schema has no configured Supabase Storage buckets and no SCIM/SSO provider rows. Recheck these inventories if the product begins using storage objects, SCIM, or SSO before making broader erasure claims.

## Draft operator reconciliation procedure — approval required

This is an operator-only draft. It must be reviewed and approved by the responsible adult/account owner before use. It is not a user self-service recovery path.

1. **Open a support case using the operation reference.** The operation ID is not a credential. Do not request passwords, bearer tokens, refresh tokens, or service-role secrets from the user.
2. **Verify the environment first.** Identify whether the reference belongs to the isolated staging Worker/D1 pair or a separately authorized production environment. Never use the production service-role secret to inspect staging, or vice versa.
3. **Inspect the D1 operation row read-only.** Locate the row by operation_id; record its status and timestamps. Do not delete or expire the row. auth_delete_pending and needs_reconciliation remain locked until an operator resolves them.
4. **Identify the pseudonymous user key without adding identity data to the ledger.** In an approved secure operator environment, compare the stored user_key with SHA-256 of the literal prefix combinze-account-deletion: plus candidate Auth user IDs from the authorized project inventory. Do not place raw IDs, email addresses, or secrets in a ticket, log, or the D1 operation table.
5. **Check Auth state read-only.** Using the correct project's protected secret from the approved secret manager, verify whether the matched Auth user currently exists. Do not repeat an Auth DELETE merely because an earlier request timed out or returned an unexpected status.
6. **Verify D1 cleanup state read-only.** Check only the target account's linked usage and feedback rows. Confirm that peer-account rows and unrelated global/guest data were not touched.
7. **Resolve only with documented evidence and a second-person approval.** If Auth is absent and target-linked cleanup is confirmed, an authorized operator may conditionally mark the existing operation complete. If Auth remains present, the outcome is ambiguous, the user key cannot be matched, or cleanup cannot be verified, keep the lock and escalate to the project owner. Any retry or manual lock release requires an explicit reviewed decision and an auditable record.
8. **Apply retention only after resolution.** Completed pseudonymous operation rows and the staging rate-limit row need separately approved retention windows. Never use age alone to expire unresolved operations.

**Stop conditions:** no environment match, no unique user-key match, missing audit evidence, missing second-person approval, or any uncertainty about whether Auth deletion may have succeeded. In these cases, leave the operation locked and escalate; do not improvise a state transition.

## Draft production release and rollback procedure — approval required

This is a planning document, not deployment authorization. A responsible adult/account owner/operator and a second reviewer must approve the production change window, schema change, protected-secret configuration, rollback owner, and support coverage.

### Before any production change

1. Record the current production Pages revision, Cloudflare Worker script version, Worker settings/bindings, production D1 database ID, and Supabase migration inventory. Store the rollback snapshot in the approved private operations location, not in Git or chat.
2. Take and verify an approved backup/export of the production D1 database before applying migration 0005. Do not apply staging-only migration 0006 to production; the production Worker uses its existing CHAT_LIMITER binding.
3. Confirm the production Worker source still pins to exactly the Combinze production Supabase URL and has no fallback to staging. Use only the production project's matching publishable key and a protected production service-role secret from the approved secret manager.
4. Apply migration 0005 only after backup verification. Confirm the operation table exists and has the expected constraints. Do not create or copy user fixtures in production.
5. Configure and verify the production Worker bindings without printing secret values. Keep the previous Worker version and all previous bindings available for rollback.

### Enable and verify

1. Deploy the reviewed Worker version and verify its production bindings and script version. Do not assume publishing the frontend also deploys the Worker.
2. Run only non-destructive route checks in production: foreign origin must be rejected (403), incorrect confirmation must be rejected (400), and a missing bearer session must be rejected (401). Verify these checks stop before D1 cleanup or Auth Admin DELETE.
3. Publish the matching frontend only after the backend configuration and non-destructive guards are confirmed. Do not run a successful deletion request against a real customer account as a smoke test.
4. Monitor error rate, 428 freshness rejections, 409 operation-lock conflicts, 429 rate limits, 5xx responses, and any operation rows left in started/auth_delete_pending/needs_reconciliation. An authorized operator must review unresolved operations before further retry decisions.

### Rollback

1. Stop new exposure by reverting the frontend to the previously recorded Pages revision and/or disabling the Delete account settings action.
2. Make the Worker fail closed. Prefer reverting to the recorded previous Worker version; alternatively remove the account-deletion production configuration and protected service-role secret through the approved secret manager so the route cannot pass its configuration guard. Do not paste or print secret values.
3. Do not drop migration 0005, delete operation rows, clear rate-limit state, or release unresolved locks as part of rollback. Preserve the D1 ledger for reconciliation and audit.
4. Reconcile all operation rows in started, auth_delete_pending, or needs_reconciliation before any re-enable. Confirm each target's Auth state and linked D1 cleanup state using the approved operator procedure and second-person review.
5. Keep the feature disabled until the code/configuration issue is corrected, the full CI suite passes, the current session-bound policy passes a repeat hosted staging acceptance, and the owner/operator signs off again.

**Rollback stop conditions:** any uncertain Auth DELETE outcome, missing operation ledger, inability to read the current Worker version/settings, unverified D1 backup, or disagreement between Auth and D1 state. Leave the endpoint disabled and escalate. Do not restore a deleted user or reconstruct account data as an improvised rollback.

## Remaining release gates — production stays untouched

1. **Adult/operator review and approval.** A responsible adult account owner/operator must review the code, data-handling scope, release plan, and production rollback plan before any production change. Do not ask a minor to provision or paste privileged production credentials.
2. **Retention decision.** Approve a retention period for completed pseudonymous operation rows. Unresolved `auth_delete_pending` and `needs_reconciliation` rows must not expire automatically.
3. **Reconciliation identity and runbook.** Design and approve a privacy-reviewed way to correlate an operation ID to the exact Auth subject. The current D1 ledger stores only a hash of the user ID, so the operation reference alone is insufficient for an operator to locate the Auth user. Until this gap is fixed and tested, unresolved locks must not be manually released or rewritten.
4. **Production schema/configuration.** Only after approval, apply migration `0005_account_deletion_operations.sql` to the production D1 database, then configure the exact production Supabase URL and publishable key plus the production service-role secret through the approved secret manager. Never put the service-role secret in Git, browser code, logs, screenshots, or chat.
5. **Production acceptance and rollback.** Run a production readiness check that does not delete an actual customer account, confirm every guard and rollback path, and get explicit release authorization. A real user-account deletion must never be used as a deployment smoke test.
6. **Additional sign-in coverage.** The hosted acceptance used the disposable password-based staging account. Test the five-minute freshness rule for supported OAuth sign-in flows in staging before release.

PR #185 remains open and in draft. Do not merge, deploy, apply production migrations, or configure the production deletion secret until the listed adult/operator approval and release gates are complete.


## Session freshness source review (2026-12-21)

Supabase's published JWT reference documents the optional `amr` array with method/timestamp entries, and its session documentation states that each access token has a `session_id` that identifies a row in `auth.sessions`. Supabase Auth's source calculates AMR entries from the current session's `mfa_amr_claims` rows, using each claim's `updated_at` timestamp and ordering entries most-recent-first. This supports using signed `amr` timestamps as session-bound freshness evidence. A user-level `last_sign_in_at` is not used because a separate device's sign-in can update it; `iat` is not used because refreshes issue new access tokens for existing sessions. This behavior must still be exercised against each supported sign-in method in staging before production release.


## Session-bound freshness upgrade deployed to staging (2026-12-21)

A follow-up security review replaced the account-wide `last_sign_in_at` fallback with signed, session-bound claims in both Worker implementations. The Worker first verifies the bearer token through the project's Supabase `/auth/v1/user` endpoint, then requires the JWT `sub` to match that verified user and requires a non-empty `session_id`. Freshness is determined solely from `amr[0]`, the newest AMR entry, whose method must be in an explicit allowlist (`password`, `oauth`, `otp`, `totp`, `sso/saml`, `magiclink`) and whose timestamp must be a positive safe-integer number. `recovery`, `invite`, `email/signup`, `email_change`, `token_refresh`, `anonymous`, and unknown method strings do not qualify. `auth_time`, `last_sign_in_at`, `iat`, and older AMR entries are not used as freshness fallbacks.

This is supported by Supabase's JWT Claims Reference (which identifies `session_id` as a required claim and `amr` as authentication-method/timestamp metadata) and User Sessions guide (which describes `session_id` as the unique session identifier). The implementation's unit tests explicitly cover a stale AMR timestamp despite a recent sign-in on another device, refresh-only AMR, a recent JWT `iat` without a recent authentication method, and missing session ID.

The updated staging Worker was deployed to `combinze-account-deletion-staging` on 2026-12-21. Cloudflare confirmed that the previous staging URL and publishable key, protected service-role secret binding, and dedicated staging D1 binding were inherited unchanged. A read-only source/settings check confirmed the new session-bound claims, exact staging project pin, acceptance route, and no browser local-storage token persistence.

**Repeat hosted re-acceptance passed on 2026-12-21:** after the session-bound enhancement was deployed, a fresh disposable non-admin staging account signed in to the isolated acceptance page and completed the deletion flow. The page displayed **“Staging disposable account deletion was confirmed.”** This is a real hosted staging Worker/Supabase Auth deletion acceptance for the current policy, distinct from the earlier test using the superseded account-wide freshness fallback. The available acceptance evidence is the page's success confirmation; independent post-delete Auth user counts and target-linked Supabase/D1 row counts were not captured for this second run and must not be claimed as reverified. Production was not involved.


## Final session-bound CI verification (2026-12-21)

On PR head `1d7322a50c4f382db552735ab8fcc3c82d8c4b6d`, both GitHub Actions workflows completed successfully:
- Frontend validation run `50721644001`: **39/39** core Worker tests and **22/22** staging Worker tests passed; **45** static safeguards and **26** regression-test presence checks passed. Live staging health, CORS/request guards, and acceptance-page security checks passed.
- Chromium browser-smoke run `50721643917`: passed, including the synthetic signed-in deletion UI/reconciliation flow and the wider responsive regression suite. Supabase/Worker requests are intercepted in this suite; it is not hosted Auth deletion acceptance.

The current session-bound freshness implementation is deployed on the staging Worker. The repeat hosted deletion acceptance has passed as described above. Additional automated OAuth-claim tests were added in commit `779554e539993cee22f0dfc7c3bbea7a58a2bd7a`; Frontend validation run `50743850410` completed successfully, while Chromium browser-smoke run `50743850430` was still in progress at the last status check. The follow-up documentation commit `91bc000ddd6f56ecb19d8df62cb127c7612038c3` adds the reconciliation design proposal without changing runtime code. Keep PR #185 in draft pending final CI, independent post-delete verification where available, real hosted OAuth-provider verification, and owner/operator release gates.

## Operator reconciliation — design blocker

The D1 operation ledger intentionally stores only a purpose-prefixed hash of the verified Auth user ID, plus an operation ID and status. That is privacy-minimizing, but it means an `operation_id` or the stored hash alone cannot be used to find the corresponding row in Supabase `auth.users`. If an Auth DELETE times out or its response is uncertain, the current support reference is not sufficient by itself for an operator to independently determine whether that specific Auth account still exists.

**Do not manually delete, release, or rewrite an `auth_delete_pending` or `needs_reconciliation` operation based only on its operation reference.** Before production release, the account owner/operator must approve a privacy-reviewed correlation mechanism that lets an authorized operator identify the exact Auth subject for a specific operation without exposing credentials or putting secrets in logs. The operator runbook must then specify independent Auth-state verification, D1 cleanup/operation-state verification, evidence capture, second-person review, and a tested resolution procedure for each possible outcome. Add automated tests for the chosen reconciliation path before enabling production deletion.

This is an unresolved release blocker, not an instruction to make manual database edits.


## Draft production rollout and rollback sequence — not authorized

This is a review artifact only. It does not authorize production changes and must be approved by the responsible adult/account owner/operator before execution.

### Preconditions

- Resolve and test the operator-reconciliation identity gap described above.
- Approve completed-operation retention and unresolved-operation handling.
- Complete the second hosted acceptance against the currently deployed session-bound staging Worker.
- Complete supported OAuth sign-in freshness coverage.
- Review PR #185 at its exact final head, approve the release, and confirm a second operator is available for the change and rollback review.

### Proposed rollout order

1. Record the current production Worker version, bindings, D1 database ID, and migration inventory as the rollback baseline.
2. Apply only `0005_account_deletion_operations.sql` to the production D1 database after reviewing the migration against the live schema. Do not apply staging-only staging-only file `staging/account-deletion-rate-limits.sql`; production uses its existing `CHAT_LIMITER`.
3. Through the approved Cloudflare secret manager, configure the exact production `SUPABASE_URL`, the matching production publishable key, and `SUPABASE_SERVICE_ROLE_KEY` as a protected secret. Do not expose the service-role value in logs, shell history, source control, screenshots, or chat.
4. Deploy the reviewed production Worker source while preserving the existing AI, `CHAT_LIMITER`, `IMAGE_LIMITER`, and `USAGE_DB` bindings. Verify the deployed version and bindings after deployment.
5. Run non-destructive acceptance only: verify foreign-origin rejection, exact-confirmation rejection, missing/invalid bearer rejection, admin protection through mocked tests, and fail-closed behavior with missing configuration. Do not delete a real customer account as a production smoke test.
6. Enable the UI only after the backend guards and monitoring are confirmed. Monitor error rates and operation states; any `auth_delete_pending` or `needs_reconciliation` record must trigger the approved operator process, not an automatic retry or lock release.

### Proposed rollback order

1. Disable new deletion requests immediately by removing the production `SUPABASE_SERVICE_ROLE_KEY` binding (or otherwise disabling the deletion route through an approved fail-closed switch) and verify the route returns an unavailable response before any D1 cleanup or Auth call.
2. Revert the production Worker to the recorded prior version while preserving existing AI, limiter, and usage bindings.
3. Keep `account_deletion_operations` and all unresolved rows intact. Do not drop migration 0005, clear the operation ledger, or release locks as part of rollback.
4. Have the authorized operator reconcile every in-flight operation using the separately approved identity-correlation procedure before any retry, manual status change, or later re-enable.
5. Re-enable only after the cause is fixed, regression checks pass, a second operator reviews the change, and the account owner explicitly authorizes it.

The rollout and rollback order must be checked against the exact Cloudflare deployment mechanism and account controls in use at release time. This draft is not a substitute for an operator's change-management approval.


## Repeat hosted session-bound acceptance (2026-12-21)

A fresh disposable non-admin account signed in through the isolated staging acceptance page after the session-bound freshness policy was deployed. The user completed the exact destructive confirmation flow, and the page displayed **“Staging disposable account deletion was confirmed.”**

This confirms the updated hosted staging deletion flow completed through the staging Worker and Supabase Auth Admin API. The evidence available for this repeat run is the acceptance page's success message. Independent post-delete Auth inventory and target-linked Supabase/D1 row counts were not captured for this run; do not infer or claim those checks were repeated. The test used only the isolated staging project and did not target production.

## Follow-up security tests and reconciliation proposal (2026-12-21)

- Added staging Worker unit tests for a recent `amr[].timestamp` with method `oauth` when `auth_time` is absent, a missing `session_id`, and a JWT subject that differs from the Supabase-verified user. These are claim-level automated tests and do not replace a real hosted Google OAuth sign-in test.
- Added `ACCOUNT_DELETION_RECONCILIATION_DESIGN.md` with three options: retain candidate enumeration of hashed IDs as a break-glass fallback, use authenticated encryption for an operator-only correlation value, or use an approved private case-management mapping. No option is approved or implemented.
- No reversible identity field, migration, secret binding, operator endpoint, production setting, or production data change was made.



## Explicit authentication-method allowlist (2026-12-21)

Both the production-source Worker and isolated staging Worker now count AMR timestamps only for these documented interactive methods: `password`, `oauth`, `otp`, `totp`, `sso/saml`, `magiclink`. Recovery, invitation, signup, email-change, anonymous, token-refresh, and unrecognized method strings are rejected as freshness evidence. This is a fail-closed allowlist rather than a denylist, so a newly introduced provider method will require deliberate review and test coverage before it can satisfy the deletion freshness check.

Automated tests now cover accepted OAuth methods and rejection of recovery/signup/invitation/maintenance/unknown methods, as well as a Supabase-rejected bearer session. These are mocked/claim-level checks. They do not replace real hosted Google OAuth acceptance.



Supabase documentation distinguishes AMR `method` values from the Custom Access Token Hook's `authentication_method` input values. The latter may include `oauth_provider/authorization_code`, but that is not listed as an AMR method in the JWT Claims Reference and is intentionally not included in this Worker's AMR allowlist. Social provider sign-in is represented by the documented AMR method `oauth`.


The freshness parser deliberately does not coerce timestamp claim values. The newest `amr[0].timestamp` must be a positive safe-integer JSON number; a string containing digits is not treated as a valid timestamp. `auth_time` is ignored. Production and staging regression suites cover string-typed timestamps and mixed claims where a fresh `auth_time` or older password AMR must not override a newer excluded method.


## Latest-source staging deployment status

On 2026-12-21, the stricter source was uploaded to the isolated `combinze-account-deletion-staging` Worker using Cloudflare's content-only script update endpoint. The upload returned success and created active Worker version `84b386d2-ebba-40f2-967e-07039057e1b2`, at 100% traffic in deployment `35c9e6db-89e4-471a-9a3b-58b60b682150`. Post-upload inspection confirmed that the existing bindings remained present: staging `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, the protected `SUPABASE_SERVICE_ROLE_KEY` secret binding, and the same staging D1 `USAGE_DB` binding. The secret value was not read or changed. Read-back source checks confirmed the explicit AMR allowlist and strict positive safe-integer timestamp checks are present in the deployed source.

**Repeat hosted deletion acceptance against this exact latest Worker version passed on 2026-12-21.** A fresh disposable staging identity signed in through the isolated acceptance page and completed the destructive confirmation flow. The page displayed **“Staging disposable account deletion was confirmed.”** The Worker version serving 100% of staging traffic was `84b386d2-ebba-40f2-967e-07039057e1b2` (deployment `35c9e6db-89e4-471a-9a3b-58b60b682150`), which contains the strict session-bound freshness policy, explicit AMR allowlist, and strict numeric timestamp parser.

Independent read-only verification after that run found:
- Staging Supabase `auth.users`: **0 total users**, and **0** matches for the exact disposable email shown on the acceptance page.
- Staging Supabase `conversations`, `projects`, `squad_memories`, and `admin_members`: **0 rows** in each table.
- Staging D1 `account_daily_messages`: **0 rows**; `feedback_submissions`: **0 rows**.
- Staging D1 `account_deletion_operations`: the latest operation is **`complete`**, created at **2026-12-21 07:56:04 UTC** and updated at **2026-12-21 07:56:05 UTC** (02:56:05 EST, matching the phone screenshot); the ledger contains **3 complete** operations and **0 unresolved** operations.

The Worker source checks show that D1 cleanup runs before Auth deletion and that the operation is marked `complete` only after Supabase Auth Admin DELETE returns the accepted success status (HTTP 200 or idempotent 404) and the completion update succeeds. The D1 ledger intentionally stores only a purpose-prefixed hash of the user ID, so the historical operation key cannot be reverse-joined to the deleted Auth ID; however, the target email is absent from Auth, the staging Auth inventory is empty, all relevant staging user-data tables are empty, and the current operation completed at the matching test time. This is strong independent verification of the hosted staging deletion.

Latest GitHub Actions on PR head `cc95da2a78eed53f4ecf65ff625578dfa3ec6607` both completed successfully: Frontend validation run `50745451674` and Browser smoke run `50745451627`. These remain automated verification; the browser suite is synthetic.

No production Worker, production binding, secret, database, migration, or customer account was changed. The real hosted Google OAuth-provider flow remains a separate release gate; the staging acceptance page exercised password-based sign-in, not Google OAuth. The latest staging health endpoint was not re-run as part of these post-delete checks, so no new health result is claimed.

No production Worker, production binding, secret, database, migration, or customer account was changed.


## Google OAuth staging acceptance path — implemented, provider run pending (2026-12-21)

The isolated staging acceptance page now offers **Sign in with Google (staging)** in addition to the existing disposable password sign-in. The Google path uses the Supabase Auth provider authorization endpoint with a PKCE S256 challenge. Supabase Auth owns and validates its OAuth `state` during the provider callback; the page does not override or duplicate that state. The page stores only the short-lived PKCE verifier in tab-scoped `sessionStorage` across the redirect, exchanges the returned authorization code at the Supabase Auth PKCE token endpoint, and keeps the resulting access token in page memory only. It does not persist access or refresh tokens and does not use the production Supabase project.

An earlier staging version 10 (`bdd54796-9352-4a3c-aa07-b34788751025`, deployment `53721217-a81d-4a3a-820b-9434fb7c9cd4`) briefly contained a client-generated OAuth `state` parameter. That version was superseded before any real Google provider sign-in was attempted. Version 11 (`5d75a0cc-c0d1-4a0e-af5f-39d811fe5b8c`, deployment `3b1c5526-6c1b-4f56-8eec-079f33c3630c`) corrected that state handling and served 100% of staging traffic until the latest cleanup. The current staging Worker is version **12** (`c9731435-19d2-4aa4-a692-d3681ba788dc`) serving **100%** of isolated staging traffic in deployment `c26eefd7-f123-4b0f-8573-1ec0bfb775aa`, deployed at **2026-12-21 08:22:36 UTC**. Version 12 includes a small cleanup to the missing-PKCE-verifier error handling. Cloudflare's read-only version inspection confirmed the expected four staging bindings remain: `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (secret binding), `SUPABASE_URL`, and `USAGE_DB` (D1). They were carried forward using strict `inherit` binding mode; no secret values were read or resubmitted. No Google OAuth provider credentials were configured, and no real Google sign-in or deletion was attempted.

The latest executable source/test commit is `64b5c49f838d080c72e464ab0335a295a9a15aa4`. Frontend validation run `50759206308` and Browser smoke run `50759206328` both passed. The staging acceptance regression test parses the embedded page script and simulates the Google button redirect and callback: it verifies the PKCE challenge matches the same-tab verifier, the returned one-time code is sent to the Supabase PKCE token endpoint, the verifier is removed after exchange, and no access token is persisted or deletion call made. It also checks that the page does not supply its own OAuth `state`. The staging health/route-guard/acceptance-security checks in that Frontend validation job passed at **08:21:40 UTC**, before version 12 was deployed at **08:22:36 UTC**; treat those live checks as validation of the prior version 11 deployment, not a post-version-12 health check. Version 12's 100% deployment and four binding names were separately verified through read-only Cloudflare version/deployment inspection. Browser smoke tests remain synthetic and do not prove a real Google provider flow.

A real provider run still requires an authorized project owner/operator to configure the staging provider outside Git:

1. In the **staging Supabase project only**, enable the Google provider and configure its Google OAuth Client ID and Client Secret in the Supabase dashboard. Keep the client secret in the provider configuration; do not put it in this repository, a Worker binding, a screenshot, a support ticket, or chat.
2. In Google Cloud, add the staging acceptance page's origin as an authorized JavaScript origin. Add the exact Supabase callback URI displayed on the staging project's Google provider page as the authorized redirect URI.
3. In the staging Supabase Auth URL configuration, add the exact application callback URL to the redirect allowlist:
   `https://combinze-account-deletion-staging.reedyjhaddon.workers.dev/__acceptance`.
4. Open the staging acceptance page, select **Sign in with Google (staging)**, and use only a dedicated disposable Google identity intended for staging. Never use a personal or production identity. Complete the flow and confirm the page reports a verified staging session.
5. Before any destructive confirmation, the operator should verify that this is the disposable staging identity and that the page is still served by the isolated staging Worker. Only then may the exact deletion flow be exercised; inspect staging Auth, linked data, D1 cleanup, and the operation ledger independently afterward.

The Worker accepts the request only when the Supabase-verified user matches the signed JWT subject and its non-empty session ID, and the signed token contains a recent accepted interactive authentication event. A successful hosted deletion after Google sign-in therefore exercises the OAuth-provider path through the same strict session-bound freshness guard. Do not copy JWTs, access tokens, refresh tokens, verifier values, or provider credentials into chat or logs.

Provider setup and the hosted Google sign-in/deletion have **not** been performed by this code change. OAuth claim-level automated tests and static acceptance-page tests are not a substitute for that real provider run.

References: [Supabase Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Supabase PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

## Latest AMR freshness review — 2026-12-22

A defensive code review found that the earlier parser collected every allowed AMR timestamp and also accepted auth_time independently. That could allow a recent auth_time or an older allowed password entry to override a newer recovery or token_refresh AMR event.

Both the production-source and staging Worker drafts have now been tightened:
- Require a non-empty signed AMR array and evaluate only amr[0], the most recent entry.
- Require that entry's method to be in the approved interactive allowlist and its timestamp to be a positive safe-integer JSON number.
- Ignore auth_time, iat, account-wide last_sign_in_at, and all older AMR entries for deletion freshness.
- Fail closed when AMR is missing, empty, malformed, stale, future-dated, or uses a disallowed method.

Regression tests were added in both production-source and staging test suites for a fresh auth_time combined with a newer recovery or token_refresh event, and for an auth_time-only token. The static validator now checks the first-entry-only policy and requires those tests. CI must pass on the updated branch before treating this code review as complete. This is source-only work on PR #185; no deployed Worker was changed.

The implementation follows Supabase's documented AMR model: its JWT AMR contains method/timestamp records, and Supabase documents the most recent AMR entry as the one to inspect. References: https://supabase.com/docs/guides/auth/jwt-fields and https://supabase.com/docs/guides/auth/auth-mfa.

## Worker exception-log redaction update — 2026-12-22

The account-deletion change also needs to preserve the Worker logging guard. The current PR #185 source branch now includes:

- A review of all **46** `console.error` calls in its updated `worker.js`.
- Removal of **42** raw caught-exception arguments across the existing router and new account-deletion route.
- Retention of one explicitly allowlisted `ph.status` metadata argument and three static-message-only calls.
- The static validator from PR #188, added as `scripts/validate-worker-error-logging.mjs`, and a required invocation from the Frontend validation workflow.

The new account-deletion route accounted for **11 additional caught-exception arguments** beyond the 31 inherited router arguments. The update replaces raw exception objects with static operation-specific messages; it does not change endpoint responses, D1 state transitions or deletion behavior.

This change is source-only on the PR #185 branch. No deployed Worker was changed. The latest inspected PR #185 head at this recheck is `00f51c8726752ff8ead7a6d1311455cd1cd00277`. A read-only re-audit of that exact head still finds 46 `console.error` calls and zero invalid argument lists under the shared static-message/allowlisted-status rule; the validator file and workflow invocation are present. The connected GitHub workflow query returned no run for this head, so the new validator is **not independently CI-verified**. GitHub currently reports the PR as not mergeable; resolve its mergeability/base-branch state before integration.

**Integration warning:** PR #188 separately changes the production-router `worker.js` based on `main`. PR #185 is based on `polish/first-public-beta-ui` and contains the new deletion route plus the same logging redaction. Reconcile the exact file diff when these branches are integrated; do not overwrite the newer deletion route with the PR #188 base file or revert the redaction when the route is promoted.
