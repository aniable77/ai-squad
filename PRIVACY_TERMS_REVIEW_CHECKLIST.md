# Combinze Privacy & Terms — internal review checklist

**INTERNAL REVIEW AID — NOT LEGAL ADVICE — NOT FOR PUBLICATION**

This checklist tracks engineering evidence and decisions that must be supplied by the responsible adult/operator and reviewed by qualified privacy/legal counsel. A checked engineering item is not legal approval. Do not link either draft, ask users to accept it, or describe it as effective until the release conditions at the end are met.

**Reported operator review — 2026-12-22:** The project owner reports that the responsible operator reviewed and approved all materials sent to them, including the operator handoff. This is user-reported and is recorded in the handoff; the formal reviewer identity/role, review date, and any conditions are not verified in this repository. This does not constitute qualified privacy/legal approval of the completed policies or implementation.

## Current engineering facts (recheck before approval)

- Privacy Notice and Terms remain review drafts in PR #195. Their operator, jurisdiction, age, retention, content-rights, consumer-protection, and legal-review placeholders are intentionally unresolved.
- PostHog project 772685 currently reports raw client IP discard enabled, project console-log capture disabled, project performance capture disabled, autocapture opted out, and Session Replay disabled. The authorized app URL list is still empty. IP discard does not necessarily remove approximate location processing: PostHog documents that GeoIP enrichment may use the IP before it is discarded. The current project API response did not expose the GeoIP transformation state; confirm it and review whether location enrichment is needed. IP discard does not rewrite historical events.
- PR #186 contains the proposed consent-first browser implementation, but it is still a draft and is not the production Pages build. The SDK asset request and initialization are now deferred until an explicit or previously saved `granted` choice. Pending, denied, or unavailable consent is tested to produce no PostHog SDK asset, event, or feature-flag request. After a grant the SDK initializes opted out, then opts in and emits one manual pageview while retaining `capture_pageleave: true` for page-exit events. The production `main` bundle still has the older pageview/performance configuration until an authorized release.
- **Post-grant provider request:** after a visitor grants optional analytics, the browser fetches the PostHog JavaScript asset from the project's asset host and later sends the reviewed analytics events. Vendor-side request metadata/logging and retention for that post-grant asset request still need verification with PostHog and the qualified reviewer. The revised mocked browser test verifies that no asset request occurs before consent and one is triggered after opt-in; it does not establish vendor-side retention or legal sufficiency.
- The browser consent decision is stored per origin in local storage; it is not an account-wide or cross-device consent record. Staging does not receive the production PostHog credentials.
- Account deletion remains a separate guarded prototype in PR #185, not a deployed user-facing service. Do not promise complete or immediate erasure.
- Squad memory stores user-approved notes up to 500 characters. Guest notes remain local; signed-in notes synchronize with Supabase public.squad_memories, linked to the Auth user ID. Browser chat/project exports omit these notes; a full account-level access/export process is not verified.
- Critical production security finding: although squad_memories has owner-scoped RLS, direct production grants let anon use table operations including TRUNCATE, and authenticated also has TRUNCATE. RLS does not protect against TRUNCATE. The hardening migration is draft-only and has not been applied to production; do not treat this as resolved.
- The Cloudflare D1 usage ledger separately stores signed-in quota rows keyed by Supabase Auth user ID and guest quota rows keyed by a SHA-256 digest of source IP; feedback rows store Auth user ID, category, rating, message, and timestamp. Daily aggregates and 5xx endpoint/status error rows are also stored in D1. The reviewed Router has no scheduled D1 retention cleanup or per-user D1 deletion route; retention and rights handling remain open.
- The production Agent Router has Workers Observability, persistent invocation logs, and 100% head sampling enabled; query-string redaction is enabled, traces and Logpush disabled. Cloudflare docs state a maximum Workers Logs retention of 7 days, but effective plan/account retention needs verification. Production D1 reports backend version `production`, running region `ENAM`, and jurisdiction unset; Cloudflare documents automatic Time Travel windows of 7 days (Free) or 30 days (Paid), and this account's applicable window is unknown.
- Billing remains inactive. PR #193 is the current monthly-subscription scaffold with a default-off switch; there is no approved payment offer, live checkout, or production payment acceptance.

## Required operator and legal decisions

