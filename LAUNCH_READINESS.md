# Combinze public-launch readiness — 2026-12-16

This is an internal engineering handoff, not a legal certification or a claim that the service is ready for unrestricted public launch.

## Verified work

- Latest GitHub Pages frontend validation succeeded: Actions run `49902722414`.
- Latest GitHub Pages deployment succeeded on attempt 2 after a transient artifact lookup failure: Actions run `49902722568`.
- PR #104 was merged as `6ab2cfbefa6ce10b14dd58aae49a53ea73cc7969`. It synchronized the checked-in `worker.js` with the live `combinze-agent-router` source and recorded the already-applied `combinze_is_admin()` SECURITY INVOKER migration.
- The public README describes the four configured specialists (Thinker, Creator, Researcher, Builder) and All Four collaboration without claiming a fifth live agent.
- The standalone Code Studio was removed in the earlier release; code display and HTML preview are in chat.
- PR #1, “Prepare monthly billing scaffold,” remains open, unmerged, and draft. Its description confirms that production Worker and database were not changed.

## Supabase security review

The latest security advisor result contains:
- Warning: leaked-password protection is disabled. Supabase indicates this requires a higher plan; do not upgrade or enable paid billing without the account holder's approval.
- Warning: `public.combinze_admin_overview()` remains SECURITY DEFINER and executable by authenticated users. Its body explicitly checks `auth.uid()` against `public.admin_members` before returning aggregate counts. Its empty search_path is pinned. Keep the check and preserve admin dashboard behavior; do not blindly revoke execution or change its security mode.
- Info: `public.username_signup_attempts` has RLS enabled and no client policies. The signup Edge Function uses the service-role-only `reserve_username_signup_attempt(text)` RPC; its grants exclude `anon` and `authenticated`. Do not add client policies just to clear the informational warning.

Read-only policy audit confirmed:
- `conversations`, `projects`, and `squad_memories` have owner-scoped SELECT/INSERT/UPDATE/DELETE policies using `auth.uid() = user_id`; UPDATE policies include both USING and WITH CHECK.
- `admin_members` permits authenticated users to read only their own membership row.
- `app_control` allows public read of the emergency status and restricts updates to existing admins, with matching USING and WITH CHECK predicates.
- `combinze_is_admin()` is SECURITY INVOKER. The remaining SECURITY DEFINER functions reviewed are the admin overview (with its in-function admin gate) and the signup rate-limit RPC (service-role-only).

The `combinze_is_admin()` warning was cleared by changing it to SECURITY INVOKER and recording the migration in PR #104.

## Public launch blockers

1. **Account recovery — parked, separate future project:** recovery for existing username/password accounts is explicitly outside this public-beta checklist. Keep it in its separate future-project backlog; do not treat it as a current beta blocker or pull its implementation into this work.
2. **Account deletion:** the current frontend has sign-out/account switching and data export, but no account-deletion control or server-side deletion workflow. A safe implementation must reauthenticate/confirm ownership, revoke sessions, delete or appropriately retain user-owned data, and handle Auth deletion through a trusted server-side function. Do not expose the service-role key or let a client choose an arbitrary user ID.
3. **Privacy and terms:** no privacy-policy or terms-of-service page is present in the public frontend/repository paths checked. Drafts require accurate retention, analytics, AI-provider, storage, contact, and operator details plus responsible adult/legal review before publication.
4. **End-to-end testing:** CI and deployment success do not verify real browser behavior. Test Google OAuth, username signup/login, account switching, chats, Builder output, image generation, attachments, cloud sync, memory controls, feedback, and admin authorization using controlled test accounts.
5. **Live runtime checks:** the connected Cloudflare execution environment blocked direct requests to Worker and Pages hostnames. No live chat/image request or browser interaction was performed in this pass.
6. **Supabase setting:** leaked-password protection remains disabled due the plan limitation.
7. **Billing:** PR #1 is an unfinished Stripe scaffold. It has no complete subscription lifecycle, pricing UI, idempotent webhook handling, or server-side entitlements. Keep it draft until an eligible adult account owner approves prices, business terms, account setup, and test-mode verification.

## Safety / deployment notes

- Do not publish legal drafts as final policies without review.
- Do not upgrade Supabase or activate paid Cloudflare/Stripe services without explicit account-holder approval.
- Do not remove the remaining admin function warning by weakening its authorization.
- Keep the Stripe scaffold in draft.
- A successful static deploy is not a guarantee that every feature works for real users.


## Launch-readiness refresh (2026-12-16, later check)

This section supersedes earlier workflow IDs and recovery-status statements above.

### Latest verified state

- GitHub Pages deployment run `49921084925` for main commit `9863d3b2b4667daa45ebf9f58726fd299065c67d` was in progress at the time of this note; do not treat it as completed until its final status is checked. Frontend validation run `49921084906` for that commit completed successfully.
- PR #121, an internal session-security documentation update, passed frontend validation (run `49920831212`) and was merged as `9863d3b2b4667daa45ebf9f58726fd299065c67d`.
- PR #116 is still a draft and is not deployed. It contains a proposed opt-in recovery-code flow for existing username/password accounts, but it remains diverged from `main` (18 commits ahead and 6 behind at the latest comparison). Its static checks do not establish end-to-end recovery correctness.
- Production Supabase still has only the `username-signup` Edge Function deployed (ACTIVE version 3). The recovery migration and recovery functions are absent. No recovery pepper is configured and no codes have been issued.
- Supabase security checks complete successfully; the only warning is disabled leaked-password protection. The no-policy informational finding for `username_signup_attempts` is intentional.
- The legacy `ai-squad-backend` Worker remains deployed as a retirement responder. No events appeared in the trailing 7-day telemetry window checked 2026-12-16; 200 events were observed on 2026-11-26 and 2026-11-27 combined in the trailing 30-day window. Do not disable it based only on the current frontend having no direct reference.
- PR #1 remains an unfinished Stripe billing scaffold and must remain draft. No billing has been activated.
- Account deletion remains design-only. It needs verified reauthentication, last-admin protection, cross-service Supabase/D1 cleanup, retry-safe failure handling, and a reviewed retention policy.
- Public privacy/terms pages are still absent. The internal privacy inventory is not a public policy and does not establish legal terms.

### Remaining launch blockers

1. Safely reconcile and fully test PR #116 on disposable accounts, including the session-revocation and consumed-code/password-update failure cases. Do not deploy recovery to production yet.
2. Design and implement account deletion in a separate test-first branch; do not perform destructive production account operations during development.
3. Have the responsible adult/operator and qualified reviewer validate actual data flows, retention, provider handling, contact/operator details, and applicable privacy obligations before publishing legal pages.
4. Complete real browser/device tests for Google OAuth, username signup/login, account switching, chat, Maker/Builder, images, attachments, cloud sync, memory controls, feedback, and admin authorization.
5. Perform controlled live smoke tests from an allowed client; prior CI and deployment checks do not prove runtime functionality.
6. Keep Supabase plan changes and billing disabled unless the account holder explicitly approves them.

No production Auth setting, secret, Worker, database row, user account, or payment configuration was changed by this refresh.


## Verified update after PR #123 (2026-12-16)

- PR #123 corrected the GitHub Pages retry condition to inspect the deployment step's final `conclusion`, avoiding a redundant retry when a deployment step had `continue-on-error: true` but ultimately succeeded. It was merged as `6494a690d68c9df26f52c761fa19ccbc34239ddd`.
- Frontend validation run `49947098100` completed successfully for that main commit.
- GitHub Pages deployment run `49947098130` completed successfully for that main commit. This confirms the workflow fix and deployment job; it does not substitute for a real browser/device smoke test.
- PR #116 remains draft and unmerged. Its branch is 18 commits ahead and 9 behind current main, and GitHub reports it as not mergeable. Do not force-push or deploy it. The migration, both recovery Edge Functions, and `RECOVERY_CODE_PEPPER` remain absent from production. No disposable-account end-to-end tests have been performed.
- Recovery release gates remain: reconcile the branch safely; verify reset-session behavior and residual access-token lifetime; test the consumed-code/password-update failure path; configure and protect the pepper in a non-production project; test concurrency, reuse, rate limits, wrong-origin and failure cases; and verify database privileges before any production rollout.
- Account deletion remains design-only. Privacy/terms pages remain unpublished pending accurate operator/data-flow details and responsible adult/legal review. Billing remains a draft scaffold and disabled.

No production Supabase settings, secrets, recovery functions, user accounts, or payment configuration were changed by PR #123 or this status update.

## Worker topology and legacy endpoint audit (2026-12-17)

Read-only Cloudflare API inspection of the deployed Workers and current `main` source found:

- `combinze-agent-router` is deployed with its AI binding, D1 usage ledger, and separate chat/image rate-limit bindings. Its current deployed source handles specialist chat and image generation directly through its AI binding. It does not reference `combinze-builder`, `INTERNAL_TOKEN`, or `X-Combinze-Internal`.
- Current `main/index.html` references the agent-router endpoint but contains no reference to `combinze-builder`, `ai-squad-backend`, or the Builder internal-token header.
- `combinze-builder` remains independently deployed with an AI binding and a secret binding named `INTERNAL_TOKEN`. Its `/chat` handler requires the matching `X-Combinze-Internal` value. The secret value was not retrieved. No configured service binding or route from the agent router to this Builder Worker appeared in the topology inspection. Based on current frontend and router source, this Worker appears unused by the current app, but historical external callers have not been ruled out.
- `ai-squad-backend` is deployed as a retirement responder: its root route reports retired and its legacy `/chat` route returns HTTP 410. It is not the current frontend endpoint.
- Account-level Workers observability usage for the checked 30-day window returned 300 events total, all binned on 2026-11-26 and 2026-11-27: 200 for `ai-squad-backend` and 100 for `combinze-builder`. No later bins appeared in that returned window. These counts do not identify callers or prove whether requests were legitimate, automated, or probes.

### Decision

Do not delete, disable, or rotate either Worker based only on this audit. The retired backend is already fail-closed for chat; the Builder Worker is protected by its internal token, but its historical usage and possible external integrations are not fully known. Before retirement, inspect historical caller/source context where available, confirm with the account owner that no external client depends on either endpoint, then schedule a controlled decommission and monitor for regressions.

This was a read-only audit. No Worker code, routes, secrets, bindings, or production data were changed.
- Follow-up integrity check: extracted the deployed `combinze-agent-router` Worker module from Cloudflare's multipart script response and compared it byte-for-byte with `worker.js` on `main`; both were 33,628 bytes and matched exactly. This verifies the router code currently deployed matches the checked-in main source at the time of inspection. It does not validate runtime behavior or the separate Builder/retirement Workers.


## Verified browser smoke test (2026-12-17)

- Main commit `d709a2d766d5c602862ddc4db6e023e465946672` passed frontend validation and GitHub Pages deployment (Actions runs `49955984437` and `49955984374`).
- The deployed-site Playwright workflow completed successfully (Actions run `49956057399`). The workflow installed Playwright 1.56.1 and Chromium on the pinned `ubuntu-24.04` runner.
- The real Chromium run passed: workspace HTTP load; intro and guest entry; onboarding skip when shown; composer presence/accessibility; mobile menu open/close; no horizontal overflow at 390×844; status and support routes return successfully with titles; and no uncaught browser page errors.
- The prior attempt failed before browser launch because GitHub's `ubuntu-latest` image had moved to Ubuntu 26.04, which Playwright 1.56.1 did not support. Pinning the job to `ubuntu-24.04` resolved the installation failure.
- Scope limitation: this is a guest/mobile-shell smoke test. It does not validate OAuth, real account creation, chat/model responses, image generation, attachments, cloud sync, account recovery/deletion, admin authorization, or payment flows. Those remain separate controlled-test requirements.


## Verified mobile-layout deployment (2026-12-17)

- PR #131 (mobile layout responsiveness), PR #132 (visual-viewport composer docking), PR #133 (composer docking in empty and active chat states), and PR #134 (desktop mobile-menu visibility guard) are merged to `main`.
- Current main commit: `9c1da1b45bec0166310eeaeb07de039d7827cd46`.
- Frontend validation run `50144477599` completed successfully.
- GitHub Pages deployment run `50144477603` completed successfully.
- Deployed-site Playwright browser smoke run `50144566310` completed successfully, including Playwright installation and the Chromium test step.
- This verifies the automated guest/mobile-shell checks against the deployed revision. It does not replace a real iPhone visual check or authenticated end-to-end tests. The user still needs to confirm composer position and any remaining orientation/rotation concern on-device.

### Remaining verification priorities

1. Ask for a real iPhone check of the composer in both an empty chat and a chat with messages; capture a screenshot if it still appears misplaced.
2. Investigate the previously reported sideways/rotation appearance only with a fresh device screenshot or reproducible browser evidence; do not assume it is a CSS orientation defect.
3. Continue controlled end-to-end tests for OAuth, username signup/login, account switching, actual AI chat responses, image generation, attachments, cloud sync, memory controls, feedback, and admin authorization.
4. Keep account recovery, account deletion, public privacy/terms, and billing as launch blockers until their existing safety and verification gates are met. No paid-plan upgrades or billing activation without account-holder approval.

No Supabase settings, production secrets, Worker code, database rows, user accounts, or payment configuration were changed by this documentation update.


## Verified release checkpoint (2026-12-18)

- Current main commit at this check: `0111212e54427de2cf775117a7c2beaa6598c763`.
- Frontend validation run `50242070090` completed successfully.
- GitHub Pages deployment run `50242070165` completed successfully.
- Deployed-site Playwright browser smoke run `50242130875` completed successfully. The browser job checked the live deployed main revision in Chromium.
- The current browser suite now covers mobile intro stacking, signup/login UI toggles without submitting credentials, guest entry, mobile sidebar controls, specialist-picker collapse/expand, visible workspace overflow, composer docking and transcript clearance, guest-chat local persistence across reload, phone widths from 320px to 430px, tablet widths 768px and 1024px, desktop layout separation, status/support routes, and uncaught page errors.
- This remains a guest/UI and layout test. It does not prove successful OAuth, real account creation, authenticated cloud sync, actual AI/model responses, image generation, attachment processing, account recovery/deletion, admin authorization, or payment flows.
- PR #125 (account recovery) remains open and draft. It is not deployed. The branch is 25 commits ahead and 16 behind `main` at this check. Static validation passed on its branch, but branch reconciliation and disposable-account end-to-end security testing remain required. Do not merge or deploy it yet.
- PR #116 is also still open and draft; do not treat either recovery PR as a production-ready recovery feature.
- No production Supabase settings, secrets, migrations, Edge Functions, user accounts, Cloudflare Worker configuration, or payment settings were changed by this checkpoint.

### Next release gate

Proceed from the passing guest/mobile UI suite to controlled authenticated and live-feature tests. Use disposable test accounts and avoid production writes or paid AI requests unless the account owner has approved the test plan and any associated cost. Keep recovery, account deletion, public privacy/terms, and billing as explicit launch gates rather than silently treating a green deploy as full launch readiness.


## Verified release checkpoint (2026-12-19)

This section supersedes earlier recovery-PR and main-branch status statements above where they differ. It records a read-only verification of the repository and GitHub Actions state on 2026-12-19.

### Main branch and deployed app

