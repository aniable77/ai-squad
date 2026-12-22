# Combinze beta — Gate 3 operator review brief

**Purpose:** A short companion to `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`. Use this page to organize the responsible operator's full review. The detailed checklist contains the supporting technical observations and limitations.

**Status:** Review is welcomed and the responsible operator has agreed to review the full set of topics. The individual outcomes below remain **pending** until the relevant decision is made and recorded in Section 27 of the detailed checklist.

This brief is internal only. It is not a Privacy Policy, Terms of Service, legal advice, release approval, or authorization to change production.

## What needs review

| Ref. | Review / decision | What needs to be confirmed |
|---|---|---|
| D1 | Operator, contact and audience | Legal operator identity; monitored privacy/support contact; intended audience and age eligibility, with qualified review of any guardian requirements. |
| D2 | Providers and retention | Actual provider roles, account plans/terms, storage locations, retention and deletion behavior across Supabase, Cloudflare, PostHog and Workers AI. Record unknowns instead of guessing. |
| D3 | Account-wide deletion | Review the guarded implementation prototype in PR #185 and its successful disposable-account staging acceptance. Decide remaining real Google OAuth verification, all-admin blocking, operation-reference reconciliation, completed-record retention, production migrations/configuration, backup/rollback and provider-copy limits. Production still has no deployed deletion route. |
| D4 | Analytics and consent | Review current live PostHog settings and draft PR #186. Its current head has passing frontend validation, browser smoke and staging artifact checks, but remains unmerged/undeployed. The SDK asset loads before consent while event capture remains opted out. Approve provider asset/CDN disclosure, age/consent approach, Authorized URLs and production release verification. |
| D5 | Legacy Maker / specialists | Review [LEGACY_WORKER_DISPOSITION_REVIEW.md](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/LEGACY_WORKER_DISPOSITION_REVIEW.md). Choose whether to secure, retire after dependency verification, or temporarily restrict the Maker and four specialists. The Maker does not verify a Supabase user session; an Origin check and isolate-local limiter are not authentication or durable global limits. |
| D6 | Exception-log redaction | Review PR #188 (main-based router), PR #189 (eight review-only Worker snapshots), and PR #185's beta-branch router file, which now redacts 42 caught-exception arguments across the deletion route and existing router. Reconcile overlapping `worker.js` edits and confirm the new PR #185 validator's CI result. |
| D7 | PostHog warnings and domain | Confirm the exact owned domain before configuring PostHog Authorized URLs; separately triage the reverse-proxy warning. Authorized URLs are not analytics consent. |
| D8 | Independent backups | Review [BACKUP_AND_RESTORE_REVIEW_DESIGN.md](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/BACKUP_AND_RESTORE_REVIEW_DESIGN.md). The connected Supabase org is Free; no off-site export was verified, Cloudflare R2 is not enabled, no Workflow is configured, and D1 export can temporarily interrupt queries. Approve a destination, encryption/access, retention, cadence, RPO/RTO and isolated restore drill. |
| D9 | Public policy approval | Review completed Privacy Policy and Terms against actual service behavior and applicable jurisdictions with a qualified legal reviewer; approve publication only after that review. |

## Separate critical security gate — production database permissions

Any proposed production database privilege remediation must have its own specific review: exact project/objects/roles, intended change, reason, impact/risk, tested rollback/recovery plan, and explicit authorization for that change. A general agreement to review the project, approval of a different item, or passing CI is **not** authorization to mutate production databases.

## Current technical work and review links

