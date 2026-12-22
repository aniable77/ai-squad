# Combinze privacy notice — review draft

**DRAFT ONLY — NOT APPROVED FOR PUBLICATION OR EFFECTIVE USE**

Prepared 2026-12-18 from the checked-in source and the internal privacy data inventory. This is an engineering draft, not legal advice. The responsible adult/operator and a qualified privacy/legal reviewer must complete the open items, verify deployed configuration, and approve the final notice before it is linked from the app.

## 1. Who operates Combinze

- Legal operator name: **[REQUIRED — confirm the responsible legal person or entity]**
- Privacy contact: **[REQUIRED — provide a monitored contact method]**
- Mailing address / jurisdiction: **[REQUIRED — confirm with the responsible operator]**

Do not publish this notice until these details are completed.

## 2. Information Combinze may process

The current source indicates the service may process:

- **Account and sign-in information:** usernames, internal account identifiers, Google sign-in information, authentication/session data, and a short list of recently used sign-in identifiers stored in the browser.
- **Chats and projects:** conversation text, titles, timestamps, project records, and related metadata. Guest conversations are stored in the browser. Signed-in conversation and project records can synchronize through Supabase.
- **User-approved Squad memories:** preference notes up to 500 characters, with record IDs and source/timestamp metadata. Guest notes remain in browser local storage; signed-in notes may synchronize to the Supabase public.squad_memories table with the account's Auth user ID. Users can add, edit, delete individual notes, or clear all notes. Saved memories are not included in the current browser chat/project exports, and a comprehensive account-level access/export/deletion workflow has not been verified.
- **Prompts and attachments:** messages, conversation context, selected specialist, attachment names/types/content when attached, and image-generation prompts may be sent to the Combinze Cloudflare Worker for AI processing. Do not assume attachments are excluded from provider processing.
- **Feedback:** signed-in feedback includes a category (`bug`, `idea`, or `general`), a 1–5 rating, free-text message, creation timestamp, and the submitting account's verified Supabase Auth user ID. The Worker stores these records in Cloudflare D1; an admin-only endpoint can return the 50 most recent submissions to an authorized account.
- **Operational usage and security information:** the Cloudflare D1 quota ledger stores signed-in account IDs (as `user:<Supabase Auth user ID>`) or a guest key derived as `SHA-256(source IP address)`, together with UTC usage day, request ID, creation timestamp, and call count. The guest digest is pseudonymous and should not be described as anonymous data. A separate daily aggregate table stores estimated AI cost, chat/image request counts, and blocked-request counts.
- **Error records:** the Worker D1 error table stores a generated ID, endpoint path, HTTP status, and timestamp for server-error responses. Its application schema does not include a user ID, prompt, response body, or raw IP address; separate Cloudflare platform/request logs may contain additional information and require independent verification.
- **Cloudflare operational logs:** a read-only settings check of the production Agent Router found Workers Observability, persistent logs, and invocation logs enabled with a 100% head sampling rate; query strings are configured to be redacted, while tracing and Logpush are disabled. The reviewed Worker source uses `console.error` for selected error/exception paths and does not intentionally log chat request bodies. Cloudflare's current Workers Logs documentation gives a maximum retention period of 7 days; the effective account-plan retention, exact exception fields, dashboard access, and any other Cloudflare log datasets must be confirmed before publication.
- **D1 recovery history:** the production usage-ledger database reports backend version `production`, running region `ENAM`, and no jurisdiction value. Cloudflare documents automatic Time Travel recovery for this backend with a 7-day window on Workers Free or 30-day window on Workers Paid. The applicable account plan/window has not been confirmed. Recovery history is separate from live-table cleanup, so deleting a live row should not be described as immediate deletion from every backup/recovery copy.
- **Other technical and security information:** authentication/session data and request metadata needed to operate the service, prevent abuse, rate-limit requests, and diagnose errors. Exact provider-side log fields, access, backups, and retention require production-configuration verification.
- **Preferences:** onboarding, guest-mode, and last-sign-in-method preferences may be stored in browser storage.

The checked-in source does not establish the exact retention or deletion behavior of every hosting, database, AI, backup, and logging provider.

## 3. Service providers

The current architecture uses:

- **Cloudflare Workers and Workers AI** for application routing and AI features, including text and image generation.
- **Supabase** for authentication and signed-in account data.
- **PostHog** is the connected analytics project. The project event schema and ingestion history include pageviews, Web Vitals, metadata-only chat-submission events, and user-identification events on the US ingestion host. The current production `main` frontend explicitly configures automatic pageviews and Web Vitals; the proposed consent-first behavior remains on an unmerged draft branch. The PostHog project privacy defaults were changed on 2026-12-22; see Section 6 for the exact settings and the important distinction between project defaults and the still-deployed browser configuration. The repository read interface does not expose the production token value, and this draft is not a live event-delivery test.

