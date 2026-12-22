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

All three PRs are draft and unmerged at the time this brief was prepared. No production settings, database privileges, Worker deployments, or public policy pages are changed by this brief.

## How to record decisions

For each D1–D9 item, record one of: **Pending**, **Approved**, **Declined**, or **Deferred**. Include the decision, any conditions or remaining work, supporting evidence/reference, reviewer, and date in Section 27 of `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`.

Do not mark a topic approved merely because it was discussed. Preserve unresolved questions and uncertainty.

## Release disposition

**Gate 3 remains NOT READY FOR PUBLICATION.** A review agreement is permission to conduct the review; it is not a legal conclusion, a completed implementation, or blanket permission to merge, deploy, publish, change provider settings, or alter production database permissions.

## Latest technical evidence — account-wide Worker error logging

A read-only scan of all **11 deployed Workers** found **117 `console.error` calls**, including **90 calls that pass caught exception objects** across nine Workers. The three router Workers each have one additional dynamic `ph.status` metadata argument. Two Workers had no console calls.

Important deployment caveat: the deployed production router and both staging router/chat Workers are not exact source matches for the repository's PR #188 `worker.js`, even after line-ending normalization. PR #188 therefore must not be uploaded unchanged. Its latest checked CI run passed, but source reconciliation is required before any deployment.

The detailed Worker-by-Worker results, source mismatch evidence and next steps are in Section 28 of the technical checklist. This scan was read-only; no Worker was modified. D6 remains pending. PR #188 is a repository-side improvement, not a completed account-wide logging fix.