- The latest main commit at this check is `f15aee0a17546f72c0cfcae3665a48214b5747fa` (the documentation-only merge of PR #142, “record Dec 18 launch verification”).
- Frontend validation for that main commit completed successfully (Actions run `50356824175`).
- GitHub Pages deployment for that main commit completed successfully (Actions run `50356824121`).
- The latest recorded deployed-main Chromium smoke test remains run `50242130875`, which passed against the app revision `0111212e54427de2cf775117a7c2beaa6598c763`. The later PR #142 change was documentation-only; it did not change the tested app code.
- The deployed smoke suite verifies the guest/mobile UI shell and responsive layout. It does not verify authenticated OAuth, real account recovery, live AI requests, image generation, attachment processing, cloud sync, admin actions, or billing.

### Current account-recovery branch

- PR #143, “Account recovery — safely ported onto current main,” is open and remains a draft. Its head is `b2c4e5c769152a09faea0e51e68cbee645654900` on `port/account-recovery-onto-current-main`.
- All three latest PR-head workflows completed successfully:
  - Frontend validation: run `50537836982`.
  - Isolated PostgreSQL migration/security tests: run `50537836979`. The job bootstrapped isolated roles/Auth schema, applied both recovery migrations, ran database assertions, and ran concurrent rate-limit and one-time-code race tests.
  - Chromium browser smoke: run `50537837037`. The PR workflow served the proposed branch locally and completed its Chromium test step.
- The PR browser test is a branch-preview test with mocked/intercepted recovery submission. It is not a live Supabase recovery test and did not modify a real account. Passing CI does not establish hosted recovery correctness.
- PR #143 explicitly remains blocked from production release: no recovery migration has been applied to the live Supabase project; no recovery Edge Function is deployed; no Worker route is exposed; no recovery secrets are configured; and the frontend proxy URL remains empty.
- The connected Supabase account has only the Combinze project, with no separate staging project. A development database branch was not created because branching requires a higher plan; no plan upgrade or charge was authorized.

### Remaining release gates

1. Obtain responsible adult/operator approval and an eligible non-production Supabase environment before any hosted recovery deployment or account testing. Do not use production accounts as test accounts.
2. Provision the recovery-code pepper and separate proxy HMAC secret only through an approved secret-management interface. Do not place secrets in source, commits, issue comments, or chat.
3. Select a dedicated recovery hostname; configure an upstream Cloudflare WAF/edge rate limit for both recovery routes; and verify trusted Cloudflare ingress IP handling and the absence of alternate route bypasses.
4. Verify the real Supabase Edge Runtime path, gateway JWT behavior, Origin/body/bearer forwarding, nonce RPC, direct-call rejection, and replay protection in non-production.
5. Run the disposable-account enrollment/reset acceptance suite, including invalid and reused codes, rate limits, concurrent requests, wrong Origin, proxy failures, and Auth password-update failures.
6. Resolve and test session behavior after reset, including refresh-token reuse and the residual lifetime of already-issued access JWTs. Define a reviewed support/re-enrollment path for the case where a code is consumed but the Auth password update fails.
7. Keep the PR in draft until those gates pass; a green CI run is not a reason to merge or deploy it.

### Other open launch-readiness drafts

- PR #144 contains internal Privacy Notice and Terms of Service drafts. It is not a published policy. Operator/contact details, age/guardian disclosures, retention, provider handling, and qualified review remain unresolved; do not publish these drafts as effective legal terms.
- PR #145 contains an internal account-deletion implementation runbook. It documents known data stores, last-admin protection, idempotency, partial-failure handling, retention decisions, and acceptance-test requirements. It does not implement account deletion or authorize production deletion.
- Older recovery drafts #116 and #125 are also still open. Do not merge them independently or treat them as current; reconcile duplicate recovery work only after maintainer review.

### Deployment and operational safety

- No production Supabase settings, migrations, Edge Functions, user accounts, Cloudflare Worker routes, secrets, billing configuration, or database rows were changed by this checkpoint.
- Account deletion remains unimplemented; privacy/terms drafts remain internal; Stripe billing remains an incomplete draft; and authenticated/live-feature acceptance testing remains a separate requirement.
- Do not upgrade a paid plan, activate billing, publish legal terms, or expose a recovery Worker without the responsible account holder/operator's explicit approval and the required review.



## Verified browser-smoke expansion and deployment (2026-12-19)

This checkpoint supersedes the earlier browser-coverage statements above for the current main revision.

### Main branch and deployed app

- Current main commit: `66f1d53f85ce49dbc3c9d797cee20700aef2268f`.
- Frontend validation run `50541455970` completed successfully.
- GitHub Pages deployment run `50541455946` completed successfully.
- Post-deployment Chromium browser smoke run `50541491018` completed successfully against the deployed main revision.
- PR #149 added guest-chat rename, sidebar search, and conversation-switch/persistence coverage. Its preview validation and browser runs (`50540874611`, `50540874614`), main validation/deployment (`50540946092`, `50540946057`), and post-deployment smoke (`50540992501`) passed.
- PR #150 added local empty-image-prompt validation. Its preview validation and browser runs (`50541037231`, `50541037233`), main validation/deployment (`50541105311`, `50541105406`), and post-deployment smoke (`50541147119`) passed.
- PR #151 added guest-mode conversation deletion coverage. Its preview validation and browser runs (`50541230093`, `50541230199`), main validation/deployment (`50541316713`, `50541316613`), and post-deployment smoke (`50541391209`) passed.
- The current main commit also contains a successful mocked Image Creator flow with guest-chat persistence and reload coverage. PR #152 was closed without merging; commit `66f1d53f85ce49dbc3c9d797cee20700aef2268f` is the current source of truth for those test additions.

### Current automated guest/UI coverage

- Intro stacking, signup/login UI toggles without credential submission, guest entry, onboarding skip, and composer availability.
- Single-specialist mocked chat and All Four collaboration, including four specialist replies, peer-review requests, attribution, persistence, and reload.
- Mobile chat rename, sidebar search, switching between saved chats, and guest-mode deletion with confirmation and correct fallback to the remaining conversation.
- Image Creator blank-prompt validation with no Worker request, plus a successful fixed mock response that verifies the submitted prompt, accessible image output, local persistence, and reload without a second image request.
- Responsive layout checks across phone widths 320, 360, 375, 390, and 430 pixels; tablet widths 768 and 1024 pixels; and desktop separation, along with status/support routes and uncaught browser errors.

### Test isolation and limitations

- All Combinze Worker calls in the browser smoke suite are intercepted by Playwright. Unexpected Worker paths fail closed.
- The Supabase conversations REST endpoint is also intercepted. The guest-delete test asserts that no cloud DELETE is attempted.
- Empty image prompts are rejected locally. The successful image test returns a fixed tiny test image from the mock; it does not call the live image Worker or consume AI image credits.
- Guest-mode deletion verifies only local conversation deletion. It does not verify signed-in cloud deletion, account deletion, Auth account removal, or any cross-service retention process.
- These checks do not establish successful real OAuth, authenticated username signup/login, real model responses, live image generation, attachment processing, authenticated cloud sync, recovery, account deletion, admin authorization, or billing. Those remain separate controlled acceptance tests.

### Unchanged launch gates

- PR #143 (account recovery) remains a draft and is not production-ready. No recovery migration or Edge Function has been applied to production, no recovery Worker route or secrets are configured, and no eligible non-production Supabase environment is available. The hosted runtime, replay, ingress, session, and disposable-account gates described above remain required.
- PR #144 contains internal Privacy Notice and Terms drafts only. Responsible operator details, age/guardian disclosures, retention/provider handling, and qualified review remain open. Do not publish these drafts as effective legal terms.
- PR #145 is an internal account-deletion runbook only. Account deletion implementation and staging acceptance remain outstanding.
- Older recovery drafts #116 and #125 remain duplicate review work and must not be merged independently.
- PR #1 remains an incomplete Stripe billing scaffold. Pricing, end-to-end subscription lifecycle, webhook validation/idempotency, and server-side entitlement enforcement remain unimplemented; billing is not active.

The Pages build script continues to publish only its explicit nine-file allowlist. `LAUNCH_READINESS.md` remains internal and is not part of the public Pages artifact.

No production Supabase settings, secrets, migrations, Auth users, Cloudflare Worker routes, paid AI requests, Stripe configuration, or billing state were changed by this checkpoint.

## Verified attachment submission and deployment checkpoint (2026-12-19)

This checkpoint supersedes earlier references above to the deployed guest browser suite and records the current `main` revision after PR #168.

### Main branch and deployed site

- Current main commit: `11111bc7a241360633aabf72b10e48a496cadca1`.
- Frontend validation run `50543085364` completed successfully.
- GitHub Pages deployment run `50543085377` completed successfully.
- Post-deployment Chromium browser smoke run `50543142701` completed successfully against that deployed revision.
- PR #168 preview validation and Chromium runs `50542980937` and `50542980948` passed before merge.

### Newly verified attachment behavior

- The attachment-send test selects a synthetic text file and GIF through the actual browser file chooser, then sends them with a guest chat prompt.
- The Playwright mock verifies the exact prepared attachment payloads reach the intercepted `/chat` request. The real AI Worker is never contacted.
- The guest conversation stores attachment name, MIME type, and byte size only. Raw text and image data are not persisted in the local transcript.
- The composer preview clears after send. After reload, both attachment names return in the corresponding user message, exactly once each, and the chat request is not repeated.
- The test exposed and fixed a duplicated attachment-render block in `index.html`; each saved attachment is now displayed once.

### Current automated guest/UI coverage

The deployed Chromium suite now exercises the guest/mobile shell, responsive layouts, single-specialist chat, All Four collaboration and peer review, chat rename/search/switch/delete, guest Projects CRUD, Squad Memory, Saved Prompts, assistant feedback, mocked image success and temporary failure/retry, empty image-prompt validation, and attachment workflows.

Attachment coverage includes local text/GIF preview and removal, unsupported type rejection, the 2 MB per-file limit, the four-file maximum, rejection of a fifth file, and mocked chat submission with local metadata-only persistence.

### Isolation boundaries and limitations

- All Combinze AI Worker requests in the browser suite are intercepted by Playwright; unexpected Worker paths fail closed. Image success and failure are deterministic mock responses, not live model/image requests.
- Guest conversation, Projects, and Squad Memory cloud endpoints are intercepted fail-closed; guest tests assert that no corresponding cloud writes occur.
- All attachment fixtures are synthetic and generated in memory. No user files are uploaded, and no real AI request or paid usage is triggered.
- This suite does not prove authenticated OAuth/signup/login, signed-in cross-device cloud sync, real model responses, live image generation, live attachment processing, account recovery, account deletion, admin authorization, or billing. Those remain separate controlled acceptance tests.

### Unchanged launch gates

- PR #143 account recovery remains a draft. No production recovery migration, Edge Function, Worker route, or recovery secret is configured. Hosted-runtime, ingress/WAF, replay, disposable-account, and post-reset session acceptance gates remain outstanding.
- PR #144 privacy/terms material remains internal draft content pending accurate operator/contact, age/guardian, retention/provider disclosures, responsible adult/operator approval, and qualified legal review.
- PR #145 remains an account-deletion runbook only; implementation and non-production acceptance remain outstanding.
- Older recovery drafts #116 and #125 remain duplicate work and must not be merged independently.
- PR #1 remains an incomplete Stripe billing scaffold. Pricing, lifecycle, webhook validation/idempotency, and server-side entitlement enforcement are not complete; billing is not active.

The Pages workflow continues to publish only its explicit nine-file allowlist. `LAUNCH_READINESS.md` remains excluded from the public Pages artifact.

No production Supabase settings, migrations, Auth users, Cloudflare Worker routes or secrets, paid AI requests, Stripe configuration, or billing state were changed by this documentation checkpoint.


## Verified Image Creator retry and guest Projects CRUD (2026-12-19)

This checkpoint records the additional guest workflows merged after the earlier release note and before the attachment-send checkpoint above.

### Image Creator failure recovery

- PR #164, merge commit `ad1ce2da5b7b3c4e0f8809c5181d9d7a24adeb0e`, added a mocked temporary-failure test to the Image Creator flow.
- The deterministic mock returns HTTP 503 for a specific synthetic prompt. The test verifies that the app retries exactly once with the same prompt, shows an error, keeps the dialog and prompt available, re-enables Generate, and does not append a false assistant result or image to the conversation.
- PR frontend validation and Chromium runs `50542570702` and `50542570664` passed.
- Main frontend validation, Pages deployment, and post-deployment Chromium runs `50542724478`, `50542724526`, and `50542761397` passed.

### Guest Projects CRUD

- PR #165, merge commit `b30f7505d56d2630b7f082753c039bd1c539beec`, added guest Projects lifecycle coverage.
- The test creates a project, renames it, reloads the page and verifies persistence, then deletes it and verifies the empty state returns.
- The Supabase Projects endpoint is intercepted fail-closed; the test asserts guest create/rename/delete do not call the cloud endpoint.
- PR frontend validation and Chromium runs `50542780639` and `50542780649` passed.
- Main frontend validation, Pages deployment, and post-deployment Chromium runs `50542869180`, `50542869217`, and `50542905957` passed.

### Isolation and unchanged launch gates

- Both workflows run in the isolated guest browser context with synthetic test data. They do not use authenticated accounts, production rows, paid AI requests, or live image generation.
- The Image Creator retry test uses a fixed mocked 503 response; it does not prove live provider availability or production retry behavior against real service outages.
- Guest Projects CRUD proves only local browser storage behavior. It does not prove signed-in cross-device synchronization or authenticated cloud deletion.
- Recovery (PR #143), account deletion implementation (PR #145), legal review/publication (PR #144), and billing (PR #1) remain separate launch gates. Older recovery drafts #116 and #125 remain duplicate work and must not be merged independently.
- The Pages workflow publishes only its explicit nine-file allowlist; `LAUNCH_READINESS.md` remains internal.

No production Supabase settings, migrations, Auth users, Cloudflare Worker routes or secrets, paid AI requests, Stripe configuration, or billing state were changed by these tests or this documentation checkpoint.

## Verified guest export and composer keyboard checkpoint (2026-12-19)

This checkpoint supersedes prior guest-browser-suite coverage notes where newer behavior is now included in the latest deployed main revision.

### Main branch and deployed verification

- Current main commit: `ce955d8d4692c67903ce9c0d8ed50ee9d8f99c27`.
- Frontend validation run `50543946367` completed successfully.
- GitHub Pages deployment run `50543946305` completed successfully.
- Post-deployment Chromium browser smoke run `50544032485` completed successfully against that deployed revision.
- PR #172 preview validation and browser runs `50543848997` and `50543849003` passed.
- PR #173 preview validation and browser runs `50543709511` and `50543709466` passed.

### Guest data export verification

- The browser test invokes the actual guest “Export all chats & projects” action and reads the resulting JSON download.
- It verifies conversation text, guest project records, and attachment metadata are preserved.
- It verifies generated image data URIs, raw attachment text, and `attachmentData` fields are omitted from the exported JSON, and checks the export app/schema metadata and binary-omission notice.
- The test uses synthetic guest data and intercepted AI routes only. It does not export any real user account or cloud data.

### Composer keyboard verification

- `Shift+Enter` inserts a newline and does not send a request.
- `Enter` submits exactly one mocked chat request with the full multiline prompt.
- The multiline user message is saved in the guest transcript and restored after reload; reloading does not send another request.
- The test normalizes intentional paragraph spacing in the rendered rich-text display while separately asserting the exact saved prompt and request payload.

### Isolation and remaining limits

- The deployed browser suite continues to intercept AI Worker requests; no live model or image generation is used.
- Export and keyboard tests use isolated guest browser state. No authenticated account or production cloud write is involved.
- These checks do not establish authenticated cloud export, signed-in account data portability, OAuth/signup/login, live model/image service behavior, attachment processing on the real service, account recovery/deletion, admin authorization, or billing.
- Existing recovery, deletion, privacy/terms, and Stripe release gates recorded above remain unchanged.

This documentation update is internal-only. `LAUNCH_READINESS.md` remains outside the explicit GitHub Pages public-file allowlist. No production service settings, secrets, accounts, data, or billing state were changed.

## Verified Clear messages and current guest-suite checkpoint (2026-12-19)

This checkpoint supersedes earlier main/deployment references above and records the latest deployed guest-browser suite after PR #174.

### Main branch and deployed result

- Current main commit: `ff4dc23095451dd5580461da7a1defe92bc3041e`.
- Frontend validation run `50544204621` completed successfully.
- GitHub Pages deployment run `50544204506` completed successfully.
- Post-deployment Chromium browser smoke run `50544237816` completed successfully against that deployed revision.
- PR #174 preview frontend validation and Chromium runs `50544066376` and `50544066564` passed.

### Guest Clear messages behavior

- The browser test exercises the actual mobile Clear messages action.
- Dismissing the confirmation preserves the chat title and all message content.
- Accepting the confirmation clears the transcript and resets the title while keeping the same conversation ID available in the sidebar.
- The empty conversation persists across reload.
- The test asserts no additional chat request and no Supabase conversation DELETE request; the guest-only action remains local.

### Cumulative guest-suite coverage

The current deployed suite includes the previously documented guest export and keyboard checks together with the new Clear messages check:

- Export: guest conversations and project records plus attachment metadata are present in exported JSON; generated image data URIs, raw attachment text, and binary attachment fields are excluded.
- Keyboard: Shift+Enter inserts a newline without submitting; Enter sends one mocked request with the exact multiline prompt; the prompt survives reload without a duplicate request.
- Clear messages: cancel preserves content; confirm clears only the transcript and retains the conversation record; reload restores the empty state.

All existing mock boundaries remain in effect. This browser suite does not establish authenticated cloud export, real model or image processing, live attachment handling, recovery, account deletion, admin authorization, or payment behavior. Existing account recovery, deletion, privacy/terms, and Stripe release gates above remain unchanged.

This remains an internal-only documentation update. `LAUNCH_READINESS.md` stays outside the explicit GitHub Pages public-file allowlist. No production service settings, secrets, user accounts, cloud records, or billing were changed.

## Verified guest backup import and rejection checkpoint (2026-12-19)

This checkpoint supersedes prior main/deployment references above and records the latest deployed guest backup-import test suite after PRs #179 and #180.

### Main branch and deployed result

- Current main commit: `589d7f39e5812e18bec574e25b3e3b8048a65a8b`.
- Frontend validation run `50545051421` completed successfully.
- GitHub Pages deployment run `50545051431` completed successfully.
- Post-deployment Chromium browser smoke run `50545106476` completed successfully against that deployed revision.
- PR #179 preview frontend validation and Chromium runs `50544576536` and `50544576500` passed.
- PR #180 preview frontend validation and Chromium runs `50544952996` and `50544953021` passed on its final head `cce68ec8839b6e5699b723005786253ccf31e186`.

### Backup import behavior verified

- Cancelling the import confirmation leaves existing guest conversations and projects unchanged and reports `Import cancelled.`.
- Importing a valid Combinze JSON backup restores a conversation and project.
- Imported attachment filename/type/size metadata is retained, while raw attachment payloads, image data, and unrecognized binary fields are discarded.
- Imported guest records and safe attachment metadata persist after reload without another chat request or any cloud write.
- Unsupported backup formats are rejected with a clear error and preserve existing conversations/projects.
- A supported Combinze backup containing no valid conversations or projects is rejected with a clear “No valid conversations or projects were found” status and preserves existing data.
- Backup files larger than 5 MB are rejected before parsing and preserve existing data.
- The browser suite verifies these rejected cases do not make chat requests, unexpected Worker calls, or guest cloud-project requests.

### Test isolation and boundaries

- Backup fixtures are synthetic JSON generated in memory; no real user files or account data are imported.
- The browser tests run in guest mode and intercept/fail closed on AI Worker and Supabase endpoints. No real AI usage, cloud mutation, authenticated account, or production data is involved.
- This suite verifies local guest backup behavior only. It does not establish authenticated cloud backup/restore, OAuth/signup/login, live model or image processing, recovery, account deletion, admin authorization, or billing.

### Remaining release gates

The earlier account-recovery, account-deletion, privacy/terms, and Stripe release gates remain unchanged. PR #143 is still a draft requiring approved non-production hosted acceptance and operator review; PR #145 remains a runbook, not deletion implementation; PR #144 remains internal legal drafts; older recovery PRs #116/#125 must not merge independently; and PR #1 remains an incomplete billing scaffold. Do not deploy these flows or activate paid services without the required adult/operator approval, review, and non-production verification.

This documentation change is internal-only. `LAUNCH_READINESS.md` remains outside the explicit GitHub Pages public-file allowlist. No production settings, secrets, accounts, data, or billing state were changed.


## First public-beta scope checkpoint (2026-12-20)

### Work prepared in draft pull requests

- **PR #185 — guarded account deletion:** adds a signed-in deletion path with exact confirmation, five-minute reauthentication, a policy that blocks **all administrator accounts**, per-user rate limiting, and cleanup limited to the verified user's D1 rows. A durable D1 operation ledger uses a purpose-prefixed SHA-256 account key to serialize duplicate/concurrent attempts; D1 cleanup and the transition to `auth_delete_pending` run in one batch. Auth outcomes accept only documented HTTP 200 or idempotent 404 as complete; 202 and other unexpected results remain locked for operator reconciliation with a support reference. On latest reviewed head `0f66594105da687acfe7b5ef1522e42f79081005`, frontend validation run `50678536334` and Chromium browser-smoke run `50678536299` both passed. The isolated Worker suite contains 31 tests, and the static validator checks 42 safeguards plus 19 regression-test presence guards. These checks are mock/source-level coverage; live D1 transaction/concurrency and disposable Supabase Auth acceptance remain open. Migration `0005_account_deletion_operations.sql` is draft-only and not applied; the service-role secret is not configured, the Worker is not deployed, and no production user was deleted. The 2026-12-20 Supabase inventory also records a future SCIM metadata-retention caveat (`auth.scim_users.user_id` uses `ON DELETE SET NULL`).
- **PR #186 — first-beta UI polish:** removes unfinished Scheduling, Plugins, Remote, Health, Finance, and Billing navigation and dormant billing/paid-plan preview code; removes the inactive submission-boost teaser, unconnected Notifications/Voice settings, and stale Tools coming-soon copy; renames the available free orchestration label from “Maker Pro” to “Maker mode”; makes mobile navigation close when a view is selected; and replaces the contribution preview form with a feedback-first beta support page. It pauses new username/password account creation in both the browser and the Supabase signup Edge Function while preserving existing username/password login, Google sign-in, and guest mode. A new isolated Chromium scenario now exercises a returning username/password login with intercepted Auth/Worker traffic, verifies the established username hash mapping, and confirms neither signup endpoint is called; no credentials reach Supabase and no account is created. Signed-in Squad memory clear/update/delete verifies the owning session, deletes matching cloud rows, waits for in-flight sync and individual edits before bulk clear, and reports failures instead of showing false success. On head `44b14a0d5408ac0e7f40e171bab670fa56b81d8a`, frontend validation run `50694383794` and Chromium browser-smoke run `50694383760` both passed. The changes remain draft-only and are not deployed.
- The public beta support page states that contributions, subscriptions, and paid upgrades are not being accepted. Checkout remains disabled.
- The account-recovery implementation remains separately parked in draft PR #143. It is not part of either beta-polish change.

### First-beta scope that remains available in the UI

- Specialist chat and All Four orchestration.
- Guest mode and account sign-in.
- Conversation Library, Projects, and account-scoped cloud sync for signed-in users.
- Image Creator, feedback, account usage, Settings, and local data export/clear controls.
- Support and status pages.

### Release gates that remain open

1. **Production username-signup pause deployment:** PR #186 pauses new username/password account creation in the browser UI and the Supabase `username-signup` Edge Function while preserving existing-account login. Production is still on function version 3 without the server-side pause; the responsible adult/operator must approve deploying the reviewed guard and verify the live function version and 403 response before beta opening.
2. **Privacy and Terms:** PR #144 remains an internal draft. The required responsible operator/contact, retention, provider, age/guardian, jurisdiction, and other policy decisions cannot be invented; an adult responsible operator must supply and approve them before publication.
3. **Supabase password protection:** the live security advisor still reports leaked-password protection disabled. This setting was not changed; the authorized adult/project operator must review and enable it in a controlled change window.
4. **Real authentication and live feature acceptance:** current browser smoke coverage mocks Worker, AI, image, and cloud-service responses. Real OAuth, username signup/login, live chat/image provider, cloud sync, and account deletion still require controlled acceptance tests with an authorized disposable account. Do not substitute tests against a real user's account.
5. **Account deletion operational acceptance:** validate the Supabase Auth Admin endpoint, admin_members self-select policy, deployed D1 binding/schema, the five-minute auth_time behavior for Google and username/password sessions, partial-failure recovery, and actual linked-record cascade behavior before enabling the route. Admin accounts are intentionally blocked. Guest data, operational logs, and provider backups are not claimed to be erased.
6. **Adult/operator release authorization:** production secrets, Supabase settings, Worker deployment, public Pages deployment, rollback, and any payment/business configuration require the responsible account owner/adult operator's authorization and a verified rollback path.

### Current production posture

- Neither PR #185 nor PR #186 is merged or deployed.
- No production Supabase setting, schema, secret, account, or data was changed for these changes.
- No billing, checkout, paid plan, ad provider, or contribution processing was activated.


## Verified completion-list checkpoint — 2026-12-21

### Beta and AI workflow tests

- Draft PR #186 head `7adb24741045210a4ac480c02ebd36d13586e96c` passed Frontend validation run [50763880393](https://github.com/aniable77/ai-squad/actions/runs/50763880393) and Chromium Browser smoke run [50763880747](https://github.com/aniable77/ai-squad/actions/runs/50763880747).
- The browser suite now independently selects Creator, Researcher, and Builder and verifies that each request is routed to the selected specialist, the matching prompt is sent, and the correctly attributed reply is saved in guest chat history.
- Existing suite coverage also exercises default Thinker and All Four collaboration (four first-round calls plus four peer-review calls), attachment validation/send, image-generation retry behavior, guest Library/Projects/Memory/export/import behavior, and phone/tablet/desktop layouts.
- These tests use intercepted/mocked Worker, model, image, and Supabase responses. They establish browser routing and UI behavior, **not** live model quality, provider uptime, real OAuth acceptance, or production cloud-sync correctness.

### Read-only live Supabase review

- Public `conversations`, `projects`, `squad_memories`, `admin_members`, `app_control`, and `username_signup_attempts` tables all reported Row Level Security enabled.
- Live policies restrict conversation, project, and Squad Memory CRUD to the authenticated row owner using `auth.uid()`; update policies include both `USING` and `WITH CHECK`. Admin membership reads are limited to the caller's own row. Emergency-control updates require admin membership; emergency status is publicly readable.
- `username_signup_attempts` intentionally has no client policies and remains service-role-only.
- Supabase's security advisor reports leaked-password protection disabled (warning). This was not changed and remains for the responsible project operator to review. The no-policy finding for the service-only signup-attempt ledger is informational and intentional.
- This was a read-only inspection; no rows, Auth users, policies, settings, or migrations were changed. No two-user adversarial RLS acceptance test was performed.

### Read-only deployed Cloudflare and usage review

- The deployed `combinze-agent-router` was inspected at Worker version 27 (100% of the latest listed deployment). Its version has the Workers AI binding, D1 usage ledger, chat rate-limit binding (60 requests per 60 seconds), and image rate-limit binding (12 requests per 60 seconds).
- The deployed router source includes request-size/content-type checks, per-IP and signed-in per-user request limiting, an emergency-shutdown check, the 20-message daily quota, and estimated-cost reservations in D1. Guest chat remains supported; browser origin filtering is not treated as authentication.
- The D1 budget guard is enabled with a $1 daily **estimated AI usage** limit. At the time of the read-only query on 2026-12-21, the day's aggregate estimate and chat/image counters were zero. This estimate is not Cloudflare's invoice total or a guaranteed hard billing cap; actual Cloudflare charges still need operator-side reconciliation and billing alerts.
- Worker invocation logs are enabled and persisted; traces are disabled. Confirm actual log contents and retention with the responsible operator before completing public privacy disclosures.
- No Worker version, binding, secret, route, budget setting, D1 record, or production service was changed.

### Billing and support status

- Billing remains inactive. Draft PR #1 is a monthly-subscription scaffold only; it has no finished pricing UI, server-side paid-feature entitlement enforcement, complete payment-failure/cancellation lifecycle, or end-to-end Stripe test-mode acceptance.
- The current scaffold does not implement one-time optional supporter contributions. Decide whether support means contributions, subscriptions, or both before extending it; the responsible adult/operator must own merchant setup and approve pricing, tax, refunds, payout, legal, and test-mode arrangements.
- Do not activate checkout, add live payment secrets, apply the billing migration, or merge/deploy billing until those requirements are approved and the complete test plan passes.

### Scope and release boundary

- PR #186 remains a draft and is not merged or deployed. PR #185 remains a separate draft account-deletion workstream. Account Recovery remains a future project and is not a beta blocker.
- All checks in this checkpoint were read-only except for adding the isolated browser tests to the PR branch and recording this internal note. Production services and customer data remain untouched.


## Support operations and admin inbox checkpoint — 2026-12-21

- Added an Admin feedback inbox to `admin.html`. It uses the existing `GET /admin/feedback` Worker route, sends the signed-in bearer token, and displays only the 50 most recent submissions returned by the server. The backend route verifies Supabase Auth and the caller's `admin_members` row before querying D1; non-admin callers receive 403.
- Feedback message content is inserted with DOM `textContent`, never interpreted as HTML. A synthetic browser test verifies the auth header, a message containing HTML-like markup remains literal text, no injected image element appears, and the inbox does not overflow a 390px phone viewport.
- Browser smoke run [50765429945](https://github.com/aniable77/ai-squad/actions/runs/50765429945) passed on the inbox implementation commit. The latest frontend/security validation run [50765617532](https://github.com/aniable77/ai-squad/actions/runs/50765617532) passed on the current draft head and includes explicit checks for the admin feedback authorization gate and bounded response shape. The browser workflow for the current head was still running when this note was written; do not mark that rerun as complete until GitHub reports its result.
- PostHog product analytics are not active: the project token is still missing or unconfigured, and the Admin dashboard reports product analytics unavailable until the secure connection is configured. The separate D1 aggregate usage analytics remain available. Do not invent event totals or imply PostHog is collecting events.
- The beta Support page now says optional support contributions are planned but payment processing is not connected. It contains no amount picker, checkout control, or payment collection. Billing remains inactive; the monthly-subscription scaffold in PR #1 is not the same thing as the optional support-contribution path.
- No production Pages/Worker deployment, Stripe account change, billing secret, migration, customer charge, Supabase mutation, or D1 write was performed for this work.


## Real AI-provider inference checkpoint — 2026-12-21

### Provider-level tests completed

Live synthetic requests were sent through the authenticated Cloudflare Workers AI API to the same model IDs referenced by the proposed Worker code in PR #186. No real user messages, accounts, production D1 rows, or Supabase records were used.

- **Individual specialist greeting regression:** 4/4 requests succeeded on `@cf/google/gemma-4-26b-a4b-it` using the current Thinker, Creator, Researcher, and Builder system prompts and the updated short-greeting guard. Each returned a brief natural greeting, with no team biography or capability list.
- **All Four collaboration flow:** 4/4 first-round specialist calls succeeded, followed by 4/4 peer-review calls. The peer-review prompts followed the current frontend flow: each specialist received the other three first-round contributions and revised its own contribution. All eight inference calls returned non-empty responses.
- **Think mode:** 1/1 request succeeded on `@cf/qwen/qwen3.8-27b` with `reasoning_effort: "medium"`; the response correctly answered a simple arithmetic prompt with a concise explanation.
- **Total:** 13 live inference calls; the API reported approximately 157.26 Neurons consumed across these test requests.

### What this proves — and what remains open

- The Cloudflare Workers AI models used by the proposed Combinze Worker are available to the connected account and returned usable responses for the tested specialist prompts, the All Four first-round/peer-review sequence, and Think mode.
- This was a provider-level REST API test, **not** an end-to-end request through the deployed `combinze-agent-router` Worker or the browser. It does not verify the Worker's authentication, origin checks, D1 budget reservation/refund, daily message quota, rate limiters, emergency shutdown check, or the current deployed Worker version.
- The existing browser CI intentionally mocks Worker/AI requests; its green status remains separate evidence and is not represented as a real-provider browser test.
- **Beta checklist item 1 is partially verified, not fully closed:** provider inference and prompt behavior passed; an isolated staging Worker/browser acceptance run through the actual `/chat` handler remains outstanding.

No Worker deployment, secret change, production Pages deployment, database/D1 mutation, Supabase account mutation, or payment configuration change was made for these inference tests. PR #186 remains draft and undeployed.


## Staging account and cloud-sync readiness — 2026-12-21

### Read-only staging inspection

- Supabase project `combinze-staging` (`dkpxnlfzmpbszodjfljl`) is `ACTIVE_HEALTHY` in `us-east-1`.
- The staging project contains the expected account-scoped tables: `conversations`, `projects`, and `squad_memories`, plus `admin_members`. RLS is enabled on all four.
- The inspected ownership policies scope SELECT, UPDATE, and DELETE to `auth.uid() = user_id`; INSERT uses the same ownership predicate in `WITH CHECK`. UPDATE policies include both `USING` and `WITH CHECK`. The admin membership policy only permits reading the caller's own membership row.
- Staging currently has **0 Auth users and 0 rows** in conversations, projects, squad memories, and admin membership. Only the `account_deletion_staging_schema` migration is recorded, and no Supabase Edge Functions are deployed to this project.
- The existing Cloudflare `combinze-account-deletion-staging` Worker points to this staging Supabase project. It is an account-deletion test Worker, not a deployed AI chat router.

### Acceptance status

- This confirms the staging database schema and static RLS policy shape are present, but it does **not** prove real Auth, account switching, cross-device conversation sync, project sync, or Squad Memory sync.
- No test account was created, no OAuth configuration was changed, and no user data was inserted or deleted. The Google OAuth provider configuration for this staging project has not yet been verified.
- **Beta checklist item 2 remains open:** it needs an operator-approved staging sign-in path and controlled disposable accounts so real session and cross-device sync acceptance can be performed without using production accounts.


## Live deployment drift / release boundary — 2026-12-21

- The latest PR #186 head at the time of this note passed both GitHub Actions checks: frontend validation and Chromium browser smoke tests. The browser suite still intentionally mocks Worker/AI requests.
- A read-only fetch of the currently deployed Cloudflare `combinze-agent-router` source shows that production still has the older greeting guard. It lacks the proposed branch rules for 3–10-word greetings, no unsolicited specialist introductions, and latest-message-only handling.
- The live Workers AI provider smoke tests recorded above validate provider/model access and proposed prompt behavior only. They do not change or update production Worker behavior.
- PR #186 remains draft, unmerged, and undeployed. Do not treat the public app as having the new prompt behavior until the Worker change has been reviewed, approved, and deployed by the responsible operator.
- No production deployment, worker update, secret change, database write, Auth mutation, payment configuration, or user-data operation was performed.


## PostHog analytics readiness — 2026-12-21

### Confirmed working

- The connected PostHog project is **Combinze**, project ID `772685`, using the US ingestion host `https://us.i.posthog.com`. Its project token is present in PostHog; the token value is intentionally not included in this repository note or chat.
- The repository's Pages deployment workflow passes `secrets.POSTHOG_PROJECT_TOKEN` to `scripts/stage-pages.mjs`. The build substitutes the token into the HTML artifact at deploy time; source code retains only a placeholder. Missing configuration does not break the app and results in PostHog initialization being skipped.
- PostHog's data schema confirms recent project events for `$pageview`, `$web_vitals`, `combinze_chat_submission_started`, and `$identify`. The custom chat event schema shows only specialist count, attachment-present boolean, and Maker-mode boolean as custom properties; it does not include chat message text or attachment contents.
- The source identifies accounts using the stable Supabase user ID and resets PostHog on sign-out. It captures pageviews, page leaves, and Web Vitals. Automatic DOM autocapture is explicitly disabled, which avoids broad automatic capture of UI interactions and is retained as the privacy-preserving choice for a chat product.
- Event schema also contains automatically derived GeoIP properties such as city, region, and country. Include this processing in privacy review rather than claiming analytics is anonymous or location-free.

### Remaining project configuration

PostHog currently reports two active web-analytics health warnings:
- **Authorized URLs not configured.** The sampled pageview host is `aniable77.github.io`, but PostHog explicitly treats this setting as an ownership allowlist. Add the production site only after the responsible operator confirms the domain is under their control. Do not add it automatically.
- **No reverse proxy detected.** This may reduce event delivery when visitors use ad blockers. It is a measurement-reliability improvement, not proof that the current SDK is broken.

Internal/test-user filters should be configured in the PostHog project so development and test traffic can be excluded from production insights. This also needs an operator-approved rule based on actual internal/test identifiers; do not guess personal email domains or add filters that could exclude real users.

### Status

Analytics collection is active in the connected project and the core SDK integration is present. **Beta checklist item 4 is partially complete, not closed:** authorized-URL ownership confirmation, internal/test-user filters, reverse-proxy decision, consent/privacy review, and responsible operator approval remain. No PostHog project settings, authorized URLs, personal API keys, event definitions, or source code were changed in this inspection.


## Formal security review checkpoint — 2026-12-21

- Rechecked production Supabase RLS policies and function privileges. Conversations, projects, and Squad Memory are owner-scoped; UPDATE policies include both ownership predicates; admin membership is self-readable only; privileged admin overview and signup-rate-limit functions are not executable by anon/authenticated roles.
- The only active production Supabase Edge Function is `username-signup` v3. Its gateway `verify_jwt` setting is false, so the function's own validation and rate limiting remain essential.
- Supabase reports one security warning: leaked-password protection disabled. The `username_signup_attempts` no-policy finding is intentional and service-role-only.
- The legacy `ai-squad-backend` deployment is now confirmed to be a retired responder; the earlier wildcard-CORS/unauthenticated chat finding in the historical review was corrected in `SECURITY_REVIEW.md`.
- The currently deployed main router still accepts guest chat by design, with origin checks, IP rate limiting, budget reservation, and emergency-shutdown check; CORS must not be treated as authentication.

**Status: checklist item 3 is partially complete.** The read-only static review and security findings are documented, but the formal adversarial two-account RLS test, staging Auth test, full live abuse/penetration testing, and responsible-operator review of leaked-password protection are still outstanding. No security setting or production resource was changed.


## Billing readiness review — 2026-12-21

- PR #1, `feature/monthly-billing`, remains an open draft and is not merged. It contains only a monthly Stripe Checkout/webhook scaffold and a proposed private `subscriptions` table migration. The migration is not applied, the routes are not mounted in the production Worker, and the frontend has no pricing/checkout UI.
- The scaffold does not yet enforce paid entitlements in the AI router, provide a customer portal/cancellation path, fully handle invoice/payment-failure lifecycle events, or persist a Stripe webhook event ledger for robust duplicate/out-of-order event handling.
- The webhook handler currently writes subscription state with an upsert by subscription ID. That makes simple retries less likely to create duplicate rows, but does not by itself prevent an older out-of-order event from overwriting newer state.
- It has no one-time optional supporter-contribution checkout. That is a separate payment product from recurring monthly subscriptions and needs its own explicit product, accounting, refund, and receipt decisions.
- No Stripe test-mode account/configuration, payment secret, webhook, migration, checkout, or charge was created or changed.

**Status: checklist item 5 remains open.** The adult account owner must manage the merchant account and approve business/pricing/tax/refund/payout terms. Technical work can proceed only in an isolated draft/test environment after those decisions; no live payments or merchant configuration should be activated as part of this review.

## Legal/operator release review — 2026-12-21

- PR #144 (`docs/privacy-terms-drafts-dec18`) remains draft and unmerged. It adds `PRIVACY_POLICY_DRAFT.md` and `TERMS_OF_SERVICE_DRAFT.md`, each prominently marked draft-only and not approved for publication.
- Required placeholders remain for the legal operator, monitored privacy/contact method, jurisdiction/governing law, effective date, minimum age/eligibility, guardian-consent decision, data processing/retention, and service-provider details.
- The internal privacy inventory still needs production confirmation of Cloudflare logs/retention, Supabase Auth/database/backups, Workers AI model processing, PostHog analytics/GeoIP, user deletion/export behavior, incident contact, and any subprocessors.
- The PostHog project is now confirmed to receive events; the older privacy draft's statement that PostHog is unconfigured must be refreshed before the legal reviewer relies on it.
- The draft legal files remain outside the public Pages allowlist. They must not be published or presented as final policies until the responsible adult/operator and qualified legal/privacy reviewer complete and approve them.

**Status: checklist item 6 remains open.** Legal approval and release authorization must come from the responsible operator and qualified reviewer, not from automated CI or this engineering review.


### Exact prompt/context regression follow-up — 2026-12-21

A second live Workers AI batch extracted the exact `PRODUCT_CONTEXT`, specialist system prompts, `guard`, and `style` strings from the current PR #186 `worker.js` source, then sent each specialist the same kind of stale conversation context containing long previous introductions followed by the latest user message `Hey`.

- Thinker: passed; 7-word natural greeting.
- Creator: passed; 7-word natural greeting.
- Researcher: passed; 7-word natural greeting.
- Builder: passed; 7-word natural greeting.

All 4/4 calls returned `Hey! How can I help you today?`; automated checks found no specialist/team/capability introduction and each response was within the configured 3–10 word greeting range. These were provider-level model calls with the exact branch prompt strings and synthetic context, not requests through the deployed Worker or browser.


## Beta checklist status board — 2026-12-21

| # | Checklist item | Verified progress | Still required |
|---|---|---|---|
| 1 | Real AI-provider testing | Live Gemma greeting/context checks for all four specialists; All Four 8-call collaboration sequence; Qwen Think-mode check. | End-to-end app → deployed Worker acceptance after the draft prompt update is approved and deployed. |
| 2 | Account and cloud-sync acceptance | Healthy empty staging project; table/RLS policy shape inspected. | Staging OAuth/JWT configuration, controlled test accounts, account switching, and real cross-device sync acceptance. |
| 3 | Formal security review | Production RLS, function grants, current Supabase warnings, Worker retirement source, and live prompt drift documented. | Two-account adversarial RLS checks, live abuse/penetration testing, and operator decision on leaked-password protection. |
| 4 | Analytics setup | Active PostHog project and recent events confirmed; data minimization and GeoIP details documented. | Operator confirmation for authorized URL allowlist; internal/test-user filters; reverse-proxy decision; privacy/consent review. |
| 5 | Billing | Monthly subscription scaffold inspected; missing lifecycle/idempotency/entitlement work documented; support contribution gap identified. | Adult-managed merchant decisions, separate one-time contribution flow, complete subscription lifecycle, test-mode verification, and operator approval. |
| 6 | Legal/operator review and release approval | Privacy and Terms drafts exist and remain internal-only; data inventory updated with verified analytics facts. | Complete legal/operator details, qualified review, approved policies, final release authorization, and controlled deployment/rollback approval. |

No item is treated as release-approved based solely on static checks, synthetic inference calls, or draft documentation.


### PostHog settings detail — 2026-12-21

A read-only `project-get` plus cohort lookup refined the analytics status:

- The `app_urls` allowlist is empty (matching the active authorized-URLs warning).
- A project-level test-account filter exists and excludes cohort ID 766034, named **Internal / Test users**. That cohort uses the person property `$internal_or_test_user = true`, but its current calculated member count is **0**. Treat test-traffic exclusion as unverified until real internal/test users are marked and the filter is confirmed in the insights being used.
- `anonymize_ips` is currently false. PostHog exposes GeoIP-derived event properties; the privacy/operator review should decide whether this processing and configuration are appropriate.
- `capture_performance_opt_in` is enabled; the frontend also enables Web Vitals.
- `session_recording_opt_in` is false, so session recording is not enabled by this project setting.
- No reverse proxy is detected by the project's active health check.

This replaces the earlier blanket note that test-user filters were absent: a filter exists, but its cohort currently has no members. No PostHog setting, cohort, or user record was modified.


### Image-generation provider test limitation — 2026-12-21

- The Cloudflare account exposes the Flux model schema for `@cf/black-forest-labs/flux-1-schnell`, but the connected Cloudflare execution interface explicitly refuses image-generation model runs. The direct image inference request was rejected before being sent.
- No image was generated, no production `/image` request was issued, and no app usage ledger was written.
- Therefore the text model checks above do not establish that image generation works through the Combinze router. Image provider acceptance remains outstanding and must be tested through an approved isolated path.


### Live Worker configuration cross-check — 2026-12-21

A read-only inspection of deployed `combinze-agent-router` settings and secret names found only the AI, chat/image rate-limit, and D1 usage bindings. No Worker variables or secret bindings were listed:
- `POSTHOG_PERSONAL_API_KEY` is not configured on the deployed router. The client-side PostHog SDK is collecting events, but the protected server-side `/admin/product-analytics` integration cannot authenticate to PostHog and remains unavailable until an authorized operator configures that secret.
- No `STRIPE_*` Worker secrets are configured. This independently confirms that the monthly billing scaffold is not live.
- No secret values were retrieved or displayed.

This separates active client-side analytics collection from the not-yet-configured admin analytics integration, and confirms that payment processing is not activated in the production router.


## Security release blocker — public Supabase table privileges — 2026-12-21

A read-only production check found that RLS ownership policies were present but direct PostgreSQL table privileges were too broad: anon and authenticated both held table-level TRUNCATE on Squad Memory, and authenticated held TRUNCATE on conversations and projects. The postgres default ACL also granted broad non-row-level privileges to both client roles on future public tables. Because TRUNCATE bypasses RLS, this is a **critical release blocker**. No production data was changed.

The same privilege hardening was applied to the empty `combinze-staging` database and verified: anon has no privileges on the four app tables; authenticated keeps ordinary CRUD only on conversations/projects/squad_memories and SELECT only on admin_members; TRUNCATE is false for both roles; and postgres default privileges no longer grant to anon/authenticated. Existing RLS policies remain intact.

PR #186 now contains the production migration and CI validator. The migration remains unapplied in production pending responsible-operator review and approval. Do not close the security checklist or approve beta launch until production grants and defaults are rechecked after the authorized migration and controlled two-user RLS tests pass.


## Browser/device coverage and image-provider gap — 2026-12-21

### Existing Playwright coverage reviewed

The current Playwright browser-smoke suite is deliberately isolated: the deployed router and Supabase endpoints are intercepted so automated browser testing cannot spend real AI usage or touch account data.

Coverage includes:
- Phone viewport at 390 × 844 with touch emulation, including intro layout, sidebar, docked composer, specialist picker, visible-element overflow checks, mobile chat controls, and drawer rename/delete flows.
- Additional phone/tablet viewport sizing checks and a separate 1440 × 900 desktop workspace check.
- Guest-mode local chat lifecycle, reload persistence, feedback controls, All Four request orchestration (all eight first-round/peer-review calls intercepted), image-request validation and retry (mocked image payload), attachments, guest Squad Memory, Projects, Saved Prompts, export/import, and error-free page runtime.
- Existing username/password login is tested with a mocked Supabase token response. Google sign-in visibility is checked, but the OAuth handoff is not completed. This does not replace real account/cloud-sync acceptance.

### Image provider acceptance

- The browser suite verifies only the client flow using a mocked image response.
- The live Workers AI management API tool used for provider smoke tests explicitly does not support models returning images, video, or audio. The attempted direct Flux request was rejected by the tool before sending a model request.
- Consequently, there is **no verified live image-generation result** from this round. Do not mark the Image Creator provider path complete based on mock browser tests or the text-model inference checks.
- An approved isolated worker/browser path is still needed to exercise the real `/image` handler and verify response decoding, budget reservation/refund, rate limiting, and failure retry behavior.

The current browser CI remains separate from live provider inference and real OAuth/cloud-sync acceptance.


## Legal, billing, and release approval gate — 2026-12-21

- The repository contains only the internal `PRIVACY_DATA_INVENTORY_DRAFT.md`; it is not a public policy and is not in the explicit Pages allowlist.
- The current workspace, Status page, and Support page have no Privacy Policy or Terms page link. There is no `privacy.html` or `terms.html` in the checked-in Pages source/allowlist.
- The public privacy notice and terms must be written from verified current data-handling, provider, retention, deletion, consent, age/audience, contact, and operator details. These are not established sufficiently to publish accurate legal text. A responsible adult/operator and qualified legal reviewer must approve them before beta release.
- Billing PR #1 (`feature/monthly-billing`) remains open, draft, and unmerged. The subscription work is not a completed payment path. Optional supporter contributions are also not connected. The deployed router has no Stripe secret bindings, and the Support page does not collect payments.
- Neither support contributions nor monthly subscriptions may be activated until the responsible adult/operator approves merchant ownership, product/pricing, tax, refunds, cancellation, webhook security, paid-feature entitlements, privacy disclosures, and complete test-mode acceptance.
- PR #186 remains open, draft, unmerged, and undeployed. Final beta publication, production Supabase grant migration, live Worker prompt update, and payment activation remain separate operator-approved release decisions.


## Additional release blocker — production username signup function — 2026-12-21

Production still runs `username-signup` Edge Function version 3, whose deployed source has no server-side signup-pause guard. The draft branch now includes `USERNAME_SIGNUPS_ENABLED = false` and CI verifies the early return occurs before the privileged account-creation call. Because the production function has not been redeployed, the beta signup pause is currently enforced in the browser UI but not in the backend endpoint. Keep beta release blocked until an authorized operator deploys the reviewed function source and verifies the live version by reading it back. No production deployment occurred.


### Staging signup-pause checkpoint — 2026-12-21

The disabled username/password signup function from the PR branch is now deployed to the empty staging Supabase project as version 1. A read-back confirms the flag is false and the 403 pause branch precedes the privileged Auth Admin create-user call. The HTTP request probe could not be completed because outbound DNS from this runtime is blocked, so this is deployment/source verification only—not end-to-end HTTP acceptance. Production remains on version 3 without the guard, and the production release gate is still open.


## Latest beta draft checkpoint — 2026-12-21 20:38 UTC

- PR #186 head `d815b10762a65cf42b7d642ad7958bda2ac258b0` remains open, **draft**, unmerged, and undeployed.
- Frontend validation run [50893679519](https://github.com/aniable77/ai-squad/actions/runs/50893679519) completed successfully for that exact head.
- Browser smoke run [50893679581](https://github.com/aniable77/ai-squad/actions/runs/50893679581) completed successfully for that exact head.
- These CI results include the new Supabase privilege migration static validator and signup-pause server-guard validator. Browser smoke remains an isolated synthetic/mocked test, not real OAuth/cloud-sync or live image-provider acceptance.
- Staging-only Supabase privilege hardening is applied and read-back verified. Staging `username-signup` v1 contains the beta pause guard and was read back; the final HTTP request probe was not completed due outbound DNS restrictions in this runtime.
- Production remains unchanged: the broad SQL table privileges/TRUNCATE release blocker remains present, and production `username-signup` remains v3 without the server-side pause guard. The responsible adult/operator must approve and carry out the production migrations/function deployment, then verify the result.
- No Pages deployment, production Worker update, production Supabase migration or Edge Function deployment, production account/data change, billing activation, or Stripe secret change was made.


## Separate account-deletion workstream status — 2026-12-21

- PR #185 (`feature/account-deletion-v1` → `polish/first-public-beta-ui`) remains open, draft, and unmerged. Its validation and browser-smoke CI checks passed on its recorded head.
- The authoritative implementation dossier on that branch reports successful hosted staging deletion acceptance using a disposable password-based account, plus independent read-only checks for Auth, Supabase user-data tables, D1 account-linked rows, and the operation ledger. This is staging-only evidence, not production release approval.
- The isolated deletion Worker is still staging-only. Its Google OAuth PKCE acceptance-page code and synthetic regression tests are present, but real provider login remains unverified because the staging Google provider credentials/redirect allowlist have not been configured by an authorized owner/operator.
- The deletion reconciliation identity proposal and completed-operation retention decision remain pending privacy/operator approval.
- This PR #185 workstream is distinct from the beta account/cloud-sync acceptance gate: its disposable deletion test does not prove cross-device chat/project/memory synchronization for ordinary beta users. Do not count it as a completed Google sign-in or account-sync test.
- No production account deletion, production Edge Function/Worker deployment, or production user-data change occurred.


## Controlled account/cloud-sync acceptance plan — 2026-12-21

**Status: not run.** The staging database is healthy and owner-scoped RLS has been inspected, but staging has no Auth users and the Google provider has not been configured. The synthetic two-account browser test added to this PR checks local-cache partitioning only; it does not substitute for live Supabase acceptance.

When an authorized adult/operator has prepared disposable staging credentials, use only the staging Supabase project and complete these checks:

1. Create two disposable staging identities (Account A and Account B) using the owner-managed staging sign-in provider. Never use personal or production accounts.
2. Sign in as Account A in one browser session. Create a uniquely named conversation, project, and Squad Memory note; wait for the visible sync status to report success; reload and confirm all three remain.
3. Sign in as Account A on a separate browser profile/device. Confirm the conversation, project, and memory arrive from staging. Edit each on the second session, reload the first, and confirm the edits synchronize back.
4. Sign out and sign in as Account B in the same browser. Confirm Account A's local conversation/project/memory caches are retained under A's scope but never displayed or uploaded under B's session. Create unique B records, then switch back to A and confirm neither account sees the other's records.
5. Verify ownership at the Supabase API boundary: as A, attempt to read/update/delete a known B record and confirm no B data is returned or changed; repeat in the opposite direction. Confirm every tested table still has RLS enabled and only the intended ordinary CRUD grants.
6. Exercise stale-request cases by switching accounts while a cloud read/write is in flight; confirm late responses from A cannot overwrite B's active UI or cache. Repeat with an expired/invalid bearer token and confirm a clear sync-paused state rather than local data loss.
7. Confirm guest mode stays device-local and sends no conversations, projects, or memories to Supabase. Record the fact that images and attachment payloads are excluded from the cloud conversation payload where applicable; do not imply that files are never sent to AI providers.

Capture a timestamped, redacted result summary (pass/fail per check, staging project only, no tokens or personal identifiers). Delete disposable test identities/data only after confirming the exact staging scope and operator approval. Keep the beta account/cloud-sync checklist item open until the real two-user and cross-device checks pass.


## Critical security release gate: production Squad Memory grants — 2026-12-21

Read-only catalog inspection found direct table-level privileges on production `public.squad_memories` for `anon`, including `TRUNCATE`, and non-row-level privileges for `authenticated`. RLS owner policies do not protect against `TRUNCATE`. Broad default table privileges are configured for the project `postgres` owner. A later ownership check found no public objects owned by `supabase_admin`, so its separate managed defaults are not a current application-object exposure.

A least-privilege migration is present in draft PR #186 at `supabase/migrations/20261221203113_harden_public_table_privileges.sql`. It removes excessive direct grants on the inspected application tables, restores only the documented client operations, and revokes the `postgres` role's future-table defaults. It correctly does not attempt to alter the managed `supabase_admin` defaults; a later ownership check found no current public objects owned by that role.

This is **not fixed in production**: no production privilege changes have been applied. The migration must be reviewed and explicitly approved by the responsible project operator, then applied and verified in production before beta release. Treat this as an unresolved security blocker. No destructive SQL was executed during discovery.


## Browser, mobile, and billing acceptance refresh — 2026-12-21

### Verified automated browser coverage

The current Playwright browser smoke suite runs against the public Pages workspace with external AI, image, cloud-data, and auth calls intercepted. Its coverage includes:
- Phone viewport at 390×844 with touch/mobile settings, tablet widths 768px and 1024px, and desktop width 1440px; assertions cover horizontal overflow and layout behavior on the workspace, admin inbox, status page, and support page.
- Intro/auth/guest entry, existing username/password login with synthetic intercepted credentials, Google sign-in button visibility, password visibility, and switching between two synthetic existing accounts.
- Guest chat flows including individual specialist and All Four collaboration with four synthetic first-round responses and four synthetic peer-review responses; conversations persist and remain selectable after reload.
- Keyboard Enter/Shift+Enter behavior, chat rename/search/switch/clear/delete, guest-only Projects CRUD, guest Squad Memory and Saved Prompts, attachment preview/validation/send/persistence, backup export/import/cancel/unsupported/size-limit handling, mocked image-generation success/failure/retry, admin feedback authorization-header handling and safe text rendering.
- The Worker unit test suite separately mocks Cloudflare bindings and verifies route/model selection, Think mode model routing, auth/origin checks, request validation, rate limits, usage budget/quota and refund paths, emergency shutdown, and inference error handling.

### Remaining browser/account gaps

- These Playwright runs deliberately intercept chat/image/usage/auth/data requests. They are UI and integration-contract tests, not live-provider browser acceptance or real cloud-data tests.
- The browser test confirms the Google sign-in button is present but does not complete Google's OAuth flow.
- Synthetic account switching verifies local account-scoped caches; it does not verify Supabase sessions, server-side ownership under two actual users, or cross-device cloud sync.
- Real AI model requests were tested separately through the provider API and recorded above. The public deployed Worker still uses its older prompt guard until the draft change is approved and deployed.
- Result: automated browser coverage is broad, but beta checklist items 1 and 2 remain partially open pending a true isolated chat Worker acceptance and owner-managed staging OAuth/two-account cloud-sync acceptance.

### Billing and support decision split

A separate open draft PR #1, `feature/monthly-billing`, contains only a monthly Stripe subscription scaffold:
- Authenticated subscription checkout route and signed webhook handling for subscription created/updated/deleted events.
- A private subscriptions entitlement table with user-read-only RLS and service-role writes.
- No mounted route in the active Worker, no applied production migration, no pricing UI, and no server-side paid-feature enforcement.
- No completed event-idempotency ledger, full invoice/payment-failure/cancellation lifecycle, customer self-service portal, or end-to-end Stripe test-mode acceptance.
- It does not implement optional one-time supporter contributions.

The public Support page is intentionally feedback-first. It states optional support contributions are planned but unavailable, does not offer an amount picker or checkout, and does not collect payment details. Keep one-time support contributions and monthly subscriptions as two separate product tracks. Do not combine a donation/contribution payment with recurring subscription entitlements.

Any merchant account, pricing, tax, payout, refund, legal, and production payment decision must be owned and approved by the responsible adult/operator. No Stripe account, customer, payment, secret, billing migration, or checkout was changed or tested.


## Legal and operator release gate — 2026-12-21

A repository-tree and Pages-build inspection found no public Privacy or Terms page. The Pages build allowlist currently publishes only `index.html`, `admin.html`, `status.html`, `support.html`, and four static app assets. The internal `PRIVACY_DATA_INVENTORY_DRAFT.md` is intentionally not published and explicitly remains an engineering inventory rather than a privacy policy.

Before a public beta release, the responsible adult/operator and a qualified legal reviewer must:
- Identify the legal operator and a monitored privacy/support contact.
- Decide the intended minimum age and any guardian/consent requirements for an everyone-first audience.
- Verify current Cloudflare, Supabase, Workers AI, and PostHog processing, including request/log retention and data-subprocessor terms.
- Approve the actual retention, account deletion, backup deletion, incident-response, and support procedures.
- Approve the final Privacy and Terms documents, publish them through the explicit Pages allowlist, and verify that the public app links to them.
- Review liability, acceptable-use, intellectual-property, user-content, and service-availability terms.

Do not create a public policy by copying the internal inventory verbatim or inventing operator details, retention periods, legal bases, or provider promises. The final legal/operator gate remains open and requires adult/operator approval.


## Latest PR validation checkpoint — 2026-12-21

For draft PR #186 head `ba40f6b6c4d34fd2515d7651d1a0dd208f1f3bfd`:
- Frontend validation, including `scripts/validate-supabase-privileges.mjs` and Worker handler unit tests: **passed**, run [50896227123](https://github.com/aniable77/ai-squad/actions/runs/50896227123).
- Chromium Playwright browser smoke suite: **passed**, run [50896227124](https://github.com/aniable77/ai-squad/actions/runs/50896227124).
- The previous memory-ID test expectation was corrected to verify that Account A's note content remains isolated while its legacy ID is normalized to a UUID.
- These are CI and mocked-browser checks; they do not apply the production database migration, complete real Google OAuth, prove cross-device sync, or deploy the updated Worker.


## Six-item beta checklist — consolidated status as of 2026-12-21

| # | Gate | Status | Evidence / remaining work |
|---|---|---|---|
| 1 | Real AI-provider testing | **Complete (text + image, provider + isolated staging Worker)** | 21 direct live Workers AI inference calls passed across the four specialists, All Four first-round plus peer-review calls, Think-mode Qwen, and context-regression checks. Staging Worker smoke passed real /chat requests for every specialist, latest-message regression, and a real /image request returning an encoded image. Production still has the older guard until PR #186 is approved and deployed. |
| 2 | Account and cloud-sync acceptance | **Partially verified; live cloud acceptance open** | The Playwright suite passes two synthetic logins and local-cache isolation. Staging Supabase schema/RLS/grants and the staging Worker are verified. A seven-file staging Pages artifact has now been built, validated, and uploaded to GitHub Actions (run [50905735709](https://github.com/aniable77/ai-squad/actions/runs/50905735709)); it uses staging-only Supabase/Worker endpoints, has four noindex pages, and contains no production URLs. It is **not hosted**. Staging still has zero Auth users; owner-managed Google OAuth, a reachable staging hosting origin, two controlled identities, cross-device sync, and adversarial RLS tests remain open. See STAGING_ACCOUNT_SYNC_ACCEPTANCE.md. |
| 3 | Formal security review | **Review complete; release remediation open** | Read-only review found excessive production `squad_memories` grants including `anon` TRUNCATE and a disabled leaked-password protection warning. The least-privilege migration passed on staging, but has not been applied to production. The managed `supabase_admin` defaults are not a current object exposure because no public objects are owned by that role. Operator review and production remediation are required before release. |
| 4 | Analytics setup | **Code/CI complete; privacy configuration and operator approval open** | PostHog project 772685 is the active Combinze US project. The production build injects its project token from a GitHub Actions secret and its exact ingestion host from a repository variable; the client fails closed if either is missing. Frontend CI runs `validate-posthog-privacy.mjs` on every PR. DOM autocapture and session recording are off; custom events are metadata-only; a `not_in` rule references cohort 766034, but the default-insight filter toggle was not returned and the cohort has zero members. Revenue Analytics and Marketing Analytics both have test-account filtering disabled. Remaining project settings: app URL allowlist empty, IP anonymization off, console-log project setting true (actual runtime collection unverified), performance capture on. The project has ingested events, but current build secret/variable values and production delivery were not independently tested in this round. Project privacy changes require responsible adult/operator and privacy review; no project settings or secrets were changed. |
| 5 | Billing | **Open** | One-time optional support contributions have no payment flow. Separate PR #1 is only a monthly subscription scaffold and lacks mounted routes, pricing UI, entitlement enforcement, full webhook/payment lifecycle, and test-mode acceptance. Any merchant/pricing/payment setup requires the responsible adult/operator. |
| 6 | Legal/operator review and release approval | **Open** | No public Privacy or Terms page is included in the Pages allowlist. Operator identity, minimum age/guardian requirements, retention, provider/log disclosures, account-deletion limits, and legal approval remain unresolved. |

**Release state:** PR #186 remains draft, unmerged, and undeployed. The current PR head `196505b6b96154569e06c66a1505f41d9df9936b` passed frontend validation, Chromium browser smoke, and the staging Pages artifact build. The isolated staging Worker is byte-for-byte aligned with the current PR `worker.js` and passed real provider acceptance. The Pages preview exists only as a seven-day CI artifact and is not hosted. No production Pages/Worker deployment, production Supabase migration/privilege change, OAuth configuration change, live payment setup, or public legal-page publication has been performed.


## Real AI-provider acceptance closure — 2026-12-21

**Checklist item 1 (real AI-provider testing) is complete at the provider/prompt and isolated staging Worker level.**

A total of **21 live inference requests** were sent through the connected Cloudflare Workers AI API using the exact model IDs and current proposed specialist prompt/guard/style text from the PR branch:
- Four standard-model greetings, one per specialist.
- Eight real All Four collaboration requests: four first-round responses plus four peer-review revisions, matching the frontend's orchestration sequence.
- One Think-mode request using the Qwen model and medium reasoning effort.
- Eight context-regression requests: four fresh greetings and four fresh substantive questions, each preceded by prior conversation text that included an older team introduction.

All 21 calls succeeded with non-empty replies. The greeting checks returned short conversational responses without reintroducing the team; the context-regression questions all answered the latest request (`9 × 9 = 81`) rather than the older context. The requests used synthetic content only and did not call the Combinze Worker, write D1 usage records, or touch Supabase.

**Scope clarification:** This closes live provider/model and prompt-behavior testing. The currently deployed production router still has its older guard; the proposed Worker prompt remains in draft PR #186. A live end-to-end request through an isolated staging Worker is a separate integration/release check, not a reason to call the provider test mocked or incomplete.


## Historical note (superseded): internal supabase_admin default privileges — 2026-12-21

At the time of this snapshot, catalog inspection showed broad default table privileges for both `postgres` and internal `supabase_admin` in production and staging. A later ownership query, recorded in the current correction section below, found zero public objects owned by `supabase_admin` in either project. Therefore the managed defaults are not a current application-object exposure; the project `postgres` defaults remain the real current issue.

Effective privileges on current staging tables remain least-privilege: the four account-data/admin tables are owned by postgres; anon has no SELECT/TRUNCATE; authenticated has no TRUNCATE and only the intended ordinary privileges. Staging remains empty. This is a verified fix for current staging tables and postgres-created future tables—not a full removal of the internal role default ACL.

Updated security gate: production current table grants/TRUNCATE and the project `postgres` default ACL remain critical release blockers. The managed `supabase_admin` default ACL is not a current release blocker because no public objects are owned by that role. Use the reviewed postgres-owned migration path for new public app tables and include explicit least-privilege grants and RLS in each migration.


## Staging Worker real-provider acceptance — 2026-12-21 21:02 UTC

### Isolated staging resources

A separate chat-test stack was provisioned without using the account-deletion D1 database or production Supabase:

- Cloudflare D1: `combinze-chat-staging` (UUID `902c446d-5765-4b76-a58c-6487badebb1b`), separate from `combinze-account-deletion-staging` and `combinze-usage-ledger`.
- Cloudflare Worker: `combinze-agent-router-staging`, uploaded from the reviewed PR #186 router source. Its hard-coded Supabase URL and publishable key were replaced with the separate `combinze-staging` project's URL/key, and its allowed test origin was restricted to `http://127.0.0.1:4173`.
- Bindings: Workers AI; staging D1; a dedicated chat limiter (60/min); a dedicated image limiter (12/min), with separate staging-only rate-limit namespaces.
- Staging Supabase's existing `app_control` row was read and confirmed `emergency_shutdown=false`.
- Staging D1 budget guard: `budget_settings.daily_limit_usd = 0.05`. This is the Worker application's own estimated-usage guard, **not** a statement of actual Cloudflare billing.

### Real app-to-Worker request passed

GitHub Actions workflow [Staging AI provider smoke](https://github.com/aniable77/ai-squad/actions/runs/50897943846) completed successfully. The later repeat [also passed](https://github.com/aniable77/ai-squad/actions/runs/50897965347).

The smoke script checked:
1. `GET /` — staging router returned online.
2. `GET /usage` — staging D1 daily-usage read worked.
3. `POST /chat` — the actual deployed staging Worker invoked the real Workers AI binding using the Thinker/Gemma route and returned a non-empty 145-character answer.
4. A second usage read succeeded after inference.

After the two successful smoke runs, the staging D1 ledger showed two chat requests and approximately `$0.000153` of estimated Worker usage against its `$0.05/day` internal cap. This is an application-side estimate, not an invoice or measured Cloudflare bill.

### Exposure closed after test

The temporary workers.dev subdomain for `combinze-agent-router-staging` was enabled only to run the CI smoke, then disabled again. Read-back confirms `enabled=false` and `previews_enabled=false`. The Worker and staging D1 remain available for a later approved test window, but the public endpoint is not currently exposed. No custom-domain route was added.

### What this proves and what it does not

- **Now verified:** a real request through the isolated Combinze Worker reached Workers AI and returned a reply; Worker health, emergency-control lookup, usage ledger, and rate-limit bindings were present.
- **Still open:** full live acceptance for all four specialist routes and All Four orchestration through the Worker, real image-generation through `/image`, failure/refund behavior against a real provider, and real signed-in Supabase account/cloud-sync acceptance.
- Prior browser tests remain mocked for AI, image, and Supabase. The new live smoke does not convert those mocked paths into full end-to-end acceptance.
- Production Worker code, production Supabase, public Pages, production D1, billing, secrets, and production user data were not modified.

**Update to beta gate 1:** retain **Partially verified**. The prior 13 direct Workers AI inference checks plus this successful real staging Worker/Thinker round trip provide meaningful evidence, but image generation and the remaining real app routes still need acceptance.


## Isolated staging Worker acceptance and privilege migration verification — 2026-12-21

### Staging chat Worker

The dedicated combinze-chat-staging Worker was read back from Cloudflare and confirmed to contain the current branch's short-greeting / latest-user-message prompt guard. Its bindings use Workers AI, separate staging rate-limit namespaces, and the staging D1 database. It has no script secrets. The staging Worker uses the app's public status endpoint for the emergency-stop read; no production application writes are made by this smoke test.

The real staging smoke workflow [50898203885](https://github.com/aniable77/ai-squad/actions/runs/50898203885) passed:
- GET / router health.
- GET /usage before inference.
- A real synthetic POST /chat through the staging Worker to Workers AI.
- A second GET /usage confirming the staging usage counter did not move backwards.

This is now an end-to-end staging Worker integration check in addition to the 21 direct provider/prompt calls. It does not change the production Worker or release the new prompts to the public app.

### Staging database privilege migration

The corrected migration supabase/migrations/20261221203113_harden_public_table_privileges.sql was applied to the isolated staging Supabase project under the follow-up migration verify_public_table_privileges_v2. It uses conditional table checks because the smaller staging schema does not contain all six production app tables.

Read-only post-migration verification confirmed:
- anon has no SELECT, INSERT, or TRUNCATE privileges on staging conversations, projects, squad_memories, or admin_members.
- authenticated has no TRUNCATE on those tables.
- Authenticated CRUD remains on conversations/projects/squad_memories; authenticated SELECT remains on admin_members.
- RLS remains enabled and all four tables still report zero rows.
- The postgres default table privileges were revoked. The internal supabase_admin defaults remain managed by Supabase and are not modifiable by the project migration role; a later ownership query found no public objects owned by that role. Future app-table creation must continue through the postgres-owned migration path with explicit least-privilege grants and RLS.

This validates the migration on staging only. Production squad_memories still has the current excessive grants including TRUNCATE, and has not been changed. The production privilege finding remains a release blocker pending operator review, approved deployment, and post-migration effective-privilege verification.


## Current PR verification checkpoint — 2026-12-21 21:08 UTC

PR #186 head a818a43e1cc69199ef8236ebc1b46834a5c2a573 remains open, draft, unmerged, and undeployed.

- [Frontend validation](https://github.com/aniable77/ai-squad/actions/runs/50899371639): **passed**. This includes frontend/security validators, the least-privilege Supabase migration validator, the D1 baseline schema validator, staging smoke script syntax check, and all **19/19** actual Worker-handler unit tests.
- [Chromium browser smoke](https://github.com/aniable77/ai-squad/actions/runs/50899371711): **passed**. This includes the synthetic existing-account login and two-account local-cache isolation scenario, plus phone/tablet/desktop and the main guest-feature flows. AI, Supabase Auth, and cloud sync are still mocked in this browser suite; do not call this real cross-device cloud-sync acceptance.
- The two-account test preserves Account A's conversations, projects, and approved memory under A's local account key and verifies those records do not appear in Account B's local workspace after switching. This is browser-level cache isolation, not proof of server-side RLS against real users.
- Password login now establishes the authenticated Supabase user ID as the private account-storage scope and initiates Library/Projects sync before the workspace is displayed. OAuth/token events still use the auth-state listener fallback.
- The staging Worker combinze-agent-router-staging completed a real Thinker inference through Workers AI (workflow run [50897943846](https://github.com/aniable77/ai-squad/actions/runs/50897943846), repeated successfully in [50897965347](https://github.com/aniable77/ai-squad/actions/runs/50897965347)). Its public workers.dev subdomain was subsequently disabled; read-back confirmed both enabled=false and previews_enabled=false.
- The corrected conditional table-privilege migration is present in the PR and has been applied/verified in staging under migration verify_public_table_privileges_v2; staging effective TRUNCATE checks remain false for anon/authenticated on the app data tables. The postgres default ACL is revoked in staging; the managed supabase_admin defaults remain visible in metadata but no public objects are owned by that role.
- Production remains unchanged: its current table ACL/TRUNCATE finding is still present, production username-signup remains ACTIVE v3 without the pause guard, no OAuth provider configuration has been added, no public Pages/Worker deployment or billing action has occurred.

**Remaining operator gates:** approved production privilege remediation and verification; production username-signup function update; Auth leaked-password protection review; real staging Google OAuth/two-account/cross-device Supabase sync and adversarial RLS acceptance; real image route and all-four live Worker acceptance; PostHog filters/URL review; public Privacy/Terms approval; billing and contribution design/merchant setup under an adult owner. Account-deletion PR #185 remains separate and is not counted as beta cloud-sync acceptance. The managed `supabase_admin` defaults are a future extension-placement guardrail, not a current release blocker.


## Expanded staging chat acceptance — 2026-12-21

The isolated staging Worker smoke now exercises the actual branch prompt path, not just one Thinker call:
- Run [50899682639](https://github.com/aniable77/ai-squad/actions/runs/50899682639) passed 8 real staging Worker chat requests: one greeting per specialist and one latest-message/context-regression question per specialist. All four greetings were brief (7–10 words), and all four replies correctly answered the latest 9 × 9 question as 81 despite old assistant intro content in context. The staging D1 guest usage count moved from 0 to 8.
- Run [50899750874](https://github.com/aniable77/ai-squad/actions/runs/50899750874) passed the lower-quota repeat: four real specialist greetings plus one latest-message context regression, staging D1 usage from 0 to 5.
- The smoke checks router health, reads usage before and after, uses the production Pages origin allowlist, and validates the response agent plus prompt behavior. Requests use synthetic content, no auth token, and the isolated staging D1 database.

These checks complete provider/model, prompt regression, specialist routing, and isolated staging Worker acceptance for beta checklist item 1. They do not mean the updated guard is live on production; PR #186 remains draft and the public Worker still uses its older prompt until operator-approved deployment.


## Live staging image-generation acceptance — 2026-12-21

The isolated staging AI smoke run [50899998607](https://github.com/aniable77/ai-squad/actions/runs/50899998607) also passed a real `POST /image` request through the deployed `combinze-chat-staging` Worker. It used the Workers AI FLUX.1 schnell image model, returned a JPEG data URL of 187,941 characters, and completed the post-inference D1 usage read. The same run passed four real specialist greetings (each 7 words) and a Thinker latest-message context regression returning “9 times 9 is 81.” The staging D1 chat usage counter moved from 0 to 5.

This verifies both text and image inference through the isolated staging Worker. The image request uses Cloudflare Workers AI and may consume provider usage; it is isolated from production's D1 usage ledger and production Worker. No customer image or production data was used. Production chat and image routes remain untouched until release approval.


## Analytics privacy and host configuration checkpoint — 2026-12-21

A read-only inspection of the connected Combinze PostHog project (772685) confirms the US ingestion host `https://us.i.posthog.com`. Its authorized app URL list is empty, IP anonymization is off, the project console-log setting is enabled; actual SDK/runtime collection remains to be verified, performance capture is enabled, and session recording is disabled. A test-account cohort filter (766034) exists, but the default-insight exclusion state was not returned. Event schemas include GeoIP-derived location fields.

PR #186 now moves the PostHog API host out of checked-in HTML and injects it as `POSTHOG_API_HOST` from a GitHub Actions repository variable, alongside the existing project-token secret. The app fails closed unless both values are present and the host is a valid HTTPS host. A CI guard checks that no user prompts, chat bodies, attachment content, email, passwords, or raw IP fields are added to custom analytics events; autocapture and session replay remain disabled in frontend source.

Analytics remains **partially configured / operator review required** until the operator:
- Sets the `POSTHOG_API_HOST` repository variable to the active project's exact returned host.
- Confirms ownership of `https://aniable77.github.io` and adds it to PostHog's authorized app URLs.
- Reviews IP anonymization and turns it on if compatible with the intended analytics/privacy basis.
- Reviews the project console-log setting and SDK/remote-config behavior; keeps capture disabled unless a documented need exists; confirms session recording stays off.
- Confirms cohort 766034 is excluded by default from reports and approves consent, retention, and disclosure with a qualified privacy reviewer.

No PostHog settings, GitHub secrets/variables, or production Pages deployment were changed. If the host variable is missing, the next Pages build will safely disable PostHog rather than use a hard-coded endpoint.


## Analytics project configuration review — 2026-12-21

Read-only inspection of the connected PostHog project confirmed the active project is **Combinze** (project ID 772685, US Cloud). The production Pages build continues to inject the token and host at build time; the public HTML source contains placeholders only, and CI validates that secrets are not committed.

### Verified code and observed events

- The frontend initializes PostHog only when both injected token and HTTPS host are present; missing configuration fails closed in production.
- Pageviews, page leaves, and Web Vitals are enabled.
- DOM autocapture and session recording remain disabled as deliberate data-minimization choices.
- The custom event allowlist is limited to login completion, chat submission start, and image-generation request, with metadata-only fields. Stable Supabase user IDs are used for identify; sign-out calls reset. No message text, image prompt, file content, email, password, token, or IP is sent in these custom events.
- The project's event schema currently shows $pageview, $web_vitals, $identify, and combinze_chat_submission_started. The source includes combinze_login_completed and combinze_image_generation_requested, but those two custom events have not yet appeared in the observed event schema. This is an observation, not proof the code paths are broken.

### Project settings still need responsible-owner review

- **Authorized URLs:** the PostHog project currently has an empty app_urls list. PostHog treats this as a warning and uses the list as a toolbar redirect boundary. Only domains the operator confirms they control should be added. Do not add the reserved staging.combinze.test test origin.
- **Internal/test accounts:** an Internal / Test users cohort (ID 766034) exists and is configured for people with $internal_or_test_user = true, but it currently matches zero people. The project readback did not confirm that the internal/test-user filter is enabled by default for new insights or applied to existing insights. Do not claim test traffic is currently excluded.
- **IP privacy:** project-level anonymize_ips is currently false. The responsible operator should review this alongside the required GeoIP/Web Analytics behavior and the final privacy notice before changing it.
- **Session recordings:** project-level session recording opt-in is false, consistent with the frontend's no-recording posture.
- **Regional host:** the project reports https://us.i.posthog.com; this is not hard-coded in frontend HTML and is injected via the repository's host variable.

No PostHog project settings were changed. Project settings updates require explicit owner confirmation, and authorized URLs must not be guessed from incoming pageview hosts. Analytics remains **partially configured** until the responsible operator confirms owned domains, internal/test-user filtering, IP anonymization, and the legal disclosure.


## Current-source isolated staging acceptance — 2026-12-21

The earlier origin/configuration failures were resolved by deploying the exact PR-branch Worker source with:
- `RUNTIME_ENV=staging`
- staging Supabase URL and publishable key
- local preview-only allowed origin `http://127.0.0.1:4173`
- dedicated chat-staging D1 and separate chat/image rate-limit namespaces
- production Supabase URL/key retained only as code fallback, protected by the staging guard which returns 503 if staging variables are missing or match the production default.

Cloudflare read-back confirmed the active Worker source's fallback remains the production URL, while its runtime binding points to the staging Supabase project; the staging origin is the only configured browser origin. Production Pages and Worker routes were not changed.

The one-shot smoke [50902924396, attempt 2](https://github.com/aniable77/ai-squad/actions/runs/50902924396) passed on PR head `32eff8afd5cbe6931f845f86803bf668f1737a26`. Verified:
- Worker root health and isolated D1 usage reads before/after inference.
- One real greeting from each of Thinker, Creator, Researcher, Builder; all four replies were brief (7 words each) and preserved specialist routing.
- A latest-message/context regression: the Thinker answered the current (9 	imes 9) question with “9 times 9 is 81” despite older team-introduction context.
- A real Qwen Think-mode inference.
- A real Workers AI image-generation request returning a JPEG data URL (230,613 characters).
- D1 usage moved from 0 to 6 for the six chat inferences; image generation is tracked separately in the same isolated D1 ledger.

This completes the live provider acceptance for the **current PR-branch Worker source in isolated staging**: specialist routing, brief greetings, latest-message priority, Think mode, and image generation. It does not deploy any of these changes to production. The smoke used synthetic prompts and no user accounts or production data. The five-cent daily test budget remains configured on the separate staging D1; read back its current amount before any further live calls.

The current smoke does not invoke the staged username-signup Edge Function. Its source read-back previously confirmed the disabled flag and 403 branch precede Auth Admin account creation, but an HTTP request-level test remains separate and is not claimed as passed here.


## Strict greeting, current staging guard, and signup HTTP acceptance — 2026-12-21

Staging Worker was redeployed from the current PR branch with the immutable production project/key guard and exact staging-only runtime bindings. The latest successful one-shot smoke [50905146657](https://github.com/aniable77/ai-squad/actions/runs/50905146657) passed on the PR source after the greeting limit was tightened:

- All four real specialist greetings returned exactly 7 words and passed the 3–10 word assertion.
- Stale assistant introduction context did not override the latest request; the math check returned 81.
- Real Qwen Think-mode inference succeeded.
- Real image generation succeeded and returned a non-empty JPEG data URL.
- Router health and isolated D1 usage before/after succeeded.
- The staging Supabase `username-signup` Edge Function returned HTTP 403 with the explicit beta-pause message. This request targeted only staging and did not create a user.
- The smoke verified the staged Worker environment guard and only uses synthetic guest content, staging Supabase, and dedicated D1.

The Edge Function source also uses project-specific CORS: the dedicated staging project is allowed only from the local preview origin, while the production project retains its production Pages origin. The staged function was read back active after deployment; the pause branch still precedes Auth Admin createUser.

This completes staging-side verification of the signup pause. It does **not** deploy the server-side pause to production, whose live Edge Function remains version 3 until an authorized operator deploys the reviewed source. The latest code changes are still in draft PR #186.


## Additional security release blocker — public sequence grants — 2026-12-21

A full public-schema privilege sweep found that production `public.username_signup_attempts_id_seq` grants `SELECT`, `UPDATE`, and `USAGE` to anon and authenticated, even though the associated attempts table has RLS enabled, no client policies, and service-role-only INSERT. Sequence privileges bypass table RLS and permit sequence-state manipulation. Default sequence ACLs for the project postgres role also grant client privileges. The `supabase_admin` defaults were present in catalog metadata, but no public objects were found owned by that role in the later ownership check.

PR #186 now includes a least-privilege sequence migration. It was applied and verified on staging using a temporary sequence probe: anon/authenticated had no USAGE, SELECT, or UPDATE; service_role retained USAGE; the probe was dropped. The internal supabase_admin default remains managed by Supabase; no public sequences are currently owned by that role.

The production security gate includes direct table TRUNCATE grants, the signup-attempt sequence grants, and the postgres-owned default ACLs. Production remains untouched. An authorized operator must review/apply the postgres-owned sequence and current-table/sequence privilege migrations, then re-read effective grants. No managed-role support resolution is currently required because no public objects are owned by supabase_admin.


## Staging Pages artifact checkpoint — 2026-12-21 21:41 UTC

- Workflow [50905735709](https://github.com/aniable77/ai-squad/actions/runs/50905735709) completed successfully.
- Artifact: `combinze-staging-preview-6de896d6d8f92829ef07b622630e74a1ac083777` (artifact ID `17481024851`, 69,301 bytes, expires 2026-12-28 21:41 UTC).
- The build copied seven required static files, replaced production Supabase and Worker endpoints with staging-only endpoints, stripped canonical/OG/schema production URLs, set all four HTML pages to `noindex,nofollow`, validated the staging manifest name, and rejected remaining production identifiers.
- The artifact is a GitHub Actions build output only. It was not deployed to GitHub Pages, Cloudflare Pages, or a custom domain. The `combinze-staging.pages.dev` hostname is reserved by an empty Pages project but has no deployment, so there is no live staging site or OAuth callback target yet.
- This moves the staging frontend **build** prerequisite forward, but does not complete account/cloud-sync acceptance. The responsible operator still needs to choose a staging host, deploy only this artifact, configure the staging Auth redirect and operator-owned Google OAuth client, update only the staging Worker origin binding, and provide two controlled disposable staging identities. Production settings must remain untouched.


## Exact-source staging Worker and final CI checkpoint — 2026-12-21 21:45 UTC

- Current PR head: `196505b6b96154569e06c66a1505f41d9df9936b` (still draft, unmerged, undeployed).
- Current branch `worker.js` blob SHA: `0e612fdc639e83a5125fa70dce9fdae5e191c18b`.
- Read-only Cloudflare content comparison confirmed the active staging Worker module is byte-for-byte identical to that branch source (SHA-256 comparison matched). Active staging version: `15585531-81f1-4928-b340-144944c262e8`; runtime `staging`; Supabase URL points to `dkpxnlfzmpbszodjfljl`; D1 binding points to `902c446d-5765-4b76-a58c-6487badebb1b`; browser origin is still local-preview only.
- Exact-source live staging AI acceptance passed in workflow [50905146657](https://github.com/aniable77/ai-squad/actions/runs/50905146657): all four specialists, latest-message regression, Think-mode Qwen, real image generation, D1 usage accounting, and staged username-signup pause.
- Latest PR CI passed: frontend validation [50906011014](https://github.com/aniable77/ai-squad/actions/runs/50906011014), Chromium browser smoke [50906010524](https://github.com/aniable77/ai-squad/actions/runs/50906010524), and staging Pages artifact build [50906010538](https://github.com/aniable77/ai-squad/actions/runs/50906010538).
- The most recent Pages artifact is `combinze-staging-preview-575846ec7dfb4b30d15c5b5f41c047caea092ae4` (artifact ID `17482083287`, 69,301 bytes, expires 2026-12-28 21:42 UTC). It contains seven files; all four HTML pages have `noindex,nofollow`, and an independent archive inspection confirmed no production Supabase URL/key, Worker URL, or Pages origin remains.
- A dedicated Cloudflare Pages project named `combinze-staging` is now present in the account, with subdomain `combinze-staging.pages.dev`, but it has **zero deployments** and no custom domains. It is a direct-upload project (`source: null`, production branch `staging`). The inventory did not establish who created it; no Pages project settings were changed during this check. The project is not yet a hosted preview or OAuth callback target. Do not mark two-account cloud sync complete until the responsible operator approves deployment, configures staging Google OAuth and redirect allowlists, updates only staging Worker/Edge Function allowed origins, and supplies two controlled disposable staging identities.


## Hosting decision after artifact inspection — 2026-12-21 21:48 UTC

A read-only Cloudflare Pages list call initially returned no entries; a subsequent direct lookup found an existing empty combinze-staging project with a reserved combinze-staging.pages.dev subdomain. The validated staging ZIP was downloaded from the CI run and inspected independently: it contains exactly seven expected files; all four HTML pages have `noindex,nofollow`; no production Supabase URL/key, production Worker URL, or production Pages origin remains.

A dedicated `combinze-staging` Pages project now appears in a read-only inventory with no deployments. The inventory shows subdomain `combinze-staging.pages.dev`, `source: null`, and production branch `staging`; the origin of its creation was not established, and no Pages settings were changed in this check. No public deployment was made. The current staging Worker still allows only `http://127.0.0.1:4173`, and no staging Google OAuth client/redirect has been configured. Publishing the artifact now would create a public but only partially functional preview; enabling the Pages origin on the staging Worker would also expose the guest AI endpoint on a public host (bounded by its isolated staging D1 budget). The responsible operator should approve the Pages hostname and guest-AI exposure, then update only staging CORS/origin settings and configure staging OAuth before hosting the artifact.

This is a deliberate staging safety gate, not a failed build. The artifact remains available as a seven-day Actions artifact, and the production Pages/Worker environment remains untouched.


## Latest staging PWA artifact verification — 2026-12-21 21:49 UTC

The staging artifact was rebuilt after adding explicit staging identity and PWA cache separation. Run [50907160727](https://github.com/aniable77/ai-squad/actions/runs/50907160727) passed and uploaded artifact `combinze-staging-preview-3f38eb9ed61d32df8af1a260b3f61af5e5a9e1e5` (ID `17482044254`, 69,358 bytes, expires 2026-12-28 21:48 UTC).

The ZIP was downloaded and independently inspected:
- Exactly seven files are present.
- All four HTML pages have a `[STAGING]` browser-tab title and `noindex,nofollow`.
- All production Supabase/Worker/Pages markers are absent from the four HTML files.
- The manifest name and short name are `Combinze Staging`.
- The service worker cache is `combinze-staging-shell-v31`, distinct from the production cache name.

Current PR head `3f38eb9ed61d32df8af1a260b3f61af5e5a9e1e5` has frontend validation and the staging Pages artifact build green. Chromium browser smoke is still running. The artifact is still not hosted. No Pages project was created by this workstream; the separately discovered combinze-staging project remains empty with zero deployments.

## Final current-head verification — 2026-12-21 21:51 UTC

PR #186 remains draft, unmerged, and undeployed. Current head ec00ed936b07ff3de774ab057647be2bbfd09532 has all three checks completed successfully:
- Frontend/security validation: https://github.com/aniable77/ai-squad/actions/runs/50907657164.
- Chromium browser smoke: https://github.com/aniable77/ai-squad/actions/runs/50907657264.
- Staging Pages artifact build and validation: https://github.com/aniable77/ai-squad/actions/runs/50907657123.

The three gates above are code/CI checks only. Real provider acceptance has separately passed against the exact current PR Worker source in isolated staging; real Google OAuth and cross-device cloud sync remain open. The combinze-staging Pages project exists as an empty direct-upload host target, with a reserved pages.dev subdomain but zero deployments and no custom domains. The latest validated artifact includes staging-specific titles, manifest identity, noindex HTML, production URL/key removal, and a dedicated staging PWA cache. It is not hosted. Production remains untouched.

## Hosted staging preview operational checkpoint — 2026-12-21

A separate Cloudflare Pages project `combinze-staging` is now deployed and reachable at:
- Stable project URL: `https://combinze-staging.pages.dev`
- Deployment URL: `https://a4636c34.combinze-staging.pages.dev`

This is an isolated direct-upload Pages project with no Git integration or automatic production deployment. It hosts the PR's seven approved static files only. All HTML pages have `noindex,nofollow`, a `[STAGING]` title prefix, and no canonical production URL. Its HTML points only to the dedicated staging Supabase project and `combinze-chat-staging` Worker; production Supabase and Worker endpoint strings are rejected by the staging build validator.

The staging Worker now allows only these Origins: local preview, the stable staging Pages URL, and the current hashed staging deployment URL. The staging `username-signup` Edge Function has matching project-scoped CORS for those same origins and retains the server-side false signup flag. The production function still permits only its production Pages origin; it has not been redeployed.

Hosted staging acceptance run [50908685952](https://github.com/aniable77/ai-squad/actions/runs/50908685952) passed on PR branch head `6a59314124d374ab48fe4baa49aa338018863eb5`:
- Root, admin, status, and support pages returned HTTP 200 and noindex metadata.
- Page source contained only the staging Worker/Supabase references; production endpoints were absent.
- Worker health and `/usage` returned HTTP 200 with CORS echoing `https://combinze-staging.pages.dev`.
- Signup CORS preflight passed from the hosted staging Origin.
- Staging signup returned the expected HTTP 403 pause response with matching CORS. No user was created.

**Account acceptance remains open**: the staging frontend now has a hosted callback target, but a responsible adult/operator still needs to create a staging Google OAuth client and allowlist the exact Supabase callback/Pages URLs. Two disposable staging identities and real two-browser/cross-device sync/RLS checks have not yet been completed. The separate staging site does not change public production Pages, production Worker routes, production Supabase, or Stripe.

## Analytics checklist update — 2026-12-21

Current read-only PostHog project readback (Combinze, project 772685, US Cloud) confirms:
- `app_urls` is empty. Only an operator-confirmed domain should be allowlisted.
- `anonymize_ips` is false; PostHog can derive GeoIP fields from visitor IP data.
- `capture_console_log_opt_in` is true. Verify whether the current SDK receives console-log capture through project remote config; keep it disabled unless a documented need exists and privacy review approves it.
- `capture_performance_opt_in` is true; frontend Web Vitals capture is enabled.
- `session_recording_opt_in` is false.
- `test_account_filters` includes a `not_in` rule for cohort 766034, but `test_account_filters_default_checked` was not returned, so default-insight exclusion is unconfirmed. A direct cohort read confirms **Internal / Test users has 0 members**; its person-property rule therefore matches nobody. Revenue Analytics and Marketing Analytics separately report `filter_test_accounts=false`. Do not claim that internal/test traffic is filtered by default.
- The active project has ingested events. Frontend custom events remain limited to login method, specialist count, attachment-present, Maker-mode, and image-generation-requested; they do not include prompts, chat contents, file bytes, email, passwords, or raw IP.
- `scripts/validate-posthog-privacy.mjs` is included in required frontend CI. It checks build-time token/host placeholders, fail-closed initialization, no DOM autocapture/session recording, identity reset, and the metadata-only event allowlist.
- Production Pages workflow injects the project token from `POSTHOG_PROJECT_TOKEN` secret and the regional host from `POSTHOG_API_HOST` repository variable. The available GitHub read interface does not expose secret/variable values, so their live configuration and production event delivery were not independently verified in this round.
- The staging Pages builder does not inject PostHog credentials; staging therefore fails closed with analytics disabled. This avoids sending staging/test traffic into the production analytics project.

**Remaining operator/privacy gate:** approve and add only verified app domains to `app_urls`; decide IP anonymization; verify console-log runtime behavior and keep capture disabled unless needed; populate cohort 766034 with approved internal/test identities and verify exclusion in insights; confirm consent/disclosure and retention/deletion policy with the responsible adult/operator and qualified privacy reviewer; verify production build variable/secret presence without exposing values; then perform a controlled production pageview delivery check. No PostHog project settings, GitHub secrets/variables, or production deployment were changed by this update.

## PostHog approval-field clarification — 2026-12-21

A fresh read-only project-settings response for the active Combinze PostHog project reports `is_ai_data_processing_approved: true`. This confirms that this specific PostHog AI-data-processing approval flag is enabled. It does **not** resolve the separate analytics/privacy operator gates above: authorized app URLs remain empty, IP anonymization remains disabled, the console-log project setting remains true, but runtime collection has not been established, the configured internal/test cohort has no confirmed members, and consent/disclosure and retention/deletion decisions still require responsible operator and qualified privacy review. No PostHog settings or production configuration were changed during this check.

## PostHog privacy audit — current project readback — 2026-12-21

A fresh read-only inspection of the active Combinze PostHog project (project 772685, US ingestion host) confirms the following current settings:

- `app_urls` is empty. The previously observed `aniable77.github.io` event host is not an authorization basis; only an operator-confirmed, owned production app URL may be added.
- `anonymize_ips=false`: IP anonymization is not enabled.
- `capture_console_log_opt_in=true`: the project-level console-log setting is enabled. The reviewed frontend initialization does not explicitly set `enable_recording_console_log` or `logs.captureConsoleLogs`, and session recording is disabled; verify project remote-config behavior before claiming that console messages are actually ingested.
- `capture_performance_opt_in=true`: performance capture is enabled; the reviewed frontend baseline limits this to pageview/pageleave and Web Vitals.
- `test_account_filters` contains a `not_in` rule for cohort 766034, but the default-insight exclusion state is unconfirmed. A direct cohort read confirms **Internal / Test users has 0 members**. Its dynamic person-property rule is `$internal_or_test_user = true`; the rule currently matches nobody. Revenue Analytics and Marketing Analytics separately report `filter_test_accounts=false`. Do not claim internal/test traffic is filtered by default.
- `test_account_filters_default_checked` was not returned by the project readback, so default-insight behavior is not confirmed.
- `session_recording_opt_in=false`; keep this disabled.
- `is_ai_data_processing_approved=true` is enabled, but this is not a substitute for the separate privacy review, consent/disclosure, retention, and operator authorization decisions.

No PostHog settings were changed. No production domain was added, and no cohort members were modified. The next operator decisions are to confirm the exact owned production app URL, decide IP anonymization and verify console-log SDK/remote-config behavior (recommended privacy-minimizing posture: enable IP anonymization and keep console-log capture disabled unless a documented need justifies otherwise), and identify approved internal/test identities to add to the cohort. Verify the test-account default exclusion setting in the PostHog UI. Because these are production analytics configuration and identity changes, apply them only after explicit responsible-adult/operator approval. Do not populate the cohort with guessed identities.


## Hosted staging guest-browser acceptance — 2026-12-21

The dedicated Chromium hosted staging browser run [50909468875](https://github.com/aniable77/ai-squad/actions/runs/50909468875) passed against `https://combinze-staging.pages.dev` on PR head `33aa06caea99413e257ab2bf911b397c0ab99ab8`.

Verified on a real hosted browser session:
- Staging home page loaded with `[STAGING]` title and noindex metadata.
- User entered the real guest path through Get Started → Try Combinze without an account.
- The app workspace and composer were visible.
- At a 390 × 844 phone viewport, document width was exactly 390px (no horizontal overflow).
- A browser-side cross-origin fetch to the dedicated staging Worker's `/usage` endpoint returned HTTP 200 with the expected numeric usage and limit.
- Zero requests were made to production Pages, production Supabase, or the production Worker.
- Zero uncaught browser page errors.

This closes the hosted guest-mode/browser-launch smoke for staging. It does not close Google OAuth, two-account cloud sync, cross-device sync, or two-user RLS acceptance; those still require adult/operator-managed staging OAuth and two disposable test identities.



## Task 4 release authorization review — 2026-12-21

**Release decision: NOT AUTHORIZED.** This is a read-only release-gate review. PR #186 remains a draft and is not approved for merge or production deployment. Passing CI and isolated staging acceptance do not override the open production security, privacy, billing, and legal gates.

### Verified gate status

- **Production database privileges — BLOCKED:** Production still has client-visible privilege findings, including direct `TRUNCATE` on `public.conversations`, `public.projects`, and `public.squad_memories`, plus client privileges on `public.username_signup_attempts_id_seq`. The least-privilege table/sequence migrations and `postgres` future-object defaults were hardened only in staging. No production grant migration or privilege change was applied. The managed `supabase_admin` defaults are not a current object exposure; no public objects are owned by that role.
- **Identity and cloud-sync acceptance — OPEN:** Hosted staging guest-mode/browser smoke passed. Real staging Google OAuth, two controlled identities, cross-browser/cross-device sync, and two-user RLS acceptance are not yet complete. Staging OAuth client and redirect allowlists still require responsible operator setup.
- **PostHog privacy — OPEN:** The current project readback shows an empty `app_urls` list, `anonymize_ips=false`, `capture_console_log_opt_in=true`, session recording disabled, and an Internal / Test users cohort with zero members. Revenue Analytics and Marketing Analytics both report test-account filtering disabled. The main-branch frontend initializes PostHog automatically when a non-placeholder build token is supplied; no user-consent gate or explicit opt-out call was found. The GitHub Actions secret/variable values cannot be independently inspected through the connected read interface, so current production event delivery is not asserted as verified. No PostHog settings, cohort members, GitHub secrets, or variables were changed.
- **Billing — INACTIVE / NOT READY:** PR #1 remains a draft monthly-subscription scaffold. Its environment-specific config and mocked route tests are improved and the current frontend validation plus billing tests passed, but there is no approved pricing/product decision, customer self-service portal, server-side paid-feature enforcement, complete subscription/risk webhook handling, verified Customer-to-user ownership mapping, tax setup, or live Stripe configuration. The support page's voluntary-contribution idea is not the same as a monthly subscription product. No payments, products, prices, customers, or production billing configuration were created.
- **Privacy Notice and Terms — INTERNAL DRAFTS ONLY:** PR #144 remains open and draft. The current internal drafts reflect the verified analytics and billing findings, but legal operator/contact, jurisdiction, age/guardian approach, consent model, provider terms/subprocessors, retention/deletion commitments, content license, consumer-rights terms, and final legal approval remain unresolved. They are not in the public Pages allowlist and must not be published or treated as effective terms.
- **Production deployment boundary — UNCHANGED:** No PR was merged. No production Pages or Worker deployment, production Supabase migration/privilege change, production OAuth update, payment activation, PostHog configuration mutation, or production user-data change was performed.

### Authorization conditions

A responsible adult/operator must coordinate the production `postgres` grant/default-privilege remediation, complete the remaining isolated staging identity/sync acceptance, approve the PostHog privacy and consent configuration, decide the actual billing model and any merchant/tax requirements, and complete qualified privacy/legal review of the audience and final policies. The managed `supabase_admin` defaults are not a current schema blocker because no public objects are owned by that role. Only after those reviews and documented operator authorization should the release checklist be reevaluated.

This review is a **release hold**, not a launch approval. Do not merge or deploy PR #186 while the above gates remain open.


### PR branch synchronization check — 2026-12-21

A GitHub compare of `main` against `polish/first-public-beta-ui` reports the beta branch as diverged: **284 commits ahead and 2 commits behind main** at the time of review. GitHub's PR metadata currently reports `mergeable=false`. Before any eventual merge review, the branch must be synchronized with current `main`, any conflicts resolved, and the complete required checks rerun on the resulting head. This synchronization was not attempted during the release-authorization review.


## Task 4 final go/no-go refresh — 2026-12-21

This is the current checkpoint after the PostHog, billing, and Privacy/Terms reviews. It supersedes stale status wording above where noted. **Decision remains: NO-GO.** This is documentation only; no production release, configuration change, migration, payment activation, or policy publication is authorized by this checkpoint.

### Current pull-request state

- **PR #186 — first public beta:** https://github.com/aniable77/ai-squad/pull/186 remains open, draft, unmerged, and GitHub currently reports `mergeable=false`. Its current head at this checkpoint is `7604e388b80beed85462fec455c2f1043efcde78`.
- A fresh GitHub compare reports the beta branch as **288 commits ahead and 2 commits behind** `main`, status `diverged`. The current base head is `2a26e4f0e3b2f80a3589a30d12a65d621609b134`. Do not attempt a blind merge. Synchronize deliberately, resolve conflicts, re-run the full check suite on the reconciled head, and repeat release review before any merge decision.
- No workflow run was returned for the current PR #186 head `7604e388b80beed85462fec455c2f1043efcde78`. Earlier successful hosted staging/browser checks are historical evidence for their exact earlier commit only; do not describe them as checks of this current head.
- **PR #1 — billing scaffold:** https://github.com/aniable77/ai-squad/pull/1 remains open, draft, and unmerged. The isolated mocked billing route tests and frontend validation passed on its current head `dabc77295d4f11a23f2e4c8969ed94d0d54e568e`; billing workflow runs include [50911774001](https://github.com/aniable77/ai-squad/actions/runs/50911774001) and [50911763139](https://github.com/aniable77/ai-squad/actions/runs/50911763139), and frontend validation [50911774025](https://github.com/aniable77/ai-squad/actions/runs/50911774025). These are mocked/code-level checks, not real Stripe sandbox or Supabase database acceptance.
- **PR #144 — Privacy & Terms:** https://github.com/aniable77/ai-squad/pull/144 remains open, draft, and unmerged. Both legal documents are internal review drafts, outside the explicit Pages public-file allowlist. Legal/operator placeholders and qualified review remain outstanding.

### Updated PostHog privacy interpretation

- The connected project readback shows `capture_console_log_opt_in=true`; this confirms the project setting, **not that browser console messages are definitely being ingested**. The reviewed browser initialization does not explicitly set `enable_recording_console_log` or `logs.captureConsoleLogs`, and session recording is disabled. Verify remote-config/runtime behavior before describing console capture as active or absent. Keep it disabled unless a documented, reviewed need exists.
- The project has a `not_in` rule referencing cohort 766034, but `test_account_filters_default_checked` was not returned. The cohort contains zero members, and Revenue Analytics and Marketing Analytics both have `filter_test_accounts=false`. Do not claim test traffic is currently excluded by default.
- `app_urls` remains empty, IP anonymization remains off, and the browser source has no consent-state gate or explicit opt-out implementation. The current token/host configuration guard is not a user-consent mechanism. The PostHog AI-processing approval flag does not replace the service's own privacy/consent review.
- No PostHog settings, cohort members, GitHub secrets, or repository variables were changed.

### Updated billing and Privacy/Terms findings

- PR #1 now contains environment-specific billing configuration, restricted-key validation, path-preserving return URLs, explicit subscription-table grants plus RLS, a mocked route test suite, and a dedicated CI workflow. The test suite covers configuration failures, authenticated checkout, redirect construction, invalid/valid webhook signatures, timestamp validation, and migration privilege assertions. The migration remains unapplied. There is still no approved pricing/product model, customer portal, server-side entitlement enforcement, complete invoice/risk webhook handling, verified Customer-to-user ownership mapping, robust event-ledger reconciliation, tax setup, or real sandbox acceptance. Billing remains inactive and is not needed to open the free-first beta.
- PR #144 remains internal-only. The privacy notice and terms still need an adult operator to supply verified operator/contact/jurisdiction information, decide age/guardian policy and consent, verify provider/subprocessor and retention details, define tested data access/deletion/export procedures, approve the user-content license and consumer terms, and obtain qualified legal/privacy review. Do not publish or present them as effective terms.

### Release authorization result

**NOT AUTHORIZED.** The production Supabase table/sequence privilege findings and `postgres` default-ACL issue remain unresolved in production; fixes were applied only to isolated staging. The managed `supabase_admin` defaults are not a current object exposure because there are no public objects owned by that role. Real staging Google OAuth, two-identity sync, cross-device behavior and adversarial two-user RLS acceptance remain open. PostHog consent/privacy and project configuration decisions remain open. Legal approval is absent. This was a historical snapshot; see the current PR/head and CI checkpoint below.

No production Pages or Worker deployment, production Supabase migration or privilege change, production OAuth update, PostHog mutation, Stripe activation/payment, or user-data change was performed. Do not merge or deploy PR #186 until every blocking security, staging, privacy, legal, and current-head CI condition has been satisfied and the responsible adult/operator has explicitly authorized the release.


## Task 4 follow-up — consent-first PostHog implementation verified in CI — 2026-12-21

This section supersedes the earlier statement that the beta branch had no consent gate. It records the proposed code and CI evidence only; it does not authorize production analytics or release.

### PostHog consent-first change on PR #186

The open draft beta branch now includes:
- PostHog initialized opted out by default (`opt_out_capturing_by_default: true`), with automatic pageview capture disabled.
- A first-visit **Optional analytics** choice with Allow and No thanks. A new visitor who makes no choice or declines stays opted out.
- Manual pageview emission only after an Allow choice, with a one-shot guard to prevent a duplicate pageview if the SDK finishes loading at the same time as the visitor's choice.
- A Settings control to enable or withdraw analytics later.
- Signed-in identity calls only after consent. On sign-out, the old PostHog identity is reset and the saved consent choice is reapplied; on withdrawal, identity reset happens before the opt-out is persisted.
- Unused PostHog feature-flag requests disabled. Session recording and DOM autocapture remain disabled.
- Consent wording that discloses PostHog may process IP data to infer approximate location. The project still reports `anonymize_ips=false`; do not describe analytics as anonymous or location-free.

The stored consent choice is origin-local in browser localStorage, not shared automatically across devices or unrelated hostnames. Staging continues to fail closed without PostHog credentials.

### Verification on code head

The exact consent implementation code head `500134a23b7340e2c9e66caa45b39c7b9466452f` passed:
- Frontend / privacy / security validation: [run 50915323860](https://github.com/aniable77/ai-squad/actions/runs/50915323860).
- Chromium browser smoke: [run 50915323985](https://github.com/aniable77/ai-squad/actions/runs/50915323985).
- Isolated staging Pages artifact build and validation: [run 50915323761](https://github.com/aniable77/ai-squad/actions/runs/50915323761).

The Chromium test uses a synthetic PostHog client and blocks PostHog network traffic. It verifies the first-visit no-choice state, explicit decline, enabling analytics from Settings, and later withdrawal, including the reset-then-opt-out order. It does not send real analytics. The staging artifact is validation-only and was not deployed. Later documentation-only commits record this evidence; no application code changed after the tested code head in this note.

### Remaining PostHog operator/privacy gates

The consent implementation does not itself close the whole PostHog release gate:
- The production `main` build has not received this PR change; PR #186 remains open, draft, and unmerged.
- `app_urls` remains empty and only a verified, operator-owned app origin may be added.
- IP anonymization remains off; the responsible operator/privacy reviewer must decide whether to enable it.
- `capture_console_log_opt_in=true` remains a project setting; runtime console collection remains unconfirmed and should stay off unless a documented need is reviewed.
- Cohort 766034 still has zero members; default insight filtering remains unconfirmed, and Revenue/Marketing Analytics filtering is disabled.
- The actual consent approach, audience/age treatment, retention, provider terms, and final disclosure still require responsible adult/operator and qualified privacy review.

### Current release boundary

PR #186 was open and draft at the verified code head. GitHub's branch compare reported **312 commits ahead and 0 behind** `main`, and GitHub reported the PR as mergeable. Mergeability and green CI do not equal release authorization. The production Supabase table/sequence permission findings and `postgres` default-ACL issue remain unresolved; no public objects are owned by `supabase_admin`, so its managed defaults are not a current object exposure. Real staging Google OAuth, two-identity cloud sync, and adversarial two-user RLS acceptance remain outstanding; and legal approval is still absent.

**Release decision: NO-GO.** No production Pages or Worker deployment, production Supabase migration/privilege change, OAuth update, PostHog project mutation, Stripe activation/payment, or production user-data operation was performed. Do not merge or deploy PR #186 until all blocking security, staging, privacy, legal, and responsible-operator approval conditions are satisfied.


## Fresh production/staging privilege verification and current branch checkpoint — 2026-12-21

This read-only checkpoint supersedes earlier broad wording about which client roles retain direct privileges. It is based on fresh `has_table_privilege`, `has_sequence_privilege`, table-owner, and `pg_default_acl` queries against both the production and staging projects. No SQL, grant, migration, project setting, or production resource was changed.

### Exact effective privileges

**Production project `xijmhboevhtjqlirdsoc`:**

- `public.conversations` and `public.projects`: `authenticated` can TRUNCATE, REFERENCES, and TRIGGER in addition to normal owner-scoped row CRUD. `anon` does not have those direct table grants in this readback.
- `public.squad_memories`: both `anon` and `authenticated` have SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, and TRIGGER. Row-level security does not constrain TRUNCATE/REFERENCES/TRIGGER; this is the highest-priority direct table-grant exposure.
- `public.admin_members`: authenticated SELECT only; anon has no direct table grant.
- `public.app_control`: anon SELECT and authenticated SELECT/UPDATE; no other client table privileges appeared in this check.
- `public.username_signup_attempts`: no direct anon/authenticated table privilege appeared. Its RLS-enabled/no-client-policy finding is intentional and service-role-only.
- `public.username_signup_attempts_id_seq`: anon and authenticated both still have USAGE, SELECT, and UPDATE.

**Staging project `dkpxnlfzmpbszodjfljl`:**

- `conversations`, `projects`, and `squad_memories` are postgres-owned. Authenticated has SELECT/INSERT/UPDATE/DELETE only; anon has no direct privileges. TRUNCATE/REFERENCES/TRIGGER are false for both client roles.
- `admin_members` is authenticated SELECT only. `app_control` permits anon SELECT and authenticated SELECT/UPDATE.
- `username_signup_attempts` and public sequences are absent in the current staging snapshot, so this readback cannot claim live sequence-table equivalence for the signup rate-limit table.

### Default privileges

- Production postgres-owned public table and sequence defaults still include broad anon/authenticated grants. The prepared migrations revoke those defaults for objects created by postgres, but they have not been applied in production.
- Staging postgres-owned defaults now show no anon/authenticated table or sequence grants.
- The internal `supabase_admin` default ACL contains broad client table and sequence privileges in catalog metadata, but a fresh ownership query found zero public objects owned by that role in both projects. It is not a current application-object exposure. Do not use SET ROLE, privilege escalation, or a project migration to alter it; keep extensions out of `public` where possible.

**Production remains a release blocker.** The prepared table and sequence migrations were applied only to staging. Production still requires authorized `postgres`-owned table/sequence grant and default-privilege remediation, followed by effective-privilege verification. No managed-role platform resolution is currently required because no public objects are owned by `supabase_admin`. Do not merge/deploy while the production grants remain unsafe.

### Current branch and CI evidence

- PR #186 remains open, draft, and unmerged; GitHub reports it mergeable.
- The current branch comparison reports **324 commits ahead and 0 behind** `main`; main is the branch base.
- On application-code head `4f163edef04aaffb1fdde0a65b3d1694e4ffb972`, frontend validation passed (run [50916248354](https://github.com/aniable77/ai-squad/actions/runs/50916248354)) and isolated staging artifact validation passed (run [50916248080](https://github.com/aniable77/ai-squad/actions/runs/50916248080)). The Chromium browser smoke (run [50916248004](https://github.com/aniable77/ai-squad/actions/runs/50916248004)) was still in progress when this note was written.
- Hosted staging guest-browser acceptance passed on earlier code head `15ef3eec155a3d4757fda02412e969f6be74bff7` (run [50916142072](https://github.com/aniable77/ai-squad/actions/runs/50916142072)). This verifies the hosted guest path only; it is not Google OAuth, two-account cloud sync, or adversarial RLS acceptance.
- PR #186 has continued to advance while CI runs. Check the exact current head and its required workflows again before treating any code as fully validated. Do not attach a green result from an earlier SHA to a later commit.

### Release decision

**NO-GO.** Production privilege remediation/platform resolution, staging OAuth and two-identity sync/RLS acceptance, PostHog project and legal/privacy approvals, and qualified legal/operator sign-off remain open. No production deployment or production database/settings mutation was performed.


## Consent-first analytics implementation and final beta checkpoint — 2026-12-21

This refresh supersedes the earlier launch-note wording that described the beta consent flow as only an SDK initialized in an opted-out state. The current beta proposal is stronger: **before an explicit Allow choice or a previously stored grant, it does not initialize PostHog or request the external PostHog SDK asset at all.**

### Exact code verification

The consent-first implementation passed all three required code checks on application-code head `d3ca60dd7e2f753f0354c028b7b95c52b2ca6bc1`:

- Frontend validation: [run 50917820623](https://github.com/aniable77/ai-squad/actions/runs/50917820623) — passed.
- Isolated staging Pages artifact build and validation: [run 50917820568](https://github.com/aniable77/ai-squad/actions/runs/50917820568) — passed; CI artifact only, not deployed.
- Chromium browser smoke: [run 50917820610](https://github.com/aniable77/ai-squad/actions/runs/50917820610) — passed.

The browser suite verifies that a first-time visitor receives no PostHog initialization, asset request, capture call, or event before a choice; No thanks leaves the SDK unloaded; later Settings opt-in loads the SDK and sends the first manually triggered pageview; Settings withdrawal disables capture; and storage-write/removal failure cannot override the in-memory denial during the current session. It also checks consent reapplication on sign-out, URL query/fragment removal for all five PostHog URL properties using synthetic OAuth-like values, and the disabled SDK console-capture paths. The browser uses a synthetic PostHog client and blocks external PostHog network traffic; **no real PostHog events were sent**.

A later documentation-only commit updated the privacy inventory with these findings. At this checkpoint PR #186 is at `baa352e005fb35ad6db565e2715334de2600f5ea`; that commit documents the already-verified `d3ca60d...` code head and does not change the tested frontend or browser-smoke source.

### Current PR and release boundary

- PR #186 remains open, draft, unmerged, and reported mergeable by GitHub: https://github.com/aniable77/ai-squad/pull/186
- The beta branch compare reports **348 commits ahead and 0 behind** `main`. The branch is synchronized with its base; the large ahead count is accumulated beta work, not an instruction to merge automatically.
- No PR was merged. No production Pages or Worker deployment, production Supabase migration/grant change, staging or production OAuth update, PostHog project setting change, Stripe activation, or production user-data mutation was performed.

### Remaining hard release blockers

1. **Production database privileges:** the direct production readback still shows authenticated TRUNCATE/REFERENCES/TRIGGER on `conversations` and `projects`, broad direct client privileges including TRUNCATE on `squad_memories`, and anon/authenticated USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`. Production `postgres`-owned default ACLs remain broad. Staging has the prepared least-privilege defaults/tables. A fresh ownership query found zero public objects owned by `supabase_admin` in either project, so that managed default ACL is not a current object exposure.
2. **Account acceptance:** the hosted staging guest-browser path has passed on earlier verified heads, but staging Google OAuth is not configured/verified and the project has zero Auth users. Two disposable identities, cross-browser/cross-device cloud sync, and adversarial two-user RLS acceptance remain open.
3. **PostHog production project configuration:** `app_urls` remains empty, IP anonymization remains off, the project console-log setting remains true (both SDK console paths are explicitly disabled by proposed code), cohort 766034 has zero members, default-insight exclusion is unconfirmed, and Revenue/Marketing Analytics test filtering is disabled. The production app still does not have the consent-first code until PR #186 is approved and deployed.
4. **Privacy and legal approval:** PR #144 remains draft-only. Operator identity/contact, jurisdiction, audience/age treatment, guardian-consent approach, privacy basis and disclosures, provider terms/subprocessors, retention, deletion/export support, user-content license, consumer terms, and qualified legal/privacy review are still outstanding.
5. **Billing remains inactive:** PR #1 is a separate monthly-subscription prototype and not part of the free-first beta release gate.

**Release decision: NO-GO.** The latest consent code is validated in CI and a synthetic Chromium run, but production database security, real staging account acceptance, production PostHog project settings, and legal/operator approvals remain blockers. No production settings or deployments were changed during this checkpoint.


## PostHog deferred-load consent gate and current release checkpoint — 2026-12-21

This update supersedes earlier notes that described the beta branch as initializing PostHog before consent. It records the proposed PR source and its CI evidence only; it does not authorize enabling production analytics or launching Combinze.

### Consent-first behavior now proposed on PR #186

- Before consent is granted, the browser does **not call `posthog.init()` and does not request the external PostHog SDK asset**. The loader function is defined but only called after an explicit Allow choice or a previously saved `granted` choice.
- A first-time visitor sees an optional analytics choice only after entering the workspace and dismissing the intro/onboarding. No choice and No thanks both keep analytics off. The origin-local choice can be changed later in Settings.
- After Allow, the SDK initializes with event capture and persistence opted out by default, then the SDK's `opt_in_capturing()` enables them. Automatic pageview capture remains off; one manual pageview is sent after consent and identity initialization.
- The source explicitly disables Session Replay console-log capture and Logs console autocapture; DOM autocapture, Session Replay, and feature-flag requests remain disabled.
- The `before_send` hook strips query strings and URL fragments from `$current_url`, `$initial_current_url`, `$session_entry_url`, `$referrer`, and `$initial_referrer`, while preserving paths and reviewed custom metadata. URL hashes are not captured.
- Sign-in identity is only sent after consent. On withdrawal or sign-out, identity is reset and the saved choice is reapplied.

### Verification

The exact application-code head `d3ca60dd7e2f753f0354c028b7b95c52b2ca6bc1` passed:
- Frontend validation: [run 50917820623](https://github.com/aniable77/ai-squad/actions/runs/50917820623).
- Isolated staging Pages artifact build and validation: [run 50917820568](https://github.com/aniable77/ai-squad/actions/runs/50917820568).
- Chromium browser smoke: [run 50917820610](https://github.com/aniable77/ai-squad/actions/runs/50917820610).

The Chromium test uses a synthetic PostHog client and blocks PostHog traffic. It verifies zero SDK initialization and zero external asset/API requests before consent, no SDK initialization after declining, one SDK initialization and a pageview after explicit Allow, subsequent Settings withdrawal, URL-query/fragment sanitization, disabled console capture, and the broader existing browser smoke suite. It does not send any real PostHog event or verify production delivery.

The current PR #186 head is `47ec54e0bb074f10703773147f0be0147e238412`; its latest change after that tested application-code head was documentation-only. On the current head, frontend validation [run 50918137295](https://github.com/aniable77/ai-squad/actions/runs/50918137295) and staging artifact validation [run 50918137231](https://github.com/aniable77/ai-squad/actions/runs/50918137231) have passed; Chromium browser smoke [run 50918137196](https://github.com/aniable77/ai-squad/actions/runs/50918137196) was still in progress when this note was written.

### Remaining PostHog operator/privacy gates

- The live project still reports `app_urls=[]`; only an adult operator-confirmed app origin may be allowlisted.
- `anonymize_ips=false`; decide whether to enable IP anonymization with the qualified privacy reviewer.
- The project setting `capture_console_log_opt_in=true` has not been changed. The beta SDK explicitly sets both client-side console-capture paths to false; the operator should still disable the project setting as defense in depth.
- The internal/test cohort 766034 still has zero members; its default-insight filtering state is unconfirmed, and Revenue/Marketing Analytics filtering remains disabled.
- The consent model, age/guardian approach, disclosure wording, data retention, provider terms, and lawful basis remain subject to adult operator and qualified privacy review.
- No PostHog project setting, cohort, GitHub secret, repository variable, or production deployment was changed.

### Current PR and release state

- PR #186 remains **open, draft, unmerged**, and GitHub currently reports it as mergeable. The beta branch is **349 commits ahead and 0 behind** `main` at this checkpoint.
- PR #1 remains open and draft. Billing is still an inactive prototype and is not needed for the free-first beta.
- PR #144 remains open and draft. Privacy Notice and Terms remain internal review drafts, are excluded from the public Pages allowlist, and are not approved legal policies.
- Production Supabase table/sequence privilege findings and the `postgres` default-ACL issue remain unresolved in production. Fixes exist only in isolated staging. The managed `supabase_admin` defaults are not a current object exposure because no public objects are owned by that role. Real staging Google OAuth, two controlled identities, cross-device sync, and adversarial two-user RLS acceptance remain open.

**Release decision: NO-GO.** Consent-first source code and green CI do not close production database security, staging identity/sync, privacy configuration, legal review, or adult-operator authorization. No production Pages/Worker deployment, production Supabase migration or grant change, OAuth update, PostHog setting mutation, Stripe activation/payment, or user-data operation was performed. Do not merge or deploy PR #186 until all blockers are closed and the responsible adult/operator explicitly authorizes release.


## Supabase managed-role default ACL clarification — 2026-12-21

This section corrects earlier statements in the release notes that grouped the managed `supabase_admin` default ACL with the current production table exposure.

Supabase's Knowledge Base article (updated 2026-11-04) explains that `supabase_admin` defaults apply **only to objects that `supabase_admin` creates in `public`**, not to project objects created by `postgres`. The article also confirms that project `postgres` cannot change the managed role's defaults and that `SET ROLE`/membership workarounds are unsupported:
https://supabase.com/kb/troubleshooting/cant-change-the-default-privileges-of-supabase_admin-in-the-public-schema-448af9

A fresh read-only ownership query returned **zero `public` objects owned by `supabase_admin` in both current projects** (production and staging). Accordingly, the managed-role default ACL is **not a current release blocker on its own**. Do not attempt to change the managed role's defaults. Treat it as a future extension-installation guardrail: keep extensions out of `public` when possible and re-check any future `supabase_admin`-owned objects.

The production release blocker remains the **project `postgres`** default ACL and already-existing effective privileges:
- Production's `postgres` default table/sequence ACLs still grant broad rights to `anon` and `authenticated`.
- Production `authenticated` still has TRUNCATE/REFERENCES/TRIGGER on `conversations` and `projects`; both `anon` and `authenticated` have broad SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER on `squad_memories`.
- Both client roles still have USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`, while the table itself has no direct client grants.

The table/sequence migrations remain applied only to staging; production has not been modified. The responsible adult/operator must authorize and coordinate production remediation, then repeat the exact effective-privilege checks. No production SQL or project configuration was changed for this clarification.


## Production database privilege recheck — exact effective grants — 2026-12-21

A fresh read-only SQL query against the production Supabase project confirms the separate database security gate remains critical:

- `has_table_privilege('anon', 'public.squad_memories', 'TRUNCATE') = true`.
- `has_table_privilege('authenticated', 'public.squad_memories', 'TRUNCATE') = true`.
- Both `anon` and `authenticated` also have effective `DELETE` on `public.squad_memories`.
- Both `anon` and `authenticated` have effective `USAGE` and `UPDATE` on `public.username_signup_attempts_id_seq`.

A read-only `pg_default_acl` inspection for owner `supabase_admin` confirms broad defaults remain in schema `public` as catalog metadata:
- Tables (`defaclobjtype='r'`): default ACL contains `arwdDxtm` for `anon`, `authenticated`, and `service_role` (alongside `postgres`).
- Sequences (`defaclobjtype='S'`): default ACL contains `rwU` for `anon`, `authenticated`, and `service_role`.
- Functions (`defaclobjtype='f'`): default ACL contains `X` (EXECUTE) for `anon`, `authenticated`, and `service_role`.

**Ownership qualification added by a later read-only check:** the catalog query found zero public tables, sequences, views, or functions owned by `supabase_admin` in either production or staging. Supabase documents that these managed-role defaults apply only to objects created by that role, not to project objects owned by `postgres`. Therefore, the metadata above does not identify a current application-object exposure and is not itself a release blocker. Do not attempt to alter `supabase_admin` defaults or elevate privileges. Keep extension-created objects out of `public` where possible and re-check ownership if future objects appear.

The confirmed effective application-object issue remains the existing production table and sequence grants described above, plus the broad `postgres` default ACL for future project-owned public tables/sequences. The least-privilege staging migrations remain staging-only.

This inspection was read-only. No production grant, default ACL, migration history, row, user, secret, function, or Worker was changed. **Production database privilege remediation remains a separate critical release gate.**


## Fresh production/staging privilege and release verification — 2026-12-21

This read-only checkpoint supersedes earlier privilege wording and records the latest exact release state. No SQL writes, migrations, project setting changes, or production operations were performed.

### Effective privilege comparison

Fresh `has_table_privilege`, `has_sequence_privilege`, `pg_default_acl`, object-owner, and RLS-policy reads were run against production `xijmhboevhtjqlirdsoc` and staging `dkpxnlfzmpbszodjfljl`.

**Production still has direct client privilege exposure:**
- `authenticated` has normal row CRUD plus `TRUNCATE`, `REFERENCES`, and `TRIGGER` on `public.conversations` and `public.projects`.
- Both `anon` and `authenticated` have SELECT/INSERT/UPDATE/DELETE plus `TRUNCATE`, `REFERENCES`, and `TRIGGER` on `public.squad_memories`.
- Both client roles have USAGE/SELECT/UPDATE on `public.username_signup_attempts_id_seq`.
- Production `postgres` default ACLs still grant broad privileges on future public tables and sequences to `anon` and `authenticated`.
- `public.username_signup_attempts` itself has no direct client table grants. Its RLS-enabled/no-policy state remains intentional because the signup Edge Function uses the server-side service-role path.

**Staging has the expected least-privilege state:**
- `authenticated` has SELECT/INSERT/UPDATE/DELETE only on `conversations`, `projects`, and `squad_memories`; anon has no direct grants.
- Client TRUNCATE/REFERENCES/TRIGGER are false on those user-data tables.
- `admin_members` is authenticated SELECT only; `app_control` remains anon SELECT and authenticated SELECT/UPDATE.
- The staging snapshot has no public signup-attempt sequence, so it does not provide a live counterpart check for the production `username_signup_attempts_id_seq`.

### RLS policy preservation

Both environments report RLS enabled on `conversations`, `projects`, `squad_memories`, `admin_members`, and `app_control`; production also has RLS enabled on `username_signup_attempts`.

The current policies preserve:
- owner-scoped SELECT/INSERT/UPDATE/DELETE for conversations, projects, and Squad Memories, with both USING and WITH CHECK on UPDATE;
- authenticated self-read for admin membership;
- public emergency-status SELECT and admin-scoped UPDATE for `app_control`.

The prepared privilege migrations revoke/re-grant table privileges only; they do not drop or rewrite these RLS policies.

### Migration history and Supabase security checks

- Production migration history does **not** contain `20261221203113_harden_public_table_privileges` or `20261221214126_harden_public_sequence_privileges`.
- Staging migration history contains both hardening migrations.
- Current Supabase production security issues are: one warning, **Leaked Password Protection Disabled**, and one informational finding for `username_signup_attempts` having RLS with no client policy (intentional service-role-only access).
- Staging reports no current security issues.
- The read-only ownership query reports **zero public relations owned by `supabase_admin` in both production and staging**. Its default ACL is a future object-creation guardrail, not a current application-object exposure. Do not attempt to alter that managed role's defaults. The current production blocker is the project `postgres` default ACL plus the existing table/sequence grants listed above.

### Current beta PR and tests

- PR #186 is open, draft, unmerged, and GitHub reports it mergeable. Current head: `c269562d7ce9c882551e2ebe6d35449cbc286e54`.
- Branch compare: **355 commits ahead, 0 behind** `main` (main head `2a26e4f0e3b2f80a3589a30d12a65d621609b134`).
- The application-code head containing consent-deferred PostHog initialization, URL sanitization, explicit console-capture disable, and current-consent checks on all custom analytics events is `91673c70a6882a7917e014295dc9eefa9c67f579`.
- The compare from `91673c70a6882a7917e014295dc9eefa9c67f579` to current PR head `c269562d7ce9c882551e2ebe6d35449cbc286e54` contains only documentation changes to `LAUNCH_READINESS.md` and `SECURITY_REVIEW.md`.
- Current PR-head CI all passed: frontend validation [run 50918671016](https://github.com/aniable77/ai-squad/actions/runs/50918671016), isolated staging artifact build/validation [run 50918671027](https://github.com/aniable77/ai-squad/actions/runs/50918671027), and Chromium browser smoke [run 50918671069](https://github.com/aniable77/ai-squad/actions/runs/50918671069).
- The tested app's consent browser test uses a mock PostHog client and blocks external PostHog requests. It proves the SDK is not initialized and its external asset is not requested before consent; decline keeps it unloaded; explicit Allow initializes it and sends one pageview; custom events require a current granted choice. This is code-level evidence, not a live PostHog event-delivery test.

### Release consequence

**NO-GO remains in effect.** The current production table/sequence grants and `postgres` default ACL remain unresolved. The hardening migrations have only been applied to staging. Real staging Google OAuth, two-account/cross-device sync, and adversarial two-user RLS acceptance remain open. PostHog project settings, consent wording/age approach, and retention still require responsible adult/operator and qualified privacy review. PR #144 remains draft/unapproved; PR #1 remains draft/inactive and is not needed for the free-first beta.

No production migration, privilege change, OAuth update, PostHog setting mutation, Pages/Worker deployment, payment activation, or user-data operation was performed.


## Latest exact release verification — 2026-12-21

This is the latest read-only verification for PR #186. It supersedes earlier status wording where noted.

### Beta branch and CI

- PR #186 head: `0bb72a08358c9347baee17fea524dccbb83d231b`; open, draft, unmerged, and GitHub reports mergeable.
- Compare against `main`: **355 commits ahead, 0 behind**; status `ahead`.
- Current-head frontend validation passed: [run 50918671016](https://github.com/aniable77/ai-squad/actions/runs/50918671016).
- Current-head isolated staging Pages artifact validation passed: [run 50918671027](https://github.com/aniable77/ai-squad/actions/runs/50918671027).
- Current-head Chromium browser smoke passed: [run 50918671069](https://github.com/aniable77/ai-squad/actions/runs/50918671069).
- The current application-code SHA is `91673c70a6882a7917e014295dc9eefa9c67f579`. Comparing that code SHA with the current PR head shows only documentation changes to `LAUNCH_READINESS.md` and `SECURITY_REVIEW.md`. The consent-first app code is therefore unchanged since its passing frontend, Chromium, and staging artifact checks. Hosted staging guest-browser acceptance also passed on that code revision: [run 50918539496](https://github.com/aniable77/ai-squad/actions/runs/50918539496).

### Fresh production database security readback

The current read-only effective privilege and default ACL query confirms:
- `authenticated` still has `TRUNCATE`, `REFERENCES`, and `TRIGGER` on `conversations` and `projects`, in addition to normal CRUD.
- Both `anon` and `authenticated` still have SELECT/INSERT/UPDATE/DELETE plus `TRUNCATE`, `REFERENCES`, and `TRIGGER` on `squad_memories`.
- Both client roles still have USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`.
- Production `postgres` default ACLs still grant broad client privileges on future public tables and sequences.
- These findings remain the production database release blocker. The table and sequence hardening migrations are present and applied in staging only; production migration history does not contain either hardening migration.

Staging currently reports the intended least-privilege table grants and narrowed `postgres` defaults for tables/sequences. It has no equivalent `username_signup_attempts` table/sequence in its current schema, so the exact production rate-limit sequence cannot be validated by that staging snapshot.

### RLS and function authorization readback

- RLS is enabled on the current application tables in production and staging.
- Conversations, projects, and Squad Memories retain owner-scoped SELECT/INSERT/UPDATE/DELETE policies. UPDATE policies include both USING and WITH CHECK.
- Admin membership remains authenticated self-read only; emergency status remains public SELECT with admin-scoped UPDATE.
- The current production public-function audit found **zero SECURITY DEFINER functions executable by anon or authenticated**. `combinze_admin_overview`, `reserve_username_signup_attempt(text)`, and `rls_auto_enable()` are SECURITY DEFINER but service-role-only. `combinze_is_admin()` is SECURITY INVOKER and authenticated-executable.
- The current default function ACL for future `postgres`-owned public functions still includes client EXECUTE. No current SECURITY DEFINER function is exposed through that ACL; treat this as a future-function guardrail and explicitly review/grant any new public RPC rather than adding blanket access.
- The current Supabase production security checks show one warning: leaked-password protection is disabled. There is also one informational no-policy finding for `username_signup_attempts`, whose service-role-only access is intentional. Staging currently reports no security issues.
- There are zero `supabase_admin`-owned public relations in either project. Its managed-role default ACL is not a current object exposure and must not be altered via project SQL or role escalation.

### Release decision

**NO-GO remains in effect.** Production table/sequence grants and `postgres` default privileges remain unresolved. The exact production migration and post-migration query sequence must be authorized by the responsible adult/operator. Staging Google OAuth, two disposable identities, cross-device sync, and adversarial two-user RLS acceptance remain open. PostHog operator settings, audience/consent and retention decisions, and qualified Privacy/Terms review remain open. Billing remains inactive and is not needed for the free-first beta.

No production SQL, migration, table grant, sequence grant, PostHog setting, OAuth configuration, Pages/Worker deployment, payment configuration, or user data was changed during this verification.


## Latest database ACL and migration-history reconciliation — 2026-12-21

This section supersedes earlier statements that the managed `supabase_admin` default ACL is an active production blocker and earlier descriptions that omitted the `MAINTAIN` grants. It is read-only evidence; no production SQL was run.

**Fresh production effective-grant matrix:**
- `authenticated` has SELECT/INSERT/UPDATE/DELETE plus TRUNCATE/REFERENCES/TRIGGER/MAINTAIN on `public.conversations` and `public.projects`.
- Both `anon` and `authenticated` have SELECT/INSERT/UPDATE/DELETE plus TRUNCATE/REFERENCES/TRIGGER/MAINTAIN on `public.squad_memories`.
- `anon` has SELECT only plus MAINTAIN on `public.app_control`; `authenticated` has SELECT/UPDATE plus MAINTAIN there.
- `authenticated` has SELECT only on `public.admin_members`; `anon` has no direct grant.
- Neither `anon` nor `authenticated` has direct privileges on `public.username_signup_attempts`.
- Both client roles still have USAGE/SELECT/UPDATE on `public.username_signup_attempts_id_seq`.
- All six tables are `postgres`-owned and RLS-enabled. Existing row policies remain owner-scoped and unchanged.

The extra TRUNCATE/REFERENCES/TRIGGER/MAINTAIN grants are SQL-level privileges and do not prove that an anonymous visitor can invoke those operations through the normal Data API. They remain excessive privileges on client roles; in particular, RLS does not constrain TRUNCATE.

**Staging comparison:** the table hardening migration has been applied to staging. Effective privileges for anon/authenticated show no TRUNCATE/REFERENCES/TRIGGER/MAINTAIN on the five app tables currently present. The signup-attempt table and sequence are absent from the staging schema, so there is no staging equivalent for the production sequence readback. Staging `postgres` default table/sequence ACLs are narrowed.

**Migration consistency:** staging records sequence hardening version `20261221214126`; the repository file is now `20261221214126_harden_public_sequence_privileges.sql`, with SQL matching the staging `schema_migrations.statements` record. The previous mismatched `20261221214000` filename has been removed, and the static sequence validator points to the applied version. Production migration history still does not include either the table or sequence hardening migration.

**Managed role:** the catalog ownership query found zero `supabase_admin`-owned public objects in both projects. Its managed default ACL is not a current object exposure; do not attempt role escalation or change that internal role. Treat it only as future extension-placement hygiene.

### Exact-head status at time of this update

- PR #186 remains open, draft, unmerged, and GitHub reports it mergeable; branch compare is 365 commits ahead and 0 behind `main`.
- On current code head `7b534519792dedaca429c644418ef423c9411f57`, frontend validation passed [run 50919363840](https://github.com/aniable77/ai-squad/actions/runs/50919363840), and the isolated staging artifact passed [run 50919363879](https://github.com/aniable77/ai-squad/actions/runs/50919363879). Chromium browser smoke [run 50919363852](https://github.com/aniable77/ai-squad/actions/runs/50919363852) was still in progress when checked.
- The static sequence-validator path was corrected after the earlier failure on the previous head; the next exact-head CI must confirm it passes.

**Release decision remains NO-GO.** Production table/sequence grants and postgres-owned default privileges remain unresolved. The adult/operator must review and authorize production migrations, then verify grants and policies after application. Real staging Google OAuth, two-identity cross-device sync, and two-user RLS acceptance remain open. Privacy/legal sign-off remains open. No production migration, grant, OAuth, PostHog, deployment, payment, or user-data change was performed.


## Production username-signup deployment gap — 2026-12-21

Fresh read-only Supabase Edge Function readback confirms a separate production gate:

- Production `username-signup` is ACTIVE at version **3** (`verify_jwt=false`). Its deployed source has no server-side beta-pause flag and proceeds to Auth Admin `createUser` after validating the username/password.
- Staging `username-signup` is ACTIVE at version **6**. It has `USERNAME_SIGNUPS_ENABLED = false`, returns HTTP 403 for new username/password account creation before any privileged create-user call, and selects CORS origins using the function's own Supabase project URL.
- PR #186's current `supabase/functions/username-signup/index.ts` contains the same server-side pause and project-specific CORS logic. The frontend CI validator checks the pause flag and guard ordering.

**Required before beta release:** the responsible adult/operator must approve and deploy the reviewed PR function to the production Supabase project, then verify the production function version/source, the expected 403 signup pause, production Pages-only CORS, and that existing username/password **login** remains available. Do not deploy from chat or change production secrets/settings as part of this audit. This is a production deployment/authorization gate, not account-recovery implementation; recovery remains a separate future project.

No production function, Auth user, rate-limit row, secret, or project setting was changed during this read-only check.

## Future public-function grants — production audit and staging test — 2026-12-21

The database release gate now includes function defaults as well as table and sequence grants:

- Production read-only inspection found no current SECURITY DEFINER public function callable by anon/authenticated. `combinze_admin_overview()`, `reserve_username_signup_attempt(text)`, and `rls_auto_enable()` are SECURITY DEFINER but service-role-only. `combinze_is_admin()` is SECURITY INVOKER and has its intended authenticated/service-role grants.
- Production `postgres` defaults are still too broad for future public functions: the implicit PostgreSQL global default grants EXECUTE to PUBLIC, and the schema-specific public default ACL also grants EXECUTE to anon and authenticated.
- Two additional migrations have been applied to isolated staging and their repository filenames now match staging migration history: `20261221225716_harden_public_function_privileges.sql` revokes schema-specific EXECUTE defaults in public; `20261221225818_revoke_global_public_function_execute.sql` revokes the global PUBLIC EXECUTE default. Explicit Storage schema grants remain intact.
- The staging catalog now shows global function defaults for postgres only and public-schema defaults for postgres/service_role only. A temporary postgres-owned SECURITY DEFINER probe returned `anon=false`, `authenticated=false`, `service_role=true`, then was dropped.

**Production status:** none of the four hardening migrations (table, sequence, schema-function, global-function) is recorded in production. The complete staging-tested migration stack must be reviewed and authorized by the responsible adult/operator before production application. Afterward, verify current object grants and future defaults again.

No production database migration, grant/default-ACL change, function deployment, or user-data operation was performed.


## Future public-function default ACL checkpoint — 2026-12-21

The staging project now has both function-default hardening migrations recorded and verified:
- `20261221225716_harden_public_function_privileges` removes default EXECUTE for client roles on future `public` functions.
- `20261221225818_revoke_global_public_function_execute` removes the global implicit PUBLIC EXECUTE grant for future `postgres`-created functions.

Staging ACL readback confirms global defaults are `postgres` only; `public` defaults are `postgres` and `service_role`; Storage's explicit schema-specific `anon`/`authenticated` function grants remain intact. Production still has broad schema-specific function defaults, but a fresh read-only scan found zero current SECURITY DEFINER functions executable by `anon` or `authenticated`. Treat production function-default hardening as a future-exposure guardrail to include in the operator-reviewed production migration set—not as evidence of a currently exposed privileged function.

The function-default migrations are staging-only. Production table/sequence grants remain the critical current privilege blocker. No production function, ACL, or migration was changed.


## Hosted staging analytics-off browser acceptance — 2026-12-21 23:04 UTC

The current PR branch's hosted staging browser acceptance workflow [run 50921001773](https://github.com/aniable77/ai-squad/actions/runs/50921001773) passed against the active Cloudflare Pages staging URL `https://combinze-staging.pages.dev` and dedicated staging Worker `https://combinze-chat-staging.reedyjhaddon.workers.dev`.

The test now verifies, in an actual Chromium browser:
- The hosted Pages site returns HTTP 200, is visibly marked `[STAGING]`, and has `noindex,nofollow`.
- Guest mode can be entered and the workspace/composer displays at a 390px phone viewport without horizontal overflow.
- The staging Worker `/usage` endpoint responds successfully with numeric usage counters.
- The staging build fails closed for analytics because it does not receive a PostHog project token or API host: `COMBINZE_ANALYTICS_AVAILABLE=false`, the visitor's consent remains pending, no consent choice is written, the consent banner stays hidden, the SDK remains unloaded, and there are **zero PostHog network requests**.
- There are zero requests to production Pages, production Supabase, or the production Worker, and zero uncaught browser page errors.

This is evidence for the staging build's analytics-off behavior, not proof of the production consent UX or analytics integration. The separate local-preview Chromium suite exercises the explicit grant/deny/withdraw flows and passed on code head `4d73709a27daead017f48870d67699c4182f5bc0` (run [50920253870](https://github.com/aniable77/ai-squad/actions/runs/50920253870)). Continue to use the exact-head CI result when evaluating future source changes.

At this checkpoint PR #186 head is `e2d433dada74acb2809edee76e3cc3648f3f82ba`, open, draft, unmerged; branch compare reports 0 commits behind `main`. This hosted test does not authorize production release. Production database grants, username-signup pause deployment, staging Google OAuth/two-account sync, PostHog operator/privacy approval, and qualified legal approval remain open.

No production resource, secret, user data, payment setting, or analytics setting was changed by this acceptance run.


## Exact-head verification and current release hold — 2026-12-21 23:05 UTC

### Current PR state

- PR #186: https://github.com/aniable77/ai-squad/pull/186
- Current head at this checkpoint: `6c67eefde5517a9d236870571ef656a5aefd4ed0`.
- GitHub reports the PR open, draft, unmerged, and mergeable; the branch compare is **388 commits ahead and 0 behind** `main`.
- Latest exact-head checks all passed:
  - Frontend validation: [run 50921160014](https://github.com/aniable77/ai-squad/actions/runs/50921160014).
  - Isolated staging Pages artifact build and validation: [run 50921159906](https://github.com/aniable77/ai-squad/actions/runs/50921159906).
  - Chromium browser smoke: [run 50921160007](https://github.com/aniable77/ai-squad/actions/runs/50921160007).
- The hosted staging browser acceptance test [run 50921086022](https://github.com/aniable77/ai-squad/actions/runs/50921086022) passed on the code head preceding documentation-only changes. It exercised the current deployed staging app and confirmed guest entry, the 390px layout, staging Worker usage, no production requests, no page errors, and no PostHog SDK/script/network traffic while staging analytics credentials are absent.
- The staging Pages deployment is isolated at `https://combinze-staging.pages.dev`; Cloudflare reports the most recent direct-upload deployment successful. It does not change the GitHub Pages production site or production Worker/Database.

### Consent implementation boundary

A read-only source comparison confirms the consent-first implementation exists on the beta branch but **not on production `main`**. The beta browser suite tests the explicit consent path on its local PR preview; hosted staging separately confirms analytics stays fully disabled when no staging PostHog credentials are injected. Do not state that the production app currently has the consent-first UI or that production analytics is consent-gated until PR #186 is approved, merged, deployed, and the live behavior is verified.

### Other open pull requests

- PR #144 (Privacy Notice and Terms review drafts): open, draft, unmerged. The drafts describe the proposed consent-first behavior as unshipped; they remain internal and not approved for publication.
- PR #1 (monthly billing scaffold): open, draft, unmerged. Billing remains inactive and is not required for the free-first beta.

### Release decision

**NO-GO — NOT AUTHORIZED.** Passing exact-head CI and isolated staging checks does not override the outstanding release gates:

1. Production Supabase table/sequence client privileges and project-owner default table/sequence/function ACLs still require an authorized production remediation. All four hardening migrations are staging-only and absent from production migration history.
2. Production `username-signup` remains active at version 3 without the server-side beta pause. The pause is present in PR #186 and staging, but production must be updated and verified by the responsible adult/operator. Preserve existing username/password login.
3. Staging Google OAuth settings remain unverified/unconfigured for this acceptance path; staging still has zero Auth users. Two controlled identities, cross-browser/cross-device sync, and adversarial two-user RLS acceptance remain open.
4. PostHog production project settings, consent/legal basis, authorized domains, IP/GeoIP treatment, retention, access, and internal/test-user filters still require operator and qualified privacy review. The production `main` branch does not yet include the proposed consent-first implementation.
5. PR #144 still requires accurate operator/jurisdiction/age-policy/provider/retention details and qualified legal/privacy approval.

No production merge/deployment, production database migration/grant, Edge Function update, OAuth mutation, PostHog settings change, billing activation, or user-data change was performed for this checkpoint.

## PostHog privacy refresh — SDK performance capture disabled — 2026-12-21

The beta SDK now explicitly sets `capture_performance: false`. Current PostHog SDK documentation confirms this disables both Web Vitals and network-timing capture. Static privacy validation requires the setting, and the consented Chromium path asserts it after opt-in. Manual pageviews still occur only after consent; pageleave remains the limited page-activity signal.

This does **not** change the live project setting: PostHog still reports `capture_performance_opt_in=true`. The beta app's SDK override prevents performance capture through this reviewed client configuration; the responsible operator should also turn off the project-level setting so other integrations do not inherit it.

The remaining live PostHog operator checks are:
- `app_urls` remains empty. Current repo canonical/README pages point to `https://aniable77.github.io/ai-squad/`; candidate origin is `https://aniable77.github.io`, pending owner verification.
- `anonymize_ips=false`; decide and approve IP anonymization before production.
- Project `capture_console_log_opt_in=true`; SDK disables both console capture paths but the project-level switch should also be off.
- Internal/test cohort 766034 currently matches zero persons; it therefore excludes no current test traffic.
- Revenue Analytics and Marketing Analytics both have `filter_test_accounts=false`.
- `test_account_filters_default_checked` was not returned in project readback and remains unverified.

No PostHog project setting or cohort member was changed. Do not mark the PostHog privacy gate complete until the operator confirms the domain allowlist and updates/validates the account-level privacy controls, with qualified privacy review of the user-facing disclosures.


## Task 4 checkpoint — PostHog → Billing → Privacy & Terms → Release authorization — 2026-12-21

This checkpoint preserves the required order of attack. PRs remain drafts; the checks below do not authorize production deployment or payment collection.

### 1. PostHog privacy

**Code work in PR #186:** consent-first lazy initialization is in the beta branch. Before a visitor allows analytics, the SDK is not initialized and its external script is not requested. The visitor can decline or later withdraw under Settings. The SDK disables DOM autocapture, Session Replay, both console-capture routes, feature-flag requests, automatic pageviews, URL hashes, and now performance capture with `capture_performance: false` (PostHog documents this disables both Web Vitals and network-timing capture). URL query strings/fragments are removed from five URL-bearing event properties before send. The beta validator and Chromium test enforce the key settings and consent flows.

**Exact beta head verification:** PR #186 is open/draft at `4f747802637e3eefa923338887a7115c74261e38`; frontend validation [50922057542](https://github.com/aniable77/ai-squad/actions/runs/50922057542), isolated staging artifact validation [50922057628](https://github.com/aniable77/ai-squad/actions/runs/50922057628), and Chromium browser smoke [50922057528](https://github.com/aniable77/ai-squad/actions/runs/50922057528) all passed on that exact head.

**Live PostHog project settings remain unchanged and require operator review:** project `app_urls` is empty; `anonymize_ips=false`; project console capture is true; project performance capture is true; Session Replay is off; internal/test cohort 766034 has zero matching people; Revenue Analytics and Marketing Analytics test-account filtering are false; and the project readback did not expose `test_account_filters_default_checked`. The proposed SDK code disables console/performance capture for this reviewed client path, but project-level settings still require an operator decision. The production `main` build remains on the older automatic analytics configuration; PR #186 has not been merged/deployed. Do not describe the consent-first UI as live.

### 2. Billing

PR #1 `feature/monthly-billing` remains open/draft at `cf6a374850c216585c34344299c1c2fecce01736`. It is a monthly-subscription prototype only. The checkout/webhook module is **not mounted in the production Worker**; production billing UI remains informational and says no checkout/card collection is connected. The module now has a fail-closed `STRIPE_BILLING_ENABLED` kill switch: both routes return 404 unless the exact string `true` is supplied. Mocked tests verify missing/false values do not make external requests. Frontend validation [50922517035](https://github.com/aniable77/ai-squad/actions/runs/50922517035) and Stripe scaffold tests [50922517182](https://github.com/aniable77/ai-squad/actions/runs/50922517182) passed on the current billing PR head.

**Billing remains inactive and unresolved:** the offer has not been chosen between optional one-time contributions and recurring subscriptions; no catalog/Price, approved pricing/terms/refund policy, customer portal, server-side entitlements, durable Customer↔Supabase user mapping, full invoice/risk lifecycle, duplicate/out-of-order webhook reconciliation, or live/sandbox integration acceptance exists. The migration is draft-only and has not been applied to staging or production. No Stripe account, product, price, customer, subscription, payment, secret, or Worker was changed. Keep the kill switch unset/false.

### 3. Privacy Notice and Terms

PR #144 `docs/privacy-terms-drafts-dec18` remains open/draft at `eed5d0cf3227d92fcd2363eee1e7f8c69a50f82d`. The two internal drafts now distinguish production's historical Web Vitals capture from the proposed beta SDK's `capture_performance: false`, and record the Stripe scaffold's default-off kill switch and inactive state.

**Still unresolved before publication:** legal operator name/entity, privacy contact and mailing address/jurisdiction, governing law, effective date, minimum age and guardian-consent approach, lawful basis and consent wording, provider/subprocessor and data-region review, retention and deletion/export behavior, user-content processing license, support/enforcement procedures, consumer rights, payment model, refund/cancellation/tax terms, liability and dispute language, and qualified legal/privacy approval. These must be supplied and approved by the responsible adult/operator and qualified reviewers; do not invent placeholders or publish these drafts as effective terms.

### 4. Release authorization

**NO-GO — NOT AUTHORIZED.** In addition to the PostHog and legal/operator decisions above, production still has unresolved Supabase client table/sequence grants and `postgres` default ACLs; production `username-signup` is still Edge Function version 3 without the server-side beta pause (staging is version 6 with the pause); and staging Google OAuth/two-identity cross-device sync and adversarial two-user RLS acceptance remain open. The managed `supabase_admin` default ACL is not a current object exposure because there are no public objects owned by that role in either project.

No PR was merged, no production deployment or migration was made, no production Edge Function or OAuth setting was changed, and no PostHog or Stripe settings were changed. The latest release decision must remain NO-GO until every production security and operator/legal gate is closed and re-verified.


## Final operator checkpoint — refreshed staging, current database readback, and publication status — 2026-12-21

### Latest tested beta branch and staging preview

- Before this documentation checkpoint, PR #186 application/test head `db85924bcff2c329a5d63ab9aed728d8dc7c3263` passed frontend validation [run 50923265644](https://github.com/aniable77/ai-squad/actions/runs/50923265644), staging artifact validation [run 50923265729](https://github.com/aniable77/ai-squad/actions/runs/50923265729), and the full local Chromium suite [run 50923265583](https://github.com/aniable77/ai-squad/actions/runs/50923265583).
- The current Cloudflare isolated Pages deployment is **`af5e5076-e61a-4aba-9bfe-41ba30e917bd`**, at [https://af5e5076.combinze-staging.pages.dev](https://af5e5076.combinze-staging.pages.dev), with stable project alias [https://combinze-staging.pages.dev](https://combinze-staging.pages.dev). Deployment status is `success`; it contains the seven staging-transformed files from tested code head `4f747802637e3eefa923338887a7115c74261e38`, including the consent-first loader and `capture_performance: false`. The staging source has no production Supabase, publishable key, Worker endpoint, or canonical Pages reference, and all HTML pages are noindex.
- Hosted staging Chromium acceptance [run 50923257501](https://github.com/aniable77/ai-squad/actions/runs/50923257501) passed after the refreshed deployment. The test verifies the served HTML contains `capture_performance: false`, the staging page loads with noindex, guest mode works at a mobile viewport, the staging Worker usage endpoint returns HTTP 200, the build has no PostHog credentials and sends no PostHog requests, and there are zero production endpoint requests or uncaught page errors.
- One preceding hosted attempt [run 50922996389](https://github.com/aniable77/ai-squad/actions/runs/50922996389) failed only because the test regex had an extra escape; the regex was corrected and the subsequent hosted run above passed. Do not use that superseded failed run as the current status.
- PR #186 remains open/draft/unmerged and GitHub reports it mergeable. At this checkpoint it is `db85924bcff2c329a5d63ab9aed728d8dc7c3263`, **397 commits ahead and 0 behind** `main`. No merge or production deployment was performed.

### Fresh production-versus-staging database comparison

A fresh read-only SQL comparison on 2026-12-21 rechecked effective table and sequence privileges plus `postgres` default ACLs:

**Production project `xijmhboevhtjqlirdsoc`:**
- `authenticated` still has SELECT/INSERT/UPDATE/DELETE plus **TRUNCATE, REFERENCES, TRIGGER** on `public.conversations` and `public.projects`.
- Both `anon` and `authenticated` still have SELECT/INSERT/UPDATE/DELETE plus **TRUNCATE, REFERENCES, TRIGGER** on `public.squad_memories`.
- The table `public.username_signup_attempts` has no direct client table grants, but both client roles still have **USAGE, SELECT, UPDATE** on `public.username_signup_attempts_id_seq`.
- The project `postgres` default ACL still grants broad client privileges on future public tables and sequences, and EXECUTE on future public functions. These function defaults are a future-exposure guardrail; a fresh scan returned **zero current public SECURITY DEFINER functions executable by anon/authenticated**. The current direct-table and sequence grants above remain the live production security blocker.

**Staging project `dkpxnlfzmpbszodjfljl`:**
- `conversations`, `projects`, and `squad_memories`: anon has no direct table grants; authenticated has SELECT/INSERT/UPDATE/DELETE only; TRUNCATE/REFERENCES/TRIGGER are false for both.
- `admin_members` remains authenticated SELECT only; `app_control` remains anon SELECT and authenticated SELECT/UPDATE.
- `username_signup_attempts` and its sequence are not present in this current staging snapshot, so equivalent sequence-table acceptance cannot be claimed for staging.
- Staging `postgres` default ACLs contain no anon/authenticated table, sequence, or function grants; only postgres and service_role appear in the current readback.
- Staging migration history includes `20261221203113_harden_public_table_privileges`, `20261221214126_harden_public_sequence_privileges`, `20261221225716_harden_public_function_privileges`, and `20261221225818_revoke_global_public_function_execute`. Production migration history contains none of these four versions.

No production SQL, grants, migrations, Edge Functions, or settings were changed during this readback.

### Production username-signup function readback

A direct source read confirms:
- Production `username-signup` is ACTIVE version **3**, `verify_jwt=false`; its deployed source calls `admin.auth.admin.createUser` and contains no `USERNAME_SIGNUPS_ENABLED` pause flag.
- Staging `username-signup` is ACTIVE version **6**, `verify_jwt=false`; it contains `USERNAME_SIGNUPS_ENABLED = false` and returns the pause response before its Admin create-user call.
- The reviewed PR #186 source includes the staging-tested pause guard. The adult/operator must deploy the reviewed source to production through the normal release process, verify Pages-only CORS and the expected 403 for new username/password signup, and confirm existing-account login still works. No production deployment was performed.

### Current legal/publication status

- PR #144 remains open, draft, unmerged at `eed5d0cf3227d92fcd2363eee1e7f8c69a50f82d`. The Privacy Notice and Terms now reflect the disabled beta performance telemetry and default-off billing switch, but operator identity/contact, jurisdiction, minimum age/guardian-consent decision, data retention/deletion, provider terms, user-content license, consumer/payment policies, and qualified legal/privacy approvals remain unresolved.
- The current production `main` frontend has no Privacy Notice or Terms link. Do not link these drafts or treat them as effective legal terms before qualified review and approval.
- PR #1 remains open/draft/unmerged at `cf6a374850c216585c34344299c1c2fecce01736`. It has the default-off `STRIPE_BILLING_ENABLED` kill switch; frontend validation [run 50922517035](https://github.com/aniable77/ai-squad/actions/runs/50922517035) and mocked billing tests [run 50922517182](https://github.com/aniable77/ai-squad/actions/runs/50922517182) passed. The module remains unmounted from the production Worker, checkout UI is informational only, and no real Stripe resource or secret was configured.

**Release authorization remains NO-GO.** The current production DB privileges, production username-signup version, live PostHog project settings/privacy decisions, staging two-account OAuth/sync acceptance, and legal/operator approvals remain open. No production deployment, migration, account configuration, analytics setting, payment activation, or user-data mutation was performed.

## Security and staging identity gate recheck — 2026-12-21

This checkpoint records a fresh read-only production/staging comparison and the first real hosted Google-provider diagnostic.

### Production database privileges — still a release blocker

A fresh effective-privilege query over every current public table in production found these non-row-level privileges:

| Table | anon TRUNCATE | authenticated TRUNCATE | anon MAINTAIN | authenticated MAINTAIN |
|---|---:|---:|---:|---:|
| admin_members | No | No | No | No |
| app_control | No | No | Yes | Yes |
| conversations | No | Yes | No | Yes |
| projects | No | Yes | No | Yes |
| squad_memories | Yes | Yes | Yes | Yes |
| username_signup_attempts | No | No | No | No |

The staging database was queried with the same effective privilege checks. All five current staging public application tables returned false for both anon/authenticated TRUNCATE and MAINTAIN. Staging security, performance, and health advisors returned no findings. The production migration packet covers these additional PostgreSQL 17 MAINTAIN privileges through REVOKE ALL followed by explicit minimal grants.

**Production remains unchanged.** The four privilege-hardening migrations and the security review packet remain in PR #186. The required responsible adult/operator and database-owner review has not occurred; do not apply these migrations to production until approval, recoverable backup, managed-role ownership handling, and a production smoke-test window are authorized. The broad supabase_admin default ACL is not a current object exposure in the fresh relation inventory (no current public relations owned by that managed role were found), but it remains a future-object ownership/default-grant control that must be resolved or explicitly governed.

### Staging Google OAuth — exact blocker identified

The hosted browser test on staging now exercises the actual Google button without entering credentials or leaving a captured request uncontrolled. The staging Auth endpoint returned:

- Request: GET to the staging project's /auth/v1/authorize with provider=google.
- HTTP status: 400.
- Auth error: Unsupported provider: provider is not enabled.
- No Google redirect was issued.
- No production endpoint was contacted and no Auth user/session was created.

A follow-up route-interception test reads only the first staging Auth response and stops before navigating to an external provider. It reproduced the same 400 error and records the redirect host/client-id/callback only when present. This intentionally leaves the hosted staging OAuth acceptance check red until the provider is configured; do not change it to a passing warning while the actual release gate is unsatisfied.

The current staging app/Worker isolation is otherwise confirmed: the stable Pages origin is https://combinze-staging.pages.dev, the staging Worker CORS allowlist includes that origin, and the staging OAuth callback that the operator must register is https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback. The general app redirect that must be permitted in staging Supabase Auth is https://combinze-staging.pages.dev/.

**Operator action required:** enable Google only in the staging Supabase Auth provider, use a dedicated operator-owned Google OAuth Web client, register the exact Supabase callback above in Google's authorized redirect URIs, and add the stable staging app origin to the staging Supabase Auth redirect allowlist/site URL. Keep the client secret in provider settings only. After configuration, rerun the credential-free redirect test; then use two operator-controlled disposable staging identities for acceptance steps A–D in STAGING_ACCOUNT_SYNC_ACCEPTANCE.md. No account or credentials should be supplied in chat, Git, screenshots, or logs.

### Current release status

PR #186 remains open, draft, unmerged, and must stay draft. Step 1 is complete in isolated staging and fully prepared for production operator review; production remediation is not applied. Step 2 has a precise blocker: Google is disabled in staging Auth. Real OAuth sign-in, two-account ownership isolation, cross-browser sync, and adversarial two-user RLS acceptance remain unpassed. Release decision remains **NO-GO**. No production database, Auth provider, OAuth, Worker, Pages, analytics, billing, or user-data settings were changed during this checkpoint.


## Gate 3 Privacy & Terms engineering checkpoint — 2026-12-22

PR #144 remains open and draft. The following internal review and publication-safety work is now present on its branch `docs/privacy-terms-drafts-dec18` at `a86c7cefa1a69b37e5282d9a92b9cb9daf7abeb5`:

- Added `PRIVACY_TERMS_REVIEW_CHECKLIST.md` with the operator/legal decisions and engineering evidence still needed before publication.
- Updated the Privacy Notice to record that PR #186 loads the PostHog SDK asset from the project's asset host while the visitor's choice is pending. Event capture and SDK persistence remain opted out, but the third-party asset request itself still occurs. The mocked browser suite does not verify what request metadata the live asset host receives or retains; this needs vendor and qualified privacy review. Do not equate “no analytics event before consent” with “no third-party request before consent.”
- Added a CI guard that builds the public Pages artifact and verifies that the Privacy Notice draft, Terms draft, and internal checklist keep their draft-only banners and remain outside the explicit public-file allowlist/artifact.
- Exact-head frontend validation [run 50956587542](https://github.com/aniable77/ai-squad/actions/runs/50956587542) passed.

### Gate 3 status

**Engineering documentation and artifact-exclusion checks are improved; publication remains blocked.** The operator identity/contact and jurisdiction, minimum age/guardian approach, lawful consent/disclosure, SDK asset-host request handling, provider/subprocessor terms and regions, data retention/deletion, account-rights workflow, user-content processing license, support/enforcement process, consumer/dispute language, and qualified legal/privacy approval remain unresolved.

PR #144 is not approved or published. No privacy/terms links or acceptance flow were enabled. No production Pages/Worker/Supabase/PostHog/Stripe setting, migration, secret, customer data, or payment state was changed by this checkpoint.


## Consent-gated PostHog SDK asset loading — implementation follow-up — 2026-12-22

The earlier Gate 3 checkpoint identified that PR #186 requested the PostHog SDK JavaScript asset while consent was pending. The branch implementation has now been tightened:

- The PostHog script creation and SDK initialization are guarded by the visitor's current consent value.
- A pending, denied, or unreadable choice must not trigger the third-party SDK asset request or initialize PostHog.
- An explicit allow choice, or a previously stored `granted` choice for that browser origin, permits the asset request. The SDK still initializes opted out by default before the explicit opt-in and manual pageview.
- The local-preview Chromium assertions now require zero PostHog asset/event/feature-flag requests before consent and after denial, plus one asset request after opt-in. The static privacy validator enforces that the consent guard appears before script creation.

This is an engineering hardening change on the PR branch, not production behavior. The production `main` bundle remains unchanged until a separately authorized release. The overall consent basis/disclosure, PostHog vendor request handling after grant, audience/age decisions, provider terms, retention, and qualified review remain open. Keep PR #186 and PR #144 draft; release decision remains NO-GO.


## Consent-first SDK load hardening and staging OAuth result — 2026-12-22

The PostHog pre-choice network request identified in the prior Gate 3 review was addressed on PR #186 branch `polish/first-public-beta-ui` at code commit `3beec06ba79dd933be80b48851930c4e1dfd2e82`:

- The consent check now runs before insertion of the remote PostHog script element. Pending, denied, and unavailable consent should result in no PostHog SDK asset, event, or feature-flag request. A current or stored grant permits the SDK to load; capture/persistence still start opted out.
- Browser-smoke assertions were updated to enforce zero asset requests before consent and after denial, and one asset request after an explicit grant.
- Frontend validation [run 50956916986](https://github.com/aniable77/ai-squad/actions/runs/50956916986), the isolated staging Pages artifact build [run 50956917149](https://github.com/aniable77/ai-squad/actions/runs/50956917149), and local-preview Chromium browser smoke [run 50956916963](https://github.com/aniable77/ai-squad/actions/runs/50956916963) all passed on code commit `3beec06ba79dd933be80b48851930c4e1dfd2e82`. The browser suite uses a mocked PostHog client and blocks external PostHog traffic; it verifies no asset/event/flag request before consent and a single asset request after opt-in, but it is not a live vendor delivery or retention test.
- Hosted staging acceptance failed because staging Supabase Auth has Google provider disabled: OAuth initiation returned HTTP 400 `Unsupported provider: provider is not enabled` rather than a redirect. This confirms the separate staging OAuth configuration gate remains open; no production OAuth setting was changed.

This implementation update applies only to the draft PR branch. Production `main` and production PostHog client behavior remain unchanged. No production deployment, database migration, Worker update, OAuth mutation, or user-data change was made.


## Gate 3 operator handoff and document-consistency safeguards — 2026-12-22

PR #144 now includes `PRIVACY_TERMS_OPERATOR_HANDOFF.md`, prepared for the responsible adult/operator and qualified privacy/legal reviewer to complete later. It consolidates missing operator identity/contact and jurisdiction, intended audience/age, actual provider data flows and terms, PostHog settings and consent behavior, user-rights/retention/deletion handling, user-content rights, payments, safety/enforcement, policy changes, and sign-off responsibilities. All unknown legal/operator values remain explicit placeholders; nothing was guessed.

The earlier analytics implementation notes are now visibly marked as a superseded historical snapshot. The review checklist now accurately refers to the PostHog asset request after consent, not before consent. The legal-draft validator now checks this current-state wording, handoff sections, and continued exclusion of all internal legal documents from the public Pages artifact and public-page links.

Exact latest PR #144 frontend validation passed on head `f48e6ad0a8b1dca5281cebe6d2686ca8fe5b404d`: [run 50958289687](https://github.com/aniable77/ai-squad/actions/runs/50958289687). The separate PR #186 consent-gated analytics tests remain green on code revision `3beec06ba79dd933be80b48851930c4e1dfd2e82`; the production `main` bundle has not been changed.

Gate 3 is not legally approved or releasable yet. This handoff is ready for the adult/operator and qualified reviewer when requested. Do not publish or enable policy acceptance until those decisions, factual vendor checks, and approvals are completed. Production release remains NO-GO.


## PostHog IP discard versus GeoIP enrichment — Gate 3 privacy follow-up — 2026-12-22

A read-only PostHog project readback confirms project 772685 has raw client IP discard enabled. This must not be described as no location processing: PostHog's documentation says transformations such as GeoIP enrichment can still use the incoming IP before it is discarded and add approximate location properties. The project API response did not expose the current GeoIP transformation state. The Privacy Notice, operator handoff, checklist, and analytics consent copy are being updated to disclose the possibility of approximate location enrichment and to leave the GeoIP on/off decision for operator review.

The draft app now states that, after analytics is allowed, PostHog receives the IP address with its requests, raw client IP is discarded before event storage, and approximate location may still be inferred. Automated checks require the disclosure in the consent UI and policy. This is documentation and draft-branch work; no PostHog transformation setting was changed, no production setting or code was altered, and no deployment occurred.

Official PostHog reference: https://posthog.com/docs/privacy/data-storage#discarding-ip-addresses-at-project-level


## Gate 3 GeoIP disclosure — exact-head verification — 2026-12-22

The Combinze PostHog project 772685 readback confirms raw client IP discard is enabled, project console capture is disabled, project performance capture is disabled, project autocapture is opted out, and Session Replay is disabled. The project API response does not expose the GeoIP transformation state. PostHog documents that GeoIP may use an incoming IP before it is discarded and can add approximate location fields; the beta consent copy, internal Privacy Notice, checklist, operator handoff, and validators have been updated to disclose that possibility and require the operator to verify/decide whether location enrichment is needed. No GeoIP setting was changed.

The updated consent implementation on PR #186 code head `cd1813027e9030b1618eea93b2d37f314637ca4a` passed all three checks:
- Frontend validation [run 50958972468](https://github.com/aniable77/ai-squad/actions/runs/50958972468) — success.
- Isolated staging Pages artifact build [run 50958972429](https://github.com/aniable77/ai-squad/actions/runs/50958972429) — success.
- Local-preview Chromium browser smoke [run 50958972422](https://github.com/aniable77/ai-squad/actions/runs/50958972422) — success. It uses a mocked PostHog SDK and blocks actual analytics traffic; it verifies the consent UX and exact disclosure text, not vendor event delivery or retention.

The PR #144 legal-draft and publication guard also passed frontend validation on head `6ab4364982c5f33ba91232730212a106adac92f9`: [run 50958843105](https://github.com/aniable77/ai-squad/actions/runs/50958843105) — success. Its legal/operator placeholders remain unfilled pending the later adult/operator and qualified review.

Hosted staging Google OAuth remains a separate failure because the staging Supabase Auth provider is disabled. No production deployment, database/configuration mutation, GeoIP transformation change, or release authorization occurred. Gate 3 remains active; no move to Gate 4.


## PostHog event-retention readback — Gate 3 privacy follow-up — 2026-12-22

A read-only retention lookup for project 772685 found no project-level or organization-level override; the inherited default event retention is 12 months, with a plan maximum of 12 months and `default_period_deletes=true`. `retention_months` and `retained_from` were null in the response, so do not state that old events have already been purged or that queries are already restricted to a precise cutoff. The next monthly cleanup date returned was 2027-01-03. PostHog removes expired events in batches; person profiles/properties, recordings, logs, and backups are not covered by the event-retention period and need separate review.

The Privacy Notice, checklist, operator handoff, and internal data inventory are being updated with this scoped, project-specific evidence. No retention setting was changed. Confirm current settings and the complete multi-provider retention schedule before final publication.

PostHog reference: https://posthog.com/docs/data/events-retention

## PostHog page-exit activity disclosure — 2026-12-22

A source-to-notice audit found that the PR #186 SDK configuration sets `capture_pageleave: true`, but the optional-analytics notice described page visits and feature-use counts without mentioning page-exit activity. PostHog documents pageleave as a separate navigation event. The notice now says “page visits, page-exit activity, and a small set of feature-use counts.” The PostHog static validator and Chromium smoke test require the disclosure. The code continues to disable automatic pageviews, performance/Web Vitals, DOM interaction autocapture, session recording, console capture, and feature-flag requests; manual pageview and pageleave remain post-consent behaviors. This is a documentation and regression-test correction on the draft beta branch, not a production change.

PostHog reference: https://posthog.com/docs/product-analytics/autocapture

## Privacy data export scope review — 2026-12-22

A review of the PR #186 draft branch found two distinct browser backup/export controls:

- The combined export downloads the conversations and projects currently loaded in the browser workspace. It does not wait for a new cloud sync, removes image and raw attachment-content fields, and may retain attachment names/types/sizes as metadata. It is not a full account export.
- The separate Data Controls backup exports conversations only.

The combined action is now labeled “Export loaded chats & projects”, its JSON includes `exportScope: "loaded-browser-workspace"`, and its note explicitly says that it is not a comprehensive export of account/authentication data, saved memories, feedback, provider logs, or backups. Browser tests assert the limited scope and attachment-data exclusion.

**Gate 3 implication:** do not describe the current controls as a complete access/export process. A responsible operator must define how verified user requests are fulfilled across the actual providers and separately held records. These updates are on the draft PR only; production has not changed.

## PostHog Gate 1 exact configuration and production/beta comparison — 2026-12-22

This is the newest read-only project and source checkpoint. It supersedes older PostHog setting values above where they conflict. No PostHog settings, cohort membership, GitHub secrets/variables, production Pages/Worker deployment, or user data were changed.

### Live project readback — Combinze project 772685

- Ingestion host: `https://us.i.posthog.com`.
- Authorized app URL list: empty.
- Raw client IP anonymization/discard: enabled.
- Project console-log capture: disabled.
- Project performance capture: disabled.
- Project autocapture: opted out.
- Session Replay: disabled. A `30d` recording-retention field is configured but does not imply recordings are being collected.
- Project test-account filter points to cohort 766034 with operator `not_in`.
- Revenue Analytics and Marketing Analytics have separate `filter_test_accounts=false` settings.
- `is_ai_data_processing_approved=true` is one PostHog configuration flag only; it is not legal/privacy sign-off.
- The project API does not expose the GeoIP transformation state. Raw IP discard must not be described as proof that no approximate location enrichment occurs.

### Internal/test cohort

A read-only cohort lookup confirms cohort 766034 is **Internal / Test users**, a dynamic person-property cohort matching `$internal_or_test_user=true`. Its last calculation was 2026-12-22 03:45:04 UTC and its matching count was **zero**. The project-level `not_in` filter therefore currently excludes no people. The separate Revenue Analytics and Marketing Analytics exclusion switches are also off. Do not add guessed people or broad email/domain filters. The operator must decide how real internal/test identities are reliably marked and verify exclusion in each relevant analytics product.

### Event retention

There is no project-level or organization-level override. The inherited default event retention is **12 months**, the plan maximum is 12 months, and `default_period_deletes=true`. The API returned `retention_months=null` and `retained_from=null`; do not claim event history has already been physically purged or that query history is already limited to a precise cutoff. The next cleanup date returned is **2027-01-03**. This is event retention only; people/profiles, recordings, logs, exports, and backups have separate retention and deletion behavior.

### Production main versus draft PR #186

The production `main` HTML currently initializes PostHog immediately when a valid build-time project token is present. Its client config explicitly enables automatic pageviews, page-leave events, and Web Vitals/performance capture; it has no consent banner/state gate and no default opt-out. The project-level performance-off setting does not override this explicit legacy client option. Secret/variable values are not exposed by the GitHub read interface, so current build-time injection was not independently verified here.

The beta draft branch `polish/first-public-beta-ui` now checks the visitor's stored/current consent before it creates the PostHog script element. Pending, denied, or unreadable consent must cause no SDK asset request, event, or feature-flag request. A saved or explicit grant permits the SDK asset load; the draft emits its reviewed manual pageview and page-exit activity only after the grant. DOM autocapture, performance capture, console capture, Session Replay, and feature-flag requests remain disabled. The consent notice includes page visits, page-exit activity, reviewed feature-use metadata, IP handling, and possible approximate-location enrichment.

The mocked Chromium tests block actual PostHog traffic and validate client behavior, not vendor delivery, vendor-side retention, or legal sufficiency. PR #186 remains open and draft. On current head `a23c454e5878e51c965eddbe5928224865184f83`, Frontend validation [run 50969418038](https://github.com/aniable77/ai-squad/actions/runs/50969418038), Staging Pages artifact build [run 50969418034](https://github.com/aniable77/ai-squad/actions/runs/50969418034), and Browser smoke [run 50969418057](https://github.com/aniable77/ai-squad/actions/runs/50969418057) all passed. These are draft-branch checks only; production has not received the consent-first client.

### Gate 1 decision

**PostHog Gate 1 is not closed for production release.** The project-level collection defaults are now data-minimized and the beta consent-first client is code/CI-verified, but:
1. the production app still contains the older no-consent-gate client;
2. the authorized app URL list is empty;
3. the Internal / Test users cohort has zero members and product-specific filters remain off;
4. The GeoIP transformation is enabled and can add location fields including city, region/subdivision, country, continent, postal code, latitude/longitude, accuracy radius, and timezone; its code also prints the derived location object to pipeline-function logs, whose retention/access still need verification;
5. production build token/host configuration was not re-verified from secret values; and
6. adult-operator and qualified privacy review of the audience/age approach, consent basis, provider terms, and complete retention/deletion wording remains outstanding.

No PostHog settings, app URL allowlist, cohort membership, secrets, or production deployment were changed during this checkpoint. Release remains **NO-GO**.

### GeoIP transformation/log confirmation — 2026-12-22

A read-only PostHog pipeline inventory and function readback confirmed the project's GeoIP transformation is enabled. It may add city, subdivision, country, continent, postal-code, latitude/longitude, accuracy-radius, and timezone properties derived from the incoming IP. The transformation also prints the derived location object; log retention, visibility, and access are not verified. Raw IP anonymization remains enabled but does not disable this transformation. No PostHog setting was changed. Operator decision and qualified privacy review remain required.

### GeoIP pipeline log contents — 2026-12-22

A read-only source inspection of the enabled GeoIP transform (function ID `01a21e56-0b5a-0000-c459-688c2c463835`) found:
- The success path prints the derived location object to pipeline logs.
- The lookup-failure path prints the incoming event IP value to pipeline logs.
- The function logged the incoming local/private address before replacing it with a fixed development-test IP; this diagnostic print was also removed in active function version 2.

Aggregate execution metrics for 2026-12-15 through 2026-12-22 returned 100 successes and 0 failures. No individual log entries were read because they may contain location/IP data. The log API's query window is not proof of log retention. Access control, retention, export, and deletion behavior remain unverified.

Raw-IP anonymization on stored events does not prevent the transform from using the IP before the event is stored, nor does it remove data already written by the transform to its own logs. The operator should decide whether GeoIP enrichment is necessary; if retained, a privacy-minimizing follow-up should remove location-object and IP-value logging, then verify the deployed function and logs. No PostHog pipeline/project setting was changed. This remains an operator/privacy-review item.

### GeoIP function v2 verification — 2026-12-22

The active PostHog GeoIP transformation (function ID `01a21e56-0b5a-0000-c459-688c2c463835`) was updated to remove its four source-level diagnostic `print` calls. This is a live function configuration update, not a staged draft. A fresh readback confirms it remains enabled at version 2, with the GeoIP lookup and location-field assignment logic preserved and zero source `print` statements.

Three synthetic test-invocations succeeded. The enabled-path test used a synthetic test IP and confirmed that country/continent, approximate coordinates, accuracy radius and timezone still flow through; no source-level IP/location diagnostic messages appeared. No real visitor events or individual live log entries were inspected.

This resolves the specific source-code logging path identified in the preceding section: the function no longer intentionally prints the incoming IP on lookup failure or the derived location object on success. It does **not** disable GeoIP or remove location properties from events. Platform execution logs/metrics still exist; their retention, access, export and deletion controls remain unverified. Continue to treat approximate location as processed data. No event-retention setting, cohort, app URL allowlist, or production Pages deployment changed.

## Task 4 cross-gate checkpoint — current PRs and live PostHog state — 2026-12-22

This checkpoint supersedes earlier PR/status wording above where it conflicts. **Release decision remains NO-GO.** No production Pages/Worker deployment, database migration, Stripe activation, public policy publication, or release authorization occurred.

### Gate 1 — PostHog privacy

The connected Combinze project 772685 readback currently reports: IP anonymization/discard enabled for stored events; project console capture disabled; performance capture disabled; autocapture opted out; Session Replay disabled; authorized app URL list empty; 12-month inherited event retention (events only). The Internal / Test users cohort 766034 is a dynamic `$internal_or_test_user=true` cohort with **zero matching people**; Revenue Analytics and Marketing Analytics test-account filters remain off. Project-member visibility, secret/variable presence, historical event deletion, profile/log/backup retention, and GeoIP necessity remain operator review items.

The enabled GeoIP transformation is now live at **version 2**. Its active `hog` source was read back and contains **zero source-level `print(...)` calls**; the lookup and location assignments remain. A synthetic-only invocation succeeded and returned the expected approximate-location field categories; it showed only the generic function-completion log. No visitor event was ingested and no individual live log records were opened. GeoIP still uses incoming event IP to derive approximate location; raw-IP discard does not stop that processing. Platform-generated pipeline logs/metrics still exist, and their retention/access/export/deletion controls remain unverified.

Production `main` still contains the legacy PostHog client with automatic pageviews, pageleave, and Web Vitals and no consent gate. The consent-first browser code exists only on draft PR #186 and remains undeployed.

### Gate 2 — Billing

Draft PR #193 remains open and unmerged on current `main`. The branch contains authenticated Checkout, user-bound idempotency, durable Customer mapping, webhook event deduplication/order protection, a guarded readback reconciliation tool, and the new race guard preventing a canonical snapshot from overwriting newer or same-second ambiguous webhook state.

Latest-head checks on `5619090694205cfd4d98d44e2908e3f27237f668` passed:
- Stripe billing and reconciliation tests [run 50988879786](https://github.com/aniable77/ai-squad/actions/runs/50988879786): **19 passed, 0 failed**.
- Frontend validation [run 50988879814](https://github.com/aniable77/ai-squad/actions/runs/50988879814): success.

The module remains unmounted and `STRIPE_BILLING_ENABLED` remains unset/false. The SQL migrations have not been applied, the reconciliation utility has not been run against an environment, and no Stripe products/prices/customers/payments/webhook endpoints or secrets were created. Live PostgreSQL/RLS/concurrency tests, Stripe sandbox acceptance, client idempotency persistence, complete lifecycle/risk events, customer self-service, server entitlement enforcement, and the business-model/price/refund/tax/support decisions remain open.

### Gate 3 — Privacy & Terms

The old internal-documentation PR #144 was closed without merging. Its files were carried forward onto a clean current-`main` draft PR #195, which is zero commits behind its base. It includes the internal Privacy Notice and Terms drafts, operator handoff, checklist, expanded data inventory, and a frontend CI guard that stages the public Pages artifact and confirms all internal review files remain excluded.

Exact-head frontend/legal-draft validation on PR #195 head `fe461ac1b8ef904916ab038f8ec52d2887b996b8` passed: [run 50988415149](https://github.com/aniable77/ai-squad/actions/runs/50988415149). The Pages artifact was a build-only validation; nothing was deployed. The documents remain Draft, internal-only, and not legal advice or approved publication text. Operator identity/contact, jurisdiction, audience/age/guardian approach, consent basis, provider terms, account rights/export/deletion, user-content license, support/consumer terms, and qualified legal/privacy sign-off remain unresolved.

### Gate 4 — Release authorization

**NO-GO / NOT AUTHORIZED.** Do not merge PR #186, PR #193, or PR #195; do not publish the Privacy Notice or Terms; do not deploy the consent-first beta; do not apply production database/Worker changes or activate billing. Reassess only after the responsible adult/operator and qualified reviewers close the outstanding decisions and the staging/security acceptance gates have been rerun against exact current heads.


## Task 4 billing verification delta — 2026-12-22

This addendum supersedes the older Gate 2 commit and test counts in the preceding cross-gate checkpoint. It does not change the release decision.

### PR #193 current state
- PR #193 remains **open, Draft, unmerged**, and based on current `main`.
- Latest PR head is `415c4761bb4cac5bd636eac57e013762c1a69870`. This is a documentation-only commit updating `billing/README.md` and the PR description to record the focused PostgreSQL concurrency evidence.
- The latest code-bearing commit is `3c6ecb2a42e43e863ce3ef5041640207562df55b`. On that exact code head:
  - Stripe billing workflow [run 50999901909](https://github.com/aniable77/ai-squad/actions/runs/50999901909) — success.
  - Frontend validation [run 50999901916](https://github.com/aniable77/ai-squad/actions/runs/50999901916) — success.
- The disposable PostgreSQL 17 job applied the five proposed migrations and passed the grants/RLS/RPC, event deduplication, stale/same-second ordering, and reconciliation assertions.
- A focused two-connection advisory-lock ordering test passed: a newer event persisted while an older event waited on the same subscription lock; the older event was then marked stale. This is a targeted regression check, **not** broad concurrency stress testing.
- No workflow run was returned for the later documentation-only commit `415c4761bb4cac5bd636eac57e013762c1a69870`.

### Gate 2 decision
The draft has stronger automated SQL evidence, but staging parity, broader transactional stress, Stripe sandbox acceptance, full lifecycle/risk handling, customer self-service, entitlement enforcement, and adult-operator business decisions remain outstanding. Billing remains unmounted and default-off; no migrations were applied and no payment objects or production settings were created.

**Gate 2 remains open for release. Gate 4 remains NO-GO / NOT AUTHORIZED.** No PR was merged, no public policy was published, and no production deployment or migration was performed by this checkpoint.


## Task 4 billing parallel-session verification delta — 2026-12-22

This addendum supersedes the immediately preceding Gate 2 head and run references. It does not change the release decision.

PR #193 remains open, Draft, and unmerged. Its latest head is `10b14b892e975433ead7ab8d01a0ca64c9d74ed3`; the code-bearing workflow commit is `a33265083540a7f455e5c87656cdfdc4cc82c297`.

Exact code-head CI:
- Stripe billing workflow [run 51176483809](https://github.com/aniable77/ai-squad/actions/runs/51176483809) — success.
- Frontend validation [run 51176483983](https://github.com/aniable77/ai-squad/actions/runs/51176483983) — success.

The disposable PostgreSQL 17 job applied all five proposed migrations and passed the migration/integration assertions, the focused two-session lock-ordering test, and a new parallel test using 24 independent PostgreSQL clients. The parallel test observed 18 simultaneous lock waiters and verified that the newest event (created value 324) was the final persisted subscription state. The job log explicitly reported: `Parallel delivery check passed: 24 independent clients; 18 observed lock waiters; final event 324 persisted.`

This is stronger targeted regression evidence, not exhaustive transaction stress, full snapshot/webhook race coverage, or real Supabase staging parity. Stripe sandbox acceptance, full lifecycle/risk handling, customer self-service, entitlement enforcement, and operator business decisions remain open. Billing stays unmounted and default-off; all proposed migrations remain unapplied.

**Gate 2 remains open for release. Gate 4 remains NO-GO / NOT AUTHORIZED.** No PR was merged, no payment object was created, and no production setting, database, or deployment was changed by this verification.


## Task 4 current cross-gate status refresh — 2026-12-22 21:50 UTC

This addendum supersedes earlier Gate 1–4 snapshots and PR/test references above where they conflict. It is a documentation/status update only. **Overall release remains NO-GO / NOT AUTHORIZED.**

### Gate 1 — PostHog privacy
- Live project 772685 currently reports raw-IP discard enabled for stored events, console-log capture disabled, performance capture disabled, autocapture opted out, Session Replay disabled, and US ingestion host `https://us.i.posthog.com`.
- The authorized app URL list remains empty. Internal/Test cohort 766034 matches zero identities; Revenue Analytics and Marketing Analytics test-account filters remain off.
- GeoIP transformation v2 remains enabled and still derives approximate location from the incoming event IP. Active source contains no `print(...)` calls; platform-generated pipeline log/metric retention, access, export, and deletion remain unverified. Raw-IP discard does not stop GeoIP processing.
- Event retention inherits 12 months for events only. Profiles, logs, exports, and backups require separate review.
- PR #186 contains the consent-first client, but production `main` still uses the older analytics initializer. Gate 1 remains open pending exact owned-origin confirmation, internal/test identity process, GeoIP decision, project-member/build-config review, and qualified privacy review.

### Gate 2 — Billing
- PR #193 remains open, Draft, unmerged, and default-off/unmounted. Latest PR head: `0b42a90acaed33c6e974abfe2d92a8a078313ef4`.
- Latest-head validation [run 51176798094](https://github.com/aniable77/ai-squad/actions/runs/51176798094), billing tests [run 51176798058](https://github.com/aniable77/ai-squad/actions/runs/51176798058), and disposable PostgreSQL migration/concurrency tests [run 51176798058](https://github.com/aniable77/ai-squad/actions/runs/51176798058) passed. The PostgreSQL workflow ran against a disposable database, not production.
- No live Stripe objects, payment credentials, webhook endpoints, production Worker route, Supabase migration, or payment state were created or changed. Customer self-service, full lifecycle/risk coverage, server-side entitlement enforcement, broader race coverage, and business decisions remain open. Billing is not required for the free-first beta and remains disabled.

### Gate 3 — Privacy & Terms
- PR #195 remains open, Draft, unmerged, internal-only. Latest head: `b226fca4c0af52c18642d7a44ece7e0e17b72dfa`. Its exact-head frontend/legal-draft validation [run 51178369027](https://github.com/aniable77/ai-squad/actions/runs/51178369027) passed.
- The project owner reports that the responsible operator reviewed and approved all materials sent to them, including the operator handoff. This is a user-reported approval and has been recorded as such in the handoff and PR description. The formal sign-off table still does not contain the reviewer name/role, review date, or conditions; those details have not been independently verified in this repository.
- Qualified privacy/legal review remains separately outstanding. Operator identity/contact, jurisdiction, audience/age/guardian approach, consent basis and disclosures, provider/subprocessor details, complete retention/deletion and account-rights handling, user-content terms, support/enforcement, and consumer terms still need factual completion and review.
- No Privacy Notice or Terms has been published, and no acceptance flow is enabled.

### Staging identity and account-sync acceptance
- The isolated staging Pages/Worker path has passed guest-mode/browser and provider smoke checks. This does not constitute account acceptance.
- Hosted staging Supabase Auth definitively returned HTTP 400 `Unsupported provider: provider is not enabled` for Google OAuth. The staging Google provider is disabled.
- The next step requires an operator-owned staging-only Google OAuth Web client, staging Supabase provider and redirect configuration, and two controlled disposable staging identities. Real Google OAuth, two-account ownership isolation, cross-browser/cross-device sync, and adversarial two-user RLS acceptance have not passed. Do not use production accounts or credentials.

### Production database security — separate critical gate
- Production readbacks still show excessive client grants on `conversations`, `projects`, and `squad_memories`, direct client privileges on `username_signup_attempts_id_seq`, and broad `postgres` defaults for future public tables/sequences/functions.
- The prepared least-privilege migrations have been applied and verified in staging only; none has been applied to production. Production execution requires responsible operator/database-owner review, a recoverable backup, a planned change window, explicit execution authorization, and post-change effective-privilege plus application smoke verification.
- The latest inventory found zero current public relations owned by managed role `supabase_admin` in production or staging. Do not attempt to alter or impersonate that role; its defaults are a future-object ownership/grant guardrail, not a currently observed application-table exposure.

### Gate 4 — Release authorization
- PR #186 remains open, Draft, unmerged. Latest head: `c29897a57fa7d7c238a10660a01a004deda62165`; GitHub reports a clean merge state. Exact-head frontend validation [run 51178473302](https://github.com/aniable77/ai-squad/actions/runs/51178473302), isolated staging Pages artifact build [run 51178473616](https://github.com/aniable77/ai-squad/actions/runs/51178473616), and Chromium browser smoke [run 51178473448](https://github.com/aniable77/ai-squad/actions/runs/51178473448) all passed. The staging artifact was uploaded for review only and was **not deployed**.
- Green CI and GitHub mergeability do not clear production security, live staging identity acceptance, unresolved operator data decisions, qualified privacy/legal review, or release authorization.
- **NO-GO / NOT AUTHORIZED.** No PR was merged, no production migration/deployment was performed, no Google OAuth provider was enabled, no billing was activated, and no public policy was published during this checkpoint.


## Task 4 billing concurrency verification update — 2026-12-22 22:03 UTC

This addendum supersedes the Gate 2 PR-head and CI references above where they conflict. It does not change the release decision.

PR #193 remains open, Draft, unmerged, default-off, and unmounted. Latest head: `a071d605cd1605a0d8050bbcfd27e6af52f12f32`.
- Billing workflow [run 51180930792](https://github.com/aniable77/ai-squad/actions/runs/51180930792) — success.
- Frontend validation [run 51180930810](https://github.com/aniable77/ai-squad/actions/runs/51180930810) — success.
- The disposable PostgreSQL 17 job applied all five proposed migrations and passed grants/RLS/RPC, duplicate event, stale/same-second ordering, and reconciliation assertions.
- Focused two-session event ordering passed; a newer event persisted and an older waiting event was marked stale.
- Parallel webhook ordering passed with 24 independent clients and 24 observed lock waiters; event 324 remained the final persisted state.
- New concurrent Customer mapping registration passed with 24 independent clients and 24 observed lock waiters. All calls converged on one durable synthetic Customer mapping; attempts to rebind the user or map the same Stripe Customer to another user were rejected.

This extends disposable-PostgreSQL concurrency coverage for the proposed database functions. It does not prove Stripe sandbox behavior, real Supabase staging parity, the external Stripe Customer-create/database-registration interruption path, exhaustive webhook/snapshot race coverage, or complete billing lifecycle and entitlement enforcement. Billing remains unnecessary for the free-first beta and stays disabled.

No Stripe objects, customer records, payments, live webhook endpoints, production secrets, production Worker routes, or staging/production database migrations were created or changed. Gate 2 remains open for release; Gate 4 remains NO-GO / NOT AUTHORIZED.


## Task 4 beta browser-smoke verification update — 2026-12-22 22:08 UTC

This addendum supersedes the immediately preceding PR #186 browser-smoke status and head references.

PR #186 remains open, Draft, unmerged, and mergeable. Latest head: `fa0de4d1f2c8c952b35246cfacdab420c0645101`.
- Frontend validation [run 51182270701](https://github.com/aniable77/ai-squad/actions/runs/51182270701) — success.
- Isolated staging Pages artifact build [run 51182270689](https://github.com/aniable77/ai-squad/actions/runs/51182270689) — success; artifact upload only, not deployed.
- Chromium browser smoke [run 51182270659](https://github.com/aniable77/ai-squad/actions/runs/51182270659) — success.

The browser-smoke harness was tightened to normalize optional trailing slashes for the mocked Squad Memory REST path and to include the actual request URL in any missed-route diagnostic. This is a test-harness change; no production application code or endpoint was altered to make the test pass. The prior run failed in the smoke assertion because the expected mock DELETE record was absent; the latest exact-head rerun passes.

These checks establish source validation and isolated preview behavior only. They do not establish live Supabase account isolation, staging Google OAuth acceptance, production database remediation, qualified privacy/legal approval, or release authorization. **Gate 4 remains NO-GO / NOT AUTHORIZED.** No deployment, production migration, billing activation, or policy publication occurred.


## Production username-signup beta-pause verification — 2026-12-22 22:10 UTC

A fresh read-only Supabase Edge Function inventory/source readback compared the production and dedicated staging projects:

- **Production** `username-signup`: ACTIVE, version 3. Its deployed `index.ts` contains input validation, rate limiting, and then calls `admin.auth.admin.createUser(...)`; it has no `USERNAME_SIGNUPS_ENABLED = false` beta-pause guard.
- **Staging** `username-signup`: ACTIVE, version 6. Its deployed source contains `const USERNAME_SIGNUPS_ENABLED = false` and returns HTTP 403 before any Auth Admin create-user call.
- PR #186 contains the reviewed pause-guard source. Existing-account username/password login uses the separate Auth password-grant flow and should remain available; this pause affects new username/password account creation only.

**Production beta gate remains open:** the staging 403 test does not prove production is paused. The responsible adult/operator must authorize and coordinate the production Edge Function deployment through the normal change process, then verify the deployed function version/source, the expected 403 response using a controlled safe test that cannot create a user, and that existing-account login still works. No production signup request was sent in this verification, to avoid accidentally creating an account. No Edge Function deployment, production setting change, user creation, or other production mutation occurred.

This item is separate from the production database privilege-remediation gate, staging Google OAuth/two-account acceptance, PostHog review, qualified Privacy/Terms review, and final release authorization. **Gate 4 remains NO-GO / NOT AUTHORIZED.**