| Area | Required evidence or decision | Status |
|---|---|---|
| Operator identity | Legal operator/person or entity, monitored privacy/support contact, mailing address, and escalation route. | **Open — operator must supply** |
| Jurisdiction | Applicable jurisdiction, governing law, consumer/privacy obligations, and effective date. | **Open — qualified review** |
| Audience and age | Intended audience, minimum age, guardian-consent approach, and age-appropriate safeguards. Verify the actual product experience supports the decision. | **Open — do not infer** |
| Data inventory | Confirm every current data field, purpose, location, access role, recipient, transfer, and retention period across browser storage, Supabase, Cloudflare Workers/AI, Cloudflare D1 operational tables, PostHog, feedback, logs, backups, and support operations. Include user-linked feedback/quota rows, guest IP digests, global aggregates, identity-free error records, and saved Squad memories. | **Open — verify deployed configuration and D1/Supabase retention** |
| Production Supabase grants | Review and approve the pending least-privilege migration, then apply only through the normal production change process and re-read effective table/default privileges and RLS. Confirm anon and authenticated have no unintended TRUNCATE or broad grants on user data tables. | **Critical blocker — not applied to production** |
| Provider terms | Review current provider terms, subprocessors, processing regions, retention, deletion, training/use restrictions, security controls, and support channels. | **Open — vendor/legal review** |
| Analytics | Reconfirm project settings; disclose that PostHog receives the incoming IP even though raw-IP storage is discarded; verify GeoIP and approximate-location transformations; authorize the exact owned origin; review effective member access, test-user exclusion, event retention and separate person/recording/log/backup retention; decide whether consent-only metrics and their selection bias are acceptable. | **Open — settings partly hardened; production client not released** |
| User choices and rights | Define how users can access, correct, export, and request deletion; identify the contact and response process; state realistic limits for backups, logs, analytics, and provider-held data. Existing PR #186 draft exports cover only currently loaded browser chats/projects (or conversations in the separate Data Controls backup), omit raw attachment contents, and do not constitute a comprehensive account/provider export. | **Open — workflow not verified** |
| Account deletion | Complete the separate implementation, ownership/reauthentication checks, cross-service behavior, failure recovery, retention rules, and non-production acceptance before making deletion promises. | **Open — PR #185 prototype only** |
| User content | Approve a narrow, purpose-limited license needed to provide and secure the service, if any. Decide whether content is used for improvement or training; match the wording to verified provider behavior. Do not add a broad license by default. | **Open — operator/legal decision** |
| Safety and enforcement | Set reporting channels, abuse handling, suspension/termination grounds, notice and appeal approach, and what happens to account/content data. | **Open — policy and operational process** |
| Payments | Confirm checkout remains disconnected. Decide whether the future offer is one-time support or recurring subscription; approve prices, taxes, refunds, cancellations, merchant ownership, and lifecycle support before describing any payment feature. | **Open — billing inactive** |
| Consumer and dispute terms | Review warranties, liability, indemnity, dispute resolution, arbitration/class-action language, consumer rights, and any mandatory disclosures for the actual operator and jurisdictions. | **Open — qualified legal review** |
| Changes and acceptance | Define how material policy changes are notified, when the terms take effect, and how/when users are presented with and accept approved terms. | **Open — no effective terms workflow** |

## Engineering verification before publication

- [ ] Re-read the current production `main` and draft PR #186 source; record the exact revisions reviewed.
- [ ] Re-read PostHog project 772685 settings, confirm the exact production origin before modifying the authorized URL list, and verify whether GeoIP enrichment is enabled or disabled.
- [ ] Review the actual PostHog SDK asset request separately from event capture; confirm vendor-side request metadata/logging and approved disclosure.
- [ ] Re-run the consent-state browser suite on the exact proposed release head. Keep external analytics calls blocked in automated tests; do not use real user data.
- [ ] Verify that denial, no choice, withdrawal, storage failure, and sign-out remain fail-closed.
- [ ] Verify each provider's deployed configuration, data region, retention, access, deletion path, and current terms; do not rely only on source-code assumptions.
- [ ] Inspect production Cloudflare D1 table contents and backup settings; implement and test documented retention cleanup for quota, feedback, and error rows, plus verified per-user deletion of account-linked D1 records where required.
- [ ] Re-review production Supabase table and default privileges for conversations, projects, and squad_memories; existing TRUNCATE grants are not mitigated by RLS. Approve, apply, and verify a least-privilege migration before any release authorization.
- [ ] Verify how signed-in Squad memories and guest-local notes are included in access/export/deletion support processes, including Supabase backups and the current omission from browser exports.
- [ ] Confirm the effective Worker Logs retention and access roles, review which exception fields are emitted, and confirm whether other log datasets or exports exist.
- [ ] Confirm the D1 Time Travel plan window and document how that recovery history affects deletion/retention wording.
- [ ] Verify account export/deletion and support processes with disposable non-production accounts before describing them as available.
- [ ] Verify the billing-disabled state in the deployed Worker and checkout UI before stating no payment is collected.
- [ ] Confirm the public Pages artifact contains only approved public assets. The draft documents and this checklist must remain excluded until a separately authorized publication change.
- [ ] Obtain documented approval from the responsible adult/operator and qualified privacy/legal reviewer for the completed text and actual implementation.

