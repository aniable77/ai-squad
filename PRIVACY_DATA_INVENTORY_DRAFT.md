# Privacy data inventory — internal draft

Status: internal engineering inventory, not a public privacy policy, legal advice, or a complete retention schedule. Prepared from a source-code review of the current `main` branch. Verify every item against deployed Cloudflare, Supabase, model-provider, and analytics settings before publishing any user-facing privacy notice.

## Confirmed from the frontend source

### Account and sign-in
- The app uses the Supabase JavaScript client for authentication.
- Username/password signup is sent to the Supabase `username-signup` Edge Function. Username accounts use an internal `@users.combinze.invalid` email alias.
- Google sign-in uses Supabase OAuth with Google.
- Supabase auth sessions are persisted in browser local storage.
- The UI stores a short list of recently used usernames/email identifiers in local storage, plus onboarding, guest-mode, and last-auth-method preferences.

### Conversations and projects
- Conversation data is stored locally in browser local storage.
- For signed-in users, conversation records (including title, timestamps, and message payload) are synchronized through Supabase REST endpoints.
- Before cloud synchronization, the frontend removes `image` and `attachmentData` fields from message objects. This does not mean the original attachments are never transmitted elsewhere; see the AI request section.
- Project records are synchronized through Supabase REST endpoints.
- The app currently limits the local/cloud conversation list to 100 records and skips individual cloud records larger than 240,000 bytes. These are application limits, not retention periods.

### AI requests and attachments
- Chat requests are sent to the Combinze Agent Router Cloudflare Worker at `/chat`.
- The request body includes the selected agent, user message, conversation context, attachment name/type/data/kind when present, thinking-mode flag, and a daily-message request ID.
- Maker mode can send additional planning, specialist response, and synthesis requests through the same router.
- Image generation requests are routed to the same Worker at `/image`.
- The Worker source uses Cloudflare Workers AI bindings. Confirm the exact model/provider data handling and current provider terms before describing third-party processing publicly.
- Do not state that prompts, attachments, or generated images are never retained unless the Worker, Cloudflare account logs, and provider configuration have been checked.

### Feedback
- Signed-in feedback is sent to the Agent Router's `/feedback` endpoint with category, rating, and the user's feedback message.

### Analytics
- The frontend contains PostHog initialization configured for `us.i.posthog.com`, with pageview, pageleave, and performance capture enabled; automatic DOM autocapture is disabled.
- The current checked-in PostHog project token is a placeholder, and the production initialization guard now skips PostHog when the token is missing or a placeholder. Therefore do not describe analytics as currently active based only on this source.
- If a real token is configured later, the frontend also contains calls to identify an authenticated user by Supabase user ID and capture sign-in/sign-up method, chat-submission metadata (specialist count, whether attachments are present, Maker mode), and image-generation-request events. Reassess consent, data minimization, retention, and disclosure before enabling it.
- No claim is made here about PostHog server-side logs, IP handling, or retention settings.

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
8. **Security incident and retention policy:** establish actual retention periods and incident/contact procedures; do not invent them from code defaults.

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