Before publication, verify current provider terms, subprocessors, data regions, logging, retention, training use, and account settings. Do not promise that providers never retain or train on submitted content unless this is independently confirmed.

## 4. Local storage and cloud synchronization

Guest chats are stored locally in the browser and are not attached to an account. Signed-in chat and project records may synchronize through Supabase. Before cloud synchronization, the frontend removes certain inline image/attachment data fields from message objects; attached content may still be sent separately to the AI router when the user submits it.

Clearing browser data or signing out is not the same as deleting all server-side records, backups, logs, or provider-held data.

## 5. AI processing

When a user submits a chat or image request, the service may send the prompt, relevant conversation context, selected specialist, and attachment content to Cloudflare Workers AI. AI outputs can be inaccurate, incomplete, or inappropriate for a user's situation. Users should avoid submitting passwords, payment credentials, government identifiers, or other information they do not need to share.

Exact model/provider data handling and retention must be verified before this section is approved.

## 6. Analytics and advertising

The current Combinze PostHog project settings readback on 2026-12-22 reports raw client IP anonymization/discard enabled, project console-log capture disabled, project performance capture disabled, project autocapture opted out, and Session Replay disabled. The project uses the US ingestion host. Its authorized application URL list remains empty and needs operator review.

The production `main` frontend still explicitly initializes the PostHog browser SDK on page load when its build-time project token is present. Its client configuration enables automatic pageviews, page-exit events, and Web Vitals/performance capture and has no consent banner or consent-state gate. The project-level performance-off setting does not override the explicit client performance option. The project reports event ingestion and its event schema contains pageviews, Web Vitals, chat-submission metadata, and identify events. Therefore, the production analytics implementation is **not consent-gated** until a separately approved consent-first change is deployed and verified. Do not describe the draft consent UI as currently live.

A PostHog pipeline inventory and function readback confirms the project's GeoIP transformation is enabled. The transformation may use the incoming event IP before raw-IP discard and may add city, subdivision/administrative region, country, continent, postal code, latitude/longitude, accuracy radius, and timezone properties. The successful-lookup path prints the derived location object to its pipeline-function logs; the lookup-failure path also prints the incoming event IP value. Thus, despite raw-IP discard for stored events, a failed GeoIP lookup may place the incoming IP into pipeline-function logs. PostHog's pipeline documentation describes per-function logs and metrics, but the current review has not established their retention period, access roles, or deletion behavior. The raw-IP discard setting therefore does **not** mean that no approximate location information or related pipeline-log data is processed. Do not describe analytics as anonymous or location-free.

The project test-account filter references cohort 766034 (**Internal / Test users**) with operator `not_in`, but a fresh read-only cohort retrieval shows this dynamic cohort currently has zero matching people. Revenue Analytics and Marketing Analytics each have separate test-account filtering disabled. The operator must define how actual internal/test identities are marked and verify the exclusions in each relevant analytics product; do not invent identity rules or add guessed users.

The reviewed custom chat-submission properties are specialist count, attachment-present boolean, and Maker-mode boolean; they do not include chat text or attachment bytes in those custom properties. This does not establish what may exist in separate provider, platform, or pipeline logs.

An inherited PostHog event-retention readback reports 12 months, with no project or organization override; the next cleanup date returned was 2027-01-03. The API returned null query-cutoff fields, so do not claim all expired events have already been physically purged. This is retention for events only; profiles/person properties, recordings, pipeline logs, exports, and backups have separate retention/deletion behavior that must be verified.

A consent-first SDK implementation exists only on open draft PR #186. It loads the PostHog asset only after an explicit or previously saved grant; pending, denied, or unreadable consent is expected to make no SDK asset, event, or feature-flag request. After a grant, the draft sends reviewed manual pageviews, page-exit activity, and metadata-only custom events. The draft retains `capture_pageleave: true`, so post-consent navigation can also generate page-leave (`$pageleave`) events; this is disclosed separately from DOM interaction autocapture. Its tests use a mocked PostHog client and block actual PostHog traffic; they verify application behavior, not live vendor delivery, vendor-side retention, or legal sufficiency. The code remains unmerged and undeployed. These are engineering observations, not a legal conclusion or confirmation of a lawful consent basis.

Before publication, the responsible operator and qualified reviewer must confirm the exact production deployment, authorized application URL, internal/test-user treatment, GeoIP necessity and field disclosure, pipeline-log retention/access/deletion, all provider retention schedules, the lawful consent/disclosure approach, and age-appropriate requirements. Advertising configuration is disabled in the checked-in source; confirm the live state before publication.

PostHog data-pipeline reference: https://posthog.com/docs/data-pipelines/surfaces/web-app

## 7. Payments

