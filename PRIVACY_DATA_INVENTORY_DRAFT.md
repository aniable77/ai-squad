# Privacy data inventory — internal draft

Status: internal engineering inventory, not a public privacy policy, legal advice, or a complete retention schedule. The original source inventory is a point-in-time snapshot; the current production-versus-draft comparison is appended in the 2026-12-21 section below. Verify every item against deployed Cloudflare, Supabase, model-provider, and analytics settings before publishing any user-facing privacy notice.

## Confirmed from the frontend source

### Account and sign-in
- The app uses the Supabase JavaScript client for authentication.
- Username/password signup is sent to the Supabase `username-signup` Edge Function. Username accounts use an internal `@users.combinze.invalid` email alias.
- Google sign-in uses Supabase OAuth with Google.
- Supabase auth sessions are persisted in browser local storage.
- The UI stores a short list of recently used usernames/email identifiers in local storage, plus onboarding, guest-mode, and last-auth-method preferences.

### Conversations and projects
- Conversation data is stored locally in browser local storage.
- For signed-in users, conversation records (including title, timestamps, and message payload) are synchronized through Supabase REST endpoints. Individual signed-in chat deletion requires a verified session and a successful cloud DELETE before the local copy is removed; a failed request keeps the conversation and reports the failure. Cloud deletion is serialized against background Library sync to avoid re-uploading a chat during deletion.
- Before cloud synchronization, the frontend removes `image` and `attachmentData` fields from message objects. This does not mean the original attachments are never transmitted elsewhere; see the AI request section.
- Project records are synchronized through Supabase REST endpoints. A signed-in project delete is sent through the verified account session before its local cache is removed; a failed cloud delete keeps the project visible for retry. Guest project deletes remain device-local. Signed-in Squad memory edits and individual deletes are serialized against background memory uploads; failed cloud deletes keep the note in local memory, while a successful cloud delete is not re-uploaded by a queued sync.
- The app currently limits the local/cloud conversation list to 100 records and skips individual cloud records larger than 240,000 bytes. These are application limits, not retention periods.

### Squad memory
- The app lets a user approve or add preference notes up to 500 characters, edit them, delete individual notes, or clear all notes. The browser stores notes under a scope-specific local-storage key (`combinze_squad_memory_<scope>`); guest-mode notes remain on that device and are not synchronized to Supabase.
- For signed-in users, the client reads and writes the Supabase `public.squad_memories` table. The sync payload includes the record ID, verified Auth user ID, note content, source label, and update timestamp; reads include record ID, content, and creation/update timestamps. This is user-linked preference data, not merely anonymous telemetry.
- The existing Supabase RLS policies are owner-scoped using `auth.uid() = user_id`. Separately, the production `SECURITY_REVIEW.md` records broad direct table privileges on `public.squad_memories` for `anon`, including `TRUNCATE`, and `authenticated` also has `TRUNCATE`; row-level security does not constrain `TRUNCATE`. The draft privilege-hardening migration has not been applied to production. Treat this as a critical unresolved production security blocker, not as a control fixed by RLS or by the frontend deletion UI.
- PR #186 changes serialize single-note edits/deletes with background memory uploads and retain a note locally after a failed cloud delete. Exact-head Chromium verification passed on commit 4b8f53858923ea2b1118f01998e38585f1ed315d (run 50969064506): mocked signed-in memory deletion returned 503, a second note saved during the pending delete stayed queued until unlock, both notes synced after the failure, and a successful retry removed only the selected note without re-creating it. Guest notes remain local-only. Current browser chat/project exports do not include Squad memories, and no comprehensive account-level export or deletion workflow is available.

### AI requests and attachments
- Chat requests are sent to the Combinze Agent Router Cloudflare Worker at `/chat`.
- The request body includes the selected agent, user message, conversation context, attachment name/type/data/kind when present, thinking-mode flag, and a daily-message request ID.
- Maker mode can send additional planning, specialist response, and synthesis requests through the same router.
- Image generation requests are routed to the same Worker at `/image`.
- The Worker source uses Cloudflare Workers AI bindings. Confirm the exact model/provider data handling and current provider terms before describing third-party processing publicly.
- Do not state that prompts, attachments, or generated images are never retained unless the Worker, Cloudflare account logs, and provider configuration have been checked.

### Feedback
- Signed-in feedback is sent to the Agent Router's `/feedback` endpoint with category, rating, and the user's feedback message.
- The Worker stores each submission in the Cloudflare D1 `feedback_submissions` table with a generated record ID, the verified Supabase Auth `user_id`, category (`bug`, `idea`, or `general`), a 1–5 rating, free-text message (10–2,000 characters), and creation timestamp.
- The admin feedback endpoint returns the 50 most recent submissions to callers whose verified Supabase user is present in `admin_members`. The frontend and deployed Worker source do not establish an automatic retention period or a user-facing deletion path for feedback records.

### Cloudflare D1 operational records
- The `account_daily_messages` table supports the daily message allowance. Signed-in rows use `user:<verified Supabase Auth user ID>`; guest rows use `guest:<SHA-256 digest of the source IP address>`. Each row stores the UTC usage day, request ID, creation timestamp, and call count. The guest digest is a pseudonymous quota key, not proof of anonymous processing.
- The `usage_daily` table stores aggregate UTC-day totals for estimated AI cost, chat requests, image requests, and blocked requests; `budget_settings` stores the global budget configuration.
- The `analytics_errors` table stores a generated ID, Worker endpoint path, HTTP status, and timestamp for 5xx responses. Its application schema does not include a user ID, prompt, response body, or raw IP address. This does not establish what separate Cloudflare platform/request logs may contain.

### Cloudflare platform logs and D1 recovery snapshot
- A read-only Cloudflare API check of the production `combinze-agent-router` reports Workers Observability enabled, head sampling rate `1` (100%), persistent logs enabled, invocation logs enabled, query-string redaction enabled, tracing disabled, and Logpush disabled. The source currently uses `console.error` for selected exception/error paths; it does not intentionally log chat request bodies in the reviewed code. Exact emitted exception fields and dashboard access still require operator verification.
- Cloudflare's current Workers Logs documentation states a maximum retention period of 7 days. Confirm the effective retention for this account/plan and any separate datasets or exports before stating a product-specific retention promise.
- The production D1 database `combinze-usage-ledger` reports backend version `production`, running region `ENAM`, `jurisdiction` unset, and read replication disabled. Cloudflare documents automatic D1 Time Travel for production-backend databases, with a point-in-time recovery window of 7 days on Workers Free or 30 days on Workers Paid. The account's applicable plan/window has not been confirmed; treat this as a recovery/backup limitation, not the application's row-retention schedule. Deleting a row from the live database should not be described as immediate removal from all recovery history.
- The checked-in Worker and read-only D1 inventory do not show a scheduled cleanup policy for these operational rows or a per-user D1 deletion route. Actual retention, backups, and provider-level logs remain unverified and must be confirmed with the operator.

### Analytics
- Production `main` contains a PostHog initializer configured for the US ingestion host. The Pages build replaces the checked-in token placeholder with the `POSTHOG_PROJECT_TOKEN` GitHub Actions secret. The secret value and whether it is currently populated are not exposed by the repository read interface.
- When a valid token is injected, production `main` initializes PostHog during page load with automatic pageview, pageleave, and Web Vitals capture enabled; DOM autocapture is disabled. The production source has no consent choice or opt-out-by-default initialization.
- The production frontend identifies signed-in visitors by Supabase user UUID and captures login method, specialist count, attachment-present boolean, Maker-mode boolean, and image-generation-request metadata. The reviewed custom properties do not include message text, prompt text, or attachment bytes.
- A read-only project event-schema/ingestion review found pageviews, Web Vitals, chat-submission metadata, and identify events. This establishes that those event types exist in project history, not the exact current token/secret state or every event's retention.
- PR #186 contains a draft consent-gated analytics implementation; it must not be described as production behavior until it is separately approved, deployed, and verified.
- See the current PostHog project settings and production-versus-draft section appended below. Do not infer provider-side request logs, retention, or deletion from frontend source alone.

### Payments and advertising
- The support page states checkout is not connected, does not collect payment details, and does not charge users.
- The frontend ad configuration is explicitly disabled. No active ad provider or publisher ID is configured in the checked-in source.

## Production configuration snapshot — checked 2026-12-16

