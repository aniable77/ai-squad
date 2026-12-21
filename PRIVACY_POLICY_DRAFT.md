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
- **Prompts and attachments:** messages, conversation context, selected specialist, attachment names/types/content when attached, and image-generation prompts may be sent to the Combinze Cloudflare Worker for AI processing. Do not assume attachments are excluded from provider processing.
- **Feedback:** signed-in feedback may include a category, rating, and free-text message.
- **Technical and security information:** request metadata needed to operate the service, authenticate users, prevent abuse, rate-limit requests, and diagnose errors. Exact log fields and retention require production-configuration verification.
- **Preferences:** onboarding, guest-mode, and last-sign-in-method preferences may be stored in browser storage.

The checked-in source does not establish the exact retention or deletion behavior of every hosting, database, AI, backup, and logging provider.

## 3. Service providers

The current architecture uses:

- **Cloudflare Workers and Workers AI** for application routing and AI features, including text and image generation.
- **Supabase** for authentication and signed-in account data.
- **PostHog** is the connected analytics project. A read-only project check on 2026-12-21 confirmed that the project has ingested pageview, Web Vitals, chat-submission-metadata, and user-identification events on the US ingestion host. The main-branch Pages workflow is configured to inject a project token from a GitHub Actions secret, but the repository read interface does not expose whether that secret is currently populated or its value. Therefore, this review does not independently establish that the current live Pages build is actively delivering events. Reconfirm deployment and provider settings before approval.

Before publication, verify current provider terms, subprocessors, data regions, logging, retention, training use, and account settings. Do not promise that providers never retain or train on submitted content unless this is independently confirmed.

## 4. Local storage and cloud synchronization

Guest chats are stored locally in the browser and are not attached to an account. Signed-in chat and project records may synchronize through Supabase. Before cloud synchronization, the frontend removes certain inline image/attachment data fields from message objects; attached content may still be sent separately to the AI router when the user submits it.

Clearing browser data or signing out is not the same as deleting all server-side records, backups, logs, or provider-held data.

## 5. AI processing

When a user submits a chat or image request, the service may send the prompt, relevant conversation context, selected specialist, and attachment content to Cloudflare Workers AI. AI outputs can be inaccurate, incomplete, or inappropriate for a user's situation. Users should avoid submitting passwords, payment credentials, government identifiers, or other information they do not need to share.

Exact model/provider data handling and retention must be verified before this section is approved.

## 6. Analytics and advertising

A read-only PostHog project check on 2026-12-21 confirmed that the connected project has ingested pageview, page-leave/Web Vitals, chat-submission-metadata, and user-identification events. The main-branch frontend is configured to initialize PostHog when a real project token is supplied at build time; the Pages workflow references a GitHub Actions secret for that token, but its current presence/value and current live delivery were not independently verified in this review. The reviewed frontend configuration captures pageviews, page leaves, and Web Vitals, identifies signed-in visitors with a Supabase user ID, resets identity on sign-out, and disables automatic DOM autocapture. Reviewed custom chat-submission properties are specialist count, attachment-present boolean, and Maker-mode boolean; those custom properties do not contain chat text or attachment bytes. This does not establish that no other telemetry or provider-side data is collected. The PostHog project currently reports IP anonymization disabled, project setting `capture_console_log_opt_in=true`, session recording disabled, an empty authorized-app-URL list, and no reverse proxy. The configured Internal / Test users cohort currently has zero members; Revenue Analytics and Marketing Analytics each report test-account filtering disabled. The production `main` frontend has not yet been updated with this consent gate. A proposed consent-first implementation is now present only on open draft PR #186 and is not deployed. See the current implementation note at the end of this draft; do not describe the proposed UI as live until its release is approved and deployed. PostHog event schemas include GeoIP-derived location properties. These are observed engineering settings, not a legal conclusion or confirmation of a lawful consent basis. Reconfirm current deployment, provider settings, retention, data access, consent/disclosure, and age-appropriate requirements with the responsible operator and qualified reviewer before approval. Advertising configuration is disabled in the checked-in source; confirm the live state before publication.