The support page currently states checkout is not connected and that it does not collect payment details or charge users. Confirm this remains true in production before publication. If payment processing is introduced, update this notice before enabling checkout.

## 8. User choices and deletion

The app currently provides local chat and project controls, plus controls to add, edit, delete, and clear saved Squad memories. The current browser exports omit saved memories, and a comprehensive account-level access/export/deletion workflow has not been verified. In particular, the current Worker has no per-user deletion route for Cloudflare D1 `account_daily_messages` or `feedback_submissions`, and the reviewed source/D1 inventory does not show a scheduled cleanup policy for those operational records. The D1 daily aggregates and endpoint/status error records also have no documented application cleanup schedule in the reviewed source. Separately, the production Router has persistent invocation logging enabled at full sampling; Cloudflare's current documentation gives Workers Logs a maximum 7-day retention, subject to confirmation of the account's effective plan and any separate datasets. The D1 production backend supports automatic Time Travel recovery; Cloudflare documents a 7-day window on Workers Free or 30 days on Workers Paid, but the account's applicable plan has not been confirmed. Do not promise immediate or complete erasure from live records, recovery history, backups, logs, analytics, or third-party providers. The responsible operator must set and implement application retention rules and decide how guest IP-derived quota keys and identity-free error records are handled.

**Internal export-scope note — PR #186 draft only:** the combined “Export loaded chats & projects” action serializes the conversations and project records currently held in the browser workspace. It does not wait for a fresh cloud synchronization before creating the file, so it may not reflect every server-side record. It removes image and raw attachment-content fields but may preserve attachment names, types, and sizes as metadata. It does not include all account/authentication data, saved Squad memories, feedback, provider logs, or backups. The separate Data Controls backup exports conversations only. Neither control should be described as a comprehensive account-level access/export process. These labels and scope metadata are proposed branch behavior, not yet deployed production behavior.

Before publication, define and test:
- how users can access, export, correct, and delete account data;
- how support requests are handled;
- retention periods for each database, abuse-prevention record, analytics event, log, and backup;
- what cannot be deleted immediately and why.


### Engineering status note for reviewers (not a public promise)

As of 2026-12-20, a guarded account-deletion implementation exists only in open draft PR #185. It is not deployed, its D1 operation-ledger migration is not applied, and the service-role secret is not configured for the route. Automated tests use isolated mocks and do not establish live Supabase Auth or D1 deletion behavior. The prototype blocks all administrator accounts and leaves uncertain cross-service outcomes locked for operator reconciliation; it must not be described as a currently available deletion feature.

A read-only Supabase inventory on 2026-12-20 found no configured Storage buckets and no current SCIM users or SSO providers. The managed `auth.scim_users.user_id` relationship uses `ON DELETE SET NULL`, so future SCIM provisioning may leave provider-managed metadata after Auth-user deletion. Recheck deployed services and provider lifecycle behavior before making a complete-erasure statement. This engineering snapshot is not a substitute for the final data inventory, vendor review, or retention decisions.

## 9. Children and teens

**REQUIRED LEGAL/OPERATOR DECISION:** Set the minimum age and determine whether parental/guardian consent or additional protections are required. The service must not be marketed to children or teens under an age threshold that the responsible operator has not legally reviewed. Do not publish an age claim until the operator has confirmed applicable requirements and implemented the corresponding safeguards.

## 10. Security

Combinze uses authentication, access controls, and abuse-prevention measures. No online service can promise perfect security. Report suspected security or privacy issues using **[REQUIRED — verified security/privacy contact]**. Do not send passwords, access tokens, or other secrets in a report.

## 11. Changes

The final notice should state its effective date and explain how material changes will be communicated. **[REQUIRED — define notice/update process.]**

---

## Publication checklist — all must be completed

- [ ] Identify the legal operator and monitored privacy contact.
- [ ] Confirm jurisdiction and applicable privacy/consumer/child-privacy obligations with a qualified reviewer.
- [ ] Verify Cloudflare Worker logs, observability, AI model terms, subprocessors, retention, and training settings.
- [ ] Verify Supabase Auth, database, backups, logs, support access, region, and deletion behavior.
- [ ] Reconfirm the active PostHog project, ingestion host, live token injection, event properties, GeoIP processing, retention, consent basis, and project access controls.
- [ ] Establish actual retention periods and a tested account deletion/export process.
- [ ] Confirm the service's minimum age and any guardian-consent requirements.
- [ ] Have the responsible adult/operator and qualified legal reviewer approve the final text.
- [ ] Only then publish and link the approved notice from the app.


## Historical analytics review snapshots — superseded by the 2026-12-22 status below