Read-only Supabase project inspection confirmed:
- Project status was `ACTIVE_HEALTHY` in region `us-east-2`.
- The only active Edge Function listed was `username-signup`; the account-recovery enrollment/reset functions are not deployed.
- The applied migration list did not include the account-recovery-codes migration.
- The listed public application tables (`conversations`, `projects`, `admin_members`, `app_control`, `username_signup_attempts`, and `squad_memories`) all reported RLS enabled.
- Supabase security/performance/health checks completed. The only warning returned was disabled Auth leaked-password protection.

This is a point-in-time dashboard/API snapshot, not a full security audit. Recheck before publication or deployment.

## Must be verified before a public privacy policy is approved

1. **Operator/contact details:** identify the legal operator, responsible contact, and an appropriate privacy contact address.
2. **Cloudflare:** confirm Worker account configuration, request/log retention, observability settings, abuse/rate-limit records, and any AI binding data-handling terms.
3. **Supabase:** confirm Auth, database, backups, logs, region, retention, deletion, and support access settings. Confirm RLS and ownership rules for conversations/projects.
4. **Model processing:** document exact AI models/providers, what prompts/context/attachments are forwarded, provider retention/training terms, and any subprocessors.
5. **Analytics:** decide whether to enable PostHog at all; if enabled, verify consent requirements, event properties, user-ID handling, retention, and deletion.
6. **User controls:** define and test export, conversation deletion, account deletion, and any backup/log deletion limits. A frontend sign-out or local deletion must not be described as complete server-side erasure.
7. **Age and audience:** confirm intended minimum age, parental/guardian requirements if any, and applicable child/teen privacy obligations with a qualified adult/legal reviewer.
8. **Security incident and retention policy:** establish actual retention periods and incident/contact procedures; do not invent them from code defaults. Include D1 quota rows (including guest IP digests), user-linked feedback, daily aggregates, and endpoint/status error records; confirm whether scheduled cleanup exists and who owns it.

## Publication guardrails
- This file is intentionally not included in the Pages public-file allowlist.
- Do not copy this inventory verbatim into a public policy.
- Do not promise end-to-end encryption, zero retention, immediate deletion, anonymous analytics, or no third-party processing without independent evidence.
- Have the responsible adult/operator and qualified legal reviewer approve the final policy and terms before publication.


## PostHog live configuration recheck — 2026-12-21

This read-only recheck supplements the source-code snapshot above:

- The connected PostHog project is Combinze (project ID 772685) on the US ingestion host.
- The GitHub Pages deployment workflow injects `POSTHOG_PROJECT_TOKEN` from a GitHub Actions secret at build time. The checked-in HTML intentionally retains a placeholder; the project token value is not committed to source.
- PostHog's current event schema contains recent `$pageview`, `$web_vitals`, `combinze_chat_submission_started`, and `$identify` events. The chat-submission event's custom properties are specialist count, attachment-present boolean, and Maker-mode boolean; it does not include the prompt text or attachment bytes in those custom properties.
- The frontend identifies signed-in visitors using the Supabase user UUID, resets on sign-out, captures pageviews/page leaves/Web Vitals, and disables automatic DOM autocapture.
- PostHog's event schema includes automatically derived GeoIP properties such as city, region, and country from visitor IP data.
- Current project health has warnings for no authorized URLs configured and no reverse proxy detected. The sampled pageview host is `aniable77.github.io`; domain ownership must be confirmed by the operator before adding it to the authorized URL allowlist.

Revisit consent basis, access controls, retention, GeoIP, and any other live project settings with the responsible operator and qualified privacy reviewer. This note reports observed configuration, not a legal conclusion or retention promise.


## Analytics privacy settings recheck — 2026-12-21

A read-only PostHog project-settings inspection was performed against the Combinze project (project ID 772685). No project settings were changed.

Observed settings:
- Project ingestion host: `https://us.i.posthog.com`.
- Authorized app URL list (`app_urls`): empty. The sampled event host is `aniable77.github.io`, but the operator must confirm ownership and approve the exact authorized URL before adding it.
- IP anonymization (`anonymize_ips`): false. PostHog event schemas include GeoIP-derived city, region, and country properties. Do not describe analytics as anonymous or IP-anonymized.
- Console-log capture project setting: enabled. Session recording is currently disabled (`session_recording_opt_in=false`), and the frontend source does not enable session replay. Have the operator/privacy reviewer decide whether console-log capture is needed; the data-minimizing default is to turn it off.
- Performance capture project setting: enabled. The frontend SDK captures pageviews, page leaves, and Web Vitals only.
- Session recording: disabled. No session replay configuration or recording start call is present in the frontend source.
- An internal/test cohort filter is configured (cohort ID 766034). The read response did not include a definitive value for whether test-account exclusion is selected by default; verify it in the PostHog project UI.
- The frontend identifies authenticated people by Supabase user UUID and resets the analytics identity on sign-out. Reviewed custom events are login method, specialist count, attachment-present boolean, Maker-mode boolean, and image-generation-requested. Prompt text, chat contents, attachment bytes, passwords, and email addresses are not included in those custom event properties.
- Automatic DOM autocapture remains disabled in the frontend SDK.

### Ingestion configuration change in draft PR #186

The checked-in HTML no longer hard-codes the regional PostHog host. GitHub Pages build now expects:
- `POSTHOG_PROJECT_TOKEN` from the existing GitHub Actions secret.
- `POSTHOG_API_HOST` from a GitHub Actions repository variable, using the exact host returned by the active PostHog project (`https://us.i.posthog.com`).

The frontend initializes PostHog only if both values are present and the host is a valid HTTPS hostname. Missing configuration fails closed and disables analytics instead of silently sending to a hard-coded host. A new CI privacy validator checks the guard, build-time injection, no-autocapture/no-session-recording settings in source, identity reset, and metadata-only custom events.

The `POSTHOG_API_HOST` repository variable has not been independently verified as configured. Until an authorized operator sets it to the exact active project's ingestion host and confirms the authorized Pages URL, the next Pages build will intentionally leave PostHog inactive. No PostHog project setting, GitHub secret, GitHub variable, or production Pages deployment was modified in this review.

### Operator/privacy review still required

1. Confirm ownership of `https://aniable77.github.io` and add it to PostHog's authorized app URL allowlist.
2. Decide whether to enable IP anonymization. The current setting is false and GeoIP enrichment is present.
3. Verify whether the project console-log setting activates capture through SDK remote configuration; keep console-log capture off unless a documented requirement exists. Session recording is currently off.
4. Verify that cohort 766034 is excluded by default in reports.
5. Confirm a suitable consent/disclosure basis and retention/deletion requirements for the intended teen/everyone-first audience.


## PostHog project settings refresh — 2026-12-21

A further read-only `project-get` and cohort readback was completed for Combinze project 772685. This supplements, rather than replaces, the earlier checks. No PostHog settings, cohort membership, GitHub secrets/variables, or production deployments were changed.

The current project response reports:
- `app_urls` is still empty.
- `anonymize_ips=false`; GeoIP-derived location fields may therefore be present in analytics.
- `capture_console_log_opt_in=true`; the project-level setting remains enabled, but active browser collection has not been established without checking SDK/remote-config behavior.
- `capture_performance_opt_in=true`; performance capture remains enabled.
- `session_recording_opt_in=false`; session recording remains disabled. The configured session-recording retention period is `30d`, which is not evidence that recordings are currently being collected.
- `test_account_filters` still contains cohort 766034 with operator `not_in`.
- `revenue_analytics_config.filter_test_accounts=false` and `marketing_analytics_config.filter_test_accounts=false`. These product-specific settings do not currently enable test-account filtering in Revenue Analytics or Marketing Analytics.
- `is_ai_data_processing_approved=true` remains set. This is one PostHog approval flag only; it is not a substitute for the separate privacy, disclosure, retention, or operator review.
- `access_control=false` is returned by the project API. The practical project-member access policy should be reviewed in the PostHog UI; this flag alone is not enough to infer who can see the project's data.

The cohort readback confirms:
- Cohort 766034 is named **Internal / Test users** and dynamically matches people whose person property `$internal_or_test_user` is `true`.
- The cohort's latest available calculation is dated 2026-12-21 and its count is **0**. The configured exclusion therefore currently matches no people.

The source review on this PR branch also confirms that the browser SDK fails closed when either the build-time token or host is missing/invalid, disables DOM autocapture, does not enable session recording, and limits custom analytics events to the reviewed metadata properties. The Pages build reads the project token from a GitHub Actions secret and the regional host from a repository variable. The values of those GitHub settings were not exposed by the read-only repository interface, so their live configuration remains unverified.

### Required decisions before enabling or relying on production analytics

