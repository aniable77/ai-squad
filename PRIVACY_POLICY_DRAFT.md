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
- **PostHog** is present in source for analytics, but the checked-in project token is a placeholder and the frontend guard disables initialization when the token is missing or a placeholder. Verify live settings before describing analytics as active.

Before publication, verify current provider terms, subprocessors, data regions, logging, retention, training use, and account settings. Do not promise that providers never retain or train on submitted content unless this is independently confirmed.

## 4. Local storage and cloud synchronization

Guest chats are stored locally in the browser and are not attached to an account. Signed-in chat and project records may synchronize through Supabase. Before cloud synchronization, the frontend removes certain inline image/attachment data fields from message objects; attached content may still be sent separately to the AI router when the user submits it.

Clearing browser data or signing out is not the same as deleting all server-side records, backups, logs, or provider-held data.

## 5. AI processing

When a user submits a chat or image request, the service may send the prompt, relevant conversation context, selected specialist, and attachment content to Cloudflare Workers AI. AI outputs can be inaccurate, incomplete, or inappropriate for a user's situation. Users should avoid submitting passwords, payment credentials, government identifiers, or other information they do not need to share.

Exact model/provider data handling and retention must be verified before this section is approved.

## 6. Analytics and advertising

The checked-in frontend has analytics code, but the PostHog token is currently a placeholder and initialization is guarded off when it is missing or a placeholder. Recheck the production deployment before publication. Advertising configuration is disabled in the checked-in source. Do not claim that analytics or ads are active unless live configuration confirms it.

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

Combinze uses authentication, access controls, and abuse-prevention measures. No online service can promise perfect security. Report suspected security or privacy issues using **[REQUIRED — verified security/privacy contact]**. Do not send passwords or recovery codes in a report.

## 11. Changes

The final notice should state its effective date and explain how material changes will be communicated. **[REQUIRED — define notice/update process.]**

---

## Publication checklist — all must be completed

- [ ] Identify the legal operator and monitored privacy contact.
- [ ] Confirm jurisdiction and applicable privacy/consumer/child-privacy obligations with a qualified reviewer.
- [ ] Verify Cloudflare Worker logs, observability, AI model terms, subprocessors, retention, and training settings.
- [ ] Verify Supabase Auth, database, backups, logs, support access, region, and deletion behavior.
- [ ] Verify whether PostHog is disabled in the live deployment and confirm analytics configuration.
- [ ] Establish actual retention periods and a tested account deletion/export process.
- [ ] Confirm the service's minimum age and any guardian-consent requirements.
- [ ] Have the responsible adult/operator and qualified legal reviewer approve the final text.
- [ ] Only then publish and link the approved notice from the app.