This section contains historical snapshots. The dated notes preserve earlier readbacks and source reviews for audit context only; they are not the current configuration. The authoritative current project settings and the production-versus-draft code distinction are recorded in **Current PostHog settings and production-vs-draft clarification — 2026-12-22** and the subsequent consent-gated SDK sections.

### Historical snapshot — Latest analytics settings note for the qualified reviewer (internal, not a public promise)

A read-only PostHog settings check on 2026-12-21 found:
- the project has no authorized app URLs configured yet;
- the project has an Internal / Test users cohort filter, but the cohort currently contains zero matching people;
- IP anonymization is disabled in the project settings, and GeoIP-derived fields (such as city, region, and country) appear in the event schema;
- Web Vitals/performance capture is enabled;
- session recording is disabled by the project setting;
- no reverse proxy is detected.

Confirm the lawful basis, notice/consent requirements, retention, IP/GeoIP treatment, test-user exclusion, and authorized-domain configuration with the responsible operator and qualified reviewer. These are observations of the current settings, not a legal assessment.


### Historical snapshot — PostHog configuration and consent review — additional internal findings (2026-12-21)

A fresh read-only project settings response for Combinze project 772685 confirmed the observations summarized in Section 6:
- `app_urls` is empty; no production app origin is currently allowlisted in the project.
- `anonymize_ips=false`; IP anonymization is not enabled.
- `capture_console_log_opt_in=true`; the project-level setting is enabled, but this flag alone does not prove browser console messages are currently being ingested.
- `capture_performance_opt_in=true`; performance capture is enabled.
- `session_recording_opt_in=false`; session recording is disabled. A configured 30-day retention field is not evidence that any recordings are currently being collected.
- Test-account exclusion references cohort 766034, **Internal / Test users**, but the cohort currently contains zero people. Revenue Analytics and Marketing Analytics each have `filter_test_accounts=false`.
- `is_ai_data_processing_approved=true` is a specific PostHog project flag only. It does not constitute approval of the service's privacy notice, consent basis, age policy, or retention practices.

The currently deployed `main` frontend has historically initialized PostHog automatically when a non-placeholder build-time token is supplied; the consent-first change described below is only on the open draft PR #186 and is not deployed. The proposed PR branch now initializes PostHog opted out by default and adds an explicit optional-analytics choice. Until that branch is approved, merged, and deployed, the public service should still be treated as lacking the proposed consent UI.

**Required before this notice is approved or analytics is enabled for the intended audience:** the responsible adult/operator and qualified privacy reviewer must determine the appropriate consent/disclosure approach, including age-appropriate treatment; confirm whether console-log capture is needed; decide IP-anonymization settings; confirm who may access project data; identify approved internal/test identities rather than guessing; verify project and product-specific test-account filters; and establish retention/deletion handling. Do not publish any claim that analytics is anonymous or that a user-consent mechanism exists until the corresponding settings and implementation have been independently checked.


### Historical snapshot — Console-log capture interpretation — qualified reviewer note (2026-12-21)

The PostHog project response reports `capture_console_log_opt_in=true`. Treat this as an enabled project setting, not proof by itself that console messages are currently being sent. PostHog documents console-log capture as controlled by SDK configuration and project-level settings/remote configuration. The reviewed Combinze browser `posthog.init` call does not explicitly set `enable_recording_console_log` or `logs.captureConsoleLogs`; session recording is disabled. However, the current SDK is loaded dynamically and may receive remote configuration, so the exact runtime behavior still needs to be verified in a controlled test and against the project's actual Logs/Session Replay settings.

Until that check is complete, describe console-log capture as a **potential data flow requiring verification**, not as confirmed active collection or as definitely absent. Because console output can contain sensitive strings, the privacy-minimizing default is to keep the feature disabled unless an approved operational need exists.

Reviewer references:
- https://posthog.com/docs/session-replay/console-log-recording
- https://posthog.com/docs/logs/installation/javascript


### Historical consent-first analytics implementation — superseded snapshot (2026-12-21)

The following is a historical snapshot of an earlier PR #186 revision. It is retained only to preserve the review trail and is superseded by the authoritative 2026-12-22 status in the sections below. In particular, its statements that the SDK asset loads before a choice and that project-level console/performance settings were enabled are no longer current.

- When valid build-time PostHog values are present, the proposed app loads and initializes the SDK once at startup with `opt_out_capturing_by_default: true` and `opt_out_persistence_by_default: true`. The SDK is therefore present while the visitor's choice is pending, but remains opted out; no analytics events or SDK persistence should start before the visitor grants consent. Feature-flag/remote-config requests are disabled for this beta. If the visitor chooses **Allow optional analytics** (or has a previously saved `granted` choice), the app calls `posthog.opt_in_capturing()` and then sends a pageview manually. A first-visit visitor who declines or makes no choice may load the SDK asset, but remains opted out and should send no event or feature-flag requests. This follows PostHog's current guidance to load the SDK opted out by default rather than withholding the SDK loader until consent.