1. A responsible adult/operator must confirm the exact production origin and ownership before adding an authorized URL.
2. Decide whether to enable IP anonymization and disable console-log capture unless a documented need justifies retaining it.
3. Add only approved internal/test identities to the cohort; do not guess identities. Then verify cohort population and the project-wide test-account default in the PostHog UI.
4. Enable test-account filtering in Revenue Analytics and Marketing Analytics only if those products are used and the operator approves.
5. Review PostHog project-member access, consent/disclosure, data retention, and deletion obligations with the responsible adult/operator and qualified privacy reviewer.
6. Verify that the intended GitHub Actions secret and repository variable are configured without exposing their values, then use a controlled production pageview check only after authorization.

These are open operator/privacy gates, not completed configuration changes. Analytics must not be described as anonymous, fully privacy-approved, or verified to be live merely from these settings.


## Frontend consent-gate source review — 2026-12-21

A read-only review of the current PR branch's `index.html` and `scripts/validate-posthog-privacy.mjs` found an additional open gate:

- When valid build-time token and API-host values are present, the frontend calls `posthog.init` immediately during page load.
- The configured SDK automatically captures pageviews, page leaves, and Web Vitals. DOM autocapture is disabled.
- The frontend identifies signed-in visitors with their Supabase user UUID and resets that identity at sign-out.
- No consent UI, consent-state check, or opt-out call (`opt_out_capturing`) is implemented in the current frontend source. The SDK privacy validator does not currently test for a consent/opt-out gate.
- Therefore, the current code is **configuration-gated**, but not **user-consent-gated**: supplying the production build values is enough to start the configured analytics collection.

This is a source-code finding, not a legal conclusion. Given the intended broad audience, do not treat a project setting or the PostHog AI-processing approval flag as a substitute for a reviewed user choice, disclosure, and age-appropriate privacy approach. Before production analytics is enabled, the responsible adult/operator and qualified privacy reviewer should decide the required consent model and approve the user-facing wording. Until then, keep analytics disabled in production builds or add a reviewed consent gate before initializing the SDK. The privacy validator should then enforce the chosen behavior.


## Consent-first analytics implementation proposal — current PR #186 source — 2026-12-21

This section supersedes the earlier source-review statement that the beta branch contained no consent gate. It describes proposed code on the open draft beta PR only; it does **not** describe the deployed production Pages build.

- The PR branch does **not initialize PostHog or request its external SDK asset at all** while analytics consent is pending or denied. The SDK loader is defined but is called only after an explicit Allow choice or a previously stored `granted` choice. Once consent is granted, PostHog initializes with `opt_out_capturing_by_default: true` and `opt_out_persistence_by_default: true`, disables automatic pageview capture, and disables unused feature-flag fetching. Both event capture and PostHog browser persistence remain off until `opt_in_capturing()` runs after the explicit grant. A pageview is queued manually only after that grant.
- After the visitor enters the workspace and dismisses the first-run intro/onboarding, the app shows an optional analytics choice with Allow and No thanks, avoiding interference with the landing and onboarding controls. No choice means opted out. The decision is stored in origin-local browser storage under `combinze_analytics_consent_v1`; users can change it later from Settings.
- A denial/withdrawal resets the PostHog identity first and then reapplies the explicit opt-out. On sign-out, the SDK identity is reset and the locally saved choice is reapplied; the prior account identity is not carried to a later account.
- The consent copy discloses that PostHog may process IP data to infer approximate location. This is important because the live project currently reports `anonymize_ips=false` and its event schema includes GeoIP-derived location fields. Do not describe analytics as anonymous or location-free.
- Once opted in, the intended limited event set remains pageviews, page leaves, Web Vitals, and the reviewed metadata-only custom events. Custom properties remain login method, specialist count, attachment-present boolean, and Maker-mode boolean. No chat text, prompt, attachment bytes, credential, or email field is in the reviewed custom event allowlist. Signed-in identity is set only after consent.
- DOM autocapture and session recording remain disabled. The SDK now explicitly sets `enable_recording_console_log: false` and `logs.captureConsoleLogs: false`, covering both Session Replay console logs and the separate Logs console autocapture path. The project still reports `capture_console_log_opt_in=true`; no live project setting was changed. The SDK also has `advanced_disable_flags: true`, so PostHog remote flag/config requests are disabled in this beta build. The responsible operator should still turn the project-level console switch off as defense in depth before production approval.
- A `before_send` sanitizer strips query strings and fragments from `$current_url`, `$initial_current_url`, `$session_entry_url`, `$referrer`, and `$initial_referrer`, while preserving useful URL paths and unrelated reviewed properties. `disable_capture_url_hashes: true` is also set. This reduces the chance that OAuth codes, state values, access tokens, or refresh tokens in callback URLs enter analytics properties. The browser test uses synthetic secret-like URL values and asserts the query/fragment are removed; it sends no actual PostHog event.
- The browser consent choice is origin-local in localStorage, not a cross-device or cross-hostname consent system. Staging does not receive PostHog credentials, so it should fail closed with analytics unavailable/off.

The current PostHog docs recommend initializing opted out and applying the visitor's allow/deny choice through the SDK controls. They also state that `reset()` clears consent state; therefore the branch resets identity first, then reapplies the saved choice. References:
- https://posthog.com/docs/privacy/data-collection
- https://posthog.com/docs/libraries/js/1.x.x

### Verification and release status

