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
| Cloudflare Workers / Workers AI | Routes chat and image requests; prompts, relevant context, and submitted attachment content may be processed. | Current models, provider terms, regions, logs, retention, training/use terms, and subprocessors. |
| PostHog | Project 772685 currently reports raw client IP discard enabled, console capture disabled, performance capture disabled, autocapture opted out, and Session Replay disabled. PostHog receives the incoming IP; its docs say GeoIP may use it before raw-IP discard and may leave approximate location properties. The authorized app URL list remains empty. The project API reports `access_control=false`; effective member access still needs an operator UI review. PR #186 defers SDK asset loading until consent; production main still has the older client until release. | Confirm current settings, GeoIP transformation state and whether it is needed, authorized origin, effective project/organization members and roles, retention, historical data, data rights, vendor terms, and acceptable post-grant asset/event flows. |
| Feedback/support | Signed-in feedback may contain category, rating, and free text. | Who can access submissions, how they are handled, escalation, and retention. |
| Logs/backups | Source alone does not establish complete provider-side log and backup retention. | Exact retention periods, access, deletion limits, and operational owners. |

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

**Current export implementation — PR #186 draft only:** the combined “Export loaded chats & projects” action exports the browser's currently loaded conversation and project arrays. It does not wait for a new cloud sync and therefore is not proof that every server-side record is included. Raw image/attachment content fields are removed; attachment names, types, and sizes may remain as metadata. It excludes separate account/authentication records, saved Squad memories, feedback, provider logs, and backups. The separate Data Controls backup exports conversations only. Neither is a comprehensive account-level access/export workflow. The PR #186 draft UI now labels the combined action “Export loaded chats & projects”, adds a tooltip explaining that it is not a complete account export, and writes `exportScope: "loaded-browser-workspace"` plus a scope note into the JSON. Browser smoke assertions cover the label, tooltip, scope marker, and omitted attachment contents. This remains unmerged and undeployed.

Before publication, the responsible operator and qualified reviewer must decide how complete access/export requests are received, assembled across providers, verified, and delivered. Do not treat the current browser backup as fulfilling every account-data access or portability request.

- How can users request access, correction, export, or deletion? **[OPERATOR + QUALIFIED REVIEW]**
- Who receives and responds to those requests? **[OPERATOR TO SUPPLY]**
- What are the retention periods for account data, chats, feedback, security records, analytics, logs, and backups? **[OPERATOR + PROVIDERS TO CONFIRM]**
- What records cannot be immediately deleted, for what reason, and for how long? **[QUALIFIED REVIEW]**
- Is account deletion implemented, deployed, and tested end to end? **Current engineering status: no; PR #185 is a separate guarded prototype.**
- What user-visible wording is supportable today? **Do not promise complete or immediate erasure.**

## 6. User content and AI output

- What limited permission is required to process user-submitted prompts, context, and attachments to provide and secure the service? **[OPERATOR + QUALIFIED REVIEW]**
- Is content used for product improvement or model training? Confirm both Combinze and provider practices before making any claim. **[OPERATOR + PROVIDER REVIEW]**
- What rights do users retain in their submitted content and generated output? **[QUALIFIED REVIEW]**
- What warnings are appropriate for inaccurate AI output and sensitive information? **[OPERATOR + QUALIFIED REVIEW]**

Do not add a broad ownership transfer or training license by default.

## 7. Payments

Current engineering status: checkout is not connected; production billing is inactive. PR #1 is a recurring-subscription scaffold with a default-off switch, not a live payment feature.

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

Complete only after reviewing the final text and exact production behavior.

| Approval | Reviewer / role | Date | Outcome / conditions |
|---|---|---|---|
| Engineering fact check | [TO COMPLETE] | [TO COMPLETE] | [APPROVE / CHANGES REQUIRED] |
| Responsible adult/operator | [TO COMPLETE] | [TO COMPLETE] | [APPROVE / CHANGES REQUIRED] |
| Qualified privacy/legal review | [TO COMPLETE] | [TO COMPLETE] | [APPROVE / CHANGES REQUIRED] |
| Release authorization | [TO COMPLETE] | [TO COMPLETE] | [AUTHORIZED / NOT AUTHORIZED] |

**Publication rule:** keep the Privacy Notice, Terms, this handoff, and the review checklist internal and marked as drafts until the responsible adult/operator and qualified reviewer approve the completed content and actual product behavior. Publication and deployment require a separate explicit release authorization.


PostHog reference for raw-IP discard and GeoIP processing order: https://posthog.com/docs/privacy/data-storage#discarding-ip-addresses-at-project-level