**Pre-choice third-party asset request — separate from event capture:** the PR #186 loader inserts the PostHog JavaScript asset from the project's `-assets.i.posthog.com` host during startup, while the visitor's choice is still pending or denied. This is a real third-party network request even though the SDK remains opted out and the app does not intentionally send analytics events before a grant. The synthetic browser suite uses a mocked SDK and blocks external analytics traffic; it does not establish what request metadata the live asset host receives or retains. Confirm CDN request metadata/logging and applicable provider terms with PostHog and the qualified reviewer. Decide whether this asset load before the user's choice is acceptable for the intended audience, or whether the SDK must instead be loaded only after a grant or served through an approved first-party route. Do not describe the pre-choice state as "no request to PostHog" or "no information reaches PostHog"; the engineering evidence supports the narrower claim that event capture and SDK persistence stay opted out before consent.
- After a visitor enters the workspace and dismisses the first-run intro/onboarding, the app presents an **Optional analytics** choice with **Allow optional analytics** and **No thanks**, so the banner does not block the landing or onboarding controls. No analytics event is queued before a choice. Declining stores a local `denied` choice; accepting stores `granted`. The origin-local choice can be changed later under Settings.
- When a visitor opts out or withdraws consent, the app resets the PostHog identity first and then explicitly persists the opt-out state. On sign-out, it resets the old identity and reapplies the saved consent choice; a visitor's consent does not attach the previous account identity to the next account.
- The proposed SDK configuration disables feature-flag fetching because Combinze does not use PostHog feature flags in this beta. This avoids the separate flag requests that can continue even while ordinary event capture is opted out.
- If analytics is enabled, the proposed implementation sends pageviews, page leaves, and a small allowlisted set of product metadata events. The current beta branch now explicitly sets `capture_performance: false`, disabling Web Vitals and network-timing capture even though the live PostHog project setting `capture_performance_opt_in=true` remains enabled. Custom event properties are limited to login method, specialist count, attachment-present boolean, and Maker-mode boolean. They are designed not to contain chat text, prompts, attachment bytes, passwords, or email addresses. A signed-in user ID is attached only after consent.
- The latest project settings report `anonymize_ips=true`, and the current consent wording states that client IP addresses are discarded by the PostHog project. This setting applies to new ingestion; historical events from before the change may still contain GeoIP-derived city/region/country properties. Do not describe analytics as wholly anonymous or claim historical location data has been erased.
- Session recording and DOM autocapture remain disabled in the reviewed source. The proposed SDK explicitly sets `enable_recording_console_log: false` and `logs: { captureConsoleLogs: false }`, disabling the Session Replay console-log and Logs console-autocapture paths in the client configuration. The project dashboard still reports `capture_console_log_opt_in=true`; that live project setting has not been changed. The SDK also sets `advanced_disable_flags: true`, which disables PostHog flag/remote-config requests in this beta. The responsible operator should still turn off the project-level console setting as defense in depth before production approval.
- A `before_send` sanitizer removes query strings and fragments from `$current_url`, `$initial_current_url`, `$session_entry_url`, `$referrer`, and `$initial_referrer`, and `disable_capture_url_hashes: true` disables automatic URL hash capture. This is intended to prevent OAuth codes, state values, access tokens, and refresh tokens embedded in callback URLs from entering analytics URL properties, while retaining the useful page path.
- The choice is stored in browser localStorage and is origin-specific. It is not automatically shared across unrelated hostnames or devices. The production app and isolated staging origin therefore have separate browser choices; staging does not inject PostHog credentials.

The PostHog SDK documentation recommends loading the SDK opted out by default, then calling the opt-in or opt-out controls according to the visitor's choice. It also notes that `reset()` clears consent state, so the implementation resets identity before reapplying the saved opt-in/opt-out choice. References:
- https://posthog.com/docs/privacy/data-collection
- https://posthog.com/docs/libraries/js/1.x.x

**Review/release status:** the consent-first SDK opt-out implementation is proposed on open draft PR #186, not deployed. On beta code head `a8ba10f0d3b0b33711ad0699c9430c3eb7ca69e3`, frontend validation passed ([run 50931406628](https://github.com/aniable77/ai-squad/actions/runs/50931406628)), isolated staging Pages artifact validation passed ([run 50931406704](https://github.com/aniable77/ai-squad/actions/runs/50931406704)), and Chromium browser smoke passed ([run 50931406636](https://github.com/aniable77/ai-squad/actions/runs/50931406636)). The browser test verifies one SDK initialization while opted out, no events or feature-flag API calls before a grant, denial staying opted out, and a later settings grant reusing that SDK and sending one manual pageview. It also tests URL redaction, console/performance settings, consent withdrawal, and storage-failure behavior with synthetic values and a mocked PostHog client; no real analytics event is sent. The staging artifact is validation-only and is not deployed. This is not a live PostHog delivery test or a legal conclusion that the proposed consent model satisfies applicable requirements. Confirm the age-appropriate approach, exact live data flows, retention, provider terms, lawful basis, and user rights before approving publication or deployment.


