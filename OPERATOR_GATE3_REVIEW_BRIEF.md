# Combinze first-public-beta — Gate 3 operator review brief

**INTERNAL REVIEW ONLY — NOT LEGAL ADVICE, NOT PUBLIC POLICY, NOT RELEASE AUTHORIZATION**

Updated 2026-12-22 from current PR heads, current source checks, and read-only production/staging provider readbacks. Use the consolidated [operator decision packet in PR #196](https://github.com/aniable77/ai-squad/pull/196) as the short action checklist; this document and the detailed requirements register provide supporting evidence.

The project owner reports that the responsible operator reviewed and approved the materials sent to them, including the handoff. That report is not independently verified in this repository and is not a formal signed decision record. Reviewer identity/role, date, conditions and individual D1–D9 outcomes remain pending. Qualified privacy/legal review remains separate.

## 1. What needs an explicit operator decision

Record each D1–D9 item as **Pending**, **Approved**, **Declined** or **Deferred**, with decision, conditions, evidence, reviewer and date in Section 27 of `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`. Do not treat a general agreement or a single “yes” as approval for unrelated production changes.

| Ref. | Review / decision | What must be confirmed |
|---|---|---|
| D1 — Operator, contact and audience | Legal operator/entity; monitored privacy/support/security contact; jurisdiction; intended audience; minimum age and guardian process with qualified review. |
| D2 — Providers, retention and rights | Actual provider roles, models/subprocessors, account plans/terms, processing locations, retention/deletion and data-rights process across Supabase, Cloudflare Workers/D1/logs/Time Travel, PostHog and Workers AI. Unknowns must remain explicit. |
| D3 — Account-wide deletion | Decide whether deletion is required for this beta or is deferred until the guarded workflow is fully accepted. Current integration draft is [PR #192](https://github.com/aniable77/ai-squad/pull/192), stacked on the consent-first beta. Its exact-head Frontend validation and Chromium browser smoke passed, but its browser tests intercept Supabase/Worker requests and use synthetic data. The deployed staging deletion Worker has not been updated to the newest AMR/logging source, and hosted Google OAuth deletion acceptance remains outstanding. The older [PR #185](https://github.com/aniable77/ai-squad/pull/185) is a historical, non-mergeable source proposal; do not merge or retarget it. Decide the all-admin blocking rule, shared `CHAT_LIMITER` capacity, operation-ledger correlation/retention, protected service-role configuration, backup/rollback and exact release scope. |
| D4 — Analytics and consent | Decide whether optional analytics is needed. Current [PR #186](https://github.com/aniable77/ai-squad/pull/186) now defers creating/requesting the PostHog SDK asset until an explicit or previously saved `granted` choice; pending, denied or unreadable consent makes no SDK asset/event/feature-flag request. This is the current draft source, not production behavior. Production `main` still has the legacy no-consent-gate client. Review GeoIP, app URL authorization, cohort/test-account handling, provider asset requests after consent, retention, age/consent basis and legal disclosure. |
| D5 — Legacy Maker / specialists | Choose secure, retire after dependency verification, or temporarily restrict the Maker and four specialists. The Maker does not verify a Supabase user session; an Origin check and isolate-local limiter are not authentication or durable global limits. The specialist endpoints require the internal token but do not verify end-user sessions. The current main frontend does not reference the five Worker names; a short metrics window does not prove non-use. |
| D6 — Worker exception-log redaction | Review [PR #188](https://github.com/aniable77/ai-squad/pull/188) for the main-based production-router patch and [PR #189](https://github.com/aniable77/ai-squad/pull/189) for eight review-only Worker snapshots. The prior account-wide audit found 111 caught-exception arguments across nine deployed Workers. PR #188 removes 31 on the production router; PR #189 removes 80 across eight snapshot files. PR #192 also includes static-only logging in its beta/account-deletion source. None of these repository drafts deploys the live Workers. A separate live readback on 2026-12-22 of `combinze-account-deletion-staging` found 15 `console.error` calls, 12 of which pass a caught error/reconciliation exception object, with 100% sampled persisted invocation logs and query-string redaction **disabled**. PR #189 includes a redacted review-only snapshot of this Worker and validates it, but does not change the deployed Worker or its query-string setting. PR #188 does not cover this Worker. Reconcile overlapping `worker.js` sources and review each deployed Worker/version before any separately authorized rollout. |
| D7 — PostHog domain and warnings | The live PostHog Authorized URLs list is empty. Confirm ownership of the exact production app origin before adding it. Triage the reverse-proxy warning separately; Authorized URLs are not analytics consent. |
| D8 — Independent backup and restore | Approve a destination, encryption/access controls, retention, cadence, RPO/RTO, export window and isolated restore drill. The connected Supabase org is Free; no off-site export was verified. Cloudflare R2 is not enabled and no Workflow is configured. D1 exports can temporarily interrupt query service. Provider Time Travel is not a substitute for a separate off-account copy. |
| D9 — Public policy approval | Review the refreshed Privacy Notice and Terms in [PR #195](https://github.com/aniable77/ai-squad/pull/195) against exact deployed behavior and applicable jurisdictions, with a qualified privacy/legal reviewer. The drafts remain internal-only and are not linked from the public app. |

## 2. Separate critical production database security gate

Production database privilege remediation is a separate critical security gate, not an automatic consequence of approving Gate 3.

A read-only 2026-12-22 comparison found:

- Production `conversations` and `projects`: `authenticated` has row CRUD plus TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN.
- Production `squad_memories`: both `anon` and `authenticated` have row CRUD plus TRUNCATE, REFERENCES, TRIGGER and MAINTAIN.
- Production `app_control`: the intended anon SELECT/authenticated SELECT+UPDATE grants are present, but both client roles also have MAINTAIN.
- Production `username_signup_attempts`: no direct anon/authenticated table grants, but both roles have USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`.
- Staging has the intended least-privilege client grants on the comparable tables; client roles have no TRUNCATE, REFERENCES, TRIGGER or MAINTAIN on the user-data tables. The signup-attempt table/sequence is not present in staging.

All six production application tables have RLS enabled. RLS does not constrain non-row-level privileges such as TRUNCATE or MAINTAIN. The four prepared migrations on PR #186 remove broad client grants and restore only required application grants; staging migration history and effective privilege reads confirm the intended pattern there. Production migration history does not include them, and no production migration has been applied.

Before any production execution, the responsible operator/database owner must review the exact migration sequence, confirm a recoverable backup and rollback plan, authorize the exact project and change window, and verify effective privileges plus application regression behavior after execution. Do not alter or impersonate Supabase's managed `supabase_admin` role. A general Gate 3 review or a green CI run is not authorization for production SQL.

Detailed SQL and review notes: [SECURITY_PRIVILEGE_REMEDIATION_REVIEW.md](https://github.com/aniable77/ai-squad/blob/polish/first-public-beta-ui/SECURITY_PRIVILEGE_REMEDIATION_REVIEW.md).

## 3. Other production operational decision

The live production `username-signup` Edge Function is ACTIVE at version 3 and does not contain the proposed beta-pause guard. Staging is ACTIVE at version 6 with `USERNAME_SIGNUPS_ENABLED = false`; the current PR #186 source contains the same pause guard. The responsible operator must decide whether to deploy the pause to production and coordinate the exact function update plus a safe post-deploy test showing new username signup is paused while existing-account login still works. No production function deployment or signup request was performed in this review.

The production Supabase security readback currently reports a separate leaked-password protection warning. The connected plan limits this control; do not upgrade a plan or enable paid features without an explicit account-holder decision.

## 4. Current technical work and exact CI evidence

| PR | Scope | Current state and exact evidence | Boundary |
|---|---|---|---|
| [#186](https://github.com/aniable77/ai-squad/pull/186) | Consent-first beta app | Draft; head `f5cd70a63a20299d4851c74d6921fc342311c5cb`; Frontend run 51182735039, staging artifact run 51182734961, Chromium run 51182734991 — all passed. | Not merged/deployed; production `main` remains legacy analytics and current production signup function remains unpaused. |
| [#192](https://github.com/aniable77/ai-squad/pull/192) | Guarded account deletion integration | Draft; head `47845de2fa6829cf8414dd7bffd3560a85349017`; Frontend run 50959994894 and Chromium run 50959994870 — both passed. | Synthetic/mock tests; not a live deletion acceptance for the current integrated source; staging Worker parity and Google OAuth acceptance remain. |
| [#193](https://github.com/aniable77/ai-squad/pull/193) | Default-off recurring billing scaffold | Draft; head `a071d605cd1605a0d8050bbcfd27e6af52f12f32`; billing run 51180930792 and Frontend run 51180930810 — both passed; targeted disposable-PostgreSQL checks passed. | No Stripe sandbox acceptance, product/price/payment, production migration or entitlement lifecycle. Billing is not required for this free-first beta. |
| [#195](https://github.com/aniable77/ai-squad/pull/195) | Refreshed Privacy & Terms drafts | Draft; head `80cb963d6f38d85aa09d56443122fec38eacec35`; Frontend/legal-artifact run 51187362103 — passed. | Internal-only drafts; operator facts and qualified review remain outstanding. |
| [#196](https://github.com/aniable77/ai-squad/pull/196) | Consolidated launch-readiness and operator packet | Draft; head `1b4bb5d10486cd9a37794a22110420312780ab0b` passed Frontend validation run 51189017846 (run #1503). | Documentation only; does not itself authorize release. |
| [#188](https://github.com/aniable77/ai-squad/pull/188) | Production router exception-log source patch | Draft; recorded source validator passed. | Not deployed to the live Worker. |
| [#189](https://github.com/aniable77/ai-squad/pull/189) | Eight other Worker redaction snapshots | Draft; recorded source/snapshot checks passed. | Review-only snapshots; no deployment artifacts or live Worker changes. |
| [#187](https://github.com/aniable77/ai-squad/pull/187) | Gate 3 supporting review documents | Draft; the current supporting checklist/brief revision before this note, head `169dc3860be197e74945484d0e79a8712188cf22`, passed Frontend validation run 51188818068 (run #1500). This brief update is documentation-only. | Internal-only supporting materials; latest canonical public-facing legal drafts are in #195. |

## 5. Supporting review material

- [Consolidated operator decision packet](https://github.com/aniable77/ai-squad/blob/docs/launch-readiness-dec22-current-gates/OPERATOR_DECISION_PACKET.md)
- [Detailed Gate 3 requirements and decision register](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md)
- [Backup and restore review design](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/BACKUP_AND_RESTORE_REVIEW_DESIGN.md)
- [Legacy Worker disposition review](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/LEGACY_WORKER_DISPOSITION_REVIEW.md)
- [Account-deletion production review design](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/ACCOUNT_DELETION_PRODUCTION_REVIEW_DESIGN.md)
- [PR #185 source-branch integration review](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md)

## 6. How to record the operator's decisions

For each item D1–D9, record **Pending / Approved / Declined / Deferred**, the specific decision, conditions, evidence/reference, reviewer and date in Section 27 of the detailed checklist. Do not mark an item approved because it was discussed or because the operator agreed to review it.

The production database permission change and production username-signup deployment require separate explicit change authorization. Qualified privacy/legal review is a distinct sign-off. Neither a blanket operator “yes” nor passing CI can substitute for these.

## 7. Release disposition

**Gate 3 remains NOT READY FOR PUBLICATION. Overall production release remains NO-GO / NOT AUTHORIZED.**

No production database migration, Edge Function/Worker deployment, PostHog setting change, public policy publication, Stripe activation, Pages deployment or user-data operation was performed by this review.


## D6 — staging account-deletion Worker exact logging/settings readback (2026-12-22)

A read-only Cloudflare API readback of the deployed `combinze-account-deletion-staging` Worker confirms Observability enabled, 100% head sampling, persistent invocation logs enabled, query-string redaction disabled, and tracing disabled. Source inspection found 15 `console.error` calls, including 12 caught error/reconciliation-object arguments across `e`, `reconcileError`, and `releaseError`. The affected paths include Auth verification, D1 limiter/lock/cleanup, uncertain Auth outcome, completion recording, and request-body reading.

This is a separate issue from the main production-router patch in PR #188. PR #188 is a draft, unmerged, undeployed. PR #187 contains review/design docs, not a live fix for the staging Worker. PR #189 contains review-only snapshots; it does not change the deployed staging Worker. The staging Worker has the expected staging Supabase and D1 bindings plus a protected staging service-role secret binding; no secret value was read. Do not point it at production or reuse its credentials.

Before further hosted deletion acceptance involving personal data, separately remove raw exception-object logging and enable query-string redaction through a reviewed exact-version change, then verify the deployed Worker source and settings. Do not inspect or copy raw visitor logs. No Worker code/settings/bindings/secrets/database records were modified during this readback.