## Release rule

**NO PUBLICATION / NO USER ACCEPTANCE until every applicable decision and verification above is complete.** The engineering checklist can confirm that source and artifact safeguards work; it cannot decide the lawful age threshold, consent basis, jurisdiction, contractual rights, or legal sufficiency. Keep the drafts marked as drafts and outside the Pages build until written approval and a separately authorized release change are recorded.


### PostHog events retention — current readback

PostHog events: project 772685 has no project-level or organization-level retention override; its inherited default event-retention period is 12 months, and the readback says the default period deletes expired events. The plan maximum is 12 months. The tool also returned `retention_months: null` and `retained_from: null`, so do not claim the query-visible cutoff has already advanced or historical events have already been purged. The next monthly cleanup date returned was 2027-01-03; PostHog deletes expired events in batches, not necessarily at the instant they expire. This applies to events only: person profiles/properties, session recordings, logs, and backups have separate retention/deletion behavior.

PostHog provider reference: https://posthog.com/docs/data/events-retention\n\n### PostHog exact settings and cohort recheck — 2026-12-22\n\nCurrent read-only status for Combinze project 772685: `anonymize_ips=true`; project console capture false; project performance capture false; autocapture opted out; Session Replay false; US ingestion host; `app_urls=[]`. The project test-account filter uses cohort 766034 with `not_in`, but the dynamic **Internal / Test users** cohort currently has **zero** matching people. Revenue Analytics and Marketing Analytics each have test-account filtering disabled. GeoIP transformation state is not exposed by the project API and remains a UI verification item.\n\nPostHog event retention inherits 12 months (no project/org override, plan maximum 12 months, default deletes expired events). The API returned null query cutoff and null retained-from fields; the next monthly cleanup is 2027-01-03. This is event-only retention and must not be presented as a complete retention/deletion schedule.\n\nThe production `main` client still initializes PostHog without a consent gate and explicitly enables pageviews, pageleave and Web Vitals. The consent-first SDK-loader guard is present in draft PR #186 only; production has not been updated.\n\n- [ ] Confirm canonical app hostname ownership before adding any `app_urls` entry.\n- [ ] Define and verify internal/test identity marking and product-specific exclusion.\n- [ ] Verify GeoIP transformation and project-member access in the UI.\n- [ ] Confirm production build token/host settings without disclosing secrets.\n- [ ] Complete adult-operator and qualified privacy review of consent, audience/age, vendor terms, and all data-type retention/deletion.\n\nNo settings, cohort members, secrets, or production deployments were changed.\n

### PostHog GeoIP transformation — current readback (2026-12-22)

The GeoIP transformation for project 772685 is **enabled**. Its function may attach city, subdivision/region, country, continent, postal code, latitude/longitude, accuracy radius, and timezone derived from the event IP. The function also prints the derived location object to pipeline-function logs. Raw IP anonymization/discard is enabled but does not disable this enrichment.

- [ ] Decide whether the GeoIP transformation is necessary for the approved beta purposes or should be disabled.
- [ ] If retained, approve disclosure of the actual derived location fields.
- [ ] Verify the pipeline-function log retention, access, and deletion behavior for printed location objects.
- [ ] Have the responsible adult/operator and qualified privacy reviewer approve the final disclosure and record the decision in the operator handoff.

No PostHog transformation or project setting was changed by this readback.