### Historical snapshot — Performance telemetry minimization — beta code update (internal reviewer note, 2026-12-21)

The current consent-first proposal on PR #186 now sets `capture_performance: false`. PostHog's JavaScript SDK documentation says this disables both Web Vitals and network-timing capture. After opt-in, the proposed code retains manually triggered pageviews, pageleave, and the reviewed allowlisted product metadata events; it no longer intends to send Web Vitals/performance telemetry through this browser SDK path.

The live PostHog project now reports `capture_performance_opt_in=false`. However, the current production `main` frontend still explicitly sets `capture_performance: { web_vitals: true }`, which may override the project-level remote setting. The proposed beta branch explicitly sets `capture_performance: false`, but that code has not been deployed to production. Therefore, do not claim Web Vitals are disabled in the live browser integration until the consent-first branch is approved and deployed and the hosted runtime is verified.

Reference: https://posthog.com/docs/libraries/js/1.x.x



### Current PostHog settings and production-vs-draft clarification — 2026-12-22

This section is the authoritative current engineering snapshot for this draft. Earlier dated analytics settings and SDK implementation notes above are retained as historical review records and are superseded where they conflict with this update.

**Live PostHog project settings, read back on 2026-12-22 (project 772685):**
- IP anonymization: enabled (`anonymize_ips=true`). This concerns new ingestion; no historical-data rewrite or deletion was performed or verified.
- GeoIP handling: PostHog documentation states that GeoIP enrichment may use the incoming client IP before the raw IP is discarded, and can add approximate city/region/country properties. The current project API response did not expose the GeoIP transformation state. The responsible operator must confirm whether that transformation is enabled and whether location enrichment is needed; do not claim that IP discard makes analytics location-free.
- Console-log capture: disabled (`capture_console_log_opt_in=false`).
- Project-level performance capture: disabled (`capture_performance_opt_in=false`).
- Project autocapture: opted out (`autocapture_opt_out=true`).
- Session recording: disabled (`session_recording_opt_in=false`).
- Authorized app URLs: list remains empty (`app_urls=[]`); the responsible operator must verify ownership and approve the exact app origin before adding it.
- Project access control: the latest project API readback reports `access_control=false`. This flag does not identify the effective users or roles; the operator must inspect project and organization membership in the UI and confirm appropriate access.

**Production browser source remains different:** the current `main` `index.html` still calls `posthog.init` with `capture_pageview: true`, `capture_pageleave: true`, and `capture_performance: { web_vitals: true }`. The explicit performance object can override the project-level performance default, and pageviews are distinct from DOM autocapture. The production browser code does not yet implement the proposed consent choice or opt-out-by-default initialization. The event schema/ingestion history includes pageview, Web Vitals, chat metadata, and identify events. Thus the project-level defaults have been tightened, but the production frontend must not be described as consent-gated or as no longer capturing Web Vitals until the reviewed PR is deployed and the hosted runtime is verified.

**Draft PR #186 behavior:** the draft branch now defers the PostHog JavaScript asset request and SDK initialization until the visitor has an explicit `granted` choice or a previously saved `granted` choice. Pending, denied, or unreadable consent does not request the third-party asset, initialize the SDK, persist SDK state, or send analytics events. After a grant, the SDK initializes with capture and persistence opted out by default, disables feature-flag fetching and automatic pageviews, then opts in and emits one manual pageview while retaining `capture_pageleave: true` for page-exit events. The branch also disables DOM autocapture, session recording, both console-capture paths, and performance capture; it redacts query strings/fragments from analytics URL properties. The updated synthetic Playwright tests are intended to assert zero PostHog asset/event/flag requests before consent and a single asset request after opt-in; exact-head CI is the release evidence. PR #186 remains draft, unmerged, and undeployed.

**Other outstanding checks:** the Internal / Test users cohort remains empty; Revenue Analytics and Marketing Analytics filters remain disabled; access-control/member permissions, retention, deletion, exact production-origin authorization, provider terms, and age-appropriate lawful basis still require responsible operator and qualified privacy review. IP discard does not make analytics anonymous or necessarily eliminate location data: PostHog documents that GeoIP enrichment can use the incoming IP before it is discarded. Signed-in identity is represented by a Supabase user UUID when a visitor has opted in, and historical event data may still contain location fields collected before IP discard was enabled. Confirm the current GeoIP transformation state and whether it should be disabled.

