# Privacy Notice — internal working draft, not for publication

> **DRAFT / NOT FOR PUBLICATION.** This working draft is for the responsible adult/operator and qualified legal reviewer. It is not legal advice, a final privacy notice, or a representation that every provider setting has been verified. Do not link this file from the public site.

## Publication blockers

Complete and approve these items before publication:

- [ ] Replace **[LEGAL OPERATOR NAME]** and **[PRIVACY CONTACT]** with accurate details for the person or entity legally responsible for Combinze.
- [ ] Confirm the intended audience, minimum age, treatment of teen/child users, and any required parent or guardian process.
- [ ] Confirm every provider's current role, plan, applicable terms, retention and deletion behavior.
- [ ] Reconcile live analytics behavior with the deployed frontend and PostHog project settings.
- [ ] Confirm the current data-retention schedule for application data, backups, D1, logs, analytics and AI processing.
- [ ] Define operational handling for account-wide deletion requests. The current public production app has no complete account-deletion control.
- [ ] Complete jurisdiction-specific review of disclosures, legal bases/permissions, rights, contact details and cross-border processing.
- [ ] Approve the final text through the responsible operator and qualified legal reviewer.

**Proposed operator:** [LEGAL OPERATOR NAME — REQUIRED]  
**Privacy contact:** [MONITORED PRIVACY EMAIL OR CONTACT METHOD — REQUIRED]  
**Draft version:** 0.1  
**Effective date:** [SET ONLY AFTER APPROVAL]

---

## 1. Who is responsible for Combinze?

Combinze is operated by **[LEGAL OPERATOR NAME]** ("Combinze", "we", "us" or "our").

For privacy questions or requests, contact **[PRIVACY CONTACT]**.

The legal identity, operating entity, privacy contact and any representative details must be confirmed by the responsible operator before this notice is published.

## 2. Who may use Combinze?

**[OPERATOR AND QUALIFIED LEGAL REVIEWER: INSERT THE APPROVED AUDIENCE, MINIMUM AGE, AND ANY PARENT/GUARDIAN CONSENT RULES.]**

Do not publish this section until the product's intended audience and age-eligibility rules have been decided. Do not infer an age threshold from the current sign-in screen or from the fact that an account can be created.

## 3. Information Combinze handles

The current product source and provider review indicate that Combinze may handle the following categories. The final list must be reconciled against the production deployment before publication.

### Account and sign-in information

Combinze uses Supabase Auth for username/password sign-in and Google sign-in. Authentication sessions persist in browser local storage. Supabase and Google may process account and sign-in information as part of those services.

The final notice must specify the account identifiers and authentication information actually received by Combinze and the providers. Do not imply that Combinze stores raw passwords unless that is independently verified.

### Information stored in the browser

The web app uses browser local storage for session persistence and app state. This includes guest-mode and preference information, recent account identifiers, conversations, projects and saved squad memories.

Information kept in a browser is separate from information synchronized to Combinze's servers. Clearing local browser data does not, by itself, delete server-side records, provider logs or backups.

### Conversations, projects and saved memories

The app stores conversations locally. For signed-in accounts, conversation records, projects and saved squad memories are synchronized with Supabase.

Before conversation records are synchronized, the frontend removes raw image and attachment-data fields from the cloud copy. Attachment name, type and size metadata may remain in synchronized message records. This does **not** mean that attachment contents are never sent to an AI provider: an attachment supplied with a chat may be sent to the AI service for processing.

The exact saved-memory use in AI prompts must be verified before describing it in more detail.

### Chat messages, context and attachments sent to AI

When a user submits a chat request, the app sends the message, conversation context, selected specialist and any included attachment payloads to a Combinze Cloudflare Worker. The Worker forwards the request to Cloudflare Workers AI.

The app supports images, PDFs and supported text/code files, subject to application limits. Depending on the attachment type, its contents may be sent to the AI service as image, PDF or text input.

The final notice must identify the applicable provider terms and explain whether provider-side retention or model-training use applies to the account and configuration in use. Do not promise that prompts, attachments or outputs are never retained or used by a provider without written confirmation.

### Image-generation information

An image-generation request sends the user's prompt to a Combinze Worker, which calls Cloudflare Workers AI and returns the generated image to the browser. The final notice must confirm the deployed model/provider, and the handling and retention of prompts and outputs, before making more specific claims.

### Feedback

Signed-in users can submit feedback with a category, rating and written message. The Worker stores the feedback with the account's user identifier and a timestamp in the Combinze usage database. An administrator-only endpoint can retrieve recent feedback.

The final notice must state the approved purposes, access controls and retention for feedback.

### Usage, security and abuse-prevention information