### GeoIP function v1 source-log risk — remediation and residual review (2026-12-22)

The source-level print risk in function version 1 has been resolved in active function version 2. Readback confirms the live function remains enabled, its active source contains zero `print(...)` calls, and its location-field assignments remain. A synthetic-only invocation confirmed those fields are still produced without source-level IP/location debug messages.

- [x] Remove source-level prints of the incoming IP and derived location object.
- [x] Read back active function version 2 and confirm zero source-level print calls.
- [x] Run a synthetic-only invocation to confirm location enrichment remains functional.
- [ ] Confirm platform-generated pipeline execution-log retention, access roles, export, and deletion separately from source-level prints.
- [ ] Decide whether GeoIP enrichment itself is needed for beta; if not, obtain operator approval to disable it.
- [ ] Obtain adult-operator and qualified privacy review of the location fields and final disclosure.

The old v1 source could print a derived location object or incoming IP; that is not the current active function source. No individual live log entries were opened.

### GeoIP function v2 — follow-up verification (2026-12-22)

The enabled GeoIP transformation was updated directly in PostHog to remove all four source-level diagnostic `print` statements. Readback confirms version 2, enabled, zero source-level prints, and the GeoIP lookup/location-field assignments preserved. Synthetic test-invocations succeeded and confirmed the fields can still be produced without the former IP/location debug messages.

- [x] Remove source-level prints of the incoming IP and derived location object.
- [x] Read back the active function and confirm version 2 with zero source-level print statements.
- [x] Run synthetic test-invocations to confirm success and preserved approximate location enrichment.
- [ ] Decide whether GeoIP enrichment itself is needed for beta; if not, have the operator decide whether to disable it.
- [ ] Verify platform-generated pipeline execution-log retention, access roles, export, and deletion separately from the removed source-level prints.
- [ ] Obtain adult-operator and qualified privacy review of the location fields and final disclosure.

The source-log remediation is complete, but GeoIP remains enabled and the event can still receive approximate location properties. No public policy approval or release authorization is implied.


### Cloudflare Worker logging and redaction — exact settings recheck (2026-12-22)

The direct Worker Script Settings readback covers all 11 deployed Workers:
- Production router: Observability on, 100% sampled persistent invocation logs, query-string redaction on, Logpush off; 31 caught-error-object arguments remain in live source.
- Account-deletion staging: Observability on, 100% sampled persistent invocation logs, query-string redaction off, Logpush off; 12 caught-error/reconciliation-object arguments remain in live source.
- Staging router, staging chat, and Stick Clash Arena: `observability:null`; no explicit Observability object returned.
- Builder, Creator, Maker, Researcher, and Thinker: top-level `observability.enabled=false` but nested `logs.enabled=true`; effective configuration is ambiguous from these conflicting values.
- AI Squad backend: Observability on, 100% sampled persistent invocation logs, query-string redaction off, Logpush off, with no `console.error` calls found in the reviewed source.
- All 11 return `logpush=false`. This does not mean Workers Logs is disabled.

A content-free aggregate usage query for Dec 15–22 UTC returned 200 events, all attributed to the account-deletion staging Worker. No raw event/log contents were retrieved. The query did not establish permanent ingestion behavior for the other Workers.

- [ ] Choose intended Workers Logs collection for each service, including the purpose and minimum required sampling.
- [ ] Resolve the five top-level/nested configuration conflicts without broad enabling/disabling by assumption.
- [ ] Decide the intended settings for the three absent Observability objects.
- [ ] Confirm query-string redaction for each Worker, especially staging deletion and the AI Squad backend.
- [ ] Verify actual retention, access roles, audit trail, and deletion behavior for persisted invocation/custom logs.
- [ ] Decide whether any external Logpush/OpenTelemetry destination is required; do not assume one exists.
- [ ] Deploy and verify source-level static-message remediation for the production router and staging deletion Worker through separately reviewed changes before using hosted deletion acceptance with personal data.
- [ ] Re-read deployed source and exact settings after any approved change; use synthetic test requests and aggregate evidence, not raw visitor logs.

Cloudflare references: [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) and [Observability configuration](https://developers.cloudflare.com/workers/wrangler/configuration/#observability). No live Worker settings, source, logs, routes, bindings, secrets, deployments, or user data were changed by this inspection.
