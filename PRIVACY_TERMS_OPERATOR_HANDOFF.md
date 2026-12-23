# Combinze Privacy & Terms — operator decision handoff

**INTERNAL OPERATOR REVIEW — NOT LEGAL ADVICE — NOT FOR PUBLICATION**

Prepared as a working handoff for the responsible adult/operator and qualified privacy/legal reviewer. It records decisions that cannot be safely filled in from repository code or guessed. Completing this worksheet does not by itself approve the policies or authorize publication.

## 1. Operator and contact

- Legal operator / entity: **[OPERATOR TO SUPPLY]**
- Person responsible for privacy requests: **[OPERATOR TO SUPPLY]**
- Monitored privacy/support contact: **[OPERATOR TO SUPPLY]**
- Mailing/contact address, if legally required: **[OPERATOR TO SUPPLY]**
- Operating jurisdiction(s): **[OPERATOR + REVIEWER TO DECIDE]**
- Governing law / venue, if appropriate: **[QUALIFIED REVIEW]**
- Proposed policy effective date: **[SET ONLY AFTER APPROVAL]**

## 2. Audience and eligibility

- Intended audience and countries/regions: **[OPERATOR TO CONFIRM]**
- Minimum age and how it will be enforced: **[OPERATOR + QUALIFIED REVIEW]**
- Whether parental/guardian consent is required and how it will be obtained/verified: **[OPERATOR + QUALIFIED REVIEW]**
- Age-appropriate disclosures, safety controls, and support process: **[OPERATOR + QUALIFIED REVIEW]**

Do not invent an age threshold or claim that a simple checkbox is verified age or guardian consent.

## 3. Product data and providers

Confirm the actual deployed configuration and complete a data-flow inventory for each item:

| Area | Current engineering understanding | Operator/reviewer must confirm |
|---|---|---|
| Browser storage | Guest chat and preferences can be stored on the visitor's device. Analytics choice is origin-local browser storage, not account-wide or cross-device. | Exact fields, retention, clearing behavior, and user instructions. |
| Supabase | Authentication and signed-in application records; exact tables, regions, backups, support access, and retention need a current inventory. | Data categories, region, access roles, retention, deletion and export behavior. |
| Squad memories | User-approved preference notes up to 500 characters are stored under a scope-specific browser local-storage key; guest notes stay local. Signed-in notes synchronize with public.squad_memories using record ID, Auth user_id, content, source, and timestamps. The app provides add/edit/single-delete/clear-all controls; current chats/projects exports omit these notes. The Auth-user foreign key uses ON DELETE CASCADE, but account deletion is not a live end-to-end workflow. | Verify exact storage/retention and backups, effective production grants and RLS, who can access notes, and how edits/deletes/export/access requests are handled. Production direct table grants currently give anon broad privileges including TRUNCATE and give authenticated TRUNCATE; RLS does not constrain TRUNCATE. This is a critical release blocker. A hardening migration is draft-only and has not been applied to production. |
| Cloudflare Workers / Workers AI | Live readback of deployed `combinze-agent-router` version 27 confirms the `AI` binding and these `env.AI.run` routes: normal chat `@cf/google/gemma-4-26b-a4b-it`, thinking-mode chat `@cf/qwen/qwen3.8-27b`, and image generation `@cf/black-forest-labs/flux-1-schnell`. Chat requests include the user message, conversation context, and attachment content when supplied. Current Cloudflare Workers AI docs describe zero data retention for standard stateless inference and no use of Workers AI Customer Content to train AI models, subject to stated exceptions. The live router also sends raw exception objects to `console.error(e)` in inference failure paths; those payloads have not been reviewed. See `PRIVACY_DATA_INVENTORY_DRAFT.md` for the readback and qualifications. | Operator/reviewer must verify the account's applicable agreement and DPA, inference processing region, actual Worker exception-log fields, platform log retention/access/export/deletion, support access and subprocessors, and current terms/licensing for Google Gemma 4, Alibaba Qwen 3.8, and Black Forest Labs FLUX. Review the [Workers AI data-usage docs](https://developers.cloudflare.com/workers-ai/platform/data-usage/), [Cloudflare Service-Specific Terms](https://www.cloudflare.com/service-specific-terms-developer-platform/), and model-specific licensing before approval. Do not treat provider-level inference commitments as a whole-product zero-retention promise. Recheck deployment/model versions before publication. |
| PostHog | Project 772685 currently reports raw client IP discard enabled, console capture disabled, performance capture disabled, autocapture opted out, and Session Replay disabled. PostHog receives the incoming IP; its docs say GeoIP may use it before raw-IP discard and may leave approximate location properties. The authorized app URL list remains empty. The project API reports `access_control=false`; effective member access still needs an operator UI review. A live pipeline readback confirms GeoIP is enabled and active function version 2 has zero source-level `print` calls; approximate location enrichment remains, while platform pipeline-log retention/access/export/deletion still need verification. PR #186 defers SDK asset loading until consent; production main still has the older client until release. | Confirm current settings, GeoIP transformation state and whether it is needed, authorized origin, effective project/organization members and roles, retention, historical data, data rights, vendor terms, and acceptable post-grant asset/event flows. |
| Feedback/support | Signed-in feedback is stored in Cloudflare D1 with verified Supabase Auth `user_id`, category (`bug`/`idea`/`general`), 1–5 rating, free-text message, and creation timestamp. The admin endpoint returns up to the 50 most recent submissions to an authorized admin account. | Confirm actual admin membership/access, purpose, retention, deletion, support handling, and whether submissions are included in access requests. |
| Cloudflare D1 operational ledger | `account_daily_messages` stores `user:<Auth UUID>` for signed-in quotas or `guest:<SHA-256(source IP)>` for guest quotas, plus UTC day, request ID, timestamp, and call count. `usage_daily` holds aggregate estimated cost and chat/image/blocked counts; `analytics_errors` stores endpoint, HTTP status, and timestamp for 5xx responses. | Confirm production table contents, retention and cleanup schedule, backup lifecycle, access roles, treatment of guest IP digests, and deletion/request handling. The guest digest is pseudonymous, not a claim of anonymity. |
| Logs/backups | The latest read-only account-wide scan of all 11 deployed Workers parsed 117 `console.error` calls: 111 pass caught-error/reconciliation objects across nine Workers, three use the allowlisted numeric `ph.status`, and three use static messages only. The production `combinze-agent-router` has master Observability enabled, 100% sampling, persistent invocation logs, and query-string redaction on; its live source still has 31 caught-error arguments. [PR #188](https://github.com/aniable77/ai-squad/pull/188) is a tested draft remediation; Frontend/validator run `50942297029` passed, but the patch is not deployed. The staging-only `combinze-account-deletion-staging` Worker is active version 12 with master Observability enabled, 100% sampled persistent invocation logs, query-string redaction **off**, and 12 caught-error/reconciliation arguments across 15 calls. Its staging D1 and protected staging service-role binding were verified without reading secret values. PR #189 has redacted review-only snapshots; PR #192 has candidate static logging in its integration source, but neither has updated the live Worker. The Maker and four specialist Workers report master Observability disabled (so nested log flags alone do not prove current ingestion); the staging router/chat observability fields were not returned and remain unknown. Cloudflare's Workers Logs docs describe up to 7-day retention when enabled. Production D1 uses the `production` storage version and has current Time Travel bookmarks; plan-specific retention remains unverified (Cloudflare docs state 7 days on Workers Free or 30 days on Workers Paid). | Verify effective plan-specific retention, exact log fields and access, whether other datasets/exports are enabled, D1 Time Travel window, recovery copies, and deletion limits. Separately remediate and verify the staging deletion Worker before further hosted deletion acceptance involving personal data. Re-read each deployed source after any authorized remediation. Do not present a provider maximum as the account's confirmed current retention. |

For each provider, record its current terms, subprocessors, processing region, support path, data retention, deletion capabilities, and any data use for model training or service improvement. Do not promise that providers do not retain or train on submitted information unless verified.

## 4. Analytics decision

The PR #186 implementation intentionally defers the SDK asset until consent rather than following PostHog's usual recommendation to load the SDK opted out at startup. Visitors who decline or never choose are not represented in event analytics; metrics describe only the consented subset and may be selection-biased. The responsible operator should explicitly approve this privacy/measurement trade-off with the qualified reviewer, and any resulting analytics should be labelled as consented-user data.


The draft beta implementation is designed so no PostHog SDK asset, event, or feature-flag request is made while consent is pending, denied, or unavailable. A saved or explicit grant loads the SDK; the SDK still initializes opted out before the app calls opt-in and sends a manual pageview, while `capture_pageleave: true` permits page-leave (`$pageleave`) events after consent. The browser choice is origin-local. This describes PR #186, not production main.

Decisions to record:
- Is optional analytics needed for this beta? **[OPERATOR TO DECIDE]**
- Is the proposed explicit opt-in model appropriate for the actual audience and jurisdictions? **[QUALIFIED REVIEW]**
- Is the wording accurate and understandable for the intended age range? **[OPERATOR + QUALIFIED REVIEW]**
- What retention and access rules apply to new and historical analytics data? **[OPERATOR + PROVIDER REVIEW]**
- Which exact app origin is owned and authorized for the PostHog project? **[OPERATOR TO VERIFY BEFORE CONFIGURING]**
- Which internal/test accounts may be marked as test users, and who maintains the list? **[OPERATOR TO DECIDE; DO NOT GUESS IDENTITIES]**
- Is approximate location enrichment needed for this beta? If not, should the GeoIP transformation be disabled as well as raw-IP storage? **[OPERATOR + QUALIFIED REVIEW; VERIFY THE CURRENT TRANSFORMATION FIRST]**

The local browser test uses a mock PostHog client and blocks external analytics calls. It proves the app's request gating, not PostHog's vendor-side retention or legal sufficiency.


### PostHog retention readback

PostHog events: project 772685 has no project-level or organization-level retention override; its inherited default event-retention period is 12 months, and the readback says the default period deletes expired events. The plan maximum is 12 months. The tool also returned `retention_months: null` and `retained_from: null`, so do not claim the query-visible cutoff has already advanced or historical events have already been purged. The next monthly cleanup date returned was 2027-01-03; PostHog deletes expired events in batches, not necessarily at the instant they expire. This applies to events only: person profiles/properties, session recordings, logs, and backups have separate retention/deletion behavior.

Provider reference: https://posthog.com/docs/data/events-retention

The 12-month value is an event-retention setting only; do not reuse it as a retention promise for person profiles, recordings, logs, backups, or other providers.

## 5. User rights, retention, and deletion

**Current export implementation — PR #186 draft only:** the combined “Export loaded chats & projects” action exports the browser's currently loaded conversation and project arrays. It does not wait for a new cloud sync and therefore is not proof that every server-side record is included. Raw image/attachment content fields are removed; attachment names, types, and sizes may remain as metadata. It excludes separate account/authentication records, saved Squad memories, feedback, provider logs, and backups. The separate Data Controls backup exports conversations only. Neither is a comprehensive account-level access/export workflow; saved Squad memories are also excluded. The PR #186 draft UI now labels the combined action “Export loaded chats & projects”, adds a tooltip explaining that it is not a complete account export, and writes `exportScope: "loaded-browser-workspace"` plus a scope note into the JSON. Browser smoke assertions cover the label, tooltip, scope marker, and omitted attachment contents. This remains unmerged and undeployed.

### Cloudflare D1 operational records and deletion gap

A read-only D1 inventory and the current Worker source identify five application tables: `account_daily_messages`, `feedback_submissions`, `usage_daily`, `budget_settings`, and `analytics_errors`. Signed-in quota rows are keyed by verified Auth user ID; guest quota rows use a SHA-256 digest derived from the source IP. Feedback records contain a verified Auth user ID plus category, rating, free text, and timestamp. Daily usage totals are global aggregates; error records store endpoint path, HTTP status, and timestamp for 5xx responses. The reviewed application schema does not put prompt text or raw IP in the D1 error table, but that does not describe separate Cloudflare platform logs.

The deployed Router inventory does not show a per-user D1 deletion operation or scheduled retention cleanup. Therefore, the existing chat/project controls and draft account-deletion prototype do not establish deletion of user-linked D1 feedback/quota records or expiry of guest-hash/error rows. The production Worker also has persistent invocation logging enabled at full sampling, and the D1 backend supports automatic point-in-time recovery; those recovery/log copies are separate from application-level row deletion. Cloudflare documents a maximum 7-day Workers Logs retention and D1 Time Travel of 7 days on Workers Free or 30 days on Workers Paid, but the effective account plan and retention window must be checked directly. The operator must define retention windows, include the D1 tables and recovery/log copies in any account-rights/deletion design, define any defensible exceptions for aggregate or operational records, and test the final cross-service workflow before making promises.

### Squad memory and production privilege finding

The frontend stores up to 50 user-approved preference notes per scope, each capped at 500 characters. Guest notes remain local. Signed-in notes synchronize to public.squad_memories with an Auth user_id, and the table has owner-scoped RLS policies. However, the production privilege audit found direct anon table privileges including SELECT/INSERT/UPDATE/DELETE/TRUNCATE and direct authenticated TRUNCATE. PostgreSQL RLS does not constrain TRUNCATE, so owner-scoped policies do not mitigate this table-wide privilege. The draft privilege-hardening migration in PR #186 has not been applied to production; this remains a critical production security/release blocker. Do not describe the table as secure based on RLS alone, and do not merge or apply remediation without responsible adult/operator review and post-change privilege verification.

The Auth-user foreign key uses ON DELETE CASCADE, but this schema relationship is not a complete account-deletion workflow. D1 quota/feedback records, Cloudflare logs/recovery history, PostHog data, backups, and other provider-held data are outside that cascade. Browser chat/project exports omit Squad memories; no comprehensive account-level access/export workflow is verified.

Before publication, the responsible operator and qualified reviewer must decide how complete access/export requests are received, assembled across providers, verified, and delivered. Do not treat the current browser backup as fulfilling every account-data access or portability request.

- How can users request access, correction, export, or deletion? **[OPERATOR + QUALIFIED REVIEW]**
- Who receives and responds to those requests? **[OPERATOR TO SUPPLY]**
- What are the retention periods for account data, chats, feedback, security records, analytics, logs, backups, and each Cloudflare D1 table? **[OPERATOR + PROVIDERS TO CONFIRM]**
- What cleanup schedule will apply to `account_daily_messages` (including guest IP digests), `feedback_submissions`, and `analytics_errors`; who owns the job and how will deletion be verified? **[OPERATOR TO DECIDE / IMPLEMENT]**
- What is the actual Cloudflare Workers Logs retention setting for this account, who can access the persistent invocation logs, and do any separate datasets or exports exist? **[OPERATOR TO VERIFY]**
- Is the production D1 database on Workers Free or Paid, and what Time Travel recovery window applies? How does the account describe deletion from live D1 rows versus recovery history? **[OPERATOR TO VERIFY + QUALIFIED REVIEW]**
- How will a verified account deletion remove that user's `user:<Auth UUID>` quota rows and feedback submissions, and how will guest-hash and identity-free error records expire? **[OPERATOR + ENGINEERING + QUALIFIED REVIEW]**
- What records cannot be immediately deleted, for what reason, and for how long? **[QUALIFIED REVIEW]**
- Are saved Squad memories included in access/export requests, and what are the retention/deletion limits for live Supabase rows and provider backups? **[OPERATOR + PROVIDERS + QUALIFIED REVIEW]**
- Has the production public.squad_memories privilege blocker been remediated with an approved migration and verified effective-privilege readback? **Current status: no; draft only, critical release blocker.**
- Is account deletion implemented, deployed, and tested end to end? **Current engineering status: no; PR #185 is a separate guarded prototype.**
- What user-visible wording is supportable today? **Do not promise complete or immediate erasure.**

## 6. User content and AI output

- What limited permission is required to process user-submitted prompts, context, and attachments to provide and secure the service? **[OPERATOR + QUALIFIED REVIEW]**
- Is content used for product improvement or model training? Confirm both Combinze and provider practices before making any claim. **[OPERATOR + PROVIDER REVIEW]**
- What rights do users retain in their submitted content and generated output? **[QUALIFIED REVIEW]**
- What warnings are appropriate for inaccurate AI output and sensitive information? **[OPERATOR + QUALIFIED REVIEW]**

Do not add a broad ownership transfer or training license by default.

## 7. Payments

Current engineering status: checkout is not connected; production billing is inactive. PR #193 is the current recurring-subscription scaffold with a default-off switch, not a live payment feature. Its mocked route and disposable PostgreSQL migration/concurrency tests pass, but Stripe sandbox acceptance and complete billing lifecycle work remain outstanding.

- Confirm whether beta remains entirely free and checkout remains disconnected: **[OPERATOR TO CONFIRM]**
- Decide whether a future offer is one-time voluntary support, recurring subscriptions, or neither: **[OPERATOR DECISION]**
- Before any payment flow, approve the merchant/account owner, prices, taxes, refunds, cancellations, customer support, and entitlement rules: **[ADULT OPERATOR + QUALIFIED REVIEW]**

Do not create a product, price, customer, subscription, or payment configuration as part of this review worksheet.

## 8. Safety, complaints, and service enforcement

- Verified contact for privacy/security issues: **[OPERATOR TO SUPPLY]**
- Abuse, safety, and complaint reporting path: **[OPERATOR TO DEFINE]**
- Who reviews reports and how quickly? **[OPERATOR TO DEFINE]**
- What suspension/termination rules apply, and is there a notice/appeal process? **[OPERATOR + QUALIFIED REVIEW]**
- What happens to a user's content and records after suspension or termination? **[OPERATOR + QUALIFIED REVIEW]**

## 9. Changes, acceptance, and approval

- How will material policy changes be communicated? **[OPERATOR + QUALIFIED REVIEW]**
- At what point are users shown the approved Privacy Notice and Terms? **[OPERATOR + QUALIFIED REVIEW]**
- What affirmative acceptance, if any, is required and how is it recorded? **[QUALIFIED REVIEW]**
- Who has authority to approve publication and authorize the deployment? **[OPERATOR TO CONFIRM]**

## 10. Sign-off record

**Reported operator review — 2026-12-22:** The project owner reports that the responsible operator reviewed and approved all materials sent to them, including this handoff. This is a user-reported status and has not been independently verified in this repository. The formal sign-off table below remains incomplete because the operator's name/role, actual review date, and any conditions have not been recorded. Qualified privacy/legal review is still separately required. This report does not authorize publication, deployment, or beta release.


Complete only after reviewing the final text and exact production behavior.

| Approval | Reviewer / role | Date | Outcome / conditions |
|---|---|---|---|
| Engineering fact check | [TO COMPLETE] | [TO COMPLETE] | [APPROVE / CHANGES REQUIRED] |
| Responsible adult/operator | [TO COMPLETE] | [TO COMPLETE] | [APPROVE / CHANGES REQUIRED] |
| Qualified privacy/legal review | [TO COMPLETE] | [TO COMPLETE] | [APPROVE / CHANGES REQUIRED] |
| Release authorization | [TO COMPLETE] | [TO COMPLETE] | [AUTHORIZED / NOT AUTHORIZED] |

**Publication rule:** keep the Privacy Notice, Terms, this handoff, and the review checklist internal and marked as drafts until the responsible adult/operator and qualified reviewer approve the completed content and actual product behavior. Publication and deployment require a separate explicit release authorization.


PostHog reference for raw-IP discard and GeoIP processing order: https://posthog.com/docs/privacy/data-storage#discarding-ip-addresses-at-project-level

## PostHog current readback — operator decision update (2026-12-22)

The latest project/API snapshot for Combinze project 772685 now reports: raw IP anonymization enabled; project console-log capture disabled; project performance capture disabled; project autocapture opted out; Session Replay disabled; and US ingestion host `https://us.i.posthog.com`. The authorized app URL list remains empty. The project test-account filter references cohort 766034 (`not_in`), but a fresh cohort retrieval shows the dynamic **Internal / Test users** cohort matches `$internal_or_test_user=true` and currently contains zero people. Revenue Analytics and Marketing Analytics have separate test-account filters disabled. The API does not expose GeoIP transformation state.

Event retention has no project or organization override and inherits 12 months; expired events are scheduled for batch deletion. The response returned a null query cutoff and null retained-from value, with next cleanup 2027-01-03. This setting is for events only; profiles, recordings, logs, exports, and backups need separate retention decisions.

### Decisions still required

- [ ] Confirm ownership of the production app hostname; only then decide whether to add the exact origin to the empty `app_urls` allowlist.
- [ ] Define how actual internal/test identities are marked; populate cohort 766034 only from verified test identities and verify its exclusion in standard insights, Revenue Analytics, and Marketing Analytics.
- [ ] Verify the GeoIP transformation state in the PostHog UI and decide whether approximate location enrichment is needed.
- [ ] Review project-member access in the PostHog UI; do not infer membership visibility from the API `access_control` field alone.
- [ ] Verify production build token/host configuration without exposing values.
- [ ] Obtain adult-operator and qualified privacy/legal review of the consent basis, audience/age, vendor terms, and complete retention/deletion disclosures.

Production `main` still contains the legacy client initializer with pageview, pageleave, and Web Vitals enabled and no consent gate. The consent-first implementation is on draft PR #186 only and is not deployed. These facts must remain explicit in the final review. No PostHog setting or deployment was changed by this readback.


## 4A. PostHog GeoIP transformation — current verification (2026-12-22)

A read-only PostHog pipeline readback confirms the GeoIP transformation is **enabled** for project 772685. Its current function may derive city, subdivision/administrative region, country, continent, postal code, latitude/longitude, accuracy radius, and timezone from event IPs. The earlier version 1 source printed the derived location object and, on lookup failure, the incoming IP; those source-level diagnostics were removed in active version 2, which has zero `print(...)` calls. Raw IP anonymization/discard remains enabled but does not prevent approximate-location enrichment. Platform-generated pipeline execution logs/metrics remain a separate surface with retention/access/export/deletion controls not yet verified.

**Operator decisions / verification required**
- Is this GeoIP enrichment necessary for the beta's approved purposes, or should it be disabled?
- If retained, approve the exact categories of approximate location data that may be attached to events and reflected in the final notice.
- Verify pipeline-function log retention, access roles, and deletion behavior for the emitted location object.
- Confirm whether the existing consent/disclosure wording is sufficiently specific for the actual fields and logging behavior.
- Record the operator decision and qualified privacy review outcome here before publication.

No transformation or project setting was changed during the readback. This finding supersedes the earlier statement that the GeoIP transformation state was unknown.

### Historical GeoIP v1 source-log finding — resolved in active v2 (2026-12-22)

This historical v1 finding is retained for audit context. Version 1 printed a derived location object after successful lookups and the incoming IP on lookup failures. Those source-level diagnostic prints were removed in the active version 2 configuration. A read-only live readback confirms version 2 is still enabled, the active `hog` source has no `print(...)` calls, and the lookup/location-field assignment logic remains.

A synthetic-only test invocation using localhost (mapped by the function to its fixed development test IP) succeeded and returned the expected approximate-location fields. Its execution log contained only the generic function-completion record. No visitor event was ingested and no individual live user log entries were opened.

The prior source-level IP/location logging risk is resolved for the current active function. **Residual review remains:** platform-generated pipeline execution logs/metrics still exist and their retention, access, export, and deletion controls have not been verified. GeoIP remains enabled and still derives approximate location from incoming event IP; raw-IP discard for stored events does not stop that processing. The operator must decide whether GeoIP itself is necessary and approve the final disclosure.

### GeoIP log remediation — current status (2026-12-22)

- [x] Remove source-level logging of the derived location object.
- [x] Remove source-level logging of incoming IP on lookup failure and local/private-address test path.
- [x] Read back active function version 2 and confirm the live `hog` source contains zero `print(...)` calls.
- [x] Run a synthetic-only invocation and confirm location-field enrichment still functions without source-level IP/location debug messages.
- [ ] Verify platform-generated pipeline-log retention, access roles, export, and deletion separately from the removed source-level prints.
- [ ] Decide whether GeoIP enrichment is required for the beta; if not, have the operator approve disabling it.
- [ ] Obtain adult-operator and qualified privacy review of the location fields and final disclosure.

No further PostHog function or project setting changes were made during this verification. The function update was a live configuration change, but it did not publish the Privacy Notice, close Gate 1, or authorize beta release.

## 4B. GeoIP source-log remediation — current verification (2026-12-22)

The enabled GeoIP transformation was updated directly in the connected PostHog project. Current readback shows version 2, still enabled, with the lookup and location-field enrichment preserved and zero source-level `print` statements. The former prints that exposed the derived location object and the incoming IP on lookup failure have been removed. Synthetic test-invocations succeeded and showed that the enrichment fields can still flow without those diagnostic messages.

**Important boundary:** GeoIP remains enabled and still processes the incoming event IP to derive approximate location. This is not an IP-free or location-free analytics configuration. Raw-IP discard remains enabled for stored events. Platform-generated pipeline execution logs/metrics still exist; their retention, access, export and deletion controls have not been confirmed. No individual live log records were opened.

**Operator decisions / verification still required**
- Decide whether GeoIP enrichment is necessary for the beta's approved purposes or should be disabled.
- If retained, approve the categories of approximate location information included in the disclosure.
- Verify the platform log retention/access/deletion handling separately from the removed source-level print statements.
- Obtain qualified privacy review of consent/disclosure and any historical records.
- Record the operator decision and qualified review outcome before publication.

The function update was a real live PostHog configuration change to remove diagnostic logging. It did not publish the Privacy Notice, close Gate 1, change event retention, or authorize deployment/release.


## Exact Cloudflare Worker settings — operator decision update (2026-12-22)

This section supersedes the earlier “staging router/chat observability fields were not returned and remain unknown” wording in the Logs/backups row. A direct Worker Script Settings readback now covers all 11 deployed Workers.

| Worker group | Exact readback | Operator action |
|---|---|---|
| Production `combinze-agent-router` | `observability.enabled=true`; logs enabled, 100% sampled, persistent invocation logs; query-string redaction true; Logpush false. Source still has 31 caught-error-object arguments. | Decide and approve the exact source redaction rollout; review log access/retention separately. PR #188 is a source candidate only, not deployed. |
| `combinze-account-deletion-staging` | `observability.enabled=true`; logs enabled, 100% sampled, persistent invocation logs; query-string redaction false; Logpush false. Source has 12 caught-error/reconciliation-object arguments across 15 calls. | Before any further hosted deletion acceptance using personal data, approve a static-message-only source update and a separate query-string-redaction change; verify the exact deployed version afterward. |
| Staging router, staging chat, Stick Clash Arena | API returns `observability:null`; no explicit Observability object; Logpush false. | Determine intended log collection and redaction state. Do not assume the missing object conclusively means collection is disabled. |
| Builder, Creator, Maker, Researcher, Thinker | Top-level `observability.enabled=false`, nested `logs.enabled=true`, query-string redaction false, Logpush false. | Resolve the conflicting top-level/nested settings per Worker; do not assume the nested value proves collection is active. |
| `ai-squad-backend` | `observability.enabled=true`; logs enabled, 100% sampled, persistent invocation logs; query-string redaction false; Logpush false; no `console.error` calls found in the reviewed source. | Confirm if query-string redaction is appropriate for its routes and whether any runtime logs contain personal data. |

All 11 Workers currently return `logpush=false`. Logpush is separate from Workers Logs; do not use it as evidence that Workers Logs are off. Cloudflare documents top-level `observability.enabled` as a shorthand for `logs.enabled`. The five conflicting configurations and three absent objects need deliberate per-Worker resolution.

A content-free aggregate usage query for 2026-12-15 00:00:00–2026-12-22 23:59:59 UTC returned 200 `cloudflare-workers` events, all attributed to `combinze-account-deletion-staging` (100 in each Dec 21 and Dec 22 UTC bucket). No other service appeared in the breakdown. Only aggregate counts and event sizes were returned; no raw log entries, prompts, attachments, or user data were opened. This is bounded evidence, not proof that other Workers are permanently not logging.

**Decisions to record**
- Which Workers require invocation logs and custom application logs for the beta, and for what specific purpose?
- Should query-string redaction be enabled for every Worker that may process personal or authentication data?
- Which operator roles may view stored Worker logs, and what is the actual account retention/deletion schedule?
- Are any external Logpush/OpenTelemetry destinations intended? Currently `logpush=false` for all 11.
- Who owns the exact source and settings changes for production router and staging account-deletion Worker, and who verifies the post-change deployed version?

Do not open or copy individual visitor log entries into GitHub, CI output, or this handoff. Use synthetic requests and aggregate/content-free evidence for acceptance wherever possible. No Worker settings or code were changed by this readback.
