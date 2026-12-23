# Combinze public-launch readiness — historical log with superseding 2026-12-22 checkpoint

This file preserves older engineering checkpoints as a historical log. The **2026-12-22 current checkpoint at the end of this file supersedes all earlier status statements**. It is an internal engineering handoff, not a legal certification or a claim that the service is ready for unrestricted public launch.

**Repository visibility:** The GitHub repository is currently public. This file is excluded from the deployed GitHub Pages artifact, but it remains viewable in the public repository and its branches. Do not store credentials, secrets, private personal information, or confidential provider material here. The responsible adult repository owner should decide whether the repository should remain public before adding more detailed operational material.

Current operator source of truth: [PR #196 — consolidated readiness and operator decision packet](https://github.com/aniable77/ai-squad/pull/196). The conversation-reported operator response is tracked in [OPERATOR_RESPONSE_RECORD_2026-12-22.md](https://github.com/aniable77/ai-squad/blob/docs/launch-readiness-dec22-current-gates/OPERATOR_RESPONSE_RECORD_2026-12-22.md); it does not independently clear the open gates. The current refreshed Privacy & Terms drafts are in [PR #195](https://github.com/aniable77/ai-squad/pull/195); supporting Gate 3 technical evidence is in [PR #187](https://github.com/aniable77/ai-squad/pull/187).

Do not rely on any earlier section's PR numbers, workflow IDs, release-gate state, or account-recovery/deletion description without checking the final 2026-12-22 checkpoint.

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

1. **Account recovery:** username signup creates an internal `.invalid` email alias and the frontend has no password reset or verified recovery-factor enrollment. Username-only accounts currently have no verified recovery factor. Do not advertise password recovery until a verified email or one-time recovery-code process is designed and tested.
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

## Superseding public-beta readiness checkpoint — 2026-12-22

### Conversation-reported operator response

The project owner shared an affirmative response attributed to the responsible adult/operator, including a reported GO intention. The response is summarized in [OPERATOR_RESPONSE_RECORD_2026-12-22.md](https://github.com/aniable77/ai-squad/blob/docs/launch-readiness-dec22-current-gates/OPERATOR_RESPONSE_RECORD_2026-12-22.md). It is reported intent only; identity/authority, exact production change details, backup/restore evidence, hosted staging acceptance, factual policy inputs, and qualified privacy/legal review remain open. The operator decision is **GO (reported by project owner)**; technical release execution remains **BLOCKED / NOT YET CLEARED** until those gates are evidenced.

**This section is the current status source of truth.** It supersedes older launch-gate notes above wherever they differ. The current operator decision is **GO (reported by project owner)**. Technical release execution remains **BLOCKED / NOT YET CLEARED**; this record does not claim production launch or authorize unscoped production operations.

### Current reviewed pull requests and exact-head CI

| PR | Workstream | Current exact-head checks | State / boundary |
|---|---|---|---|
| [#186](https://github.com/aniable77/ai-squad/pull/186) | Free-first beta app, consent-first analytics, staging gates, privilege-remediation SQL and username-signup pause proposal | Application-code head `3f15a095f00392a96b5b76cdece7133a8f7a6106`: Frontend 51192719604, Pages artifact 51192719524, Chromium 51192719492 — all passed. Current PR head `f9d71098ce3e6baa52241f8c33a584c6ab6b557a` adds review-document clarifications only; Frontend 51211210097, Pages artifact 51211210120 and Chromium 51211210000 — all passed on that exact head. Pages outputs were not deployed; application code is unchanged. | Open/draft/mergeable; not merged or deployed. |
| [#192](https://github.com/aniable77/ai-squad/pull/192) | Guarded account-deletion integration stacked on #186 | Head `47845de2fa6829cf8414dd7bffd3560a85349017`: Frontend run 50959994894 and Chromium run 50959994870 — both passed. | Open/draft/mergeable. Tests use synthetic accounts and intercepted Supabase/Worker requests. Not hosted real OAuth acceptance or production deployment. |
| [#193](https://github.com/aniable77/ai-squad/pull/193) | Optional, default-off Stripe billing scaffold | Head `a071d605cd1605a0d8050bbcfd27e6af52f12f32`: billing tests 51180930792 and Frontend run 51180930810 — passed; targeted disposable-PostgreSQL tests passed. | Open/draft/mergeable. No live Stripe sandbox acceptance, payment object, production migration, secret or entitlement lifecycle. Billing is not required for the free-first beta. |
| [#195](https://github.com/aniable77/ai-squad/pull/195) | Canonical refreshed internal Privacy & Terms package | Current head `41a31b9b9e3eda26a620a4920b422d18db03ad56`: Frontend/legal-artifact validation 51223659557 (#1552) — passed. The updated package includes exact Worker settings, aggregate-only ingestion evidence, and per-Worker operator decisions. | Open/draft/mergeable. Internal drafts only; no public policy or acceptance flow. |
| [#196](https://github.com/aniable77/ai-squad/pull/196) | Launch-readiness record and operator decision packet | Prior packet head `0f59d50beb92fd3ee160a06737ec3c85881433b2` passed Frontend validation `51213642243` (#1543). This new packet refresh updates current PR #187/#195 evidence and the live backup/Worker inventory; verify this new head's own Checks before treating it as validated. | Open/draft/mergeable. Documentation only; no production action. |
| [#187](https://github.com/aniable77/ai-squad/pull/187) | Supporting Gate 3 technical review documents | Current head `c44cbb21faccf573c321d45309fd2ee207c53b78`: Frontend validation 51214534696 (#1545) — passed; includes the 11-Worker audit and fresh D8 recovery evidence. | Open/draft/mergeable. Supporting internal evidence; #195 is the canonical refreshed policy-draft package. |
| [#188](https://github.com/aniable77/ai-squad/pull/188) | Production Agent Router exception-log source patch | Head `d4ebb65f35720800af2a2186366b454ef77f10ad`: Frontend/source validation 50942297029 — passed. | Open/draft. Source-only proposal; deployed Worker unchanged. |
| [#189](https://github.com/aniable77/ai-squad/pull/189) | Eight other Worker redaction review snapshots | Head `8bec3f805a82e80b553547b7c16cae101dd3124c`: Worker snapshot validation 50947877793 and Frontend run 50947877723 — passed. | Open/draft. Review snapshots only; not deployment artifacts. |

PR #194 is closed unmerged as a duplicate/superseded Privacy & Terms branch. PRs #190 and #191 are closed unmerged as superseded account-deletion integration attempts. PR #185 remains open/draft/non-mergeable as a historical source proposal; do not merge, retarget, rebase or force-push it. Active review PRs remain drafts; passing CI does not approve merging, deployment or production changes.

### Current production security and operational findings

#### 1. Supabase production privileges — critical separate change gate

A direct read-only comparison on 2026-12-22 found:

| Object | Production client-role grants | Staging comparison |
|---|---|---|
| `conversations`, `projects` | `authenticated` has row CRUD plus TRUNCATE, REFERENCES, TRIGGER and PostgreSQL 17 MAINTAIN. `anon` has no direct grants. | `authenticated` has CRUD only; `anon` none; no client TRUNCATE/REFERENCES/TRIGGER/MAINTAIN. |
| `squad_memories` | Both `anon` and `authenticated` have CRUD plus TRUNCATE, REFERENCES, TRIGGER and MAINTAIN. | `authenticated` has CRUD only; `anon` none; no client extra privileges. |
| `admin_members` | `authenticated` SELECT only; `anon` none. | Same. |
| `app_control` | Intended anon SELECT and authenticated SELECT/UPDATE are present, but both client roles also have MAINTAIN. | Intended SELECT/UPDATE only; no client MAINTAIN. |
| `username_signup_attempts` | No direct anon/authenticated table grants, but both roles have USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`. | Table/sequence absent in staging. |

All six production app tables have RLS enabled; RLS does not constrain TRUNCATE or MAINTAIN and does not erase direct object privileges. Production migration history does not contain the four proposed hardening migrations; staging migration history and effective privilege checks show the hardened grants there.

The four staged migration files on draft PR #186 are:
- `20261221203113_harden_public_table_privileges.sql`
- `20261221214126_harden_public_sequence_privileges.sql`
- `20261221225716_harden_public_function_privileges.sql`
- `20261221225818_revoke_global_public_function_execute.sql`

They remove broad client grants and restore only the application-required grants, and they are verified in staging. **They have not been applied to production.** Production also retains broad future-object defaults for `postgres`-owned public tables/sequences/functions. Staging's `postgres` defaults are hardened. The managed `supabase_admin` defaults remain broad and cannot be altered by project migrations; no current application public relation was found owned by that role in the documented inventory. Do not impersonate or attempt to alter the managed role.

Before any production migration, the responsible operator/database owner must review the exact SQL, confirm a recoverable backup and tested rollback plan, authorize the exact project and change window, and verify effective privileges plus app regressions afterward. This is separate from Gate 3 and requires its own specific authorization.

The production Supabase security issue readback also returned a warning that leaked-password protection is disabled due to the connected plan limitation. This is separate; do not upgrade or enable a paid feature without the account holder's decision.

#### 2. Production username-signup pause

- Production `username-signup` is ACTIVE at version 3 and does **not** contain the proposed beta pause guard.
- Staging `username-signup` is ACTIVE at version 6 with `USERNAME_SIGNUPS_ENABLED = false`, returning HTTP 403 before account creation.
- The pause guard is proposed in PR #186; existing-account login is a separate flow.
- No production signup attempt, new user creation or Edge Function deployment occurred during this inspection.

The operator must decide whether to deploy the pause, authorize the exact function update and rollback plan, then verify that new username/password signup is paused while existing-account login still works.

#### 3. PostHog and analytics consent

Latest live project readback:
- US ingestion host `https://us.i.posthog.com`.
- Raw-IP anonymization/discard enabled for ingested events; console capture, performance capture and Session Replay disabled; DOM autocapture opted out.
- Authorized app URL list is empty; exact app-origin ownership must be confirmed before adding it.
- Dynamic Internal / Test cohort 766034 currently matches zero people; Revenue Analytics and Marketing Analytics test-account filters are disabled.
- Event retention is 12 months for events; profiles, recordings, logs, exports and backups have separate controls.
- GeoIP remains enabled and may attach approximate city/region/country/continent/postal/coordinate/accuracy/timezone fields derived from event IP. Active GeoIP function version 2 has zero source-level diagnostic `print(...)` calls, but platform-generated pipeline log/metric retention, access, export and deletion remain unverified.

Current PR #186 source defers creating/requesting the PostHog SDK asset until an explicit or previously saved `granted` consent choice. Pending, denied or unreadable consent causes no SDK asset, event or feature-flag request. After grant, the approved SDK flow loads and captures only reviewed events. **Production `main` still uses the legacy no-consent-gate analytics initializer.** Do not claim production consent gating until a separately approved merge/deploy and post-deployment verification.

#### 4. Staging OAuth and account isolation

Staging Google OAuth remains disabled. Two-account ownership isolation, Google OAuth, cross-device persistence and two-user RLS acceptance require an operator-owned staging Google OAuth client and two controlled disposable identities. No production credentials/accounts should be used. Mocked browser tests do not prove these real hosted flows.

#### 5. Account deletion

PR #192 is the current beta-based integration review; PR #185 is historical/non-mergeable. The current PR #192 Frontend/Chromium checks passed, but the browser test uses a synthetic account and intercepts all Supabase/Worker requests. The deployed staging deletion Worker has not been updated to the newest AMR-only/logging source and real hosted Google OAuth deletion acceptance remains outstanding.

Remaining decisions include:
- Whether account deletion is required for the first beta.
- The route currently blocks **all** admin accounts from self-deletion, not only the last administrator.
- Capacity and interaction of the shared `CHAT_LIMITER` binding.
- Operation-ledger reconciliation identity, retention and two-person approval.
- Production-only service-role secret/binding and the proposed D1 operation-ledger migration.
- Independent backups, rollback, partial-failure handling and provider/log/backup residual copies.

Do not advertise account-wide deletion as available or perform destructive production account operations before these gates pass.

#### 6. Worker logging and legacy endpoint disposition

The deployed Worker source audit found 117 `console.error` calls and 111 caught-exception arguments across nine Workers. Draft PR #188 removes 31 from the main-based production router; PR #189 has eight review-only redacted snapshots removing 80. PR #192 includes static-only logging in its beta/account-deletion source. Their source checks passed on their checked heads, but **no deployed Worker was changed** by these PRs. Review each live Worker/version and authorize exact staged deployments separately.

The legacy Maker and four specialist Workers remain an operator decision: keep and secure, retire only after dependency verification, or temporarily restrict under an approved plan. A current frontend absence or a short metrics window does not prove there are no external/older consumers. Do not disable routes or rotate shared tokens based on missing recent metrics alone.

#### 7. Independent backup and restore

The connected Supabase organization is Free; no independent off-site export was verified. Cloudflare R2 is not enabled and no Workflow is configured. D1 export can temporarily interrupt query service. No scheduled independent copy or isolated restore drill was evidenced. Provider Time Travel is not an independent off-account backup. Approve destination, encryption/access, cadence, retention, RPO/RTO, export window and isolated restore acceptance before production database or account-deletion changes.

### Privacy & Terms and operator review record

- PR #195 is the current canonical Privacy & Terms draft package; its exact-head legal-artifact validation passed. The drafts are internal only, not linked from the public app and not effective terms.
- PR #187 contains supporting technical evidence and the detailed D1–D9 register.
- The project owner reports that the responsible operator reviewed and approved materials sent to them. This is user-reported and not independently verified in the repository. Reviewer identity/role, actual review date, conditions and individual D1–D9 outcomes remain to be formally recorded; qualified privacy/legal review is separate.
- Required factual inputs still include legal operator/entity, monitored contact, jurisdictions/audience/age, actual provider/model and subprocessor roles, retention/deletion behavior, data-rights workflow, content-license and consumer-terms positions.
- Approval of the draft documents or a general handoff does not authorize production database changes, provider setting changes, deployments, public policy publication or user-data operations.

### Release decision and unchanged boundaries

**Operator decision: GO (reported by project owner). Technical release execution: BLOCKED / NOT YET CLEARED.** The first beta can remain free-first; billing is optional and should stay off. The GO decision does not establish that the remaining gates are complete. Technical launch execution still requires resolution of the critical production database privilege gate, operator-owned staging OAuth/account-isolation acceptance, operator decisions, qualified privacy/legal review, backup/restore evidence, and supervised verification before production changes or a launch representation.

No production database migration, Edge Function or Worker deployment, PostHog setting mutation, public policy publication, Stripe activation, Pages deployment, secret change or user-data operation was performed by this documentation refresh.

Account recovery remains a separate future project and is not reintroduced as a first-beta blocker.


## Late Dec 22 Worker settings verification — superseding addendum

The dedicated Cloudflare Worker Script Settings endpoint was re-read for all 11 deployed Workers. This supersedes the earlier statement that staging router/chat Observability fields were simply unavailable:
- `combinze-agent-router`: explicit Observability enabled; persistent invocation logs, 100% sampling, query-string redaction enabled.
- `combinze-account-deletion-staging`: explicit Observability enabled; persistent invocation logs, 100% sampling, query-string redaction disabled.
- `combinze-agent-router-staging`, `combinze-chat-staging`, and `stick-clash-arena`: API returns `observability: null`; no explicit Observability object is present in the returned settings.
- `combinze-builder`, `combinze-creator`, `combinze-maker`, `combinze-researcher`, and `combinze-thinker`: top-level `observability.enabled=false` conflicts with nested `logs.enabled=true`; effective state is not inferred from those conflicting values.
- `ai-squad-backend`: explicit Observability enabled; persistent invocation logs, 100% sampling, query-string redaction disabled.
- All 11 Workers return `logpush=false`; Logpush is not interchangeable with Workers Logs.

The 2026-12-15 through 2026-12-22 UTC aggregate Workers Observability usage query returned 200 events, all for `combinze-account-deletion-staging`; no other service appeared in that bounded response. Only counts and event sizes were returned; no individual log content was retrieved.

PR #195's current exact head is `41a31b9b9e3eda26a620a4920b422d18db03ad56`; exact-head Frontend/legal-artifact validation `51223659557` (#1552) completed successfully. The operator decision is **GO (reported by project owner)**; technical release execution remains **BLOCKED / NOT YET CLEARED**.

No Worker setting, source, route, binding, secret, schedule, deployment, log record, database data, PostHog setting, public policy, billing configuration, or user data was changed by this verification.


## Owner clarification — launch decision is GO (2026-12-22)

The project owner has explicitly clarified in this conversation: **“Launch is a yes go.”** The decision record now reflects **GO (reported by project owner)** rather than treating the earlier affirmative response as tentative.

This does not change the independently verified technical state: production privilege remediation and signup pause remain undeployed; Worker redaction/configuration changes remain unperformed; independent off-site backup and restore testing are not evidenced; hosted staging OAuth/account-isolation acceptance remains open; and required Privacy & Terms facts and qualified review remain outstanding. Accordingly, the **decision is GO, but technical launch execution remains blocked pending those prerequisites and supervised verification**. Do not state that production is launched or that these changes have happened.

No production database, Worker, Edge Function, PostHog, billing, policy, deployment, secret, or user-data operation was performed by this clarification.


## Exact current PR-head and CI checkpoint — 2026-12-23 UTC

This recheck supersedes earlier PR-head and Actions references above where they differ. Check results apply only to the exact SHA shown.

| PR | Exact head | Checks / current status |
|---|---|---|
| [#186 — first public beta](https://github.com/aniable77/ai-squad/pull/186) | `27e98dcacb05b44fbfa20082ff3e2e7545e733fe` | Frontend `51228203962`, Pages artifact `51228203819`, and Chromium `51228203965` all passed. Open/Draft; artifact not deployed. |
| [#192 — account deletion integration](https://github.com/aniable77/ai-squad/pull/192) | `47845de2fa6829cf8414dd7bffd3560a85349017` | Frontend `50959994894` and Chromium `50959994870` passed on the old head. Fresh comparison to beta `27e98dcacb05b44fbfa20082ff3e2e7545e733fe` shows divergence: 15 commits ahead, 85 behind. Reconcile and rerun checks before integration; account deletion remains outside the first-beta blocker list. |
| [#193 — optional billing scaffold](https://github.com/aniable77/ai-squad/pull/193) | `a071d605cd1605a0d8050bbcfd27e6af52f12f32` | Billing tests `51180930792` and Frontend `51180930810` passed. No live Stripe acceptance; keep billing default-off and out of first-beta scope. |
| [#195 — Privacy & Terms package](https://github.com/aniable77/ai-squad/pull/195) | `41a31b9b9e3eda26a620a4920b422d18db03ad56` | Frontend/legal-artifact validation `51223659557` passed. Internal drafts only; factual inputs and qualified review remain outstanding. |
| [#196 — operator packet](https://github.com/aniable77/ai-squad/pull/196) | `8a35cb385c924816bc76c608a4262445bee0d396` before this refresh | Frontend validation `51235338773` passed on the preceding packet head. The exact new packet commit requires its own validation. |
| [#187 — supporting Gate 3 evidence](https://github.com/aniable77/ai-squad/pull/187) | `47f09123ca2dd7fc65141c703587a5c7cff486d0` | Frontend validation `51228556389` passed. Internal supporting material only. |
| [#188 — production-router log redaction](https://github.com/aniable77/ai-squad/pull/188) | `29f6eaeaa85a0e7664629ba8388716eb5c2085e8` | Frontend/source validation `51235008180` passed. Source candidate only; not deployed. |
| [#189 — other Worker redaction snapshots](https://github.com/aniable77/ai-squad/pull/189) | `66193061203fa89e148ddb6a7841435ada995099` | Frontend `51235203552` and Worker snapshot validation `51235203547` passed. Review-only snapshots; not deployment artifacts. |

The old [PR #185](https://github.com/aniable77/ai-squad/pull/185) is still Draft and non-mergeable; leave it untouched as historical work. Current `main` remains at `2a26e4f0e3b2f80a3589a30d12a65d621609b134`, so the beta source in PR #186 is not on the production website.

**Release disposition remains:** operator decision = **GO (reported by project owner)**; technical release execution = **BLOCKED / NOT YET CLEARED**. Production database privilege remediation, controlled production signup-pause deployment, backup/restore evidence, hosted staging OAuth and two-account acceptance, provider/analytics decisions, and qualified privacy/legal review remain separate prerequisites requiring responsible adult/operator supervision. No production migration, deployment, provider setting change, policy publication, billing activation, or user-data operation was performed by this checkpoint.


### Follow-up — exact packet-head CI and public Pages allowlist (2026-12-23 UTC)

- PR #196's preceding head `3c02773ec443f4becf3d19cc98c8c8a2a1490a70` passed exact-head Frontend validation run [51388034964](https://github.com/aniable77/ai-squad/actions/runs/51388034964).
- A read-only inspection of `scripts/stage-pages.mjs` confirmed that the explicit public Pages allowlist includes only the app HTML pages, service worker, web manifest, icon, robots and sitemap. It excludes `LAUNCH_READINESS.md`, `OPERATOR_DECISION_PACKET.md`, `OPERATOR_RESPONSE_RECORD_2026-12-22.md` and `PRODUCTION_DB_CHANGE_MANIFEST_2026-12-22.md`. The repository is still public, so this is not a privacy boundary for GitHub source files.
- No production deployment, migration, provider configuration, policy publication, billing activation, secret change or user-data operation was performed by this documentation check.


## Hosted staging OAuth probe — latest direct result (2026-12-23 UTC)

The Hosted staging browser acceptance workflow [51226804897](https://github.com/aniable77/ai-squad/actions/runs/51226804897) reached the dedicated staging Supabase Auth `/auth/v1/authorize` endpoint and received HTTP 400: `Unsupported provider: provider is not enabled`. It expected a 302 redirect to Google and correctly failed. No credentials were entered, no account was created, and the probe did not complete the remaining hosted guest assertions.

The tested commit `f608b0c14038643739ced42f0ff4dbec5c1c7dcd` is two commits behind current beta `27e98dcacb05b44fbfa20082ff3e2e7545e733fe`; those later commits changed only the frontend/PostHog static validators, not the hosted page or OAuth smoke script. Treat staging Google OAuth as **not enabled** until an operator-owned staging OAuth client and exact redirect allowlists are configured and this hosted check passes. Keep production OAuth settings untouched.


## Latest beta exact-head results (2026-12-23 UTC)

PR #186 current head `52c5ecb3f56aef7733e00843ca5f5ab3e259d5a0` passed Frontend validation [51420325843](https://github.com/aniable77/ai-squad/actions/runs/51420325843), staging Pages artifact build [51420325792](https://github.com/aniable77/ai-squad/actions/runs/51420325792), and Chromium browser smoke [51420325816](https://github.com/aniable77/ai-squad/actions/runs/51420325816). The hosted staging browser acceptance [51420315862](https://github.com/aniable77/ai-squad/actions/runs/51420315862) **failed**: the real staging Auth endpoint returned HTTP 400, `Unsupported provider: provider is not enabled`, instead of a Google OAuth redirect.

The beta smoke test now labels this accurately: a redirect target pointing to Supabase's callback URL is not proof that the callback executed or login completed. Hosted Google sign-in and two-account isolation remain unverified until an operator configures the dedicated staging provider/client and redirect allowlists. No production settings or data were touched. The staging Pages output remains a CI artifact, not a production deployment.