This update changes the internal engineering record only. It does not publish a policy, create a user-facing consent notice, change the production frontend, add an authorized PostHog app URL, or establish legal sufficiency.


### Consent-gated SDK asset loading — implementation hardening — 2026-12-22

The consent-gated asset approach represents an intentional measurement trade-off. PR #186 does not load the PostHog SDK asset until a visitor grants analytics permission. This is stricter than PostHog's usual recommendation to load the SDK opted out by default. Visitors who decline or never choose are not represented in event analytics, so metrics describe only the consented subset and may be selection-biased. The responsible operator should decide whether that loss of representativeness is acceptable for the beta and ensure dashboards are labelled accordingly.


Following the earlier review note about a third-party asset request before a visitor's choice, the current PR #186 code now places the consent check before script creation. The deferred-asset implementation makes **no PostHog SDK asset, event, or feature-flag request** while consent is pending, denied, or unavailable. It does not initialize the client in those states. The asset is requested only after a visitor explicitly allows optional analytics, or when the same browser origin already has a saved `granted` choice. The SDK still initializes with capture and persistence opted out by default before the explicit opt-in call.

The local-preview browser test was revised to require zero PostHog asset, event, or feature-flag requests before the choice and no asset request after denial; it requires one asset request after opt-in. The static validator now requires the consent gate to precede script creation. These tests block real PostHog traffic and verify application behavior; they do not independently establish vendor-side retention once the asset is intentionally fetched after consent. This is an engineering change, not legal approval of the consent model or disclosure.


### Exact-head verification for consent-gated SDK loading — 2026-12-22

