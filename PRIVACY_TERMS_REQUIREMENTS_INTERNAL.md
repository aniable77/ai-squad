# Privacy & Terms requirements — internal working checklist

**Status:** Internal engineering and operator handoff only. Not a public privacy notice, terms of service, legal advice, compliance certification, or approval to launch.

**Source snapshot:** Repository `main` at `2a26e4f0e3b2f80a3589a30d12a65d621609b134`, checked 2026-12-21. Relevant source reviewed: `index.html`, `worker.js`, `support.html`, and `PRIVACY_DATA_INVENTORY_DRAFT.md`.

## 1. Publication rule

Do not publish a Privacy Policy or Terms of Service until the responsible adult/operator has verified the live service configuration, identified the legal operator and contact details, decided the intended audience and age rules, confirmed provider terms and retention, and obtained appropriate legal review. This checklist records engineering observations and open questions; it does not choose legal positions for the operator.

No retention period, deletion promise, age threshold, warranty disclaimer, liability limitation, governing law, dispute process, or payment term should be invented to fill a blank.

## 2. Source-backed data-flow inventory

The items below describe the checked-in source. They are not, by themselves, proof of every deployed setting or provider-side practice.

| Area | What the checked-in source indicates | Required verification before disclosure |
|---|---|---|
| Authentication | Supabase Auth is used for username/password and Google sign-in. Username signup calls the `username-signup` Edge Function and uses an internal `.invalid` email alias. Auth sessions persist in browser local storage. | Confirm current production providers, Auth settings, session/token behavior, signup availability, age eligibility and any guardian requirements. |
| Browser storage | The frontend uses local storage for signed-in session persistence and app state such as guest mode, onboarding/preferences, recent account identifiers, conversations, projects, and saved squad memories. | Inventory all local-storage keys and browser data, determine behavior on sign-out/account switching, and specify which controls clear local data versus server data. |
| Conversations | Chat records are stored locally. For signed-in users the frontend syncs conversation records through Supabase REST. The cloud-safe copy removes image and raw attachment-data fields; attachment name/type/size metadata can remain in message records. | Confirm live table schema, backup/log copies, access/support paths, retention and deletion behavior. Do not describe cloud deletion as erasure from backups or provider logs without evidence. |
| Projects | Project records are held in the app and synced to Supabase for signed-in accounts. | Confirm live schema, project delete propagation, backup retention and operator access. |
| Saved memories | The frontend supports saved squad memories and syncs them to Supabase for signed-in users. | Confirm the exact table/schema, user controls, sync/deletion behavior, retention, backups and whether any AI request includes stored memories. |
| AI chat | The frontend sends message text, conversation context, selected specialist and optional attachment payloads to the Combinze Cloudflare Worker `/chat` route. The Worker forwards the request to its Cloudflare Workers AI binding. | Confirm deployed Worker version/bindings, current model identifiers, Cloudflare AI data handling, request/log retention, subprocessors and the applicable provider terms. |
| AI models in source | Normal chat selects `@cf/google/gemma-4-26b-a4b-it`; thinking mode selects `@cf/qwen/qwen3.8-27b`. | Confirm these identifiers match the deployed Worker and current provider/model terms before naming them publicly. |
| Image generation | The frontend calls the Worker `/image` route. The checked-in Worker uses `@cf/black-forest-labs/flux-1-schnell` and returns the generated image to the browser. | Confirm deployment, provider processing/retention, whether prompts or outputs are logged, and any third-party terms. |
| Attachments | The frontend accepts images, PDFs and supported text/code files. Attachment payloads can be sent to the AI Worker as image, PDF-file or text input. The source limits the number and size of attachments. | Verify exactly what each provider receives, transient processing/log behavior, unsupported-format handling, and any limits users should know. Never promise attachments are not processed or retained without evidence. |
| Feedback | Signed-in feedback sends category, rating and a 10–2,000-character message to the Worker. The Worker stores a record with user ID and timestamp in its usage database; an admin-only endpoint returns recent feedback. | Confirm D1 deployment, admin access, retention/deletion, support workflow and whether feedback is used to improve the service or shared with providers. |
| Usage and abuse controls | The Worker uses Cloudflare rate-limit bindings and stores daily usage records. Guest usage identity is derived from a SHA-256 digest of the request IP; signed-in usage uses the user ID. A request ID and UTC usage day are recorded in daily-message accounting. | Confirm which data is retained in deployed D1/rate-limit services, exact retention and access, and whether IPs or derived identifiers appear in other logs. Do not call a hash anonymous data. |
| Error records | For Worker responses with status 500 or higher, the source records endpoint path, HTTP status and timestamp in an `analytics_errors` table. The Worker also emits error messages to console logs in several failure paths. | Confirm Cloudflare log/observability settings, payload redaction, access controls and expiration/deletion. No retention period is established by the reviewed source. |
| Product analytics | The checked-in `main/index.html` PostHog initialization explicitly sets pageview and pageleave capture and Web Vitals performance capture; DOM autocapture is set false. It also identifies signed-in users and captures selected event metadata (for example sign-in method, specialist count, attachment-present flag, Maker mode and image-request activity). | Reconcile source with the deployed bundle and PostHog project settings. The project settings were separately hardened, but the main-branch source still contains explicit pageview/performance options. The consent-first implementation remains in a draft PR and is not a production consent gate. Confirm event list, person identifiers, IP handling, retention, deletion and opt-out behavior before making any public analytics statement. |
| Advertising | The reviewed support page contains no connected checkout and says no payment details are collected there. The existing inventory records the frontend ad configuration as disabled. | Recheck deployed frontend and third-party tags before stating that ads are absent or that no ad-related data is collected. |
| Payments | The support page says checkout is not connected and that submitting an amount does not take payment. Billing work remains a draft scaffold; no live billing flow is established by the reviewed public source. | Recheck production routes, provider settings and UI before launch. Do not promise future price, recurring billing, refunds, tax treatment or payment handling until the operator has approved a business model and a complete payment implementation. |

## 3. User controls and limitations to describe accurately

- **Export:** The frontend provides chat and broader data export. The all-data export includes conversation text and project details but excludes image and file attachment payloads. Check the exact export shape again before public copy.
- **Conversation deletion:** The frontend has per-conversation deletion, including a cloud-delete attempt for signed-in users. A failed cloud deletion is surfaced to the user. This is not account deletion and does not establish removal from backups, logs or provider systems.
- **Local clearing:** The settings/data-controls UI offers local conversation clearing. Clearing browser storage is not proof that server-side or provider-held copies are erased.
- **Memory controls:** Users can manage saved squad memories, including clearing them. Verify local and cloud deletion behavior against the deployed version.
- **Account deletion:** No complete account-deletion workflow was identified in the reviewed public production frontend source. A separate staging-only acceptance Worker exists, is guarded to the staging Supabase project, and is not linked as a production user control; its scope and residual operation metadata are documented in Section 22. Do not imply users can delete their whole account or all associated data through the current production UI.
- **Recovery:** Account recovery is tracked separately as a future/parked project. Do not describe a recovery workflow as available unless it has been independently released and tested.

## 4. Privacy Policy content required before publication

The responsible operator and reviewer must complete and approve each item:

- [ ] Legal name of the operator/controller, business or operating entity (if any), and accurate privacy contact details.
- [ ] Intended user audience, minimum age, any parent/guardian consent process, and age-related account handling. Obtain qualified review for teen/child privacy requirements; do not infer the answer from product design.
- [ ] Categories of information collected, including account identifiers, user content, attachments, projects, saved memories, feedback, usage/abuse identifiers, device/request metadata and analytics.
- [ ] Purposes and lawful bases/permissions for each category, as determined by qualified review.
- [ ] Each provider/processor and its role: Supabase, Cloudflare (including Workers AI, D1, rate limiting and relevant logs), PostHog, and any other provider discovered during deployment review.
- [ ] Which content is sent to AI models, which model/provider handles each request mode, and whether the provider retains or uses inputs/outputs under the applicable account terms.
- [ ] Exact retention periods or criteria for each storage location: local browser storage, Supabase application data/Auth, database backups, Cloudflare D1, Cloudflare logs/observability, rate-limit systems, PostHog, model-provider systems and support records.
- [ ] Accurate access, export, correction, deletion and opt-out controls, including limits and exceptions for backups, security records and third-party processing.
- [ ] Security practices described at a level the operator can substantiate, without claiming encryption or guarantees not verified.
- [ ] International processing, hosting regions and cross-border arrangements, as applicable and verified.
- [ ] Complaint/regulator contact and any jurisdiction-specific disclosures, as determined by qualified review.
- [ ] Effective date, versioning, change-notice method and a way to obtain prior versions.

## 5. Terms of Service content required before publication

The responsible operator and qualified reviewer must decide and approve:

- [ ] Contracting operator identity and contact details.
- [ ] Eligible users, minimum age, guardian/parent requirements and who may accept terms.
- [ ] Account responsibilities, truthful account information, credential security, account suspension and termination procedures.
- [ ] Acceptable-use rules, prohibited content/activity, abuse reporting and enforcement process.
- [ ] Ownership and license treatment for user prompts, uploaded files, generated outputs, feedback and service materials.
- [ ] AI-output limitations: possible errors, omissions, outdated information and the need to review important outputs. Do not promise accuracy or suitability for a particular purpose.
- [ ] Availability, maintenance, rate limits, usage caps, model/provider changes and feature availability.
- [ ] Whether the product is free, paid, supported by voluntary contributions, or uses subscriptions; current billing model is not approved by this engineering review.
- [ ] If payments are later introduced: prices, billing interval, renewal, cancellation, refunds, taxes, payment provider, receipts and support procedure, reviewed by the responsible adult/operator.
- [ ] Suspension/termination, data export and post-termination handling.
- [ ] Disclaimers, liability terms, indemnity (if appropriate), governing law and dispute terms only after jurisdiction-specific legal review.
- [ ] How terms changes are announced and when they take effect.

## 6. Operator verification packet — still outstanding

These are release-blocking inputs, not assumptions the engineering team should fill in:

1. **Operator/contact:** identify the responsible legal operator and a monitored privacy/support contact.
2. **Deployment parity:** capture deployed versions/configuration for Pages, Workers, Supabase, PostHog and relevant Cloudflare bindings; reconcile them with this main-branch source snapshot.
3. **Retention schedule:** obtain actual provider settings and written retention/deletion behavior for production data, backups, logs, AI requests and analytics.
4. **Provider terms:** archive the applicable service/data-processing terms for the actual plans and configurations in use.
5. **Age/audience decision:** obtain an adult/operator decision and qualified review for the intended audience and age requirements.
6. **Data-rights operations:** define who receives requests and how identity, export, correction, deletion and exceptions are handled across systems.
7. **Security incident process:** identify the responsible contact and a documented incident escalation/notification process.
8. **Legal review:** have a qualified reviewer assess the completed notices and terms for the actual operator, audience and jurisdictions.

## 7. Release acceptance checklist

- [ ] Source inventory reconciled against deployed runtime.
- [ ] All provider and storage locations documented.
- [ ] Retention and deletion behavior verified, including backups and logs.
- [ ] Analytics consent/opt-out behavior verified in the deployed site; no unsupported anonymity claims.
- [ ] Operator identity, support/privacy contact and audience rules confirmed.
- [ ] Privacy Policy reviewed and approved by the responsible operator and qualified reviewer.
- [ ] Terms reviewed and approved by the responsible operator and qualified reviewer.
- [ ] Public pages linked from the product in an accessible location.
- [ ] Effective date/version recorded and publication/deployment independently verified.

**Gate status:** NOT READY FOR PUBLICATION. This file is an internal requirements checklist only. It does not complete Gate 3 and must not be linked as a user-facing policy.


## 8. Live provider observations — read-only technical pass

**Checked:** 2026-12-21 local date (provider API timestamps may be UTC). These observations are evidence from connected provider APIs, not operator/legal decisions.

### Supabase project metadata

- The connected Supabase account exposes a production project named `Combinze` in `us-east-2` and a staging project named `combinze-staging` in `us-east-1`. Both report `ACTIVE_HEALTHY` and PostgreSQL 17.12.
- The project metadata response does not expose the configured database backup retention, Auth log retention, or a complete provider deletion schedule. Those remain operator/provider-console verification items.
- No database, auth, project, or billing settings were changed.

### Cloudflare D1 inventory

The connected Cloudflare account lists three D1 databases:

- `combinze-usage-ledger`
- `combinze-chat-staging`
- `combinze-account-deletion-staging`

Read-only schema enumeration found these tables:

- `combinze-usage-ledger`: `account_daily_messages`, `analytics_errors`, `budget_settings`, `feedback_submissions`, `usage_daily`.
- `combinze-chat-staging`: `account_daily_messages`, `analytics_errors`, `budget_settings`, `feedback_submissions`, `usage_daily`.
- `combinze-account-deletion-staging`: `account_daily_messages`, `account_deletion_operations`, `account_deletion_rate_limits`, `analytics_errors`, `feedback_submissions`.

This confirms the named databases and schema objects exist; it does not establish their contents, production traffic, retention, or deletion behavior. No row data was queried.

### Deployed Worker observability

A read-only Cloudflare API inspection of `ai-squad-backend` reported:

- Worker observability enabled.
- Invocation logs enabled, persistence enabled, and log head sampling rate set to 1.0.
- Query-string redaction disabled.
- Traces disabled.
- Logpush disabled.

The API response does not state the applicable log expiration/retention period. Do not infer one from these flags; the operator must verify the actual plan-specific retention and any account-level log destinations/exports.

### Deployment/configuration reconciliation item

The live `ai-squad-backend` architecture inspection reported a Workers AI binding but no D1 binding on that Worker. The current main-branch frontend source does not reference the ai-squad-backend workers.dev host. Instead, it points its chat, image, usage and feedback API calls to `combinze-agent-router`; a read-only inspection confirms that Worker has a live D1 resource binding named `USAGE_DB` to `combinze-usage-ledger`, as well as Workers AI and chat/image rate-limit bindings. A source fetch of the deployed router confirms direct SQL use of five ledger tables: `usage_daily`, `budget_settings`, `account_daily_messages`, `feedback_submissions`, and `analytics_errors`. The table-level mapping is documented in Section 15. This does not prove that ai-squad-backend receives zero traffic from other callers, or generalize to the separate staging Workers. The D1 API reports `jurisdiction: null` for `combinze-usage-ledger` (no explicit jurisdiction value returned), while both staging D1 databases report `jurisdiction: us`. Do not infer precise data residency from a null jurisdiction field.

