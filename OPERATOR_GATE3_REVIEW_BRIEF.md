# Combinze beta — Gate 3 operator review brief

**Purpose:** A short companion to `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`. Use this page to organize the responsible operator's full review. The detailed checklist contains the supporting technical observations and limitations.

**Status:** Review is welcomed and the responsible operator has agreed to review the full set of topics. The individual outcomes below remain **pending** until the relevant decision is made and recorded in Section 27 of the detailed checklist.

This brief is internal only. It is not a Privacy Policy, Terms of Service, legal advice, release approval, or authorization to change production.

## What needs review

| Ref. | Review / decision | What needs to be confirmed |
|---|---|---|
| D1 | Operator, contact and audience | Legal operator identity; monitored privacy/support contact; intended audience and age eligibility, with qualified review of any guardian requirements. |
| D2 | Providers and retention | Actual provider roles, account plans/terms, storage locations, retention and deletion behavior across Supabase, Cloudflare, PostHog and Workers AI. Record unknowns instead of guessing. |
| D3 | Account-wide deletion | End-to-end user deletion approach, including production D1 usage/feedback records and residual copies in backups, logs and third-party systems. The current production UI does not offer complete account deletion. |
| D4 | Analytics and consent | Reconcile current deployed analytics capture with the intended consent/opt-out approach. Draft PR #186 is not deployed; do not describe a production consent gate as live. |
| D5 | Legacy Maker / specialists | Choose whether the publicly addressable legacy Maker entry point and specialist Workers should be secured with real caller authentication, disabled, or retired. Origin checks alone are not authentication. |
| D6 | Exception-log redaction | Review draft PR #188. It covers the production router's `worker.js`; it does not cover the staging account-deletion Worker or legacy Maker/specialists. |
| D7 | PostHog warnings and domain | Confirm the exact owned domain before configuring PostHog Authorized URLs; separately triage the reverse-proxy warning. Authorized URLs are not analytics consent. |
| D8 | Independent backups | Select an off-platform backup and restore-test plan. The inspected Supabase Free projects do not receive automatic daily database backups; D1 Time Travel is not an independent backup. |
| D9 | Public policy approval | Review completed Privacy Policy and Terms against actual service behavior and applicable jurisdictions with a qualified legal reviewer; approve publication only after that review. |

## Separate critical security gate — production database permissions

Any proposed production database privilege remediation must have its own specific review: exact project/objects/roles, intended change, reason, impact/risk, tested rollback/recovery plan, and explicit authorization for that change. A general agreement to review the project, approval of a different item, or passing CI is **not** authorization to mutate production databases.

## Current technical work and review links

- **Gate 3 internal checklist and decision record:** [PR #187](https://github.com/aniable77/ai-squad/pull/187)
- **Consent-first beta UI implementation (draft; not deployed):** [PR #186](https://github.com/aniable77/ai-squad/pull/186)
- **Production-router exception-log redaction (draft; not deployed):** [PR #188](https://github.com/aniable77/ai-squad/pull/188)
- **Other Worker redaction snapshots (review-only; not deployed):** [PR #189](https://github.com/aniable77/ai-squad/pull/189)

All four PRs #186–#189 are open, draft and unmerged at the time this brief was prepared. No production settings, database privileges, Worker deployments, or public policy pages are changed by this brief.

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