The deferred-asset implementation and its revised tests passed on PR #186 code commit `3beec06ba79dd933be80b48851930c4e1dfd2e82`:
- Frontend validation: [run 50956916986](https://github.com/aniable77/ai-squad/actions/runs/50956916986) — success.
- Isolated staging Pages artifact build: [run 50956917149](https://github.com/aniable77/ai-squad/actions/runs/50956917149) — success.
- Local-preview Chromium browser smoke: [run 50956916963](https://github.com/aniable77/ai-squad/actions/runs/50956916963) — success.

The local browser test verifies no PostHog SDK asset, event, or feature-flag request while consent is pending or denied, and one SDK asset request after explicit opt-in. The SDK still starts with capture/persistence opted out before its explicit opt-in. The suite uses a mocked client and blocks actual PostHog traffic; it does not verify live vendor event delivery or vendor-side request retention.

A separate hosted staging browser acceptance run [50956899364](https://github.com/aniable77/ai-squad/actions/runs/50956899364) failed at OAuth initiation because the staging Supabase Auth project has Google disabled (`Unsupported provider: provider is not enabled`). That unrelated staging identity/configuration gate remains open. No production OAuth setting was changed.

These results verify the draft branch code path only. Production `main` has not received the change, and no production deployment or release authorization occurred.


### IP discard and GeoIP enrichment clarification — 2026-12-22 (initial API-only snapshot; superseded by the pipeline readback below)

A read-only PostHog project readback for project 772685 confirms the project setting discards client IP data from stored events. This does not, by itself, prove that approximate location data is absent. PostHog documentation says transformations such as GeoIP enrichment may use the incoming IP before it is discarded and may attach approximate location properties to events. The current project API response did not expose the GeoIP transformation's enabled/disabled state. The older internal inventory recorded GeoIP-derived properties in the event schema; the responsible operator should recheck current event samples and transformation settings, decide whether location data is needed, and approve any change. The user-facing consent copy now discloses this possible processing rather than implying raw-IP discard means no location processing.

Reference: https://posthog.com/docs/privacy/data-storage#discarding-ip-addresses-at-project-level


### PostHog event-retention readback — 2026-12-22 (internal reviewer note)

PostHog events: project 772685 has no project-level or organization-level retention override; its inherited default event-retention period is 12 months, and the readback says the default period deletes expired events. The plan maximum is 12 months. The tool also returned `retention_months: null` and `retained_from: null`, so do not claim the query-visible cutoff has already advanced or historical events have already been purged. The next monthly cleanup date returned was 2027-01-03; PostHog deletes expired events in batches, not necessarily at the instant they expire. This applies to events only: person profiles/properties, session recordings, logs, and backups have separate retention/deletion behavior.

PostHog reference: https://posthog.com/docs/data/events-retention

This is an internal configuration snapshot, not a complete retention statement for Combinze. Before publication, the responsible operator must confirm the current plan, check the setting again, and determine accurate retention wording for PostHog person profiles, recordings, logs, exports, and backups as well as the other providers.\n\n### PostHog project settings — exact readback update (2026-12-22; internal reviewer note)\n\nThe latest read-only readback for Combinze project 772685 reports the US ingestion host, an empty authorized app URL list, raw IP anonymization enabled, project console-log capture disabled, project performance capture disabled, project autocapture opted out, and Session Replay disabled. The recording-retention field is 30 days, but this is not evidence that recordings are collected. The project test-account filter references cohort 766034 with operator `not_in`; a read-only cohort retrieval confirms **Internal / Test users** is dynamically defined by `$internal_or_test_user=true`, but currently matches zero people. Revenue Analytics and Marketing Analytics have separate test-account filtering disabled. The API response does not expose the GeoIP transformation state, so do not claim approximate location is absent.\n\nThe inherited PostHog event-retention period is 12 months (no project or organization override; maximum 12 months; default period deletes expired events). The readback returned `retention_months=null`, `retained_from=null`, and next monthly cleanup `2027-01-03`; this is not proof that all expired events have already been physically purged. It applies to events only, not profiles, logs, recordings, or backups.\n\n**Production-versus-draft:** production `main` still initializes the browser SDK on page load, explicitly enables pageviews, pageleave and Web Vitals, and has no consent gate. The open PR #186 beta proposal checks consent before loading the PostHog SDK asset and sends reviewed pageview/page-exit/product-metadata events only after a grant. The project settings do not replace the missing consent gate in production source. Do not present the proposed consent-first behavior as live.\n\nThis is an internal configuration note, not final public wording or a legal conclusion. Confirm the app hostname, cohort population and product-specific exclusions, GeoIP state, project-member visibility, build configuration, consent basis, audience/age requirements, vendor terms, and multi-data-type retention with the responsible operator and qualified privacy reviewer before publication. No PostHog settings or production deployment were changed.\n

### Historical GeoIP v1 source-log finding — superseded by active v2 (2026-12-22; internal reviewer note)

An earlier read-only inspection of GeoIP function version 1 found source-level diagnostic prints for the derived location object after successful lookup and the incoming event IP after lookup failure. This was a real source-level log path, despite the project setting that discards raw IP from stored events. Aggregate function metrics for 2026-12-15 through 2026-12-22 showed 100 successful executions and zero failures; no individual log entries were opened. This describes the superseded v1 source only.

The active GeoIP function was subsequently updated to version 2. A fresh readback confirms the active `hog` source has no `print(...)` calls; a synthetic-only test invocation confirms that the lookup and approximate-location field assignment still work. See “GeoIP function v2 — current implementation verification” below. Platform-generated execution logs/metrics remain a separate surface whose retention, access, export, and deletion behavior are not verified.

GeoIP itself remains enabled and continues to use incoming event IP data to derive approximate location fields before raw-IP discard for stored events. The user-facing consent notice discloses the location-field categories, but adult-operator and qualified privacy review must still decide whether GeoIP is necessary and approve the final disclosure. This historical finding is an internal engineering record, not public policy language.

### GeoIP function v2 — current implementation verification (2026-12-22; internal reviewer note)

The active GeoIP transformation for project 772685 was updated to version 2 at 2026-12-22 06:07:49 UTC. A fresh readback of the live function confirms it remains enabled, performs the GeoIP lookup, retains the location-field assignment logic, and contains zero source-level `print(...)` calls. The template's default example still contains diagnostic print code, but it is not the active function source; the live `hog` source was checked separately.

A synthetic-only test invocation of the saved function used a localhost test IP (which the function substitutes with its fixed development-test IP). It succeeded, returned the expected GeoIP field categories, and its execution log showed only the generic function-completion record. No visitor event was ingested and no individual user log entries were opened. This verifies that location enrichment remains active without the former source-level IP/location diagnostic messages.

The earlier source finding about printing the incoming IP on lookup failure and the derived location object on success describes the **superseded version 1** source only. The current transformation still uses incoming event IP for GeoIP lookup and may attach approximate city/region/country/continent/postal/coordinate/accuracy/timezone properties. Raw-IP discard for stored events remains enabled but does not make the event location-free.

Platform-generated execution logs/metrics remain a separate surface whose retention, access, export and deletion behavior is not verified. Removing the source-level print statements does not establish the retention/access behavior of platform logs or erase historical records. No public policy wording is approved by this engineering verification.

### Historical GeoIP v1 source-log finding — superseded by active version 2

The earlier source-level log finding describes **superseded version 1** of the GeoIP transformation. The active function is now **version 2** and contains zero `print(...)` calls. Its GeoIP lookup and location enrichment remain enabled, so approximate location fields may still be attached to events. This is not a claim that GeoIP processing stopped or that analytics is location-free.

The active `hog` source was read back after the change, and synthetic test-invocations succeeded. Those tests confirmed enrichment can remain present without the old source-level IP/location debug prints. Platform-generated pipeline execution logs and metrics remain a separate surface; their retention, access, export and deletion behavior still require operator verification. No individual production log entries were opened.