The service uses request limits and stores usage/accounting records. Signed-in usage records use an account user identifier. Guest usage identity is derived from a SHA-256 digest of the request IP address. A derived hash is a pseudonymous identifier, not anonymous information.

The application also stores usage-day, request and accounting metadata. The final notice must confirm actual fields, purposes, access and retention.

### Diagnostics, error records and product analytics

The service stores some error records containing an endpoint path, HTTP status and timestamp. Cloudflare Worker invocation logs are also enabled for relevant Workers. A read-only source review found that deployed Workers currently pass caught exception objects to some error-log calls; redaction changes are in draft pull requests and review snapshots, not deployed. The exact information present in provider logs and its retention must be verified before publication.

The **current production** frontend source explicitly requests pageview/pageleave events and Web Vitals performance capture through PostHog. The latest read-only PostHog project readback (2026-12-22) reports IP anonymization enabled for newly ingested events, DOM autocapture opted out, project console-log capture disabled, project performance capture disabled, and session recording disabled. IP anonymization does not retroactively remove historical events and should not be described as proof that all separate provider/CDN request logs have no IP metadata.

A consent-first implementation is available only in draft PR #186 and is not deployed to production. That draft initializes the PostHog SDK opted out by default, sends reviewed pageview/custom events only after a grant, keeps performance/console/DOM/session-recording capture disabled, disables feature-flag requests, and strips query strings/fragments from selected URL/referrer properties. It also loads the SDK script at startup before the user chooses; no analytics events are intended before consent, but the script download itself is a network request to PostHog's asset host. The privacy reviewer must assess and describe any relevant provider-side asset/CDN request processing separately from event capture.

Do not describe a production consent gate or complete analytics opt-out as available until the draft implementation is authorized, released and verified on the deployed site. The Authorized URLs list remains empty; its domain approval is separate from consent.

## 4. Why information is used

The following are proposed purposes based on current product behavior. The responsible operator and qualified reviewer must confirm the final purposes and applicable legal bases or permissions:

- to create and authenticate accounts;
- to provide chat, image-generation and related product features;
- to store and synchronize conversations, projects and saved squad memories;
- to process user-submitted prompts and attachments through AI services;
- to respond to signed-in feedback;
- to operate usage limits, budgets, service reliability and abuse-prevention controls;
- to diagnose errors, maintain security and improve the service; and
- to comply with applicable legal obligations, if any.

Do not publish this list until it is reconciled with the actual deployed services and approved by the reviewer.

## 5. Service providers

The current technical review identifies these services in the product path:

- **Supabase:** authentication and signed-in application-data synchronization.
- **Cloudflare:** Workers, Workers AI, D1 usage/feedback/error records, rate limiting and relevant runtime logs.
- **PostHog:** product analytics; exact production events and configuration must be reconciled before publication.
- **Google:** Google sign-in through the Supabase authentication flow.

The final notice must identify each provider's role, applicable service terms, relevant data-processing terms, hosting regions, subprocessors and cross-border arrangements as verified for the actual Combinze accounts and plans. This list may not be exhaustive.

## 6. Sharing and disclosure

Combinze sends data to the providers described above when needed to provide the selected feature. The final notice must explain provider processing and any other sharing with recipients, service providers, legal authorities or successors only after the operator and reviewer confirm the actual practices.

Do not state that data is never shared with third parties: the AI and hosting services are third-party providers.

## 7. Retention

Retention differs by provider and data type. The following is the latest engineering evidence available for this draft; it is not a complete retention schedule or a promise that every copy is deleted on the same timetable.

### Product analytics

The latest read-only PostHog retention readback on 2026-12-22 reports:

- no project-specific or organization-specific retention override;
- a configured default event-retention period of **12 months**;
- a plan maximum of **12 months**; and
- the provider API reports that the default period deletes events.

However, the same readback returned `retention_months: null`, `retained_from: null`, and `next_deletion_on: null`. It reports a next monthly cleanup date of 2027-01-03 and `first_pass_on: 2027-04-03`. The API therefore does not establish a precise next deletion date for this project. The operator should confirm the effective schedule with PostHog before making an absolute timing promise. IP anonymization is enabled for newly ingested events; that setting does not rewrite historical events.

### Cloudflare logs and D1 recovery history

Cloudflare's [Workers Logs documentation](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) describes a maximum log retention period of seven days. Confirm the applicable plan, log product and actual configuration before turning this into a public guarantee. A log-redaction change does not erase previously stored log entries.

Cloudflare D1 Time Travel is a separate recovery mechanism, not ordinary application-record retention. The inspected production usage database had a historical bookmark more than 20 days old, but the Cloudflare account plan and a complete recovery window were not verified. D1 recovery points may retain historical database states after a live row is deleted; do not promise immediate erasure from those points.