- **Gate 3 internal checklist and decision record:** [PR #187](https://github.com/aniable77/ai-squad/pull/187)
- **Consent-first beta UI implementation (draft; not deployed):** [PR #186](https://github.com/aniable77/ai-squad/pull/186)
- **Production-router exception-log redaction (draft; not deployed):** [PR #188](https://github.com/aniable77/ai-squad/pull/188)
- **Other Worker redaction snapshots (review-only; not deployed):** [PR #189](https://github.com/aniable77/ai-squad/pull/189)

All four PRs #186–#189 are open, draft and unmerged at the time this brief was prepared.
- **Account-deletion implementation prototype with hosted staging acceptance (draft; production not deployed):** [PR #185](https://github.com/aniable77/ai-squad/pull/185)
- **Account-deletion implementation runbook (draft):** [PR #145](https://github.com/aniable77/ai-squad/pull/145)

PRs #185–#189 are separate draft workstreams and remain unmerged. PR #185 is based on the beta branch rather than main; its staged disposable-account success does not authorize a production release. No production settings, database privileges, Worker deployments, or public policy pages are changed by this brief.

## How to record decisions

For each D1–D9 item, record one of: **Pending**, **Approved**, **Declined**, or **Deferred**. Include the decision, any conditions or remaining work, supporting evidence/reference, reviewer, and date in Section 27 of `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`.

Do not mark a topic approved merely because it was discussed. Preserve unresolved questions and uncertainty.

## Release disposition

**Gate 3 remains NOT READY FOR PUBLICATION.** A review agreement is permission to conduct the review; it is not a legal conclusion, a completed implementation, or blanket permission to merge, deploy, publish, change provider settings, or alter production database permissions.

## Latest technical evidence — account-wide Worker error logging

A read-only scan of all **11 deployed Workers** found **117 `console.error` calls**, including **111 calls that pass caught exception objects** across nine Workers. Three separate router Workers each retain one `ph.status` HTTP-status metadata argument; three account-deletion staging calls use static messages only. Two Workers had no console calls.

- The production Agent Router matches repository `main/worker.js` exactly. Draft [PR #188](https://github.com/aniable77/ai-squad/pull/188) prepares the production-router redaction for 31 caught-exception arguments and keeps the allowlisted status field. Its CI run passed, but it is not deployed.
- Draft [PR #189](https://github.com/aniable77/ai-squad/pull/189) adds eight review-only redacted snapshots for the other affected Workers. It removes 80 caught-exception arguments and includes syntax/log validation. The snapshots are not deployment artifacts.

The detailed Worker-by-Worker results and limitations are in Section 28 of the technical checklist. The staging Worker versions differ from production and must be reviewed separately. D6 remains pending; no deployed Worker has been changed by this audit.

## Draft policy documents — internal review only

Two working drafts are now included in the Gate 3 review branch:

- `ACCOUNT_DELETION_PRODUCTION_REVIEW_DESIGN.md` — internal D3 design and acceptance-test proposal for a future production account-deletion workflow. It is not implemented and does not authorize production changes.
- `PRIVACY_POLICY_WORKING_DRAFT_NOT_FOR_PUBLICATION.md` — source-backed draft covering data categories, AI/provider processing, browser and synced data, analytics, retention, user controls and outstanding verification.
- `TERMS_OF_SERVICE_WORKING_DRAFT_NOT_FOR_PUBLICATION.md` — working draft covering eligibility, accounts, service scope, user content/output, AI limitations, acceptable use, payments and legal terms requiring qualified review.

Both are prominently marked **NOT FOR PUBLICATION**. Operator identity/contact, audience/age rules, retention, legal positions, user-content licensing, payment terms and jurisdiction-specific provisions remain placeholders or explicit review decisions. These documents are not linked in the public app and are not included in the Pages public-file allowlist.

## Latest technical evidence — PostHog privacy and consent

The latest read-only PostHog project readback (2026-12-22) reports IP anonymization enabled, project console/performance capture disabled, DOM autocapture opted out, and session recording disabled. The Authorized URLs list is still empty and needs the operator to confirm the owned production origin before configuration.

Draft PR #186 implements event capture opt-out by default, with pageviews and reviewed custom events only after explicit consent. The SDK script itself loads before consent, while event capture remains opted out; the reviewer should assess provider asset/CDN request metadata separately from analytics events. PR #186 is draft and undeployed, so the production site is not yet consent-gated. Section 29 of the detailed checklist records the current settings and this distinction.


## Latest technical evidence — account deletion prototype

Draft [PR #185](https://github.com/aniable77/ai-squad/pull/185) contains a guarded self-service account-deletion implementation, but it targets the beta branch and has not been merged or deployed to production. The draft source includes a five-minute session-bound authentication freshness requirement, verified caller identity, all-admin blocking, account-keyed D1 cleanup, durable operation states, Supabase Auth completion checks and account-scoped browser cleanup.

A disposable non-admin staging account was successfully deleted using the strict session-bound policy. Independent read-only checks recorded empty staging Auth/user-data and linked D1 cleanup tables, plus a completed operation record. Latest recorded frontend validation and Chromium browser smoke runs passed. A real hosted Google OAuth sign-in/deletion test remains outstanding; the staging acceptance page's PKCE flow is currently covered only by regression/simulation tests.

Remaining D3 decisions include the completed-operation retention period, a privacy-reviewed way to correlate unresolved operation references to the Auth subject, real Google OAuth provider verification, production migration 0005 and protected service-role configuration, review of the production shared CHAT_LIMITER policy, and explicit backup/rollback/release authorization. The separate reconciliation-identity proposal is not approved. See the full technical update in Section 22 and the production review design in `ACCOUNT_DELETION_PRODUCTION_REVIEW_DESIGN.md`.

## Latest technical evidence — PR #185 Worker logging

Draft PR #185's beta-branch `worker.js` now has 46 `console.error` call sites: 42 caught-exception arguments have been removed, one allowlisted `ph.status` field retained, and three static-message-only calls left unchanged. The 11 new exception arguments introduced by the account-deletion route are included. PR #185 now invokes the static logger validator used by PR #188 in its frontend validation workflow.

The update is source-only and has not changed any deployed Worker. The latest inspected PR #185 head is `00f51c8726752ff8ead7a6d1311455cd1cd00277`. A read-only re-audit of that exact source still finds 46 `console.error` calls and zero invalid argument lists; the validator is present and invoked by the branch workflow, but no Actions run was returned for this head, so the new validator is not independently CI-verified. GitHub currently reports PR #185 as not mergeable. PR #185 and PR #188 edit `worker.js` from different base branches; reconcile their source diffs and resolve the PR base/mergeability state before integration, so the deletion route is not overwritten and raw exception logging is not reintroduced.

## Latest retention verification

The latest PostHog event-retention readback confirms a 12-month configured default and a 12-month plan maximum, with no project- or organization-level override. The API also returns a null `next_deletion_on`, so the exact next event-deletion date is not established; do not promise a precise expiry. The Privacy Notice draft now discloses this known analytics setting separately from the still-unknown retention of app data, backups, D1, logs and AI provider processing. See Section 31 of the detailed checklist.


## Latest technical evidence — D8 backups

The latest read-only inventory confirms the Supabase Combinze organization is on the Free plan, with healthy production/staging projects; the provider documentation says Free does not receive automatic daily database backups and recommends manual CLI exports with off-site storage. The Cloudflare account contains three production-storage D1 databases, but R2 is not enabled and no Cloudflare Workflow is configured. The Cloudflare Workers plan is unverified, so the D1 Time Travel window (7 days Free / 30 days Paid) is not yet confirmed for Combinze.

Current D1 export APIs can temporarily take the selected database out of query service while the export runs, so a backup window and one-at-a-time process must be planned. No export, off-site upload, schedule or restore was performed. Full details and a restore acceptance checklist are in `BACKUP_AND_RESTORE_REVIEW_DESIGN.md`. D8 remains pending until an independent copy and isolated restore drill are evidenced.

## Latest account-deletion prototype review

A new defensive review of draft PR #185 found that its previous freshness parser could accept a recent auth_time or an older allowed AMR entry even when the latest AMR event was recovery or token refresh. The PR #185 source branch has now been tightened to require only the first (most recent) AMR entry, with an allowlisted interactive method and a fresh numeric timestamp; auth_time is ignored. Production-source and staging regression tests and the static validator were updated for the mixed-claim cases.

**Verification is still pending:** the latest connected GitHub workflow query returned no CI run for the updated PR #185 head. The PR remains draft and reports mergeable=false against its base branch, so its overlapping worker.js edits must be reconciled before integration. The staging Worker currently deployed has not been updated with this newest parser. No Worker deployment or production data change occurred. See Section 34 of the detailed checklist.


## Latest verified PR and CI status — 2026-12-22

- [PR #192](https://github.com/aniable77/ai-squad/pull/192) is the current refreshed account-deletion integration review, open/draft and currently reported mergeable. It is based on the latest beta tip. At the moment of this update, its Frontend validation and Chromium browser smoke are running; their own results must be checked before calling the new integration fully validated.
- [PR #191](https://github.com/aniable77/ai-squad/pull/191) is an earlier integration attempt. Its Frontend validation #1342 and Chromium browser smoke #810 passed, but the beta base advanced afterward; use PR #192 instead.
- [PR #190](https://github.com/aniable77/ai-squad/pull/190) is closed and unmerged as superseded by PR #191.
- [PR #185](https://github.com/aniable77/ai-squad/pull/185) remains open/draft, not mergeable, and untouched as the historical source proposal. Do not merge or retarget it.
- [PR #187](https://github.com/aniable77/ai-squad/pull/187) remains open/draft and mergeable; its last recorded Frontend validation #1308 passed on an earlier docs head. These current docs edits will trigger a new validation run; check its exact head before reporting a final result.
- [PR #186](https://github.com/aniable77/ai-squad/pull/186) remains open/draft and undeployed; its recorded Frontend, Chromium and staging artifact workflows passed on its earlier head.
- [PR #188](https://github.com/aniable77/ai-squad/pull/188) remains open/draft; its recorded production-router logging validation passed.
- [PR #189](https://github.com/aniable77/ai-squad/pull/189) remains open/draft; its recorded Worker snapshot and Frontend validation workflows passed.
- [PR #1](https://github.com/aniable77/ai-squad/pull/1) remains open/draft; its scaffold CI is green, but business model, lifecycle and production activation remain undecided/incomplete.

All work remains draft/unmerged except the superseded PR #190, which is closed without merge. No production migration, Worker deployment, Supabase/Cloudflare/PostHog setting change, Stripe activation, or Pages deployment occurred. Passing CI is not a substitute for operator review or exact release authorization.