### Still outstanding

- [ ] Confirm whether the responsible operator maintains manual/off-site Supabase backups for the Free-plan projects; the current Supabase docs say Free projects do not receive automatic daily database backups.
- [x] Confirm all three D1 databases report the storage version that supports Time Travel and that the production usage-ledger returns a historical bookmark at or before 2026-11-30T12:00:00Z (more than 20 days before the 2026-12-21 check). This exceeds Cloudflare's documented 7-day Workers Free window; the exact account plan and maximum recovery window remain unverified.
- [ ] Review query-string handling by Worker: ai-squad-backend has query-string redaction disabled, while combinze-agent-router has it enabled. Determine whether user-provided identifiers can enter request query strings and obtain adult-operator review before changing either setting.
- [x] Trace production usage-ledger table-level read/write paths in the deployed combinze-agent-router source (Section 15).
- [x] Read the live PostHog project's privacy settings and event-retention configuration (details in Section 9).

**Scope:** Read-only provider inspection only. No production data rows, secrets, user content, provider settings, billing settings, or deployments were changed.


## 9. Additional live provider configuration — PostHog and clarified D1 wiring

**Checked:** 2026-12-21 local date; provider timestamps are UTC where noted. Read-only API calls only. This section adds configuration facts to Section 8 and supersedes the earlier statement that PostHog retention had not yet been established.

### PostHog live project settings

The live PostHog project API returned:

- IP anonymization enabled (`anonymize_ips: true`).
- DOM autocapture opt-out enabled (`autocapture_opt_out: true`).
- Performance capture opt-in disabled (`capture_performance_opt_in: false`).
- Console capture opt-in disabled (`capture_console_log_opt_in: false`).
- Session recording opt-in disabled (`session_recording_opt_in: false`). A 30-day session-recording retention value is configured in the project settings, but recording capture is currently set to opt-in disabled; do not imply recordings are being collected from that setting alone.
- No PostHog Authorized URLs are configured (`app_urls: []`). PostHog documents this as the toolbar domain authorization/security boundary; with no URLs, the toolbar cannot launch on the product site and some web analytics filters may not work. This setting is not an analytics consent gate and does not prove that SDK event capture is blocked on unlisted domains. See https://posthog.com/docs/health-checks/authorized-urls.
- A test-account exclusion filter references cohort ID 766034. The cohort's membership was separately observed as 0 at the time of the earlier check, so do not state that it currently excludes any populated group.

### PostHog event retention

The live PostHog retention API returned:

- No project-specific retention override (`project_retention_months: null`).
- No organization-level override (`organization_retention_months: null`).
- Effective configured default: 12 months (`default_retention_months: 12`), with a plan maximum of 12 months.
- The API reports that the default period deletes events (`default_period_deletes: true`).
- It also reports `retention_months: null`, `retained_from: null`, and `next_deletion_on: null`, while reporting the next monthly cleanup as 2027-01-03 and `first_pass_on` as 2027-04-03.

Interpretation for policy drafting: record the 12-month configured default and plan limit, but do not claim that all older events have already been deleted or give a specific next deletion date. The provider response indicates older events may still be queryable at this point and does not give a `next_deletion_on` date. The responsible operator should retain a dated provider screenshot/export and confirm the schedule with PostHog before making an absolute deletion-timing promise.

### Clarified Cloudflare Worker/D1 relationship

The additional `combinze-agent-router` architecture inspection confirms the `USAGE_DB` D1 binding to `combinze-usage-ledger`. This is distinct from `ai-squad-backend`, whose architecture inspection showed only the Workers AI resource binding. Use the exact Worker names when describing the live architecture; do not call both components one Worker or imply both share identical bindings.

Cloudflare's Workers Logs documentation states a maximum log retention period of 7 days: https://developers.cloudflare.com/workers/observability/logs/workers-logs/. Read-only Worker Settings API checks report that both `ai-squad-backend` and `combinze-agent-router` have invocation logs enabled, persistence enabled, 100% head sampling, traces disabled, and Logpush disabled. Their query-string settings differ: `ai-squad-backend` has redaction disabled, while `combinze-agent-router` has redaction enabled. The current main-branch frontend source points chat/image/usage/feedback requests at `combinze-agent-router`, not `ai-squad-backend`; treat the latter as a separate deployed Worker whose other callers, if any, are not established by this frontend-source check. Do not collapse the two Workers into one shared setting.

### Supabase plan metadata

The connected Supabase organization metadata reports the Free plan. The project metadata/tools still do not expose the actual configured production backup retention or a complete Auth-log retention schedule. The plan label is not a substitute for verifying those settings and the applicable current provider terms.

### Remaining operator actions

- [ ] Confirm the PostHog event deletion schedule and effective behavior with the provider before describing deletion timing.
- [ ] Adult operator verifies which domains Combinze owns and decides which to add to PostHog Authorized URLs for toolbar access. This is a toolbar/security boundary, not the analytics-consent control; do not update it until domain ownership is confirmed.
- [x] Trace the current main-branch frontend API paths to `combinze-agent-router` and confirm that `ai-squad-backend` is not named as a browser API endpoint in that source (Section 16).
- [ ] Verify Supabase production backup and Auth-log retention in the dashboard or provider confirmation.
- [ ] Confirm Cloudflare account plan, log export destinations and applicable retention/metadata-location settings.
- [ ] Have the responsible adult/operator and qualified legal reviewer approve any public wording derived from these findings.

**Scope:** Read-only inspection. No provider settings, user records, retention settings, production data, deployments, or billing configuration were changed.


## 10. Supabase plan-specific backup and logging documentation

**Documentation checked:** current Supabase documentation retrieved 2026-12-21. These are provider documentation facts combined with the connected organization's observed Free-plan metadata; they are not proof that manual backup exports exist.

### Database backups on the observed Free plan