### Supabase and application data

The connected Supabase organization was observed on the Free plan. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups) states that Free does not include automatic daily database backups and recommends regular CLI exports with off-site storage. No maintained off-platform backup/export arrangement has been verified. A separate internal check found no enabled R2 bucket or configured Cloudflare Workflow for D1 exports. D1 Time Travel is provider-managed point-in-time recovery, not an independent off-site copy; the effective Free-versus-Paid retention window for the Cloudflare account remains unverified. The new internal backup design is in `BACKUP_AND_RESTORE_REVIEW_DESIGN.md`; no exports, destination, retention schedule or restore test have been established yet.

The production app does not have an automated age-based cleanup schedule for its D1 usage records, feedback, analytics error records or global usage aggregates. The production app also does not currently provide a complete account-wide deletion workflow. Do not state a fixed expiry for these records until an approved retention schedule and functioning cleanup process exist.

### Other data and provider copies

The exact retention and deletion behavior for browser-local data, Supabase Auth/application records, AI prompts/attachments/outputs, provider request logs, rate-limit records and any third-party support/diagnostic copies must be confirmed against current account plans, provider terms and production configuration. Browser clearing, sign-out, conversation deletion or account deletion in one service does not establish immediate removal from every backup, log, recovery point or provider system.

The responsible operator and qualified reviewer must approve a data-type-by-data-type retention schedule and corresponding deletion process before publication. Do not insert guessed periods or promise immediate erasure.

## 8. Choices and user controls

Current production controls identified in the source review include:

- **Export:** users can export conversations and broader app data. The all-data export includes conversation text and project details but excludes image and file attachment payloads.
- **Conversation deletion:** users can request deletion of an individual conversation. For signed-in users, the app also attempts to delete the synchronized record; a failed cloud deletion is surfaced to the user.
- **Local clearing:** settings include controls for clearing local conversation data. Local clearing does not prove that server-side or provider-held copies are erased.
- **Saved memories:** users can manage and clear saved squad memories; the exact behavior across local and cloud copies must be verified against the production release.

The current public production UI does **not** provide a complete account-wide deletion flow. A separate account-deletion acceptance Worker exists only in staging and is not a production user control. Do not tell users that they can currently delete their entire Combinze account or all related data through the public app.

A complete export or deletion process must explain the handling and limits of backups, logs, provider-held copies and records retained for legitimate operational or legal reasons, as determined by qualified review.

## 9. Security

Combinze uses technical and organizational measures intended to protect the service and its data. The final notice must describe only measures that the operator can substantiate from the deployed service.

The current technical review found account-scoped row-level security policies on the signed-in conversations, projects and saved-memory tables. These policies do not describe every privileged, service-role, administrative, logging, backup or third-party access path. Do not describe the data as accessible only to the account owner without accounting for those paths.

No security measure guarantees absolute security.

## 10. International processing

**[OPERATOR/REVIEWER: CONFIRM HOSTING REGIONS, PROVIDER PROCESSING LOCATIONS, CROSS-BORDER TRANSFERS AND ANY REQUIRED SAFEGUARDS.]**

The production Supabase project was observed in the United States region. That fact alone does not establish the location of all processing by Cloudflare, PostHog, Google or AI services.

## 11. Privacy requests and contact

Send privacy requests to **[PRIVACY CONTACT]**. The operator must define how requests are received, verified, answered and documented, and which access, correction, export, deletion or objection rights apply in the relevant jurisdictions.

Do not promise a right, response deadline or deletion outcome until the qualified reviewer confirms it and the operator has an operational process.

## 12. Changes to this notice

The approved notice should include an effective date and version. The operator must decide how material changes will be communicated and how prior versions will be made available.

---

## Internal implementation notes — remove from public text

1. Reconcile this draft to the exact production frontend and Worker versions before legal review.
2. Resolve the production analytics consent/opt-out design. The consent-first implementation remains in draft PR #186 and is not a live production consent gate.
3. Review PR #188 for production-router exception-log redaction and PR #189 for other Worker snapshots. Neither changes deployed Worker logs yet.
4. Review `BACKUP_AND_RESTORE_REVIEW_DESIGN.md`; approve and implement an independent backup destination, export cadence, retention and restore test before making public backup/recovery claims.
5. Decide and implement a production account-deletion workflow and document its actual limits.
6. Confirm intended audience and age rules with qualified review.
7. Complete the operator decision register in Section 27 of `PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md`.

**Publication disposition: NOT READY.** This working draft must not be linked or presented as the public Privacy Notice.