## 7. Payments

The support page currently states checkout is not connected and that it does not collect payment details or charge users. Confirm this remains true in production before publication. If payment processing is introduced, update this notice before enabling checkout.

## 8. User choices and deletion

The app currently provides some local chat controls and export features. A complete account-deletion and retention workflow has not been verified. Do not promise immediate or complete erasure from backups, logs, analytics, or third-party providers.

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


### Latest analytics settings note for the qualified reviewer (internal, not a public promise)

A read-only PostHog settings check on 2026-12-21 found:
- the project has no authorized app URLs configured yet;
- the project has an Internal / Test users cohort filter, but the cohort currently contains zero matching people;
- IP anonymization is disabled in the project settings, and GeoIP-derived fields (such as city, region, and country) appear in the event schema;
- Web Vitals/performance capture is enabled;
- session recording is disabled by the project setting;
- no reverse proxy is detected.

Confirm the lawful basis, notice/consent requirements, retention, IP/GeoIP treatment, test-user exclusion, and authorized-domain configuration with the responsible operator and qualified reviewer. These are observations of the current settings, not a legal assessment.


### PostHog configuration and consent review — additional internal findings (2026-12-21)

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


### Console-log capture interpretation — qualified reviewer note (2026-12-21)

The PostHog project response reports `capture_console_log_opt_in=true`. Treat this as an enabled project setting, not proof by itself that console messages are currently being sent. PostHog documents console-log capture as controlled by SDK configuration and project-level settings/remote configuration. The reviewed Combinze browser `posthog.init` call does not explicitly set `enable_recording_console_log` or `logs.captureConsoleLogs`; session recording is disabled. However, the current SDK is loaded dynamically and may receive remote configuration, so the exact runtime behavior still needs to be verified in a controlled test and against the project's actual Logs/Session Replay settings.

Until that check is complete, describe console-log capture as a **potential data flow requiring verification**, not as confirmed active collection or as definitely absent. Because console output can contain sensitive strings, the privacy-minimizing default is to keep the feature disabled unless an approved operational need exists.

Reviewer references:
- https://posthog.com/docs/session-replay/console-log-recording
- https://posthog.com/docs/logs/installation/javascript


### Proposed consent-first analytics implementation — engineering snapshot (2026-12-21)

The following describes the code proposed on open draft PR #186, not the currently deployed production service:

- Before a visitor opts in, the proposed app does not call `posthog.init()` or request PostHog's external SDK asset at all. If the visitor chooses **Allow optional analytics** (or has a previously saved `granted` choice), the app then loads the SDK and initializes it with `opt_out_capturing_by_default: true` and `opt_out_persistence_by_default: true`. Automatic pageview capture is off. The app explicitly opts the visitor in only after their choice, and sends a pageview manually afterward. A first-visit visitor who declines or makes no choice does not load the PostHog SDK.
- After a visitor enters the workspace and dismisses the first-run intro/onboarding, the app presents an **Optional analytics** choice with **Allow optional analytics** and **No thanks**, so the banner does not block the landing or onboarding controls. No analytics event is queued before a choice. Declining stores a local `denied` choice; accepting stores `granted`. The origin-local choice can be changed later under Settings.
- When a visitor opts out or withdraws consent, the app resets the PostHog identity first and then explicitly persists the opt-out state. On sign-out, it resets the old identity and reapplies the saved consent choice; a visitor's consent does not attach the previous account identity to the next account.
- The proposed SDK configuration disables feature-flag fetching because Combinze does not use PostHog feature flags in this beta. This avoids the separate flag requests that can continue even while ordinary event capture is opted out.
- If analytics is enabled, the proposed implementation sends pageviews, page leaves, and a small allowlisted set of product metadata events. The current beta branch now explicitly sets `capture_performance: false`, disabling Web Vitals and network-timing capture even though the live PostHog project setting `capture_performance_opt_in=true` remains enabled. Custom event properties are limited to login method, specialist count, attachment-present boolean, and Maker-mode boolean. They are designed not to contain chat text, prompts, attachment bytes, passwords, or email addresses. A signed-in user ID is attached only after consent.
- PostHog's project setting currently reports IP anonymization disabled; PostHog may derive approximate city/region/country information from IP data. The consent wording therefore discloses that PostHog may process IP data to infer approximate location. Do not describe analytics as anonymous or location-free.
- Session recording and DOM autocapture remain disabled in the reviewed source. The proposed SDK explicitly sets `enable_recording_console_log: false` and `logs: { captureConsoleLogs: false }`, disabling the Session Replay console-log and Logs console-autocapture paths in the client configuration. The project dashboard still reports `capture_console_log_opt_in=true`; that live project setting has not been changed. The SDK also sets `advanced_disable_flags: true`, which disables PostHog flag/remote-config requests in this beta. The responsible operator should still turn off the project-level console setting as defense in depth before production approval.
- A `before_send` sanitizer removes query strings and fragments from `$current_url`, `$initial_current_url`, `$session_entry_url`, `$referrer`, and `$initial_referrer`, and `disable_capture_url_hashes: true` disables automatic URL hash capture. This is intended to prevent OAuth codes, state values, access tokens, and refresh tokens embedded in callback URLs from entering analytics URL properties, while retaining the useful page path.
- The choice is stored in browser localStorage and is origin-specific. It is not automatically shared across unrelated hostnames or devices. The production app and isolated staging origin therefore have separate browser choices; staging does not inject PostHog credentials.

The PostHog SDK documentation recommends loading the SDK opted out by default, then calling the opt-in or opt-out controls according to the visitor's choice. It also notes that `reset()` clears consent state, so the implementation resets identity before reapplying the saved opt-in/opt-out choice. References:
- https://posthog.com/docs/privacy/data-collection
- https://posthog.com/docs/libraries/js/1.x.x

**Review/release status:** the deferred-load consent implementation is proposed on open draft PR #186, not deployed. On beta code head `d3ca60dd7e2f753f0354c028b7b95c52b2ca6bc1`, frontend validation passed ([run 50917820623](https://github.com/aniable77/ai-squad/actions/runs/50917820623)), isolated staging Pages artifact validation passed ([run 50917820568](https://github.com/aniable77/ai-squad/actions/runs/50917820568)), and Chromium browser smoke passed ([run 50917820610](https://github.com/aniable77/ai-squad/actions/runs/50917820610)). The browser test verifies that before Allow the app does not initialize PostHog or request its external asset; declining leaves it unloaded; enabling later in Settings loads it once and sends one pageview. It also tests URL redaction and the explicit console-capture-off SDK settings with synthetic values and a mocked PostHog client; no real analytics event is sent. The staging artifact is validation-only and is not deployed. A later documentation-only beta commit updates the inventory but does not change app code. This is not a live PostHog delivery test or a legal conclusion that the chosen consent model satisfies applicable requirements. Confirm the age-appropriate approach, exact live data flows, retention, provider terms, lawful basis, and user rights before approving publication or deployment.


### Performance telemetry minimization — beta code update (internal reviewer note, 2026-12-21)

The current consent-first proposal on PR #186 now sets `capture_performance: false`. PostHog's JavaScript SDK documentation says this disables both Web Vitals and network-timing capture. After opt-in, the proposed code retains manually triggered pageviews, pageleave, and the reviewed allowlisted product metadata events; it no longer intends to send Web Vitals/performance telemetry through this browser SDK path.

The live PostHog project setting still reports `capture_performance_opt_in=true`. The SDK override is present only in the proposed beta branch and has not been deployed to production. The responsible project operator should also consider setting the project-level option to false after review, so other SDK clients do not inherit performance capture. Do not claim this change is live in production until the branch is approved and deployed.

Reference: https://posthog.com/docs/libraries/js/1.x.x