The connected Supabase organization metadata reports the Free plan. The current Supabase [Database Backups documentation](https://supabase.com/docs/guides/platform/backups) states that automatic daily backups are provided for Pro, Team and Enterprise projects. It recommends that Free-tier projects regularly export their data with the Supabase CLI `db dump` command and maintain off-site backups.

Therefore, do not describe Combinze's Free-plan Supabase projects as having automatic daily database backups or a daily-backup retention window. The connected project tools did not expose a backup inventory or a manual export schedule. Whether the operator has created and maintained independent backups remains unverified.

The same Supabase documentation states that database backups do not include objects stored through the Storage API; they include only the database metadata about those objects. Do not promise that a database backup restores uploaded Storage objects.

### Auth audit logs and log drains

Supabase's [Auth Audit Logs documentation](https://supabase.com/docs/guides/auth/audit-logs) states that Auth audit events are automatically captured and, by default, stored in two places: the project's Postgres `auth.audit_log_entries` table and external log storage accessible through the dashboard. The project can disable Postgres storage while retaining the external log storage.

The documentation retrieved here does not specify a universal retention period for those two Auth audit-log destinations. The live project tools did not expose the project-level toggle or external-store retention schedule. Treat both the live toggle and exact expiry period as unverified until the adult operator checks the dashboard or obtains written provider confirmation.

Supabase's [Log Drains documentation](https://supabase.com/docs/guides/observability/log-drains) states that log drains are available only on Pro, Team and Enterprise plans. Do not assume a Supabase log drain is configured for the observed Free-plan organization.

Supabase's [Platform Audit Logs documentation](https://supabase.com/docs/guides/security/platform-audit-logs) states that organization platform audit logs are available only on Team and Enterprise plans. Do not promise access to those platform audit records under the observed Free plan.

### Policy and operational implications

- [ ] Adult operator confirms whether manual database exports and off-site backups are currently maintained for production.
- [ ] Adult operator inspects Auth > Audit Logs configuration on each Supabase project and records whether Postgres audit-log storage is enabled.
- [ ] Adult operator confirms the external Auth audit-log retention schedule and any accessible deletion controls with Supabase.
- [ ] Do not write a numerical Supabase backup or Auth audit-log retention commitment into the public policy unless the operator has documented evidence for it.

**Source boundary:** plan entitlement is supported by connected account metadata; backup and audit-log behavior above is supported by the linked Supabase documentation; current per-project toggles, manual backup operations, and retention periods remain unverified.


## 11. Staging Worker architecture observations

**Checked:** 2026-12-21 local date. Read-only Cloudflare architecture inspections; these are staging resources and must not be described as production traffic paths.

- **combinze-chat-staging:** Cloudflare architecture reports a D1 binding named **USAGE_DB** to **combinze-chat-staging**, plus Workers AI and chat/image rate-limit bindings. Worker logs are disabled and traces are disabled.
- **combinze-account-deletion-staging:** Cloudflare architecture reports a D1 binding named **USAGE_DB** to **combinze-account-deletion-staging**. Worker Settings API reports invocation logs enabled, persistence enabled, 100% head sampling, traces disabled, Logpush disabled, and query-string redaction disabled. This is staging, not a production Worker.
- Both staging Workers expose workers.dev hostnames. Their presence does not establish that they receive production user traffic.
- The production usage-ledger binding remains the separate **combinze-agent-router → USAGE_DB → combinze-usage-ledger** relationship recorded in Section 9.

### Follow-up

- [ ] Confirm whether staging environments ever contain real user content or only synthetic/test data.
- [ ] Confirm the account-deletion staging Worker log persistence, sampling and retention settings before using it with any real account data.
- [ ] Keep all staging data stores and endpoints distinct in the user-facing data-flow description.

**Scope:** Architecture/configuration metadata only. No staging or production data rows were read, and no Workers, D1 databases, logs, settings or deployments were changed.


## 12. Production Pages host and canonical URL verification

**Checked:** 2026-12-21 local date. Repository configuration, branch metadata, workflow run metadata, and Cloudflare Pages project inventory were read without changing deployment configuration.

### Production deployment path

The repository main-branch workflow is named **Deploy Combinze to GitHub Pages**. It runs on pushes to main and manual dispatch, builds the public Pages artifact using scripts/stage-pages.mjs, uploads the dist artifact, and deploys it with the GitHub Pages deployment action.

The current main branch points to commit 2a26e4f0e3b2f80a3589a30d12a65d621609b134. Its GitHub Pages deployment workflow run (run number 185) completed successfully. The deployment job reports success for artifact build, upload, and deploy; the retry step was skipped.

### Cloudflare Pages is staging

The connected Cloudflare account Pages project inventory returned **combinze-staging** with hostname **combinze-staging.pages.dev**, production branch **staging**. No production Pages project was listed in that Cloudflare account. Therefore, do not describe Cloudflare Pages as the production hosting service based on the current account inventory.

### Production Pages URL confirmed by deployment output

The main-branch index.html explicitly declares `https://aniable77.github.io/ai-squad/` in its canonical link and Open Graph URL, and sitemap.xml lists the same URL. The deployed combinze-agent-router source also allows the browser Origin `https://aniable77.github.io`.

In addition, the successful GitHub Pages production deployment job (run number 185) logged the evaluated GitHub Pages environment URL as:

**https://aniable77.github.io/ai-squad/**

These independent repository, deployed Worker and production deployment-job values agree on the intended production URL. The connected read-only GitHub interface did not expose the repository Pages custom-domain setting, so a separate custom-domain alias or redirect configuration remains unverified. Do not add domains to PostHog Authorized URLs until the adult operator confirms which domains Combinze owns. If a custom domain is attached, its browser Origin would not match the currently inspected router CORS allowlist without a separately reviewed Worker change.

### Operator follow-up

- [x] Confirm the production Pages environment URL from the successful deployment job output: https://aniable77.github.io/ai-squad/.
- [ ] Adult operator checks repository Settings → Pages for any separate custom-domain alias or redirect configuration and confirms its HTTPS behavior.
- [ ] Confirm the deployed production site matches the latest intended public artifact.
- [ ] Only after confirmation, decide which owned production/staging domains belong in PostHog Authorized URLs for toolbar access and verify toolbar behavior. Do not treat this setting as restricting SDK event collection.
- [ ] Keep combinze-staging.pages.dev and the staging Worker endpoints out of the public production-host disclosure unless the audience needs them.

**Scope:** Read-only hosting/deployment inventory. No DNS records, GitHub Pages settings, Cloudflare Pages settings, PostHog allowlist values, repository deployment workflows, or live deployments were changed.


## 13. Public Pages artifact contents and future policy publication path

**Checked:** repository main at commit 2a26e4f0e3b2f80a3589a30d12a65d621609b134. The main-branch GitHub Pages workflow runs scripts/stage-pages.mjs before uploading the static artifact.

The build script defines an explicit allowlist of nine public files: index.html, admin.html, status.html, support.html, sw.js, manifest.webmanifest, icon.svg, robots.txt, and sitemap.xml. It clears and rebuilds the dist directory from only those listed files. No dedicated Privacy Policy or Terms of Service page is in the current allowlist.

Therefore:
- The current production Pages artifact does not publish the internal checklist from PR #187.
- A public Privacy Policy or Terms page will not become live merely by adding a source file to the repository; the approved page must be added to the build allowlist and linked from the product.
- No public legal page should be created, linked, or deployed until the responsible adult/operator and qualified legal reviewer approve the final content.

### Future release acceptance steps — not yet authorized

- [ ] Create separate public Privacy Policy and Terms pages only after approval of their complete content.
- [ ] Add the approved pages to the explicit PUBLIC_FILES allowlist in scripts/stage-pages.mjs.
- [ ] Add visible, accessible links from the main product UI and other appropriate public entry points.
- [ ] Build and inspect the exact Pages artifact, verify the policy pages and links in staging, then run the authorized production release.
- [ ] Verify the final live URLs and effective dates after deployment.

**Scope:** Read-only repository/workflow inspection. No public pages, build scripts, footer links, deployments, or policy text were changed.


## 14. Live PostHog health-check warnings

**Checked:** 2026-12-21 local date. The connected PostHog health summary reports two unsnoozed, active, non-dismissed issues. Both have warning severity; the summary reports no critical issues.

### Authorized URLs warning

- PostHog reports no Authorized URLs configured.
- The issue has remained active since 2026-11-27.
- PostHog-authored remediation confirms this is the project's app_urls setting and that the setting is a toolbar redirect/security boundary. It is not the SDK analytics-consent control.
- PostHog explicitly warns not to populate it unattended from pageview host data. Anyone with the public project token could send spoofed pageview events with arbitrary host values; an observed host is not proof that Combinze owns it.
- Action remains with the adult operator: confirm ownership of the actual production and any intended staging domains, then decide which ones to authorize. No setting was changed.

### Reverse proxy warning

- PostHog reports that no reverse proxy is detected. The issue has remained active since 2026-12-18.
- PostHog describes this as a potential tracking-accuracy concern because ad blockers may affect direct ingestion. It is a warning, not a critical issue, and does not by itself prove events are missing.
- A reverse proxy would change the path through which analytics data is transmitted and require a verified owned domain, code/configuration changes, testing and deployment. Treat it as a separate operator decision, not an automatic privacy/legal gate.
- No proxy was created, no DNS or Worker route was changed, and no SDK host setting was changed.

### Gate interpretation

These two health warnings do not change the finding that the consent-first implementation remains in an unmerged draft PR and is not the production consent gate. The Authorized URLs warning is domain-authorization hygiene; the reverse-proxy warning is an analytics delivery/reliability consideration. Neither is evidence of a critical PostHog incident.

**Scope:** Read-only health-check inspection. No PostHog issues were dismissed or snoozed, and no provider or code settings were changed.


## 15. Production usage-ledger D1 table access traced in deployed router source

**Checked:** 2026-12-21 local date. The active Cloudflare combinze-agent-router Worker source was fetched read-only and its env.USAGE_DB.prepare SQL statements were enumerated. This traces how that Worker uses the D1 database bound as USAGE_DB; it does not inspect user rows or establish the contents of the database.

| D1 table | Confirmed router source use | Data significance |
|---|---|---|
| usage_daily | Inserts daily rows; updates estimated cost, chat/image request counts and blocked-request counts; reads daily totals for admin reporting. | Operational usage and estimated AI cost telemetry. The source labels cost as estimated, not an invoice. |
| budget_settings | Reads the daily spending limit during usage reservation; admin budget route updates the limit. | Configuration/operational budget values. |
| account_daily_messages | Reads and writes the per-account daily usage record; increments call count and checks the current daily usage cap. | Includes an account key, UTC usage day, request ID, creation time and call count. The source forms signed-in keys from the user ID and guest keys from a SHA-256 digest of the request IP. A hash should not be described as anonymous data. |
| feedback_submissions | Signed-in feedback route inserts feedback; admin feedback route reads recent submissions. | Stores user ID, category, rating, free-text feedback message and timestamp. This is user-submitted content, not just analytics metadata. |
| analytics_errors | Inserts error records with an ID, endpoint, HTTP status and timestamp. | Error/diagnostic metadata; the inspected insert does not store a request body or conversation text. |

### D1 Time Travel and actual restore-window observation

Cloudflare's [D1 Time Travel documentation](https://developers.cloudflare.com/d1/reference/time-travel/) states that Time Travel is always enabled on supported D1 storage and permits restoration within the last 7 days on Workers Free or 30 days on Workers Paid. The Cloudflare D1 inventory returned storage version production for all three Combinze D1 databases; Cloudflare documentation identifies that storage version as supporting the Time Travel API.

A read-only GET request to the production combinze-usage-ledger Time Travel bookmark endpoint, with a target timestamp of 2026-12-01T00:00:00Z, succeeded and returned a valid bookmark. As of 2026-12-21, this establishes that the production usage-ledger has a restore point at or before a date at least 20 days earlier. This is beyond the 7-day Workers Free window and is consistent with the documented 30-day Workers Paid window, but this observation alone does not prove the account subscription tier or exact maximum retention limit. No restore operation was performed.

The staging databases are also on the Time Travel-capable storage version, but they were created on 2026-12-21; this pass did not establish a comparable multi-week staging restore window. Time Travel is backup/restore history, not a promise of application-level deletion. Rows removed now may still exist in earlier restore points until those points age out of the applicable provider retention window.

### What this establishes — and what it does not

- The production usage-ledger D1 is actively referenced in the deployed combinze-agent-router source for the five table purposes above.
- The router's D1 SQL statements do not name conversation, project, or saved-memory tables. Do not therefore describe the usage-ledger as the storage location for chat history, user projects, or saved squad memories.
- The free-text feedback message is stored in production D1. Its actual retention, deletion, backup and operator-access rules are not established by this source inspection. The production router has no per-user D1 DELETE statement or per-user cleanup endpoint for feedback_submissions or account_daily_messages. The deletion operations found in the separate combinze-account-deletion-staging Worker target only its own staging D1 database (Section 22); do not treat them as a production deletion implementation.
- This is source/configuration evidence, not a count of live writes or proof that every route has received production traffic.
- The production router has no D1 DELETE statements for any of the five usage-ledger tables, and no Cloudflare Cron Trigger or Supabase pg_cron job was found in the inspected environments. Per-user usage/feedback deletion and age-based cleanup of guest-key records, feedback text, diagnostics and aggregate rows therefore remain unimplemented in the inspected production path; any external/manual cleanup process is unverified.
- It does not establish which data the separate staging Workers have received. Keep staging storage and production storage distinct.

### Operator follow-up

- [ ] Confirm the exact account-level D1 Time Travel maximum and deletion behavior for each database; the production usage-ledger bookmark check establishes a working restore point at least 20 days back, but not the maximum retention period or the account's subscription tier.
- [ ] Confirm whether staging Workers use synthetic-only data before any real user information is processed there.
- [ ] Do not state that feedback text is immediately deleted or that D1 backups are absent/present until the operator verifies the applicable provider configuration.

**Scope:** Read-only deployed-source inspection. No D1 queries, database rows, logs, credentials, secrets, Worker settings, deployments or user records were changed or returned in this source mapping.

## 16. Production frontend-to-Worker request path traced from source

**Checked:** repository main source and deployed Worker source on 2026-12-21. This is a static code/configuration trace, not request-volume evidence.

### Current browser API destination

The current main-branch index.html defines the following API base destinations:

- Chat API: https://combinze-agent-router.reedyjhaddon.workers.dev/chat
- Image API: https://combinze-agent-router.reedyjhaddon.workers.dev/image

The same frontend derives the related usage and feedback endpoints from the chat URL by replacing the /chat path with /usage and /feedback. The current index.html does not contain the ai-squad-backend workers.dev hostname. Therefore the current repository-declared production browser client is configured to use combinze-agent-router for its chat, image, usage and feedback requests. This does not prove there are no other clients or callers using ai-squad-backend.

### Browser origin and CORS

The deployed combinze-agent-router source has a strict allowed-origin set containing https://aniable77.github.io. This matches the canonical origin declared in the main-branch index.html and sitemap.xml. If the adult operator later attaches a different custom domain, the current CORS configuration may reject browser calls from that origin; any change must be reviewed and tested with the hosting/domain change rather than assumed to work.

### Chat and attachment data sent to Workers AI

The current frontend submits chat requests containing the selected specialist, message text, conversation context, attachment metadata and payloads, thinking-mode flag and daily request identifier. The deployed router source limits context to the most recent 5,000 characters and message text to 6,000 characters. It accepts up to four attachments per message and handles image payloads, PDF file data and text-file content. The router constructs the user message content and forwards it to its Cloudflare Workers AI binding.

The deployed router source selects:
- Normal chat: @cf/google/gemma-4-26b-a4b-it
- Thinking mode: @cf/qwen/qwen3.8-27b
- Image generation: @cf/black-forest-labs/flux-1-schnell

This means user messages, conversation context and supported attachment content are sent through the Combinze Worker to Cloudflare Workers AI for inference. The policy must explain that AI-processing path accurately and should not imply that content stays only in the browser or Supabase. Provider-side retention/training behavior still requires review of the applicable Cloudflare terms and plan.

### What the usage ledger does not contain

The D1 table mapping in Section 15 shows usage counters, request/account identifiers, budget settings, feedback messages and limited error metadata. The deployed router SQL does not insert chat message bodies, conversation context, attachment payloads or generated image contents into the five usage-ledger tables. This does not rule out provider-side processing or other storage/logging paths outside these specific D1 statements.

### Separate ai-squad-backend Worker

The Cloudflare account still lists a deployed Worker named ai-squad-backend with a Workers AI binding and no D1 binding in its inspected architecture. Its logging configuration is recorded in Section 9. The current main-branch frontend does not reference its workers.dev host, so do not describe it as the current browser client endpoint. Do not claim it receives no traffic: other clients, scripts or callers were not ruled out.

### Operator follow-up

- [ ] Confirm the actual live GitHub Pages artifact still matches the reviewed main-branch index.html and sitemap.xml.
- [ ] Review Cloudflare Workers AI data-processing, retention and training terms for the actual account plan and selected models.
- [ ] Confirm whether any other clients or services call ai-squad-backend and whether its logging/query-string behavior is relevant to real user information.
- [ ] Keep the exact distinction between client-to-router API transmission, Supabase cloud sync, D1 operational records and provider-side AI inference in the public data-flow description.

**Scope:** Read-only source and configuration inspection. No chat requests, attachment contents, user records, D1 rows, provider settings, DNS, Worker deployments or production Pages deployments were changed.

## 17. Cloudflare Workers AI content handling commitments and application-log caveat

**Documentation checked:** current Cloudflare Workers AI Data Usage documentation, https://developers.cloudflare.com/workers-ai/platform/data-usage/.

Cloudflare states that for standard Workers AI inference requests that do not invoke a stateful feature, it processes Customer Content only as long as needed to provide the service and does not retain inputs or outputs after they are no longer needed to process the request and deliver the response, subject to the exceptions in its documentation and applicable agreements. Cloudflare also states that it does not use Workers AI Customer Content to train AI models and does not make that content available to other Cloudflare customers.

Cloudflare defines Customer Content to include inputs such as text prompts, images and audio, as well as outputs such as generated text and images. The documented exceptions include cases where content is stored through a stateful feature, written to application logs, or sent to another provider/service with its own terms.

### Applicability to the inspected Combinze router

The deployed combinze-agent-router source calls the Workers AI binding directly with standard inference requests for chat and image generation. The inspected source did not show AI Gateway, a batch inference feature, or a separate third-party model provider in this request path. It uses the model identifiers recorded in Section 16.

The router source does not explicitly write the chat message, conversation context, image prompt or attachment payload into its own D1 usage-ledger statements, and it does not directly pass those request-body fields to console.error. However, catch blocks did pass raw exception objects to console.error in the deployed source, including around AI inference and image-generation failures. It is not established whether those exception objects can contain echoed request content or provider response details. Because the Worker has persisted invocation logs enabled, raw exception objects created a plausible route for content to enter application logs.

A separate code-only remediation proposal is now open in draft PR #188: https://github.com/aniable77/ai-squad/pull/188. It replaces raw exception objects with static operation labels and retains only the allowlisted numeric PostHog HTTP status metadata. A new regression validator checks all console.error calls and is wired into the frontend-validation workflow. GitHub Actions run 50942297029 completed successfully, including the new Worker error-logging privacy check. PR #188 remains open, draft, unmerged and undeployed. Therefore, the production Worker still has the pre-remediation logging code until the responsible adult/operator reviews, approves, merges and separately authorizes deployment.

### Policy drafting boundary

- It is supportable to say that Combinze routes chat prompts, context, supported attachments and image-generation prompts through its Cloudflare Worker to Cloudflare Workers AI, subject to the exact production deployment matching the inspected source.
- Cloudflare's current Workers AI documentation states no model training on Customer Content and no retention beyond processing for standard inference, subject to its listed exceptions and applicable agreements.
- It is not yet supportable to promise that no user content ever appears in Worker console logs or in any other Combinze storage. Raw exception-object logging is present in the currently deployed code; a proposed redaction change in draft PR #188 passed CI but has not been merged or deployed.
- The responsible adult/operator and qualified legal reviewer must review Cloudflare's applicable agreement, Privacy Policy, Workers AI Data Usage documentation and the actual console-error behavior before approving public wording.

### Operator follow-up

- [ ] Adult operator reviews draft PR #188 and authorizes merge/deployment only after code review and release testing.
- [ ] After an authorized deployment, verify the live router version contains the redacted logging code and keep the new static-message validator in CI.
- [ ] Confirm whether any already-retained historical logs contain user content; do not export or paste user content into this engineering checklist.
- [ ] Confirm the applicable Cloudflare Self-Serve or Enterprise agreement and whether any additional account-level processing terms apply.
- [ ] Keep the Workers AI no-training/standard-inference commitment distinct from Combinze's own D1, Supabase, PostHog and Worker-log retention practices.

**Scope:** Provider documentation search and static deployed-source review only. No prompt, attachment or response content was queried; no logs, user records, provider settings or deployments were changed.

## 18. PostHog reverse-proxy warning traffic context

**Checked:** PostHog aggregate trends query, last seven-day relative window as of 2026-12-21 local time / 2026-12-22 UTC.

The live PostHog project returned 26 total $pageview events for a query with date_from=-7d. The returned calendar labels span 2026-12-15 through 2026-12-22, including partial boundary days. This is an event count, not a unique-person count and not proof of 26 real visitors. The project token is public to the browser, so event submissions can be spoofed.

### Triage

- The reverse_proxy health issue remains an active warning, not a critical incident.
- At the currently observed low pageview volume, missing reverse-proxy protection is a low-priority analytics-reliability hygiene item rather than a launch-critical outage.
- Do not create a proxy or change SDK api_host as an automatic fix. It would require an owned hostname, DNS/Worker routing, code changes, testing and operator approval.
- Keep the warning visible and revisit if production traffic grows or analytics completeness becomes important to an operational decision.
- Do not dismiss or snooze the warning based solely on the current low event count.

**Scope:** Aggregate event-count query only. No person-level, session-level, URL-level or user-content records were queried.


## 19. Cloudflare D1 Time Travel and recovery-window verification

**Checked:** 2026-12-21 local date. Read-only D1 database metadata and current-bookmark API calls were made for the production usage ledger and both staging databases.

### Live database metadata

All three D1 databases report storage version **production**, which Cloudflare documents as supporting the current Time Travel API. The current-bookmark endpoint returned a bookmark successfully for each:

- Production usage ledger: current bookmark returned.
- Chat staging database: current bookmark returned.
- Account-deletion staging database: current bookmark returned.

These calls retrieve backup/recovery metadata only. No restore, query, write, or database-row read was performed.

### Cloudflare documented recovery windows

Cloudflare's [D1 Time Travel documentation](https://developers.cloudflare.com/d1/reference/time-travel/) states:

- Workers Free plan: restore to any minute within the last 7 days.
- Workers Paid plan: restore to any minute within the last 30 days.
- Time Travel is always on for databases using the production storage subsystem; it does not need separate activation.
- Restoring is destructive and overwrites the database in place.
- The same documentation explicitly lists a prior `DELETE` statement as an example of a change that can be recovered by Time Travel. Therefore, deleting a row from the current D1 database does not immediately remove it from every retained historical restore point; earlier bookmarks can still represent the pre-deletion state until they age out of the applicable recovery window. Do not promise immediate erasure from D1 recovery history.

### What remains unverified for Combinze

The Cloudflare account plan was not established in the connected read-only checks. Therefore, the effective 7-day versus 30-day recovery window for Combinze's three databases remains **unverified**. A successful current-bookmark response proves that the API can return the current bookmark; it does not prove the oldest available recovery point.

A historical read-only bookmark lookup was made against the production usage-ledger for the nearest bookmark at or before 2026-11-30T12:00:00Z. The request succeeded and returned a bookmark. The ledger was created on 2026-11-28, so the requested point was within its lifetime and more than 20 days before the 2026-12-21 local-date check. This demonstrates an accessible recovery point older than Cloudflare's documented 7-day Workers Free window and is consistent with the documented 30-day Workers Paid window. It does not prove a full 30-day window or the account's billing tier. The two staging databases were created on 2026-12-21; their current-bookmark lookups succeeded, but an older timestamp was not tested for them. No destructive restore was attempted. The adult operator should confirm the account tier and oldest available point in the dashboard before any exact recovery-window promise is made.

### Operator follow-up

- [ ] Adult operator confirms whether the Cloudflare account is on Workers Free or Workers Paid.
- [ ] Record the actual oldest available Time Travel point for each database from the Cloudflare dashboard.
- [ ] Confirm whether any separate export workflow stores D1 snapshots in R2 or another destination for retention beyond the Time Travel window.
- [ ] Include the applicable backup/recovery window in the internal data inventory only after these checks; distinguish recoverability from ordinary application-data retention and deletion.

**Scope:** Read-only database metadata/current bookmark checks and current Cloudflare documentation. No database rows, secrets, backup exports, restores, account subscriptions, or Worker settings were changed.


## 20. Cloudflare R2 and Workflows backup-destination inventory

**Checked:** 2026-12-21 local date. Read-only Cloudflare account resource inventory.

- The Cloudflare R2 bucket-list API returned HTTP 403 with the explicit provider message that R2 must be enabled through the Cloudflare Dashboard. This indicates R2 is not enabled for the inspected account; it is not evidence of an empty enabled bucket namespace.
- The Cloudflare Workflows list API returned zero configured Workflows.
- No Cloudflare-native R2 bucket or scheduled Workflow export destination was identified for the D1 databases in this account.
- This does not rule out a manual export stored outside Cloudflare or a backup maintained by another provider. Neither was inspected or verified.

### Operator follow-up

- [ ] Confirm whether manual D1 exports are stored outside Cloudflare and who is responsible for maintaining them.
- [ ] Do not describe D1 Time Travel as an independent off-platform backup; it is Cloudflare-managed recovery within the applicable plan window.
- [ ] If longer retention or off-platform copies are required, the adult operator should decide on a backup design and retention policy before any resource is enabled or configured.

**Scope:** Read-only account resource inventory. R2 was not enabled, no Workflow was created or modified, no data was exported, and no databases or production settings were changed.


## 21. Supabase Auth audit-log storage and recent activity

**Checked:** 2026-12-21 local date. The audit used schema metadata, aggregate-only Postgres SQL, and aggregate-only unified-log SQL. No individual Auth event rows, user identifiers, IP addresses, user agents, or event messages were retrieved.

### Postgres audit-log table

The production and staging databases both expose the Supabase system table auth.audit_log_entries. A read-only aggregate query returned:

- Production: 0 rows; no oldest or newest entry timestamp.
- Staging: 0 rows; no oldest or newest entry timestamp.

This means the table currently supplies no Postgres-resident audit events for the inventory. It does not, by itself, prove the Auth audit-log database-writing toggle is disabled or establish a deletion/retention policy.

### Supabase external Auth log stream

An aggregate-only query against Supabase's unified logs stream for the preceding 24 hours returned:

- Production: 6 events from source auth_audit_logs and 60 from source auth_logs.
- Staging: 14 events from source auth_audit_logs and 49 from source auth_logs.

This confirms that Auth and Auth-audit log activity is visible in the provider's external log stream during the checked window. It is not a count of unique people or accounts, and the query did not retrieve individual event details.

Supabase's [Auth Audit Logs documentation](https://supabase.com/docs/guides/auth/audit-logs) describes two default storage destinations: the project's Postgres auth.audit_log_entries table and external log storage. It also documents a dashboard option to disable Postgres-table storage while keeping external log storage. The observed combination (external Auth-audit activity, empty Postgres table) is consistent with Postgres-table storage being disabled, but the live dashboard toggle was not directly inspected; do not state that its exact setting is confirmed.

Supabase's [Logs documentation](https://supabase.com/docs/guides/observability/logs) states that log retention depends on the project's pricing plan. The connected organization is on the Free plan, but the documentation retrieved for this pass did not establish an exact numeric retention period for Auth-audit events in external log storage. The Auth Audit Logs documentation also does not specify a universal numeric expiry. No retention period is inferred from the last-24-hour query window.

### Operator follow-up

- [ ] Adult operator checks Authentication → Audit Logs for both projects and records whether writing to auth.audit_log_entries is disabled.
- [ ] Confirm the exact retention period and deletion behavior for external Supabase Auth audit logs applicable to the Free-plan projects.
- [ ] Do not claim Auth audit events are absent: recent aggregate counts show activity in the external provider log stream.
- [ ] Do not promise a numeric Auth-log retention period until a provider dashboard setting or written provider confirmation establishes it.

**Scope:** Schema metadata and aggregate counts only. No individual event rows, identities, IP addresses, user agents, event payloads, or user content were read. No Auth settings, database settings, records, or provider configurations were changed.


## 22. Staging-only account-deletion acceptance Worker and residual metadata

**Checked:** 2026-12-21 local date. Read-only deployed Worker source, Worker schedule metadata, D1 table/schema inventory, and Supabase foreign-key metadata were inspected. No deletion request was sent and no rows were changed.

### Staging-only guard

The separate Worker combinze-account-deletion-staging exposes a staging acceptance page, /health and /account/delete. The page labels itself STAGING ONLY, instructs the operator to use a disposable non-admin staging account, and warns not to enter a production or personal account. The Worker checks that the configured Supabase URL exactly matches its hard-coded staging Supabase URL before the deletion endpoint will proceed. It also requires a server-side SUPABASE_SERVICE_ROLE_KEY Worker secret, a verified signed-in user, and the exact confirmation phrase DELETE MY ACCOUNT.

This Worker is separate from the production combinze-agent-router and ai-squad-backend components. It is not linked from the public production frontend and does not call the production Supabase project. Its existence is evidence of a staging acceptance mechanism, not a production account-deletion control.

### Data removal performed by the staging Worker

The inspected staging route performs these actions:

- Deletes the matching user-key row from staging account_daily_messages.
- Deletes staging feedback_submissions rows for the Supabase Auth user ID.
- Records a staged operation state in staging account_deletion_operations.
- Calls the Supabase Auth Admin DELETE endpoint against the staging Supabase URL.
- Treats only documented completed-deletion responses (HTTP 200 or already absent HTTP 404) as a confirmed Auth deletion; uncertain/other outcomes are marked for reconciliation rather than reported as complete.

Read-only Postgres catalog queries on both production and staging confirmed ON DELETE CASCADE foreign keys from auth.users to public.conversations, public.projects, and public.squad_memories. Thus, an Auth-user deletion in either schema is configured to cascade to those three application tables, as well as related Auth identity/session tables. This is schema metadata, not proof that the staging endpoint was executed or tested against production.

### Residual and retained records

- The staging Worker hashes the Supabase user ID with a purpose-specific prefix to form user_key for the deletion operation record.
- Successful operation records are updated to status complete and retained in account_deletion_operations; the inspected Worker has no DELETE statement for completed operations.
- A failed pre-Auth operation can remove only its own started operation lock. Uncertain Auth outcomes and reconciliation failures retain an operation record for operator follow-up.
- Expired account_deletion_rate_limits rows older than 24 hours are removed only when another deletion request invokes the Worker. There is no Cron schedule configured for this Worker.

- The staging Worker has invocation logging enabled, persistence enabled, 100% head sampling, traces disabled and Logpush disabled. Query-string redaction is disabled.
- Static source inspection found 15 console.error calls; several pass raw exception objects (including auth verification, D1 cleanup, Auth deletion and operation-reconciliation errors). The source does not establish whether those exception objects can contain user identifiers, provider response data or other account-related content.
- The production router's proposed PR #188 redaction change does not cover this separately deployed staging Worker. It remains unchanged and needs its own reviewed logging/privacy decision before real personal accounts are ever used there.
- The Worker does not delete aggregate usage_daily rows or analytics_errors from the separate production usage ledger. The staging Worker is bound to its own account-deletion staging D1 database, not the production usage ledger.
- The Worker has no scheduled deletion/retention job. The retention and access policy for completed operation records and reconciliation metadata therefore remains an operator decision requiring review; do not imply those records are immediately erased.

### Newer guarded implementation prototype — PR #185

The later open draft [PR #185](https://github.com/aniable77/ai-squad/pull/185) adds a separate guarded account-deletion implementation. Its production-router source, Settings UI and D1 migration files are prepared on a branch based on `polish/first-public-beta-ui`; they are not merged into `main` or deployed to production. The hosted acceptance Worker remains the separate staging-only Worker described above.

The latest PR #185 dossier records a successful hosted deletion using a fresh disposable non-admin staging account against the strict session-bound freshness policy, followed by independent read-only verification of zero staging Auth users, zero rows in staging conversations/projects/squad_memories/admin_members, zero D1 account-linked usage/feedback rows, and completed operation-ledger state with no unresolved operations at the time of that check. The PR's latest recorded Frontend validation and Chromium browser smoke runs (50759586078 and 50759586023) passed.

The implementation draft requires a signed session-bound authentication event within five minutes, a matching subject and non-empty session ID, an explicit interactive-method allowlist, and rejects token refresh, recovery and other non-interactive methods as freshness proof. It blocks **all** accounts with an `admin_members` row. A real hosted Google OAuth sign-in/deletion test remains outstanding: the acceptance page has a PKCE code path and simulation coverage, but provider credentials/callback allowlisting have not been configured for a real run.

The operation ledger uses a purpose-prefixed SHA-256 user key and random operation reference. The separate reconciliation-identity proposal remains unapproved because an operation reference cannot by itself resolve the Auth subject. Completed-record retention is also unapproved. The production source requires exact production Supabase URL/publishable-key configuration, a protected production service-role secret, and the production operation-ledger migration; these are not configured/applied in the live production Worker/D1.

### Privacy and release implications

- The staging acceptance page and route must not be described as a production feature or as evidence that a production account-deletion request can currently be completed through the public UI.
- PR #185 is a guarded implementation prototype with hosted disposable-account staging evidence, not a production release. Its Settings UI and production-router source are still draft and undeployed.
- The prototype does not establish deletion from provider backups, provider/external logs, browser caches on other devices, third-party model systems, support records or any other copies outside the inspected tables and FK cascades.
- The account-wide read-only Worker audit in Section 28 found 12 exception-object log arguments in the deployed staging deletion Worker. PR #189 now contains a redacted review snapshot for it, but that snapshot is not deployed.
- Before any production account-deletion release, the responsible adult/operator must approve the end-to-end scope, session-freshness policy, admin blocking behavior, D1/Auth failure and reconciliation procedure, operation-record retention, correlation design, backup/log handling, support process and user-facing policy wording.

**Scope:** Read-only source/configuration and database-catalog inspection. No account-deletion endpoint was called; no staging or production Auth user, D1 row, conversation, project, memory, log or setting was deleted or changed.


## 23. Live Supabase row-level security policies for user-owned content

**Checked:** 2026-12-21 local date. Read-only queries against Postgres catalog metadata were run in both the production and staging Supabase projects. No table rows or user content were selected.

The live production and staging databases both report the following authenticated-user row-level security policies:

- **public.conversations:** authenticated users can insert, select, update and delete rows only where user_id equals auth.uid(); insert/update checks require the same ownership condition.
- **public.projects:** authenticated users can insert, select, update and delete rows only where user_id equals auth.uid(); insert/update checks require the same ownership condition.
- **public.squad_memories:** authenticated users can insert, select, update and delete rows only where user_id equals auth.uid(); insert/update checks require the same ownership condition.

The catalog also reports row-level security enabled but not forced (relforcerowsecurity=false) on the inspected public tables. These policies describe the normal anon/authenticated client roles; table owners and privileged service roles can bypass RLS under PostgreSQL/Supabase rules. Do not convert this into an absolute guarantee covering service-role or administrative access.
- **public.admin_members:** the inspected policy allows an authenticated user to select only their own membership row (user_id equals auth.uid()). No user-facing write policy was returned by this catalog query.

### Privacy interpretation

- The live policy metadata supports describing these three content tables as row-scoped to the authenticated owner at the Postgres RLS layer.
- This is a database authorization control, not proof that all copies, exports, backups, analytics, logs or provider-held content are deleted when a user deletes a row.
- The inspection did not audit every table, every database role, service-role bypass paths, views, functions or API endpoint. Do not generalize these specific policies into a blanket claim that all Combinze data is accessible only to its owner.
- The staging-only account-deletion Worker can call Supabase Auth Admin after its staging checks; the Auth-user foreign-key cascades for conversations, projects and squad_memories were separately verified in Section 22. There is no equivalent production account-deletion route identified in the public production frontend.

### Operator follow-up

- [ ] Include this limited RLS statement in the internal security/privacy inventory; do not convert it into an absolute security guarantee.
- [ ] Keep service-role and administrative access review separate from authenticated-client RLS behavior.
- [ ] Confirm how any copies in backups, logs, exports and third-party services are handled when an individual row is deleted.

**Scope:** Postgres catalog metadata only. No user rows, conversations, projects, memories, identities, feedback messages or other user content were read or changed.


## 24. Production username-signup IP-hash rate-limit storage

**Checked:** 2026-12-21 local date. The Supabase production Edge Function inventory, deployed username-signup version 3 source, applied migration list, table-column metadata, RLS catalog and table grants were inspected read-only.

### Live deployment and processing

- Production lists one active Edge Function, username-signup, version 3, with JWT verification disabled. The function handles its own request validation and is intended for unauthenticated account creation.
- The deployed source checks the Origin against the configured production Pages origin, requires JSON, caps request-body length, validates username/password formats, and uses the service-role client only on the server.
- It reads the CF-Connecting-IP request header and computes SHA-256 over the service-role key concatenated with the IP. The derived value is sent to the service-role-only reserve_username_signup_attempt(text) RPC.
- The RPC applies an advisory transaction lock, removes rate-limit rows older than one hour, counts recent attempts for that derived IP key, blocks at five attempts within the rolling hour, and inserts an attempt row when allowed.
- Production's applied migration history includes atomic_username_signup_rate_limit (version 20261214000117), matching the repository migration that defines this cleanup and reservation function.

### Table access and stored fields

- public.username_signup_attempts has RLS enabled, with no client policies.
- Its columns are id, ip_hash and created_at. The table does not store the raw IP address in the inspected schema.
- Read-only privilege checks returned no SELECT or INSERT table privilege for anon or authenticated; service_role has SELECT and INSERT privileges.
- The deployed Edge Function passes only the derived hash to the RPC; the service-role key is not returned to the client.

### Retention caveat

The migration deletes rows older than one hour only when reserve_username_signup_attempt is called by a new signup attempt. There is no separate scheduled cleanup job or Cron schedule for this process. Therefore, an attempt row older than one hour can remain in the table until another signup request invokes the RPC. Do not state that this table has a guaranteed one-hour maximum storage lifetime or that cleanup runs continuously.

The SHA-256 value is a pseudonymous derived identifier, not anonymous data. It is based on a secret-prefixed IP input, but it remains a stable rate-limit key during the relevant window.

### Policy and operator implications

- The policy should describe an IP-derived rate-limit identifier used to protect username signup, not raw IP address storage in this table.
- The retention wording should say that older attempt rows are removed on subsequent signup attempts, subject to operational use of the function; do not promise automatic deletion at exactly one hour.
- The responsible operator should decide whether a scheduled cleanup is required and approve any future change separately. No cleanup schedule was added.

**Scope:** Provider deployment metadata, function source, applied migration metadata, table schema, RLS policy metadata and role privileges only. No signup attempts, IP addresses, usernames, passwords, account records or user content were queried. No migrations, function deployments, tables, grants or settings were changed.


## 25. Cloudflare Worker invocation inventory and legacy processor traffic

**Checked:** 2026-12-21 local date; Cloudflare Analytics GraphQL aggregate query window 2026-12-15T00:00:00Z through 2026-12-22T00:00:00Z. The query returned per-Worker total requests and error counts only. No individual logs, request URLs, methods, payloads, user identifiers or prompt content were retrieved.

| Deployed Worker | Requests | Errors | Inventory interpretation |
|---|---:|---:|---|
| ai-squad-backend | No rows | No rows | Legacy retirement responder; no invocation metric rows in the checked window. |
| combinze-account-deletion-staging | 317 | 0 | Staging-only acceptance Worker received requests. Aggregate counts do not identify how many were health checks, page loads or actual account-deletion attempts. |
| combinze-agent-router | 379 | 0 | Current production router received requests. |
| combinze-agent-router-staging | No rows | No rows | No invocation metric rows in the checked window. |
| combinze-builder | No rows | No rows | Separately deployed legacy specialist Worker; no invocation metric rows in the checked window. |
| combinze-chat-staging | 284 | 0 | Staging chat Worker received requests. Aggregate counts do not establish user-content volume or request path. |
| combinze-creator | No rows | No rows | Separately deployed legacy specialist Worker; no invocation metric rows in the checked window. |
| combinze-maker | No rows | No rows | Legacy fan-out/synthesis Worker; no invocation metric rows in the checked window. |
| combinze-researcher | No rows | No rows | Separately deployed legacy specialist Worker; no invocation metric rows in the checked window. |
| combinze-thinker | No rows | No rows | Separately deployed legacy specialist Worker; no invocation metric rows in the checked window. |
| stick-clash-arena | No rows | No rows | No invocation metric rows in the checked window; unrelated to the current Combinze chat flow. |

A “no rows” result means the aggregate query returned no metric record for that script in the specified window; it is not proof that the Worker has never been called or that historical logs/events do not exist.

### Legacy Maker and specialist Worker data path

- The current main frontend and deployed production Agent Router source do not reference the separate combinze-maker or the individual specialist Worker endpoints.
- The legacy combinze-maker source accepts a message and optional conversation context, then sends them to four specialist Worker endpoints (Thinker, Creator, Researcher and Builder) using the secret X-Combinze-Internal header; it then sends the successful specialist replies to a Workers AI synthesis call.
- Each specialist Worker checks the INTERNAL_TOKEN header, calls its Workers AI binding directly, and has no D1 SQL statements in the inspected source. The Maker also has no D1 SQL statements in the inspected source.
- These Workers remain deployed with Workers AI bindings and their own INTERNAL_TOKEN secrets. They have persistent invocation logging enabled at 100% sampling; query-string redaction is disabled. Their top-level observability flag is reported disabled while the nested logs.enabled setting is true. Keep the conflicting API flags distinct rather than claiming logging is off.
- The Maker's entry route checks an Origin allowlist and applies a per-IP rate limiter, but Origin headers are not authentication for non-browser clients. It does not require a user access token on its own incoming /chat route. The specialist endpoints require the internal token for calls made to them.
- Static source inspection found raw exception-object logging in the Maker and specialist Workers. These are not covered by production-router PR #188.
- No requests were observed for Maker or the individual specialist Workers in the seven-day metrics window. Historical callers are not ruled out. Do not claim these endpoints have been retired or inaccessible unless the operator separately disables or removes them.

### Legacy Maker endpoint and specialist fan-out

Read-only Worker Settings API checks report that the workers.dev subdomain is enabled for combinze-maker and each of the four specialist Workers. The specialist endpoints themselves check the X-Combinze-Internal header against their INTERNAL_TOKEN Worker secret. No secret value was retrieved.

The Maker entry route is different: it accepts POST /chat when the Origin header matches the configured production host, checks Content-Type and a per-IP rate limiter, but does not require a signed-in user token or an inbound internal-token header. The Maker then forwards the supplied message and optional context to the four specialist Workers using X-Combinze-Internal and synthesizes their replies with its own Workers AI binding. An Origin allowlist is a browser CORS control, not authentication for non-browser clients, because an external HTTP client can supply an Origin header.

The Maker and specialist Workers each have workers.dev subdomains enabled. Their invocation logs are enabled, persisted and sampled at 100%, with query-string redaction disabled and traces disabled. The top-level observability flag reports disabled while nested logs.enabled is true; retain both provider-returned values rather than describing observability as simply on or off. Static source review found raw exception-object logging in these Workers. None of these Workers uses the shared production D1 usage ledger or the current frontend's account/budget enforcement path.

Although the current frontend does not reference the Maker Worker and no invocation metric row was returned for Maker or its four specialist endpoints in the checked 7-day window, this does not rule out historical external callers. The public workers.dev exposure remains present.

### Scheduled cleanup inventory

Read-only GET calls to the Cloudflare Worker Schedules API returned an empty schedule list for all 11 Workers listed above. No Cloudflare Cron Trigger was configured on those Workers at the time of inspection. Separate read-only catalog checks in both Supabase projects returned null for to_regclass('cron.job'), so neither project has the pg_cron job catalog installed. No scheduled cleanup job was found in the inspected Cloudflare Workers or Supabase databases. This does not rule out an external scheduler or manual cleanup process outside these connected environments.

### Operator follow-up

- [ ] Adult operator decides whether to disable the legacy Maker workers.dev endpoint, add real caller authentication, or retire the Maker/specialist Workers. Do not treat Origin validation as authentication.
- [ ] If the legacy Workers remain deployed, review the entry route's lack of user authentication, internal token controls, AI data path, budget bypass, persisted logs, query-string redaction and raw exception-object logging.
- [ ] Treat the active staging Worker request counts as staging traffic only; verify with the staging operator whether they came from acceptance tests, health checks or real test accounts.
- [ ] Decide whether D1 tables need scheduled retention/deletion jobs or documented request-triggered cleanup behavior; no Cloudflare Cron triggers were found on these Workers.
- [ ] Do not claim no data ever flowed through the legacy Maker/specialist endpoints based solely on the seven-day no-rows result.

**Scope:** Aggregate invocation metrics, Worker deployment settings, schedule metadata and static source inspection only. No individual requests, user data, prompt content, or logs were retrieved. No Worker was disabled, modified or deployed.


## 26. Operator decision register — Gate 3 handoff

**Status:** All decisions below remain pending unless the responsible adult/operator records an explicit decision and evidence. This register is an internal handoff aid, not approval to publish, merge, deploy, or change a provider setting.

| Priority | Decision or review | Required owner/evidence | Release effect |
|---|---|---|---|
| Blocking | Confirm the legal operator, monitored privacy/support contact, intended audience and age eligibility. | Responsible adult/operator; qualified legal review for the audience and any guardian process. | Required before Privacy Policy or Terms publication. |
| Blocking | Confirm provider roles, applicable plans/terms, and retention/deletion behavior across Supabase, Cloudflare Workers/D1/logs/Time Travel, PostHog and Workers AI. | Responsible adult/operator; current provider-console evidence and applicable provider terms. Record uncertainty rather than inventing exact expiry dates. | Required before accurate privacy disclosures can be approved. |
| Blocking | Review the guarded account-deletion integration and decide production scope, residual records, reconciliation and retention. | Responsible adult/operator; review current draft PR #192, which is stacked on the consent-first beta branch and remains undeployed. Its exact-head CI passed, but browser tests use synthetic accounts and intercepted Supabase/Worker calls. The deployed staging deletion Worker is not updated to the newest AMR/logging source, and real hosted Google OAuth deletion acceptance remains outstanding. Review all-admin blocking, shared CHAT_LIMITER capacity, completed-operation retention, operation-reference correlation, production migration/configuration, rollback and backup plan. PR #185 is a historical, non-mergeable source proposal; do not merge or retarget it. | Do not describe account-wide deletion as available until staging parity/Google OAuth acceptance, reconciliation/retention decisions, production controls, legal disclosures and authorized release verification are complete. |
| Blocking | Reconcile production analytics behavior with the intended consent/opt-out design. | Responsible adult/operator; production `main` still has the legacy no-consent-gate client. The current PR #186 draft now defers creation/request of the PostHog SDK asset itself until an explicit or previously saved `granted` choice; pending, denied or unreadable consent results in no SDK asset/event/feature-flag request. Its exact-head frontend, isolated Pages artifact and Chromium workflows passed (runs 51182735039, 51182734961 and 51182734991). The code is still draft and not deployed. | Do not describe a production consent gate or analytics opt-out behavior that is not live. Review the asset request after a grant, GeoIP enrichment, audience/age approach and qualified privacy basis before release. |
| Blocking security review | Decide whether to secure, retire or temporarily restrict the legacy Maker and four specialist Workers. | Responsible adult/operator; review LEGACY_WORKER_DISPOSITION_REVIEW.md. Read-only source check confirms the Maker uses an Origin gate and isolate-local limiter but does not verify Supabase user sessions; specialists require the internal service token but do not verify end-user sessions. Current main frontend does not reference them; no rows in the last seven-day metrics query does not prove non-use. | Do not disable, change routes, rotate tokens or deploy until consumers are checked and the operator approves a specific disposition and rollback plan. |
| Blocking review | Review account-wide Worker exception-log redaction and branch integration before merge/deploy. | Responsible adult/operator; review PR #188 for the main-based production-router patch, PR #189 for eight other review-only snapshots, and PR #192's beta-based account-deletion integration which contains static-message-only logging in its production/staging source. PR #185 is historical and non-mergeable. Reconcile the overlapping `worker.js` changes and confirm each deployed Worker/version before any rollout. | No deployed Worker logging change is made by these draft branches. |
| Blocking review | Confirm the PostHog Authorized URLs domain and triage the reverse-proxy warning. | Responsible adult/operator; confirm the exact owned production domain before configuring Authorized URLs; investigate proxy topology separately. app_urls is a toolbar authorization boundary, not an analytics consent control. | Do not add a guessed domain or claim the warning is resolved. |
| Operational decision | Approve an independent backup destination, cadence, retention, RPO/RTO and restore-test plan. | Responsible adult/operator; review BACKUP_AND_RESTORE_REVIEW_DESIGN.md. The connected Supabase org is Free; no R2 bucket or Workflow is configured, no off-platform export was verified, and D1 exports can temporarily interrupt database queries. Select the destination and test target before any export or resource creation. | D8 remains pending until an approved off-site copy and a successful isolated restore drill are evidenced. Do not claim independent backups or full recovery. |
| Publication approval | Review the completed Privacy Policy and Terms against actual service behavior and applicable jurisdictions. | Responsible adult/operator and qualified legal reviewer; dated approval of the final public text. | Public publication remains blocked until approval and a verified production release. |

### Separate critical security gate — production database permissions

Production database privilege remediation remains a separate critical security gate. It requires responsible operator review of the proposed privilege changes, risk and rollback plan before any production database mutation. It is not completed by this Privacy & Terms checklist, and this work made no production database changes.

### Gate 3 disposition

Gate 3 remains **NOT READY FOR PUBLICATION**. The checklist and decision register are internal engineering/operator materials only. They do not substitute for the public policy text, legal review, operator decisions, implementation, or release verification.

## 27. Operator review record — complete during handoff

**Purpose:** Record the responsible reviewer's actual answers to the Section 26 decision register. Leave entries pending until the relevant person has made the decision. A blank field is not approval. This record is internal and must not be published as policy text.

**Review details**

- Review invitation/status: The project owner reports that the responsible adult/operator reviewed and approved the materials sent to them, including the handoff. This is a user-reported status and is not independently verified in this repository. Formal reviewer identity/role, actual review date, conditions and individual D1–D9 outcomes remain blank/pending; qualified privacy/legal review is separate. This report does not authorize production changes.
- Review date (include timezone):
- Reviewer and role:
- Other participants and roles:
- Evidence reviewed (PR links, provider-console exports, legal-review reference; do not paste secrets or unnecessary personal data):

| Ref. | Decision to record | Outcome (pending / approved / declined / deferred) | Decision, conditions or remaining work | Evidence/reference | Reviewer/date |
|---|---|---|---|---|---|
| D1 | Legal operator, monitored contact, intended audience and age eligibility | Pending | | | |
| D2 | Provider roles, applicable plans/terms, and retention/deletion facts | Pending | | | |
| D3 | Account-wide deletion scope, residual records, backups, logs and third-party copies | Pending | | | |
| D4 | Production analytics consent/opt-out approach and whether PR #186 is acceptable for a later release | Pending | | | |
| D5 | Legacy Maker/specialist Worker disposition: secure, disable or retire | Pending | | | |
| D6 | Review of PRs #188/#189 Worker redaction, PR #185 deletion-route logging redaction, and overlapping worker.js branch integration | Pending | | | |
| D7 | Owned PostHog Authorized URLs domain and reverse-proxy warning follow-up | Pending | | | |
| D8 | Independent backup destination, cadence/retention, RPO/RTO and restore-test evidence | Pending | | | |
| D9 | Final Privacy Policy and Terms review/publication approval by the responsible operator and qualified legal reviewer | Pending | | | |

### Separate production database security authorization

This is not a substitute for Section 26's separate critical security gate. Complete it only when there is a concrete proposed production database privilege change:

- Proposed change / migration reference:
- Exact production project and objects/roles affected:
- Intended privilege change and reason:
- Impact and risk review:
- Tested rollback/recovery plan:
- Responsible operator review outcome and date:
- Explicit authorization for this specific production change (yes/no; who and when):
- Execution and post-change verification evidence (complete only after an authorized change):

**Do not infer authorization from this checklist, a general agreement to help, a passing CI run, or approval of an unrelated decision.** No production database mutation, provider setting change, merge or deployment is authorized by filling in this template alone; use the project's explicit release/change process.

**Current state:** All outcomes above are intentionally left **Pending**. This section records no approval and does not change Gate 3's **NOT READY FOR PUBLICATION** disposition.

## 28. Account-wide live Worker exception-log audit

**Checked:** 2026-12-21 local date, using read-only Cloudflare Worker script-content API reads. All 11 deployed Workers returned script content and were scanned for `console.error`, `console.warn`, `console.log` and `console.info` calls. Every call found was a `console.error` call. The parser checked **every argument position**, including a caught exception passed as the first and only argument. This inspection did not retrieve individual invocation logs or user data.

| Deployed Worker | `console.error` calls | Unsafe caught-exception arguments | Allowed HTTP-status metadata | Static-message-only calls |
|---|---:|---:|---:|---:|
| `ai-squad-backend` | 0 | 0 | 0 | 0 |
| `combinze-account-deletion-staging` | 15 | 12 | 0 | 3 |
| `combinze-agent-router` | 32 | 31 | 1 | 0 |
| `combinze-agent-router-staging` | 32 | 31 | 1 | 0 |
| `combinze-builder` | 1 | 1 | 0 | 0 |
| `combinze-chat-staging` | 32 | 31 | 1 | 0 |
| `combinze-creator` | 1 | 1 | 0 | 0 |
| `combinze-maker` | 2 | 2 | 0 | 0 |
| `combinze-researcher` | 1 | 1 | 0 | 0 |
| `combinze-thinker` | 1 | 1 | 0 | 0 |
| `stick-clash-arena` | 0 | 0 | 0 | 0 |
| **Total** | **117** | **111** | **3** | **3** |

### What the scan establishes

- **111 caught-exception log arguments across nine Workers** were found in deployed script source. This includes caught exceptions passed as a second argument and bare calls such as `console.error(e)` or `console.error(x)`.
- The only three non-static metadata arguments found are `ph.status` on the production router and its two separate staging router/chat variants. The application uses this as an HTTP status value; the PR validator explicitly allowlists it.
- The scan is static source inspection of deployed scripts. It does not prove that each path has been invoked, that any particular exception has exposed sensitive data, or that provider-side logs contain a particular field.
- Raw exception objects can contain implementation details from providers, requests or runtimes. Use operation-specific static messages and explicitly allowlisted non-content metadata only. Do not pass caught exceptions, request objects, headers, prompts, user content or response bodies to logs.
- No individual invocation log, request body, prompt, account record, D1 row, secret value or user content was retrieved as part of this scan.

### Reconciliation with draft PRs #188 and #189

- The production `combinze-agent-router` deployed source is an exact match for repository `main/worker.js` after line-ending normalization. Draft PR #188 proposes the source-matched production-router change: it replaces all 31 caught-exception log arguments, retains the one `ph.status` metadata field, and adds a validator. Its existing CI run #1254 passed. The live Worker is still unchanged; no deployment has occurred.
- The two separately deployed staging router/chat scripts are not exact source matches for repository `worker.js`. Draft PR #189 contains separate redacted review snapshots for these two Workers, as well as the staging deletion Worker and five legacy Maker/specialist Workers.
- PR #189's eight review snapshots remove **80** caught-exception log arguments across **85** `console.error` call sites and retain two `ph.status` fields. The snapshots are explicitly review-only and have no deployment configuration or deployment automation.
- PR #188 and PR #189 passing CI would validate their repository source only. Neither changes any currently deployed Worker until a separate, reviewed and authorized deployment is performed.

### Follow-up

- [ ] Review PR #188 and confirm its source-matched production-router patch before any authorized deployment.
- [ ] Review PR #189 snapshots against the live staging and legacy Worker purposes, bindings and environment boundaries.
- [ ] Establish a maintained source-of-truth and deployment process for each Worker; keep staging account deletion isolated from production.
- [ ] Obtain operator review of legacy Maker/specialist authentication, public endpoint, budget and retirement decisions separately from log redaction.
- [ ] Re-check deployed script versions and log call signatures after each separately authorized deployment.

**Gate 3 implication:** D6 remains pending. The read-only account-wide audit found 111 exception-object logging arguments in deployed Workers. PR #188 prepares the production router patch; PR #189 prepares review-only redacted snapshots for the eight other affected Workers. **No Worker source, binding, route, setting, secret, D1 row or deployment was changed during this audit.**

## 29. PostHog live configuration and PR #186 consent implementation recheck

**Checked:** 2026-12-22 local date. The active PostHog project 772685 was read with the PostHog `project-get` tool. The read returned project `updated_at: 2026-12-22T00:00:11.320204Z`. This later readback resolves conflicting historical 2026-12-21 snapshots in the repository inventory.

### Current live project settings

| Setting | Latest returned value | Interpretation |
|---|---|---|
| `anonymize_ips` | `true` | PostHog's project setting says IP addresses are dropped from ingested events. This applies to new ingestion; it does not delete historical events or prove that separate CDN/request logs have no IP metadata. |
| `capture_console_log_opt_in` | `false` | Project-level console-log capture is disabled. |
| `capture_performance_opt_in` | `false` | Project-level performance capture is disabled. The current production bundle's explicit SDK options still need to be considered independently. |
| `autocapture_opt_out` | `true` | Project-level DOM autocapture is opted out. |
| `session_recording_opt_in` | `false` | Session recording is disabled. |
| `app_urls` | `[]` | No Authorized URLs are configured. Confirm the owned production origin before adding it; this is a toolbar authorization boundary, not consent. |
| `api_host` | `https://us.i.posthog.com` | Current project ingestion host. |
| Test-account filter | Cohort 766034, operator `not_in` | This filter configuration does not prove that the cohort currently contains test users or that all analytics products apply it. |

The current setting readback agrees with the most recent 2026-12-22 PostHog update recorded in `PRIVACY_DATA_INVENTORY_DRAFT.md`. Earlier 2026-12-21 snapshots in that file reported different values; they are historical observations and must not be treated as current. IP anonymization does not retroactively rewrite previously ingested event data.

### PR #186 source behavior — still draft and undeployed

Current PR #186 head at this check: `f5cd70a63a20299d4851c74d6921fc342311c5cb`. The current `index.html` in that branch implements:

- A consent state of pending/granted/denied stored in origin-local `localStorage`. A first-time visitor stays opted out unless they explicitly grant consent; storage errors fail closed to denied.
- The SDK script element and asset request are deferred until an explicit or previously saved `granted` consent choice. Pending, denied, or unreadable consent causes no PostHog SDK asset, event, or feature-flag request. After consent is granted, the SDK initializes with capture/persistence opted out by default, then the app opts in and sends the reviewed manual pageview. This is current draft PR #186 behavior only, not production behavior.
- Manual `$pageview` and reviewed product events occur only after an explicit grant. `capture_pageview` is false; `capture_pageleave` is true but the client remains opted out until a grant. Performance capture, DOM autocapture, console capture and session recording remain disabled in the client configuration.
- Feature-flag requests are disabled with `advanced_disable_flags: true`. This matters because PostHog's general opt-out documentation states that feature-flag requests can continue while a client is opted out unless separately disabled.
- On consent withdrawal the SDK identity is reset before opt-out is applied. On sign-out, identity is reset and the locally saved consent choice is reapplied.
- The reviewed custom-event allowlist contains only sign-in method, specialist count, attachment-present boolean and Maker-mode boolean, plus the image-generation-requested event. It does not include chat prompts, message text, attachments, password, email or credentials.
- URL query strings and fragments are stripped from reviewed current/initial URL and referrer properties before events are sent.
- The consent banner says IP addresses are discarded by the PostHog project. The latest live `anonymize_ips=true` setting supports that statement for ingested events. Do not expand it into a claim that CDN access logs, all provider logs, historical events or other services have no IP metadata.

### SDK asset request caveat

The current PR #186 implementation does not create the PostHog SDK script element or request its asset while consent is pending, denied, or unreadable. Once a visitor explicitly grants or has a saved grant, the browser requests the SDK asset and then sends the reviewed events. The operator/qualified reviewer must still assess the post-grant asset/CDN request metadata and retention separately from analytics-event handling. This is draft behavior only; production `main` still has the legacy initializer until a separately approved merge/deploy and post-deploy check.

### Provider documentation checked

- [PostHog — Controlling data collection](https://posthog.com/docs/privacy/data-collection): recommends initializing opted out by default and using opt-in/opt-out APIs; explains that feature flags can continue while opted out unless disabled.
- [PostHog — JavaScript Web SDK 1.x](https://posthog.com/docs/libraries/js/1.x.x): documents `opt_out_capturing` and `opt_in_capturing` behavior.

### Latest recorded CI confirmation

The connected GitHub workflow readback for current PR #186 head `f5cd70a63a20299d4851c74d6921fc342311c5cb` returned three successful workflows:

- Frontend validation run `51182735039` — success.
- Staging Pages artifact build run `51182734961` — success.
- Browser smoke tests run `51182734991` — success.

These checks validate the draft branch and staging artifact only. They do not deploy the consent-first code to production or verify a live PostHog event. PR #186 remains draft and unmerged.

### Gate interpretation

PR #186 has passing CI and browser smoke checks on its current reported head, but it remains draft, unmerged and undeployed. Its source-level consent control is not present in the production `main` bundle. Do not publish a claim that production analytics is consent-gated until the exact PR is reviewed, merged/deployed under the release process, and verified after deployment.

The latest live project settings are hardened, but Authorized URLs, project-member access review, legal basis/age disclosures, retention/deletion and production bundle parity remain open. D4 remains pending.


## 30. Account-deletion prototype logging and source-branch reconciliation

**Checked:** 2026-12-22 local date. A read-only source audit of draft PR #185's current beta-branch `worker.js` found 46 `console.error` calls. The branch initially contained 42 raw caught-exception arguments: 31 inherited from the existing router and 11 added by the new account-deletion route. The updated PR #185 branch now removes all 42, retains one `ph.status` metadata argument, and leaves three static-message-only calls.

The branch adds the static validator `scripts/validate-worker-error-logging.mjs` from PR #188 and invokes it in `.github/workflows/frontend-validation.yml`. The source update is in PR #185 branch only. The latest inspected PR #185 head is `3548ffa565bd9e050a715bb7c527b872cc806bd5`. A read-only re-audit of the current branch's worker.js still finds 46 `console.error` calls and zero invalid argument lists under the static-message/allowlisted-status rule; the validator file and workflow invocation are present. The connected GitHub workflow query returned no run for this exact head, so the new validator is not independently CI-verified. GitHub reports PR #185 as not mergeable. A branch comparison shows the PR target and feature branch are heavily diverged; see `PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md` for exact counts and a safe integration sequence.

### Important integration constraint

- PR #188 updates `worker.js` from `main` with the router exception-log redaction, but it does not include the account-deletion route.
- PR #185 updates `worker.js` from `polish/first-public-beta-ui`, includes the deletion route and now contains redaction across the full 46-call file.
- Do not blindly merge/copy one `worker.js` over the other. Reconcile the exact file diff so the account-deletion route, account-deletion safeguards, and static-only log policy all survive the integration.
- PR #189 remains review-only snapshots for the other deployed Worker sources; it does not replace the source-branch integration work described here.
- No deployed Worker was changed by these edits. No production account, D1 row, secret, binding, route or environment setting was modified.

**D6 remains pending.** Review PRs #188/#189 and the PR #185 overlapping source change together, confirm the new validator's CI result, and authorize any deployment separately.

## 31. Retention API recheck for publication wording

**Checked:** 2026-12-22 local date using the PostHog project's read-only retention APIs for project 772685. Both the project and organization retention readbacks returned:

- `project_retention_months: null`
- `organization_retention_months: null`
- `default_retention_months: 12`
- `default_is_grandfathered: false`
- `plan_retention_months: 12`
- `default_period_deletes: true`
- `next_monthly_cleanup_on: 2027-01-03`
- `first_pass_on: 2027-04-03`
- `retention_months: null`
- `retained_from: null`
- `next_deletion_on: null`
- `next_deletion_before: null`

### Publication interpretation

- The confirmed configuration is a 12-month default event-retention period and a 12-month plan maximum, with no project or organization override.
- The API reports that the default period deletes events. But `retention_months`, `retained_from` and `next_deletion_on` are null. Do not claim all events older than 12 months have already been removed or promise a specific deletion date for this project from this readback alone.
- `next_monthly_cleanup_on` and `first_pass_on` are provider-supplied schedule metadata. They are not the same field as `next_deletion_on`; do not present 2027-01-03 as a guaranteed deletion date.
- The operator should preserve a dated provider readback and confirm the schedule with PostHog before final legal approval.
- The Privacy Notice working draft now distinguishes this known analytics setting from retention periods that remain unknown for app data, backups, D1 records, logs, rate-limit systems and AI provider processing.

Reference: [PostHog event retention](https://posthog.com/docs/data/events-retention).

**No PostHog project settings, retention configuration, collected events or user records were changed by this check.** D2 remains pending for the full provider inventory; this recheck only narrows the PostHog event-retention unknown.


## 32. Independent backup and restore plan — current connected account evidence

**Checked:** 2026-12-21 local / 2026-12-22 UTC. This section summarizes the detailed design in [BACKUP_AND_RESTORE_REVIEW_DESIGN.md](BACKUP_AND_RESTORE_REVIEW_DESIGN.md). All live account checks were read-only.

### Connected provider configuration

- Supabase organization Combinze (ID cujwrwzuhkyushsrsomn) reports plan Free.
- Production Combinze Supabase project xijmhboevhtjqlirdsoc and staging project dkpxnlfzmpbszodjfljl both report ACTIVE_HEALTHY. PostgreSQL versions are 17.12.0.002 and 17.12.0.010 respectively.
- Cloudflare account lists three D1 databases, each on storage version production: production combinze-usage-ledger (65,536-byte file-size value), staging combinze-account-deletion-staging (73,728), and staging combinze-chat-staging (81,920).
- Cloudflare R2 bucket listing returned HTTP 403: R2 must be enabled through the Dashboard. No Workflows were listed. Prior account inventory found no Cloudflare Worker Cron schedules and no Supabase pg_cron job.
- The account's Workers Free/Paid tier was not confirmed. D1's 7-day Free or 30-day Paid Time Travel retention must not be presented as a verified Combinze entitlement. A historical production bookmark older than 20 days is consistent with the Paid window, but does not prove a full 30-day window.

### Provider documentation and implications

- Supabase's current backup documentation says Pro, Team and Enterprise projects receive automatic daily database backups, while Free projects should regularly export with the CLI and maintain off-site backups. Database backup snapshots do not include Storage object bytes. [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups).
- The current Supabase CLI v3 db dump documentation says managed auth/storage and extension schemas are excluded; the default dump is schema-only and does not include data or custom roles. Data/role export must be explicit. Restore target default privileges may broaden access; recheck table, function and sequence grants as well as RLS. [Supabase CLI db dump](https://supabase.com/docs/reference/cli/supabase-db-dump).
- Cloudflare D1 Time Travel is built-in recovery, not an independent off-account copy. It supports 7 days on Workers Free and 30 days on Workers Paid for production-storage D1 databases, and restore overwrites the database in place. [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/).
- Cloudflare's D1 export process can make the database unavailable to serve queries while the export is in progress and must be continually polled. Plan an approved low-traffic window and export one DB at a time. [D1 Import and Export](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

### Outstanding D8 evidence

No Supabase database dump, D1 export, off-site upload, scheduled backup, restore, or restore drill was performed. R2 was not enabled and no Workflow or destination was created. D8 remains Pending until the operator selects an independent destination, approves access/encryption/retention and export windows, sets RPO/RTO, and records a successful restore to an isolated target. The details and acceptance checklist are in BACKUP_AND_RESTORE_REVIEW_DESIGN.md.

**Privacy boundary:** a backup can retain personal data after live application deletion. Final policy wording must describe the actual retention and deletion process only after backups are implemented and verified; do not promise immediate erasure from historical backup copies.


## 33. Legacy Maker/specialist Worker disposition review

A dedicated internal decision memo is now available at [LEGACY_WORKER_DISPOSITION_REVIEW.md](LEGACY_WORKER_DISPOSITION_REVIEW.md). A read-only 2026-12-21/22 source check of the five deployed Workers confirmed that all call Workers AI and use the internal Maker-to-specialist token; none verifies a Supabase user session. The Maker has a source-level Origin gate and isolate-local rate limiter, while the four specialists rely on the internal token check. The current main frontend does not reference the five Worker names, and the prior seven-day metrics query returned no rows for this group. That is not proof that no older client, external integration or direct caller still uses them.

The memo records three operator choices: keep and secure; retire after dependency verification; or temporarily restrict under a specific approved plan. It lists authentication, durable rate limiting, budget enforcement, worker source-of-truth, logging remediation and staging verification considerations. No Worker, route, binding, secret, rate limiter, workers.dev setting or deployment was changed. D5 remains Pending.

## 34. Account-deletion authentication freshness review

**Checked:** 2026-12-22 local date, by reviewing the current PR #185 production-source and staging Worker code, tests and Supabase JWT documentation.

### Finding in the prior draft parser

The prior PR #185 parser:
- accepted a recent `auth_time` independently of the AMR method; and
- scanned all AMR entries for any recent allowlisted method, rather than checking only the latest entry.

This could allow an older password/OAuth entry or a recent `auth_time` to override a newer disallowed `recovery` or `token_refresh` event. The prior automated tests checked disallowed methods without combining them with a fresh `auth_time` and an older allowlisted AMR entry, so they did not cover this combination.

### Evidence and correction prepared on PR #185

Supabase documents its JWT `amr` claim as method/timestamp records and its MFA guidance says the most recent AMR entry is the one to inspect. The JWT Claims Reference lists `amr` as optional and documents `session_id` as required; it does not list `auth_time` among the documented standard claims.

The current PR #185 draft source has been changed in both `worker.js` and `staging/account-deletion-worker.js` to:
- require a non-empty AMR array;
- evaluate only `amr[0]`, the provider-documented most recent method;
- require that method to be in the explicit interactive allowlist (`password`, `oauth`, `otp`, `totp`, `sso/saml`, `magiclink`);
- require its timestamp to be a positive safe-integer JSON number; and
- ignore `auth_time`, older AMR entries, account-wide `last_sign_in_at`, and JWT `iat` for deletion freshness.

New regression tests in both the production-source and staging Worker suites reject:
1. a fresh `auth_time` plus latest `recovery` AMR, even when an older password AMR is recent;
2. a fresh `auth_time` plus latest `token_refresh` AMR, even when an older password AMR is recent; and
3. an `auth_time`-only token with no recognized AMR.

The account-deletion static validator now checks the latest-entry-only parser, absence of any `auth_time` fallback, and the new test names. The account-deletion dossier and PR description were updated to describe this stricter policy.

### Verification and remaining blocker

- The code changes are on draft PR #185 branch `feature/account-deletion-v1`.
- The PR remains open, draft, and currently reports `mergeable=false` against `polish/first-public-beta-ui`. Its overlapping `worker.js` changes must be reconciled with the latest base branch before integration.
- The connected GitHub workflow query returned no current workflow run for the updated PR head at the time of this check. Do not mark the new tests/validator CI-passed. The previous PR #185 CI results predate this change.
- The previously deployed staging account-deletion Worker was not updated by this source correction. Its hosted acceptance result validates the prior deployed session-bound version, not the new most-recent-AMR-only parser.
- No production or staging Worker was deployed or modified; no account, D1 row, Supabase Auth user, secret, binding or setting was changed.

References:
- [Supabase JWT Claims Reference](https://supabase.com/docs/guides/auth/jwt-fields)
- [Supabase Auth MFA guide](https://supabase.com/docs/guides/auth/auth-mfa)

**Gate 3 implication:** D3 and D6 remain pending. This correction strengthens the draft but does not complete Google OAuth hosted acceptance, operator reconciliation, retention, branch integration, CI verification, production review or release authorization.


## 35. PR #185 source-branch divergence and integration requirement

A read-only GitHub compare completed on 2026-12-21/22 found:

- PR #186's beta base branch (polish/first-public-beta-ui) is 429 commits ahead of main and zero behind.
- PR #185's feature branch compared with its current beta target is diverged: the feature branch is 229 commits ahead and 367 commits behind the target.
- PR #185's feature branch compared with main is also diverged: 293 commits ahead and 2 behind main.
- GitHub currently reports PR #185 as open, draft and not mergeable. The comparison endpoint does not identify the exact conflict paths.
- The changed-file surface overlaps with the beta release in index.html, worker.js, frontend-validation workflow, browser smoke tests and supporting app assets; PR #188 also changes worker.js from main.

The full review and safe sequence are in [PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md). Do not blindly retarget PR #185 to main, rebase it, force-push it, or merge it in the current state. Choose the intended release base, port only the intended account-deletion changes to a fresh integration branch, and rerun the full validation suite on that exact head. Preserve both the deletion route and 46-call static-only logging guard. Production deployment remains a separate authorized gate.


### Refreshed integration result — PR #192

A final beta-based branch was created from the current `polish/first-public-beta-ui` tip. It ports only the account-deletion Settings block and synthetic browser-test block into the latest beta frontend/browser files, preserving the existing consent-first analytics behavior.

- [PR #192](https://github.com/aniable77/ai-squad/pull/192) is the current preferred review path. Its branch compares **15 commits ahead and 0 behind** the beta base; GitHub reports it mergeable.
- Current head: `47845de2fa6829cf8414dd7bffd3560a85349017`.
- Frontend validation #1358 ([run 50959994894](https://github.com/aniable77/ai-squad/actions/runs/50959994894)) — **passed**.
- Chromium browser smoke #816 ([run 50959994870](https://github.com/aniable77/ai-squad/actions/runs/50959994870)) — **passed**. The synthetic signed-in account deletion flow intercepted all Supabase and Worker requests; it used no real account.

PR #192 includes the production route, newest-AMR-only auth freshness, 46 production-router and 15 staging deletion Worker static-only logs, account-deletion production/staging tests, and a staging-only D1 schema separated from the one proposed production operation-ledger migration.

### Superseded integration attempts

- [PR #191](https://github.com/aniable77/ai-squad/pull/191) is closed and unmerged as superseded by PR #192. It had passed its own Frontend #1342 and Chromium #810 checks.
- [PR #190](https://github.com/aniable77/ai-squad/pull/190) is closed and unmerged as the earlier superseded integration attempt.
- [PR #185](https://github.com/aniable77/ai-squad/pull/185) remains open/draft and untouched as the original source proposal. It remains non-mergeable and is not the integration/release PR.

No migration, secret, binding, Worker, Supabase setting, user account, or Pages deployment was changed by preparing PR #192. Its open review, passing CI and mergeability do not amount to production release authorization.

## 36. Draft PR and CI status snapshot — 2026-12-22

**Checked against current PR heads:** 2026-12-22 UTC. This is a status snapshot, not a release approval.

| PR | Scope | Base | Current state | Mergeability | Latest reported CI for current head |
|---|---|---|---|---|---|
| [#1](https://github.com/aniable77/ai-squad/pull/1) | Stripe billing scaffold | main | Open / draft | Mergeable | Billing tests #32 and Frontend validation #1230 passed on the previously checked head. |
| [#185](https://github.com/aniable77/ai-squad/pull/185) | Original guarded account-deletion proposal | polish/first-public-beta-ui | Open / draft | **Not mergeable** | No workflow run returned for head `3548ffa565bd9e050a715bb7c527b872cc806bd5`. Its newest-AMR-only tests/validator are not CI-verified on that head. Keep as historical reference; do not merge or retarget. |
| [#186](https://github.com/aniable77/ai-squad/pull/186) | Consent-first beta UI | main | Open / draft | Mergeable | Recorded Frontend #1229, browser smoke #786 and staging artifact #161 passed on its earlier head. Still unmerged/undeployed. |
| [#187](https://github.com/aniable77/ai-squad/pull/187) | Supporting Gate 3 technical review documents | Open / draft | Frontend validation status is shown in the live PR timeline. The documents are supporting/internal-only; use #195 as the canonical Privacy & Terms draft package. | Open, draft, unmerged; supporting internal evidence. |
| [#188](https://github.com/aniable77/ai-squad/pull/188) | Production-router log redaction | main | Open / draft | Mergeable | Frontend validation #1254 passed on its checked head. |
| [#189](https://github.com/aniable77/ai-squad/pull/189) | Remaining Worker redacted snapshots | main | Open / draft | Mergeable | Worker snapshot validation #1 and Frontend validation #1273 passed on its checked head. |
| [#190](https://github.com/aniable77/ai-squad/pull/190) | Earlier account-deletion integration attempt | polish/first-public-beta-ui | Closed / unmerged | N/A | Superseded. |
| [#191](https://github.com/aniable77/ai-squad/pull/191) | Earlier refreshed account-deletion integration | polish/first-public-beta-ui | Closed / unmerged | N/A | Superseded; its own Frontend #1342 and Chromium #810 had passed. |
| [#192](https://github.com/aniable77/ai-squad/pull/192) | Final refreshed account-deletion integration | polish/first-public-beta-ui | Open / draft | Mergeable | Current head `47845de2fa6829cf8414dd7bffd3560a85349017`: Frontend #1358 and Chromium #816 — **both passed**. |

### Integration and deployment boundary

- PR #192 is the current preferred account-deletion integration. It compares 15 commits ahead and 0 behind the beta base; its Frontend and Chromium checks both passed on the current head.
- PR #185 remains open/draft and non-mergeable as the historical source proposal. PRs #190 and #191 are closed unmerged to avoid duplicate review targets.
- All active PRs remain draft and unmerged. Passing CI does not deploy the feature, apply migrations, configure secrets, or authorize production use.
- The production operation-ledger migration remains unapplied; the staging-only D1 schema must never be applied to production. The newest AMR/logging changes are in source only; the deployed staging deletion Worker has not been updated.
- No production database, Worker, Supabase, PostHog, Stripe or Pages deployment settings were changed during this status refresh. The separate production database privilege remediation and release authorization gates remain open.

## 37. PR #192 account-deletion implementation review and remaining decisions

**Reviewed:** current draft PR #192 head `47845de2fa6829cf8414dd7bffd3560a85349017`. Frontend validation #1358 and Chromium browser smoke #816 both passed on this head. This section records source-level behavior and the remaining operator/release decisions; CI success is not authorization to deploy.

### Exact production behavior in the draft

- The production `POST /account/delete` route requires the exact production origin, valid JSON/confirmation, a bearer session verified by the exact pinned production Supabase project, and the verified caller's identity.
- Authentication freshness uses only `amr[0]`, the newest signed AMR entry, with an allowlisted interactive method and a positive safe-integer timestamp no more than five minutes old. `auth_time`, older AMR entries, JWT `iat` and account-wide `last_sign_in_at` do not qualify.
- The route currently rejects **every account with an `admin_members` row**, not only the last remaining administrator. It does not implement admin transfer or owner handoff.
- Per-user deletion attempts use the existing `CHAT_LIMITER` binding with an `account-delete:<verified-user-id>` key. This is a separate key namespace within the shared binding, not a separate deletion-specific Cloudflare rate-limit binding.
- The production route requires explicit runtime configuration: `SUPABASE_URL` must match the exact production project, `SUPABASE_PUBLISHABLE_KEY` must be set, and `SUPABASE_SERVICE_ROLE_KEY` must be present as a protected Worker secret. The service-role secret and bindings have **not** been configured or changed for this draft.
- A single proposed production D1 migration creates `account_deletion_operations`. The route first claims a per-user operation lock, then deletes only `account_daily_messages` rows for `user:<verified-id>` and matching `feedback_submissions`, updates the operation state, and calls the Supabase Auth Admin delete endpoint.
- Confirmed Auth deletion is accepted only for HTTP 200 or idempotent 404. An uncertain Auth outcome or failed completion bookkeeping leaves an operation record for reconciliation. A successful Auth delete with a failed completion update returns a success result with `reconciliationRequired`; a support process must reconcile the durable record.
- The route does not delete global usage aggregates, budget settings, guest IP-derived usage hashes, non-attributable error aggregates, other devices' browser storage, PostHog events, Cloudflare invocation logs, provider backups, AI-provider copies, or provider-side Auth logs. Any public deletion wording must explain relevant limitations and exceptions.

### Required operator decisions before production

| Decision | Current implementation/evidence | Required approval or work |
|---|---|---|
| Admin deletion policy | All admins are blocked, including an admin when other admins remain. | Confirm whether to keep the blanket prohibition, implement authorized ownership transfer, or adopt another reviewed policy. Do not silently change it to last-admin-only. |
| Rate limiting | Uses the shared `CHAT_LIMITER` binding under a distinct `account-delete:` key. | Confirm the binding's effective limits, capacity and interaction with chat traffic; decide whether a dedicated deletion limiter is required. |
| Production secrets/configuration | No `SUPABASE_SERVICE_ROLE_KEY` has been added for this feature. | Approve exact production project URL, publishable key, protected service-role secret provisioning, access controls and rotation plan. Never add secret values to Git or chat. |
| D1 migration | `migrations/0005_account_deletion_operations.sql` is proposed only. | Review exact SQL, take/verify backup, apply in staging first, inspect schema/index/lock behavior, then separately authorize any production migration. |
| Operation correlation/reconciliation | D1 stores a purpose-prefixed SHA-256 user key and opaque operation reference. The reference alone cannot recover the Auth subject. Unresolved locks do not expire automatically. | Select and approve one design in `ACCOUNT_DELETION_RECONCILIATION_DESIGN.md` (A: break-glass enumeration, B: authenticated-encrypted subject, or C: approved private case system); define retention and two-person reconciliation approval. |
| Hosted acceptance | Unit/browser tests use synthetic accounts and mocked network calls. CI probes staging health and negative guards only. | Deploy the reviewed staging source under explicit staging authorization and test real disposable username and Google OAuth accounts, with independent Auth/table/D1 verification. No real user account. |
| Deployed staging parity | The current staging Worker remains on the prior deployed version; the newest AMR-only and static-log changes are source-only in PR #192. | Compare deployed version to reviewed source, update only the isolated staging Worker under authorization, then rerun live acceptance and health checks. |
| Rollback and backup | No rollback procedure has been executed for this feature; D1/Supabase backups need independent confirmation. | Document and test rollback/restore and partial-failure reconciliation before the production gate. |

### Current CI evidence and limits

- PR #192 is open/draft and mergeable, 15 commits ahead and 0 behind the current beta base at this check.
- Frontend validation #1358 passed. It includes static frontend, PostHog and privilege validators, Worker log checks for production and staging deletion Workers, production and staging account-deletion unit suites, and read-only staging health/negative-route/acceptance-page probes.
- Chromium browser smoke #816 passed the synthetic account deletion scenario with intercepted Supabase and Worker requests. It does not make a real account deletion.
- PR #192 remains a proposal. It has not changed a deployed Worker, service-role secret, D1 schema, Supabase setting, user account, or public Pages artifact.

**Gate 3 / D3 status: NOT READY FOR PRODUCTION RELEASE.** The code and current CI are prepared for review; the operator decisions, hosted staging deployment and Google OAuth acceptance, independent backups/rollback, retention, reconciliation and explicit production change authorization remain outstanding.


## 38. Current production-versus-staging and beta release snapshot — 2026-12-22

**This section supersedes older PR, CI, PostHog SDK-loading, signup-pause and production privilege status statements in earlier sections wherever they differ.** It is a read-only engineering status record and does not approve production changes or policy publication.

### 38.1 Current canonical PRs and exact-head verification

| PR | Scope | Current head | Exact-head workflow status | Disposition |
|---|---|---|---|---|
| [#186](https://github.com/aniable77/ai-squad/pull/186) | First public beta / consent-first UI | `f5cd70a63a20299d4851c74d6921fc342311c5cb` | Frontend 51182735039, staging artifact 51182734961, Chromium 51182734991 — all passed. | Open, draft, unmerged; no production deployment. |
| [#192](https://github.com/aniable77/ai-squad/pull/192) | Account-deletion integration stacked on #186 | `47845de2fa6829cf8414dd7bffd3560a85349017` | Frontend 50959994894 and Chromium 50959994870 — passed. | Open, draft, unmerged. Browser test is synthetic and intercepts Supabase/Worker requests. The deployed staging deletion Worker has not been updated to the newest source; real hosted Google OAuth deletion acceptance remains outstanding. |
| [#193](https://github.com/aniable77/ai-squad/pull/193) | Default-off monthly billing scaffold | `a071d605cd1605a0d8050bbcfd27e6af52f12f32` | Billing 51180930792 and Frontend 51180930810 — passed; targeted disposable-PostgreSQL concurrency tests passed. | Open, draft, unmerged; no live Stripe objects or activation. Billing is optional for the free-first beta. |
| [#195](https://github.com/aniable77/ai-squad/pull/195) | Canonical refreshed Privacy & Terms internal review package | `80cb963d6f38d85aa09d56443122fec38eacec35` | Frontend/legal-artifact validation 51187362103 — passed. | Open, draft, unmerged; internal drafts only, not published or linked in the public app. Qualified privacy/legal review and operator-supplied facts remain outstanding. |
| [#196](https://github.com/aniable77/ai-squad/pull/196) | Consolidated readiness record and operator decision packet | Open / draft | Frontend validation status is shown in the live PR timeline; the packet is documentation-only and does not authorize release. | Open, draft, unmerged; documentation only. |
| [#187](https://github.com/aniable77/ai-squad/pull/187) | Supporting Gate 3 technical review documents | The latest completed validation before this checklist refresh was on head `2beee2bb92a5f58047aed01f3eda37b09a2f71f7`. | Frontend validation run 51188555190 (#1497) passed on that prior head; this documentation-only checklist refresh requires its own exact-head check. | Open, draft, unmerged; supporting internal evidence. Use #195 as the canonical current policy-draft package. |
| [#188](https://github.com/aniable77/ai-squad/pull/188) | Main-based production-router log redaction | Current state is a draft source proposal. | Earlier recorded validator passed on its checked head; no current deployed change. | Open, draft; not deployed. |
| [#189](https://github.com/aniable77/ai-squad/pull/189) | Eight review-only Worker source snapshots | Current state is review-only source snapshots. | Earlier recorded snapshot/Frontend checks passed on their checked heads. | Open, draft; snapshots are not deployment artifacts. |

PR #194 was closed unmerged as a duplicate/superseded legal-document branch; #195 is the sole current canonical Privacy & Terms draft package. PRs #190 and #191 are closed unmerged as superseded account-deletion integration attempts. PR #185 remains open/draft/non-mergeable as a historical account-deletion source proposal; do not merge, retarget, rebase or force-push it. All active feature/review PRs remain draft and unmerged.

### 38.2 PostHog current behavior and live configuration

The current PR #186 consent-first source does **not** request the PostHog SDK asset before consent. The script element is created only after an explicit or previously saved `granted` state. Pending, denied or unreadable consent causes no SDK asset, event or feature-flag request. After grant, the SDK loads, stays opted out by default until initialization checks the saved state, and sends the reviewed manual pageview/custom events. The consent notice describes the GeoIP-derived location categories.

Production `main` is still a different implementation: its legacy initializer has no consent gate. PR #186 is draft and undeployed, so do not describe production analytics as consent-gated.

Latest live PostHog project 772685 readback records:
- US ingestion host `https://us.i.posthog.com`.
- Stored raw-IP anonymization/discard enabled; project console capture disabled; performance capture disabled; autocapture opted out; Session Replay disabled.
- Authorized app URL list empty.
- Dynamic Internal / Test users cohort 766034 currently matches zero people; Revenue Analytics and Marketing Analytics test filters are disabled.
- Event retention inherits 12 months for events only. Profiles, logs, exports and backups have separate retention/deletion handling.
- GeoIP transformation remains enabled and may attach approximate city/region/country/continent/postal/coordinate/accuracy/timezone fields derived from incoming event IP. The active transformation is version 2 and contains zero source-level `print(...)` calls; this removes the former IP/location diagnostic print path but does not disable enrichment. Platform-generated pipeline execution logs/metrics remain a separate surface with retention/access/export/deletion controls not verified.

The operator must confirm ownership of the exact app origin before adding it to Authorized URLs, define verified internal/test identities rather than guess, review project-member access in the provider UI, and decide whether GeoIP is required. Qualified privacy review must approve the actual audience/age, consent basis, provider terms and disclosures. No live PostHog settings were changed during this snapshot.

### 38.3 Direct production-versus-staging Supabase privilege comparison

A direct read-only metadata query on 2026-12-22 compared the production Supabase project (`xijmhboevhtjqlirdsoc`) with staging (`dkpxnlfzmpbszodjfljl`). No SQL migration or data mutation was executed.

| Object | Production | Staging |
|---|---|---|
| `conversations`, `projects` | `authenticated` has CRUD plus TRUNCATE, REFERENCES, TRIGGER and MAINTAIN. `anon` has no direct grants. | `authenticated` has CRUD only; no TRUNCATE, REFERENCES, TRIGGER or MAINTAIN. `anon` has none. |
| `squad_memories` | Both `anon` and `authenticated` have CRUD plus TRUNCATE, REFERENCES, TRIGGER and MAINTAIN. | `authenticated` has CRUD only; `anon` has none; no client role has the extra privileges. |
| `admin_members` | `authenticated` SELECT only; `anon` none. | Same. |
| `app_control` | Intended anon SELECT and authenticated SELECT/UPDATE are present, but both roles also have MAINTAIN. | Only the intended SELECT/UPDATE grants; no client MAINTAIN. |
| `username_signup_attempts` | No direct anon/authenticated table grants, but both roles have USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`. | Table and sequence absent from staging. |

All six production application tables have RLS enabled. This does not constrain TRUNCATE or MAINTAIN and does not remove the extra object privileges. Production migration history does not include the four hardening migrations; staging history does. Staging exact effective-privilege checks match the intended grant model.

The four prepared migration files on draft PR #186 are:
1. `20261221203113_harden_public_table_privileges.sql`
2. `20261221214126_harden_public_sequence_privileges.sql`
3. `20261221225716_harden_public_function_privileges.sql`
4. `20261221225818_revoke_global_public_function_execute.sql`

They remove broad client grants and restore only application-needed grants, and they have been tested/applied in staging. Production also retains broad default ACLs for future `postgres`-owned public tables/sequences/functions; staging's corresponding postgres defaults are hardened. Managed `supabase_admin` defaults remain broad and cannot be altered through a project migration; no current application public relation was found owned by that managed role in the documented ownership inventory. Do not impersonate or alter `supabase_admin`.

**Production remains unresolved and requires a separate critical change authorization.** The responsible operator/database owner must review the exact migrations, confirm a recoverable backup/rollback plan, authorize the exact project and change window, then verify effective privileges and application behavior after execution. Staging results do not authorize production SQL.

### 38.4 Production username-signup deployment status

Production `username-signup` remains ACTIVE at version 3 without the beta pause guard. Staging is ACTIVE at version 6 with `USERNAME_SIGNUPS_ENABLED = false`, returning HTTP 403 before account creation. PR #186 contains the proposed pause guard; no production Edge Function deployment or signup test was performed. The operator must decide whether to deploy the pause, then authorize the exact function change, rollback plan and post-deploy test proving that new username/password signup is paused while existing-account login still works.

### 38.5 Account deletion, backups and other release dependencies

- PR #192 is the current account-deletion integration review; #185 is historical/non-mergeable. The staging Worker is still on its earlier deployed version, real hosted Google OAuth acceptance is outstanding, and current #192 Chromium tests use synthetic data with intercepted Supabase/Worker calls.
- Account deletion still needs an operator decision on blanket admin blocking, the shared `CHAT_LIMITER` binding's effective capacity, operation-ledger correlation/reconciliation and retention, production secret provisioning, migration/rollback and residual provider/log/backup copies.
- D8 independent backup/restore is not evidenced: no independent off-site Supabase/D1 export, configured R2 destination/Workflow, or isolated restore drill was found in the supporting review. D1 exports can temporarily interrupt queries; the Cloudflare plan/Time Travel window must be confirmed before any retention promise.
- Legacy Maker/specialist Worker disposition remains pending. Do not disable, retire, rotate or change routes until dependencies are checked and the operator approves a specific plan.
- Worker logging changes in PRs #188/#189 are source proposals/snapshots; deployed Worker versions have not been changed by those PRs.
- Production Supabase security readback has a separate leaked-password protection warning. It is plan-limited; do not upgrade or enable a paid feature without account-holder approval.
- Billing PR #193 remains off and optional for the free-first beta; there is no need to activate billing for this decision.

### 38.6 Current release disposition

**NO-GO / NOT AUTHORIZED.** The branch-level checks are green, but they do not close the production privilege gate, live staging identity acceptance, account deletion acceptance, operator-supplied policy facts, qualified privacy/legal review, backup/restore evidence or explicit release authorization. No production configuration, migrations, secrets, deployed Worker/Edge Function, public policy, billing state or user data were changed by this snapshot.