The latest consent-first implementation passed all three required checks on current beta head `d3ca60dd7e2f753f0354c028b7b95c52b2ca6bc1`: frontend validation [run 50917820623](https://github.com/aniable77/ai-squad/actions/runs/50917820623), isolated staging Pages artifact validation [run 50917820568](https://github.com/aniable77/ai-squad/actions/runs/50917820568), and Chromium browser smoke [run 50917820610](https://github.com/aniable77/ai-squad/actions/runs/50917820610). The browser test asserts that a first-time visitor has no SDK initialization, no PostHog asset/API request, and no capture before a choice; declining leaves the SDK unloaded; selecting Allow in Settings initializes it once, loads the blocked synthetic asset URL, enables capture/persistence, and sends one pageview. It also verifies URL query/fragment redaction, SDK console-capture disable, consent withdrawal, and storage-failure behavior. The browser uses a synthetic PostHog client and blocks all external PostHog network traffic; no real analytics event is sent. The staging artifact is validation-only and not deployed. PR #186 remains open, draft, unmerged, and undeployed. These checks verify code behavior only; they do not verify production PostHog delivery, operator configuration, or legal sufficiency. No live PostHog settings, cohorts, production secrets, or production deployment were changed.

This implementation is an engineering proposal, not a legal conclusion. The responsible adult/operator and qualified privacy reviewer must still approve the audience/age approach, consent model, exact wording, data retention, provider terms, and remaining project configuration before production enablement.


## PostHog performance telemetry minimization — 2026-12-21

A current PostHog JavaScript SDK documentation search confirms that `capture_performance: false` disables both Web Vitals and network-timing capture. In the current beta branch, `index.html` now explicitly sets `capture_performance: false` while preserving manually triggered pageviews after explicit analytics consent. `capture_pageleave: true` remains enabled for the consented page-activity baseline; it is distinct from performance capture.

The privacy validator now requires the explicit false setting, and the Chromium consent test checks the resolved SDK init config after opt-in. This is defense-in-depth for the beta browser SDK.

**Important distinction:** the live PostHog project still reports `capture_performance_opt_in=true`. The client SDK override now suppresses the feature in this app's reviewed browser integration, but the account-level project switch remains on and should be changed to false by the responsible project operator after approval, so other SDK clients/integrations do not inherit unnecessary performance capture. No PostHog project setting was changed.

Other live project privacy state remains:
- `app_urls` is empty. The repository's current canonical/main app origin is `https://aniable77.github.io`; this is a proposed allowlist candidate for the operator to verify before saving.
- `anonymize_ips=false`; GeoIP-derived city/region/country properties may therefore be present.
- `capture_console_log_opt_in=true`; both console-capture paths remain explicitly disabled in the beta SDK config, but the project-level switch still requires operator review.
- Session Replay remains off.
- The internal/test cohort 766034 is configured as `$internal_or_test_user = true` with a not-in filter, but currently matches **zero** persons, so it excludes no one at present.
- Revenue Analytics and Marketing Analytics each report `filter_test_accounts=false`.
- The project readback does not expose a value for `test_account_filters_default_checked`; treat that default as unverified, not as enabled.

The operator must still confirm the owned production app origin, decide IP anonymization, turn off project-level console/performance capture, mark test identities correctly, enable the appropriate test-account defaults/product filters where applicable, and review access/retention before production analytics approval. No project setting, cohort member, production event, or user record was changed during this audit.

## PostHog consent implementation and production settings update — 2026-12-21

This section is the current engineering status and supersedes earlier statements above that the SDK loader itself was withheld until the visitor granted consent.

### Live PostHog project settings

A project-settings update was applied and then read back successfully for Combinze project 772685. The current project reports:

| Setting | Current value |
|---|---|
| IP anonymization | **Enabled** |
| Console-log capture | **Disabled** |
| Performance capture | **Disabled** |
| Project autocapture | **Opted out** |
| Session recording | **Disabled** |

These are project-level configuration changes. IP anonymization applies to newly ingested events; this does not delete or rewrite historical events. The app URL allowlist remains empty and still needs operator review.

### Current PR #186 implementation

PostHog's current data-collection documentation recommends loading the SDK opted out by default, rather than withholding the SDK loader until consent. The beta branch was updated accordingly:

- When the build has valid PostHog values, the SDK initializes at startup with `opt_out_capturing_by_default: true` and `opt_out_persistence_by_default: true`.
- The visitor remains opted out while consent is pending or denied. No pageview/custom analytics event is sent before a grant; feature-flag requests are disabled.
- A grant calls `opt_in_capturing()` and then emits the reviewed manual pageview. Automatic pageview capture remains off.
- Denial/withdrawal resets the PostHog identity and reapplies opt-out. Sign-out resets identity and preserves the saved choice.
- `capture_performance: false`, both console-capture options false, DOM autocapture false, session recording disabled, and URL query/fragment redaction remain explicit.
- The consent description now states that client IP addresses are discarded by the project; it does not claim anonymous analytics.

The Playwright test was updated to require one SDK initialization while opted out, zero capture/API/feature-flag requests before a choice, and reuse of that initialized client after consent. It also checks consent withdrawal and the one-pageview behavior. The PostHog privacy validator now enforces initialization-before-consent with opt-out-by-default, not a consent-gated loader.

### Important production-vs-PR boundary

The current live GitHub Pages source on `main` is still the older build: it calls `posthog.init` with `capture_pageview: true` and `capture_performance: { web_vitals: true }`, and does not set `opt_out_capturing_by_default`. PostHog's SDK documentation states that an explicit `capture_performance` object overrides the remote project setting, and that `capture_pageview` is separate from interaction autocapture. Therefore, although the live project settings were hardened above, the old production bundle can still capture pageviews and Web Vitals until the consent-first code is released. Do not describe production event collection as fully consent-gated yet.

PR #186 remains draft, unmerged, and undeployed. The consent-first code and its tests are prepared on the draft branch; production rollout remains part of the later release-authorization gate. No GitHub Pages production deployment or PR merge was performed as part of this settings update.

Current PostHog documentation references:
- [Controlling data collection](https://posthog.com/docs/privacy/data-collection)
- [JavaScript Web SDK configuration](https://posthog.com/docs/libraries/js/1.x.x)
- [Autocapture and navigation capture](https://posthog.com/docs/product-analytics/autocapture)

## PostHog gate 1 CI closeout — 2026-12-21

The latest corrected consent-first beta branch revision passed:
- Frontend validation: [run 50931406628](https://github.com/aniable77/ai-squad/actions/runs/50931406628) — success.
- Staging Pages artifact validation (build-only, not deployed): [run 50931406704](https://github.com/aniable77/ai-squad/actions/runs/50931406704) — success.
- Chromium browser smoke, including first-visit pending consent, no pre-consent capture, explicit allow/deny/withdraw, single SDK initialization, one post-consent pageview, URL query/fragment redaction, and storage-failure behavior: [run 50931406636](https://github.com/aniable77/ai-squad/actions/runs/50931406636) — success.

The browser test failure on the preceding revision was a test-harness error (a browser `window` variable was read directly in the Node process). The assertion was corrected to use Playwright's `page.evaluate`; the latest run above passed. The test uses a mocked PostHog client and blocks actual PostHog network calls, so it verifies code behavior without generating a production analytics event.

The production PostHog project 772685 settings were independently read back after the update and remain: IP anonymization enabled; project console capture disabled; project performance capture disabled; project autocapture opted out; session recording disabled. Historical data is not retroactively removed. The production GitHub Pages `main` bundle is still the legacy initializer and has not received the consent-first client code. The final client behavior will be released only through the later authorized beta release step; do not describe production analytics as already consent-gated. The app URL allowlist remains empty pending operator verification of the exact canonical hostname.

**Gate 1 engineering work is complete for the current PR and live project defaults.** Production deployment, allowlist approval, any additional age/legal/privacy signoff, and release authorization remain separate gates.

## PostHog gate verification — 2026-12-21

### Live project configuration re-read

The Combinze PostHog project (ID 772685) was read back after the privacy-settings update. The returned values are:

- `anonymize_ips=true`
- `capture_console_log_opt_in=false`
- `capture_performance_opt_in=false`
- `autocapture_opt_out=true`
- `session_recording_opt_in=false`
- `app_urls=[]` (the authorized application origin is still not configured)

These are live project-level settings. IP anonymization applies to new ingestion; it does not remove historical event data. The empty application URL allowlist and the project member access/retention controls still require operator review.

### Draft consent-first code and CI

The consent-first implementation remains present on current draft PR #186 head `dbd646fb0277e8e338b223a6b248ffd3e8723853` and includes the revised PostHog initialization pattern: initialize the SDK opted out by default, disable feature-flag requests and unused capture paths, keep manual pageview/custom events behind explicit consent, and reset identity when consent is withdrawn or a user signs out.

The corrected Playwright test no longer references browser `window` from the Node process; it reads the mock SDK state through the browser page context. The current head passed:
- Frontend validation on latest PR head: [run 50931686837](https://github.com/aniable77/ai-squad/actions/runs/50931686837) — success.
- Staging Pages artifact build/validation on latest PR head: [run 50931686667](https://github.com/aniable77/ai-squad/actions/runs/50931686667) — success.
- Chromium browser smoke on latest PR head: [run 50931686637](https://github.com/aniable77/ai-squad/actions/runs/50931686637) — success.

The browser test uses a mocked PostHog SDK and blocks external analytics traffic. It verifies the consent state machine and capture configuration; it does not send a live event to PostHog or prove production delivery.

### Production deployment boundary remains open

The production `main` HTML still uses the older SDK config with `capture_pageview: true` and `capture_performance: { web_vitals: true }`, and it does not set `opt_out_capturing_by_default`. A client-side `capture_performance` object overrides the remote project setting, so the project-level performance-off setting alone does not prove that the currently deployed production bundle has stopped Web Vitals capture.

PR #186 remains draft, unmerged, and undeployed. No production Pages deployment was triggered. The consent-first privacy implementation is code- and CI-verified on the draft branch, but the production consent gate remains open until the responsible operator authorizes the PR review/merge and a controlled post-deployment verification. This is a release-authorization step, not a reason to claim the new code is already live.

### Latest PR-head confirmation — 2026-12-21

Latest draft PR #186 head `dbd646fb0277e8e338b223a6b248ffd3e8723853` passed all three CI checks:
- Frontend validation: [50931686837](https://github.com/aniable77/ai-squad/actions/runs/50931686837)
- Isolated staging artifact build: [50931686667](https://github.com/aniable77/ai-squad/actions/runs/50931686667)
- Chromium browser smoke: [50931686637](https://github.com/aniable77/ai-squad/actions/runs/50931686637)

The PR remains draft, unmerged, and undeployed. Live project defaults are hardened, but the production `main` HTML remains the legacy SDK initializer until separately authorized release.


## Current production-versus-draft comparison — 2026-12-21

This is the current source comparison for the Privacy & Terms review. It supplements, rather than silently rewriting, the earlier dated point-in-time snapshots above.

### Revisions reviewed

- Production `main`: `2a26e4f0e3b2f80a3589a30d12a65d621609b134`.
- Public-beta PR #186 code branch: `52e7f5521d76f52922516b00c69400de850d5771`.
- Privacy & Terms PR #195 remains a separate internal-documentation draft. Neither PR is merged or deployed.

### Production `main` behavior

- The Pages build script replaces `__COMBINZE_POSTHOG_TOKEN__` with the `POSTHOG_PROJECT_TOKEN` GitHub Actions secret. The checked-in HTML alone does not reveal the secret value or prove whether the secret is populated.
- If a real token is present at build time, production `main` initializes PostHog immediately on page load using the US ingestion host. It enables automatic pageviews, page-leave capture, and Web Vitals/performance capture; DOM autocapture is disabled.
- Production `main` does not show an analytics consent choice and does not initialize opted out by default. Do not state that production analytics is consent-gated.
- The source identifies signed-in visitors by Supabase user UUID and uses the reviewed product-metadata events. Their custom properties do not include chat text, prompt text, or attachment bytes. This does not establish what may be present in provider request logs or other separately collected technical data.

### Live PostHog project readback

The connected Combinze project is 772685 on the US ingestion host. The latest settings readback in the internal launch log reports:
- IP anonymization enabled for new ingestion.
- Project console-log capture disabled.
- Project performance capture disabled.
- Project autocapture opted out.
- Session recording disabled.
- Authorized application URL list empty.

These project-level settings do not override every client-side SDK option. In particular, production `main` explicitly enables Web Vitals capture in its SDK configuration. IP anonymization does not retroactively rewrite historical events. The exact app-origin allowlist, project-member access, data retention, test-account exclusion, and applicable privacy disclosures still require review.

### Draft PR #186 behavior

- The current draft branch checks the stored consent value before creating the PostHog script element. Pending, denied, or unavailable consent should cause no PostHog SDK asset, event, or feature-flag request.
- A saved or explicit `granted` choice permits the browser to load the PostHog JavaScript asset from the PostHog asset host. The SDK initializes with capture and persistence opted out by default, then the app explicitly opts in and sends one manual pageview.
- The draft notice now discloses that the browser loads the PostHog SDK asset only after optional analytics is allowed. The consent choice is stored in origin-local browser storage, not shared account-wide or across devices automatically.
- The draft disables automatic pageviews, Web Vitals/performance capture, DOM autocapture, session recording, console-log capture, and feature-flag requests. It redacts URL query strings and fragments before event capture.
- The local Playwright suite uses a mocked PostHog client and blocks real PostHog traffic. It verifies application request gating and UI state; it does not verify live vendor delivery, vendor-side retention, or legal sufficiency.

### Other data and capability boundaries

- Chat and image requests are routed through the Combinze Worker and use Cloudflare Workers AI. Submitted chat text, relevant conversation context, and attachment contents may be sent for AI processing. Exact model-provider retention, training, region, and subprocessor terms remain to be confirmed.
- Signed-in feedback can include category, rating, and free text and is stored through the Worker-backed feedback path. Who can access it, its retention, and its support/complaint handling still require operator confirmation.
- Account deletion remains unimplemented as a production user-facing capability. PR #185 is a separate guarded prototype and must not be represented as available deletion.
- Checkout remains disconnected in production. PR #193 is the current monthly-subscription scaffold only, with a default-off switch and no production checkout/webhook integration. No approved payment offer is currently recorded.
- Source code does not prove provider-side log retention, backup deletion, AI-provider training behavior, or a complete export/deletion process.

### Publication rule

This inventory is internal engineering evidence, not the public Privacy Notice. Do not publish it verbatim or convert unknown values into promises. The operator and qualified reviewer must complete the data-flow, provider, audience/age, retention, user-rights, payment, and legal decisions in `PRIVACY_TERMS_OPERATOR_HANDOFF.md` before any publication approval.


## PostHog IP discard and GeoIP clarification — 2026-12-21

The current read-only project readback reports raw client IP discard enabled for Combinze project 772685. This setting prevents raw client IP from being stored with events, but does not necessarily prevent location enrichment. PostHog documentation states that GeoIP transformations may use the incoming IP before it is discarded and can attach approximate city/region/country properties. The project API response did not expose the current GeoIP transformation state. Verify that state and inspect current event samples before describing analytics as location-free or deciding whether GeoIP should be disabled.

Reference: https://posthog.com/docs/privacy/data-storage#discarding-ip-addresses-at-project-level


## PostHog events retention readback — 2026-12-21

A read-only `events-retention-get` call for Combinze project 772685 returned no project override and no organization override; the inherited default event retention is 12 months and `default_period_deletes=true`. The plan maximum is 12 months. The response also returned `retention_months=null` and `retained_from=null`, which indicates the current query-visible range has not been narrowed to a cutoff; do not claim historical events have already been purged. The next monthly cleanup date returned was 2027-01-03. PostHog's documentation says expiry and physical deletion are not always simultaneous because expired events are removed in batches. This setting applies to event data only; person profiles/properties, recordings, logs, and backups have their own retention/deletion processes.

PostHog reference: https://posthog.com/docs/data/events-retention


## Consent-only analytics measurement caveat — 2026-12-21

The beta's consent-only analytics approach excludes visitors who decline or never choose, so resulting analytics describes only the consented subset and may be selection-biased. This is a deliberate privacy/measurement trade-off for the operator to approve; do not label those counts as all visitors or the full user base.

## Consent-page exit activity disclosure — 2026-12-21

The current PR #186 browser SDK configuration sets `capture_pageleave: true`. After an explicit or previously saved analytics grant, the SDK can therefore send PostHog page-leave (`$pageleave`) events in addition to the manually emitted pageview and reviewed product-metadata events. This navigation-lifecycle event is separate from DOM interaction autocapture, which remains disabled. The optional-analytics notice now describes this as “page-exit activity”; the static PostHog privacy validator and Chromium smoke test require that disclosure. This describes the open draft beta branch only; production `main` remains a separate legacy implementation until authorized release.

PostHog reference: https://posthog.com/docs/product-analytics/autocapture

## Browser export scope — 2026-12-21

The current PR #186 draft changes the combined export label to “Export loaded chats & projects” and adds `exportScope: "loaded-browser-workspace"` to the JSON. It serializes the `chats` and `projects` arrays currently held in browser memory without waiting for a fresh cloud synchronization. The export uses `cloudSafeChat`, which removes inline image and raw `attachmentData` fields; attachment names/types/sizes may remain as message metadata. It does not include all Auth/account data, saved Squad memories, feedback submissions, provider logs, or provider backups. The distinct Data Controls backup exports conversations only. Neither feature is a comprehensive account-level access/export workflow.

The browser smoke test validates the download scope marker, explanatory note, omitted attachment contents, and export button wording. These are PR #186 draft-branch changes, not production behavior until separately authorized release.


## Squad memory deletion/sync verification — 2026-12-21

PR #186 now serializes signed-in single-note edits and deletes against background Supabase memory sync. The UI retains the note in local storage after a failed cloud DELETE and displays the failure; background sync is queued rather than allowed to reinsert the note while the mutation is in flight. The Chromium smoke test exercises a 503 failure, adds a second note while the first is being deleted, verifies that uploads wait until the lock is released, checks that the retained notes are synchronized, and then verifies that a successful retry removes only the intended note. The test uses synthetic account identities and intercepted Supabase REST calls; no production memory rows were changed. Exact-head browser run: 50969064506 on 4b8f53858923ea2b1118f01998e38585f1ed315d. The fix remains draft-only and is not deployed to production.

## PostHog exact project readback — 2026-12-22

This is the latest read-only project/API snapshot for Combinze project 772685. It supersedes older 2026-12-21 settings statements above wherever values differ. No PostHog project settings, cohorts, GitHub secrets/variables, production Pages build, or production app were changed during this recheck.

### Current project-level settings

| Setting | Readback |
|---|---|
| Project ingestion host | `https://us.i.posthog.com` |
| Authorized application URLs (`app_urls`) | Empty |
| Raw client IP anonymization/discard | Enabled (`anonymize_ips=true`) |
| Project console-log capture | Disabled |
| Project performance capture | Disabled |
| Project autocapture | Opted out |
| Session recording | Disabled |
| Session-recording retention field | `30d` configured; does not mean recordings are being collected |
| PostHog test-account filter | Cohort 766034, operator `not_in` |
| Revenue Analytics test-account filter | Disabled |
| Marketing Analytics test-account filter | Disabled |
| Project access-control field | `false`; review actual project-member visibility in the PostHog UI rather than inferring permissions from this field |

The response reports `ingested_event=true`; it does not disclose the secret value or prove whether the production Pages build currently has the right secret/variable values. Do not expose credentials in this inventory or rely on token presence as proof of user-consent behavior.

### Internal/test cohort verification

A read-only retrieval of cohort 766034 confirms:
- Name: **Internal / Test users**.
- Dynamic person-property rule: `$internal_or_test_user` exactly `true`.
- Last cohort calculation: 2026-12-22 03:45:04 UTC.
- Current matching count: **0**.

The project-level test-account filter references this cohort with `not_in`, but a zero-member cohort currently excludes no people. Revenue Analytics and Marketing Analytics also have separate test-account filter settings set to false. The operator must define and verify a process for marking actual internal/test accounts, verify the exclusions in each relevant product, and avoid adding guessed identities or broad rules that could exclude real users.

### Event retention

The read-only retention lookup returned no project-level or organization-level override:
- Inherited default event retention: **12 months**.
- Plan maximum: **12 months**.
- `default_period_deletes=true`.
- `retention_months=null` and `retained_from=null`; do not claim that query-visible history has already been narrowed or that all past events have already been physically purged.
- Next monthly cleanup date returned: **2027-01-03**.

This period applies to **events only**. Person profiles/properties, session recordings, logs, exports, and backups have separate retention/deletion behavior. Expiry and physical deletion may occur in batches. Do not turn the event-retention setting into a universal deletion promise.

### GeoIP and location

Raw client IP anonymization/discard is enabled. The current project API response does **not** expose whether the GeoIP transformation is enabled. IP discard must not be described as proof that no approximate location is processed: verify the GeoIP transformation and current event properties in the PostHog UI before making a location-processing claim. No GeoIP setting was changed.

### Production bundle versus beta proposal

- Production `main` still initializes the PostHog browser SDK immediately if its build-time project token is present. It explicitly enables automatic pageviews, page-leave capture, and Web Vitals/performance capture and has no consent banner or consent-state gate. This is legacy production source behavior; current project-level performance-off does not replace a client-side explicit capture option.
- The open draft PR #186 branch now gates the PostHog script element itself on an explicit or previously saved `granted` choice. Pending, denied, or unreadable consent does not request the PostHog SDK asset, send events, or make feature-flag requests. Its reviewed configuration disables DOM autocapture, performance capture, console capture, and session recording; manual pageview and page-exit activity are sent only after consent. The notice discloses page visits, page-exit activity, the reviewed feature-use metadata, and the possibility of approximate location enrichment.
- The PR's local browser suite uses a mocked PostHog SDK and blocks actual PostHog traffic. It verifies the consent state machine and request gating; it does not prove live vendor delivery, vendor-side retention, or legal sufficiency.
- PR #186 is still open and draft. Its current branch head passed Frontend validation, staging artifact build, and browser smoke on 2026-12-22. None of this changes production behavior until a separately authorized merge/deployment and post-deployment check.

### Remaining PostHog Gate 1 decisions

1. The responsible operator must confirm ownership of the production app hostname and decide whether to add the exact canonical origin to `app_urls`. The current list is empty; do not add a host based only on an observed event.
2. Populate the Internal / Test users cohort only from verified internal/test identities and verify exclusion in standard insights, Revenue Analytics, and Marketing Analytics.
3. Confirm GeoIP transformation state and whether approximate location enrichment is needed.
4. Review project-member access in the UI and confirm production build secret/variable presence without exposing their values.
5. Have the responsible adult/operator and qualified privacy reviewer approve the audience/age approach, consent/disclosure basis, vendor/subprocessor terms, and complete retention/deletion wording.

**Gate status:** the latest project settings have materially improved data minimization, and the beta consent-first code/CI is prepared. The production app is still the legacy no-consent-gate client, the app URL allowlist is empty, the internal/test cohort has zero members, and the GeoIP transformation state is unknown. Gate 1 is therefore **not closed for production release**. No PostHog setting, cohort, production code, or deployment was changed by this readback.

## Exact-head PostHog Gate 1 verification — 2026-12-22

The current PR #186 head is `e4588809e5242e104a2092840ee7d4f02dee76ac`. After the latest internal inventory and launch-readiness updates, the exact PR head passed:
- Frontend validation: [run 50986159344](https://github.com/aniable77/ai-squad/actions/runs/50986159344) — success.
- Staging Pages artifact build: [run 50986159321](https://github.com/aniable77/ai-squad/actions/runs/50986159321) — success.
- Browser smoke: [run 50986159327](https://github.com/aniable77/ai-squad/actions/runs/50986159327) — success.

The staging artifact is build validation only and was not deployed. The browser suite uses mocked PostHog behavior and blocks live vendor traffic. These runs validate the draft source and publication guards; they do not demonstrate production deployment, real event delivery, vendor retention/deletion, or legal sufficiency.

No PostHog project setting, authorized app URL, cohort membership, GitHub secret/variable, production Pages/Worker deployment, or user data was changed during this checkpoint.

### GeoIP transformation exact readback — 2026-12-22

A read-only pipeline inventory and detail readback now resolves the earlier GeoIP uncertainty. The project's **GeoIP transformation is enabled** (type `transformation`, name `GeoIP`, enabled `true`). Its current function code reads `event.properties.$ip` unless `$geoip_disable` is set, performs a GeoIP lookup, and may add `$geoip_*` and `$initial_geoip_*` properties for city, subdivision/administrative region, country, continent, postal code, latitude, longitude, accuracy radius, and timezone. This is approximate IP-derived location enrichment; it is not merely an unknown possibility.

The successful lookup path also executes a `print` statement containing the derived `location` object. This is a separate pipeline-function log surface. The current readback did not establish log retention, visibility, access control, or whether those messages are retained beyond the runtime. The responsible operator must verify those details and decide whether the transformation and location fields are needed. Raw-IP anonymization remains enabled; it should not be presented as stopping GeoIP enrichment or the transformation's location-object log output.

No transformation, project setting, or logging setting was changed. Do not disable or retain GeoIP by assumption; record the operator's explicit decision and the qualified privacy review.

### GeoIP transformation log content — source-level confirmation — 2026-12-22

A second read-only inspection of the enabled GeoIP function's source shows two distinct log paths:
- After a successful GeoIP lookup, the function prints the derived `location` object. It can contain city, country, continent, postal code, latitude/longitude, accuracy radius, timezone, and administrative subdivision fields.
- If the GeoIP lookup fails, the function prints the input `ip` value. That means the pipeline-function log path can contain the incoming IP on lookup failures even though the project-level raw-IP discard setting is enabled for stored events. The transform also prints a development-only spoofing message for localhost/private-network inputs after replacing the value with a fixed test IP.

Aggregate function metrics for the PostHog tool's seven-day query window (labels 2026-12-15 through 2026-12-22) showed 100 successful executions and zero failures: 26 on Dec 16, 40 on Dec 17, 18 on Dec 18, and 16 on Dec 21. No individual function log entries were opened, because they may contain the IP/location data being reviewed. The metrics establish execution, not log retention or who can access the logs.

**Privacy implication:** treat pipeline-function logs as an additional data store. The source-level logging statements create a plausible path for derived location data and, on lookup failures, raw IP values to enter those logs. The current API readback does not establish their retention, visibility, access controls, export, or deletion schedule. Have the responsible adult/operator verify those controls and decide whether GeoIP is necessary. A data-minimizing code change would avoid logging the location object and avoid printing the input IP on failure; alternatively, the operator can decide to disable GeoIP enrichment. No function, project setting, or log setting was changed in this review.

## GeoIP function log minimization — live function update, 2026-12-22

After the previous source review found IP/location-bearing `print` statements, the active PostHog GeoIP transformation was updated through the connected PostHog project. This was a **live function configuration change**, not a staged draft or a repository-only proposal.

Read-only verification immediately afterward returned:
- Function ID `01a21e56-0b5a-0000-c459-688c2c463835`, enabled `true`, version **2**, updated at `2026-12-22T06:07:49.818151Z`.
- Source-level `print(...)` count: **0**. The four diagnostic prints for missing IP, local/private development address, lookup failure (which previously printed the incoming IP), and successful lookup (which previously printed the derived location object) were removed.
- The GeoIP lookup and enrichment assignments remain in place. Synthetic test-invokes succeeded, including a success-path mock using a non-user test IP; country/continent and approximate coordinate/accuracy/timezone fields still flowed through. The test-invoke logs contained only the platform execution summary, not the removed diagnostic IP/location values.

No real visitor event or individual production log entry was opened. These synthetic invocations are not a guarantee that every platform log or other dataset has no IP/location data. Pipeline execution logs/metrics still exist, and their retention/access/export/deletion controls remain unverified.

**Current privacy state:** the transformation remains enabled and still uses incoming event IP to add approximate location properties. The source-level IP/location debug logging has been removed. Raw-IP discard remains enabled for stored events. Consent wording should continue to describe the enabled GeoIP enrichment; do not describe the analytics as location-free or anonymous. No PostHog event-retention setting, app URL allowlist, cohort, or Session Replay setting was changed by this function edit.

## Workers AI model inventory — live router readback (2026-12-22)

A read-only Cloudflare API inspection of the deployed `combinze-agent-router` Worker confirmed the active deployment routes 100% of traffic to Worker version 27 (deployment created `2026-12-16T06:48:37.815226Z`). The deployed script settings expose an AI binding named `AI` (type `ai`). Inspection of the deployed script content confirmed these model IDs and paths:

| Request path | Model ID | Usage in the deployed router |
|---|---|---|
| Normal `/chat` requests | `@cf/google/gemma-4-26b-a4b-it` | Default chat model when the request does not enable the thinking mode. |
| `/chat` with `thinking: true` | `@cf/qwen/qwen3.8-27b` | Alternate reasoning model when thinking mode is requested. |
| `/image` requests | `@cf/black-forest-labs/flux-1-schnell` | Image-generation model; the router supplies the submitted prompt. |

All three calls are made through the Worker binding (`env.AI.run`), rather than a direct model-provider SDK call in this router. The `@cf/` model identifiers are Cloudflare Workers AI model IDs. This readback identifies the model routes in this Worker only; it does not prove that no other product component or Worker makes additional provider calls.

The same live Worker settings readback reports Workers Observability enabled, logs enabled with 100% head sampling, persistent invocation logs enabled, query-string redaction enabled, traces disabled, and Logpush disabled. These settings do not establish the retention, access, export, or deletion behavior for every Cloudflare platform dataset.

**Privacy boundary:** the router request contains the submitted user message, conversation context, and attachment content when provided. Identifying the model IDs and the Workers AI binding does not establish the inference processing region, provider-side retention, training/service-improvement use, support access, subprocessors, or deletion behavior. The responsible operator must verify those points against the current Cloudflare/Workers AI terms and account configuration before the public notice is approved. Recheck the active deployment and model IDs immediately before publication because Worker code and provider models can change.

No Worker code, binding, model configuration, log setting, or production data was changed during this read-only inspection.

## Worker exception-log minimization proposal — cross-reference (2026-12-22)

The live deployed `combinze-agent-router` content still matches the repository base `worker.js` blob `e3d3e214091546bab082dcf06dc5b54a394677ba`; the deployed version therefore still contains raw exception-object logging such as `console.error(e)` in inference error paths. Persisted invocation logs remain enabled with 100% head sampling.

A separate candidate remediation already exists in [PR #188](https://github.com/aniable77/ai-squad/pull/188), branch `privacy/redact-worker-exception-logs`, exact head `d4ebb65f35720800af2a2186366b454ef77f10ad`. That draft replaces raw exception-object arguments in the production-router source with static, operation-specific log messages and retains only the allowlisted numeric `ph.status` metadata argument. Its validator parses every `console.error` call and rejects non-static message arguments or non-allowlisted additional values. Exact-head Frontend validation run [50942297029](https://github.com/aniable77/ai-squad/actions/runs/50942297029) passed.

**Status boundary:** PR #188 remains open, draft, unmerged, and undeployed. The live Worker has not received the proposed redaction. This is a tested remediation candidate, not a production control currently in force. After any separately authorized release, re-read the deployed Worker source and verify the exact deployed blob/check that no raw exception objects remain. Do not open, copy, or commit raw visitor log entries as part of this review.

The same PR explicitly excludes the separate `combinze-account-deletion-staging` Worker; its logging and query-string settings require their own independent review and must not be assumed fixed by PR #188.


## Cloudflare Workers AI data-usage commitments and model terms — 2026-12-22

The current Cloudflare Workers AI [Data usage documentation](https://developers.cloudflare.com/workers-ai/platform/data-usage/) (last updated 2026-10-16) states that Inputs and Outputs are Customer Content; for standard inference requests that do not invoke a stateful feature, Cloudflare does not retain them after they are no longer needed to process the request and deliver the response, subject to stated exceptions; and Cloudflare does not use Workers AI Customer Content to train AI models. The current [Gemma 4](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/), [Qwen 3.8 27B](https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/), and [FLUX.1 schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/) model pages each list the model as Cloudflare-hosted and mark zero data retention as supported.

These are **Workers AI service commitments**, not a blanket statement that Combinze retains no prompts or attachments. Cloudflare's documentation identifies exceptions and content-storage cases, including application logs, AI Gateway logging/caching, and stateful storage features. It also permits retention of operational metadata (for example, model identifiers, timestamps, request/response sizes, token counts, latency, request source, and normalized status/error codes). Cloudflare's [Service-Specific Terms](https://www.cloudflare.com/service-specific-terms-developer-platform/) (last updated 2026-12-14) additionally describe operational usage data, aggregated/de-identified statistics, automated scanning for fraud/abuse/security/terms compliance, and the need to comply with applicable model licenses and provider terms. The [Cloudflare DPA](https://www.cloudflare.com/cloudflare-customer-dpa/) is version 6.4, effective 2026-04-03; the operator must verify which agreement and DPA are actually applicable to the account.

### Application-log qualification

The deployed router makes synchronous `env.AI.run` calls and the inspected call sites do not intentionally pass prompts, attachments, or model outputs to `console.*`. However, the live code calls `console.error(e)` in the image- and chat-inference failure handlers (and in other error paths). The current Worker configuration has persistent invocation logs enabled with 100% head sampling. The actual exception payloads were not opened or inspected, so it is not verified whether any exception can contain input-bearing details. Treat this as an unresolved possible application-log path until a safe, redacted review confirms the emitted fields. Do not inspect or copy raw visitor logs into this public repository.

### Model-maker and license follow-up

The Cloudflare model catalog identifies the chat models as Google Gemma 4 and Alibaba's Qwen 3.8 family, and the image model as Black Forest Labs FLUX.1 schnell. The Gemma model page links to Google's Gemma 4 license; the FLUX page links to Black Forest Labs' terms. The Qwen page identifies the model family but did not expose a direct terms/license link in the reviewed catalog page. Under Cloudflare's Service-Specific Terms, the applicable license/provider terms for each model remain relevant. The operator/reviewer should record the model-specific license and acceptable-use review, including the correct current Qwen license source, before approving public terms.

**Do not convert these provider statements into an unqualified Combinze promise.** App-side persistence in Supabase, Cloudflare D1, Worker logs, and PostHog is separate from model-inference retention. The inference-processing region, account-specific agreement, effective DPA, log payload contents, and platform log retention/access/export/deletion remain to be verified. Recheck provider documentation at publication time.

## Staging account-deletion Worker logging readback — 2026-12-22

A separate read-only Cloudflare API inspection of the deployed `combinze-account-deletion-staging` Worker found. The latest deployment is `c26eefd7-f123-4b0f-8573-1ec0bfb775aa`, created 2026-12-21 08:22:36.694 UTC, routing 100% of traffic to Worker version **12** (`c9731435-19d2-4aa4-a692-d3681ba788dc`):

- Observability enabled with 100% head sampling; persisted invocation logs enabled; query-string redaction **disabled**; tracing disabled.
- The deployed script contains 15 `console.error` calls; 12 pass a caught error/reconciliation exception object as an additional argument (including `e`, `reconcileError`, and `releaseError`). The other three calls use static messages only.
- The Worker has staging-specific Supabase URL/publishable-key bindings, a protected `SUPABASE_SERVICE_ROLE_KEY` secret binding, and a staging D1 database binding. This inspection did not retrieve or expose any secret value.
- The Worker is a staging-only acceptance component. Its configuration and credentials must never be repointed to production or reused there.

This confirms a separate staging log-redaction issue beyond production-router PR #188. The production-router fix does not cover this Worker. PR #187 documents the account-deletion staging parity and review design; PR #189 contains review-only snapshots for other Worker sources. Neither is a deployed remediation for this staging Worker. Before any further hosted deletion acceptance with real personal data, remove raw exception-object logging and enable query-string redaction through a separately reviewed exact-version change, then verify the deployed source and settings. Do not inspect or copy raw visitor logs.

No Worker code, setting, binding, secret value, D1 row, or Supabase data was changed during this read-only inspection.

## Complete deployed Worker log/observability inventory — 2026-12-22

A read-only Cloudflare account-list and deployed-source inspection covered all 11 deployed Workers. The scan parsed each `console.error(...)` call's arguments. No individual runtime log entries, prompts, attachments, tokens or user payloads were opened.

| Deployed Worker | `console.error` calls | Non-static caught-error/reconciliation arguments | Observability readback |
|---|---:|---:|---|
| `combinze-agent-router` (production) | 32 | 31 | Master Observability enabled; 100% sampling; persistent invocation logs; query-string redaction on. |
| `combinze-account-deletion-staging` | 15 | 12 | Master Observability enabled; 100% sampling; persistent invocation logs; query-string redaction off. Active version 12. |
| `combinze-agent-router-staging` | 32 | 31 | API `observability` is `null`; no explicit Workers Observability configuration returned. Actual ingestion is not established by settings alone. |
| `combinze-chat-staging` | 32 | 31 | API `observability` is `null`; no explicit Workers Observability configuration returned. Actual ingestion is not established by settings alone. |
| `combinze-maker` | 2 | 2 | Master `observability.enabled=false`; nested log flags are present, but do not establish active log ingestion. |
| `combinze-builder` | 1 | 1 | Master `observability.enabled=false`; nested log flags are present, but do not establish active log ingestion. |
| `combinze-creator` | 1 | 1 | Master `observability.enabled=false`; nested log flags are present, but do not establish active log ingestion. |
| `combinze-researcher` | 1 | 1 | Master `observability.enabled=false`; nested log flags are present, but do not establish active log ingestion. |
| `combinze-thinker` | 1 | 1 | Master `observability.enabled=false`; nested log flags are present, but do not establish active log ingestion. |
| `ai-squad-backend` | 0 | 0 | Master Observability enabled; persistent invocation logs; query-string redaction off; no console logging calls in source. |
| `stick-clash-arena` | 0 | 0 | API `observability` is `null`; no explicit Observability object returned. Actual ingestion is not established by settings alone. |

Totals: **117** `console.error` calls; **111** caught-error/reconciliation-object arguments; three separate allowlisted numeric `ph.status` arguments; and three static-message-only calls. This matches the 31 source-level exception arguments in the live production router plus 80 in the eight review-only Worker snapshots. Source-level error arguments are not proof that a particular event was ingested; the master Observability setting determines whether Workers Logs is enabled. See Cloudflare's [Workers Logs enablement documentation](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#enable-workers-logs).

All 11 Workers returned an empty Cron Schedules list. The account Workflows list returned zero. These facts do not substitute for log retention/access review or a backup schedule.

### Remediation boundary

- [PR #188](https://github.com/aniable77/ai-squad/pull/188) is a tested draft that replaces the live production router's 31 caught-error arguments with static operation-specific messages; it is not deployed.
- [PR #189](https://github.com/aniable77/ai-squad/pull/189) contains eight redacted source snapshots and a validator; snapshots do not change the deployed Workers or their observability settings.
- [PR #192](https://github.com/aniable77/ai-squad/pull/192) has static-only logging in its beta/account-deletion integration source, but that staging Worker source is not deployed and the live query-string redaction setting is still off.
- The live `combinze-account-deletion-staging` Worker remains version 12, with 12 non-static error arguments and query-string redaction disabled. The current production router remains on the unredacted source despite query-string redaction being enabled.
- The five legacy Maker/specialist Workers have the master Observability switch disabled according to the current API response. Treat their 6 remaining source-level error arguments as a latent code/logging hygiene issue unless/until Observability is enabled; do not infer current ingestion from nested `logs.enabled`/persist values alone.
- The observability fields for `combinze-agent-router-staging`, `combinze-chat-staging`, and `stick-clash-arena` were not returned. Their effective status remains unknown.

No Worker source, setting, route, binding, secret, schedule or deployment was modified during this audit.


## Cloudflare Worker settings and aggregate log-ingestion recheck — 2026-12-22

A further read-only settings pass used both the Worker Script Settings and Script-and-Version Settings endpoints for the two staging Workers whose earlier account-list readback omitted their Observability fields. The same pass rechecked the production router and account-deletion staging Worker.

| Worker | Observability settings returned | Query-string redaction | Logpush |
|---|---|---|---|
| `combinze-agent-router` (production) | Explicitly enabled; logs enabled, 100% sampling, persistent invocation logs; traces disabled. | Enabled | Disabled |
| `combinze-agent-router-staging` | `observability: null`; no explicit Observability object returned. | Not configured in returned object | Disabled |
| `combinze-chat-staging` | `observability: null`; no explicit Observability object returned. | Not configured in returned object | Disabled |
| `combinze-account-deletion-staging` | Explicitly enabled; logs enabled, 100% sampling, persistent invocation logs; traces disabled. | **Disabled** | Disabled |

Cloudflare documents Workers Logs as enabled by the Worker Observability setting (or `observability.logs.enabled`), and documents query-string redaction as a separate property that defaults to false when not configured. `logpush: false` is a separate setting and does not itself prove that Workers Logs are disabled. See [Workers Logs configuration](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) and [Wrangler Observability settings](https://developers.cloudflare.com/workers/wrangler/configuration/#observability).

A read-only Workers Observability **aggregate usage** query covered 2026-12-15 00:00:00 UTC through 2026-12-22 23:59:59 UTC. It returned 200 aggregate events in the `cloudflare-workers` dataset, all attributed to `combinze-account-deletion-staging`: 100 events in the Dec 21 UTC bucket and 100 in the Dec 22 UTC bucket. No other Worker service appeared in that query's breakdown. This query returned counts and byte totals only; no individual log entries or user content were retrieved.

**Interpretation limits:** the settings API confirms the two staging Workers have no explicit Observability object, but that alone is not enough to state whether Cloudflare's current default behavior is active for these older Workers. The seven-day aggregate query found no Workers log events attributed to them in the queried interval; this is a bounded observation, not proof that logging is permanently disabled. The production router's explicit enabled setting likewise does not establish that it emitted an event during this exact interval. Keep actual ingestion/retention status as an operational verification item until confirmed using safe, non-content evidence.

No Worker setting, source, route, binding, secret, schedule, deployment, or log record was changed or opened during this check.


## Fleet-wide Worker Script Settings verification — 2026-12-22

A second read-only settings pass queried the dedicated Worker Script Settings endpoint for all 11 deployed Workers. This is a field-by-field configuration readback, separate from the earlier worker-list summary.

| Worker | Top-level `observability.enabled` | Nested `logs.enabled` | Query-string redaction | `logpush` | Interpretation |
|---|---:|---:|---:|---:|---|
| `combinze-agent-router` (production) | true | true | true | false | Explicit Workers Logs configuration; persistent invocation logs and 100% sampling. |
| `combinze-agent-router-staging` | null / absent object | — | — | false | No explicit Observability object returned. |
| `combinze-chat-staging` | null / absent object | — | — | false | No explicit Observability object returned. |
| `combinze-account-deletion-staging` | true | true | false | false | Explicit Workers Logs configuration; persistent invocation logs and 100% sampling. |
| `combinze-builder` | false | true | false | false | Conflicting top-level and nested flags; do not infer effective ingestion from the nested flag alone. |
| `combinze-creator` | false | true | false | false | Conflicting top-level and nested flags; do not infer effective ingestion from the nested flag alone. |
| `combinze-maker` | false | true | false | false | Conflicting top-level and nested flags; do not infer effective ingestion from the nested flag alone. |
| `combinze-researcher` | false | true | false | false | Conflicting top-level and nested flags; do not infer effective ingestion from the nested flag alone. |
| `combinze-thinker` | false | true | false | false | Conflicting top-level and nested flags; do not infer effective ingestion from the nested flag alone. |
| `ai-squad-backend` | true | true | false | false | Explicit Workers Logs configuration; persistent invocation logs and 100% sampling. No `console.error` call was found in the reviewed source. |
| `stick-clash-arena` | null / absent object | — | — | false | No explicit Observability object returned. |

Across all 11 Workers, `logpush=false`. This setting controls Workers Logpush export and is **not** equivalent to turning Workers Logs on or off. Cloudflare's current documentation describes top-level `observability.enabled` as a shorthand for `logs.enabled`; the five specialist Workers return contradictory top-level and nested values. Treat those five as an unresolved configuration ambiguity rather than assuming the nested value proves collection is active. Likewise, a null/absent Observability object is not by itself a reliable proof that a pre-existing Worker has no logs.

The bounded aggregate usage result recorded above is unchanged: for the Dec 15–22 UTC query window, 200 aggregate `cloudflare-workers` events were returned, all for `combinze-account-deletion-staging`; no other service appeared in the breakdown. This is the only content-free ingestion evidence collected for that interval. No raw runtime log entries were read.

**Operator follow-up:** resolve the five conflicting flag pairs and the three absent-object configurations in a separately reviewed Cloudflare settings change only after deciding the intended logging, sampling, query-string redaction, and retention posture for each Worker. Do not enable or disable logging broadly by assumption. Keep the production router's raw exception-argument remediation as a separate code change; query-string redaction does not redact exception objects.

No Worker settings, sources, routes, bindings, secrets, schedules, deployments, log records, database data, or user data were changed during this fleet-wide readback.
