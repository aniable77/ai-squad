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


## Expanded guest-feature smoke verification (2026-12-19)

This checkpoint supersedes earlier statements above about the scope of the current guest browser suite.

### Main branch and deployed site

- Current main commit: `87ad2134a3a4a96a26cf5709f72e0224c44b1f19`.
- Frontend validation run `50542325390` completed successfully.
- GitHub Pages deployment run `50542325211` completed successfully.
- Post-deployment Chromium browser smoke run `50542364544` completed successfully against the deployed main revision.
- The deployed browser log confirms the combined test suite passed, including the new local attachment validation cases, guest memory workflows, and feedback persistence.

### Newly merged test coverage

- PR #154, merge commit `dcce581db4f9c90b8147f3f9e2928d6c0fcdcd22`: validates local text and GIF attachment preview/removal and fixes the empty preview container so its `hidden` attribute is respected after the final selection is removed. PR validation/browser runs `50541696001` and `50541696069` passed; main validation/deployment/post-deploy smoke runs `50541770366`, `50541770437`, and `50541834887` passed.
- PR #156, merge commit `216bee55ff3f77958fb9fb6a1818efae4e03eb79`: validates guest Squad memory toggle off/on, add, edit, reload persistence, and delete. The Supabase `squad_memories` endpoint is intercepted fail-closed, with an assertion that no guest cloud request occurs. PR validation/browser runs `50541882139` and `50541882154` passed; main validation/deployment/post-deploy smoke runs `50542002592`, `50542002645`, and `50542043487` passed.
- PR #159, merge commit `fe0076dcc41eea9b5e7e085083104f74c2c37b8a`: validates Helpful/Not helpful feedback selection, switching between choices, guest-local persistence, and restoration after reload without another chat request. PR validation/browser runs `50542057712` and `50542057702` passed; main validation/deployment/post-deploy smoke runs `50542177966`, `50542177947`, and `50542225801` passed.
- PR #158, merge commit `87ad2134a3a4a96a26cf5709f72e0224c44b1f19`: validates unsupported attachment type rejection, the 2 MB size limit, acceptance of four files, rejection of a fifth while preserving the accepted previews, and removal of all accepted previews. All test files are generated in memory. PR validation/browser runs `50542236190` and `50542236231` passed; main validation/deployment/post-deploy smoke runs `50542325390`, `50542325211`, and `50542364544` passed.

### Current automated guest/UI suite

The current deployed Chromium suite verifies:

- Intro stacking, auth UI state without submitting credentials, guest entry, onboarding, and composer shell.
- Mocked single-specialist chat and All Four collaboration, including four specialists, peer review, attribution, local persistence, and reload.
- Guest conversation rename, sidebar search, switching, deletion confirmation, fallback to the remaining chat, and transcript preservation.
- Empty image-prompt rejection and successful mocked image generation, accessible output, local persistence, reload, and no duplicate image request.
- Guest memory toggle, add, edit, delete, and reload persistence, with all cloud memory requests intercepted.
- Local text/GIF attachment preview and removal; unsupported file type and oversized file rejection; the four-file cap and fifth-file rejection.
- Helpful/Not helpful feedback selection and persistence across reload.
- Phone widths 320, 360, 375, 390, and 430 pixels; tablet widths 768 and 1024 pixels; desktop layout separation; status/support routes; no horizontal overflow; and no uncaught page errors.

### Isolation boundaries and what these tests do not prove

- All Combinze AI Worker calls in the smoke suite are intercepted by Playwright. The image success path returns a fixed tiny test image; it does not call a live image service or consume AI credits.
- The Supabase conversations and Squad-memory REST endpoints are intercepted fail-closed in guest-mode tests. Assertions verify that guest deletion and memory operations do not issue cloud writes.
- Attachment files are generated in memory. Selection, validation, and removal tests do not upload user files or submit a chat.
- Guest conversation deletion is not account deletion. It does not remove Supabase Auth users, account records, project data, or other cross-service data.
- The suite does not prove OAuth, authenticated signup/login, real model responses, live image generation, attachment processing by an AI model, authenticated cloud sync, recovery, account deletion, admin authorization, or billing. Those remain separate controlled acceptance tests.

### Unchanged release gates

- PR #143 account recovery remains a draft and is not production-ready. The hosted runtime, ingress/WAF, secrets, replay protection, disposable-account, and post-reset session gates described above remain required. No recovery migrations or Edge Functions have been deployed to production, and no eligible non-production Supabase environment has been established.
- PR #144 privacy/terms material remains internal draft content. Operator details, age/guardian disclosures, retention/provider handling, and qualified legal review remain unresolved. Do not publish unreviewed drafts as effective legal terms.
- PR #145 remains an account-deletion runbook only. The implementation and staging acceptance suite are still outstanding.
- Older recovery drafts #116 and #125 remain duplicate work and must not be merged independently.
- PR #1 remains an incomplete Stripe billing scaffold. Pricing, subscription lifecycle, webhook security/idempotency, and server-side entitlements remain outstanding; billing is not active.

The GitHub Pages workflow still publishes only its explicit nine-file allowlist. `LAUNCH_READINESS.md` remains excluded from the public artifact and internal.

No production Supabase settings, migrations, Auth users, Cloudflare Worker routes or secrets, paid AI requests, or Stripe billing configuration were changed by these tests or this documentation checkpoint.


## Verified guest Saved Prompts workflow and deployment (2026-12-19)

This checkpoint supersedes the main-commit reference above for the latest deployed revision.

### Main branch and deployed app

- Current main commit: `a60463245a7560503bb68c2fe1cf70393baadead`.
- Frontend validation on this commit completed successfully (Actions run `50542508423`).
- GitHub Pages deployment on this commit completed successfully (Actions run `50542508425`).
- Post-deployment Chromium browser smoke on this exact deployed main revision completed successfully (Actions run `50542546726`).
- PR #160, merged as commit `a60463245a7560503bb68c2fe1cf70393baadead`, adds guest Saved Prompts lifecycle coverage. Its PR frontend validation and Chromium runs (`50542432291` and `50542432312`) both passed.
- The Saved Prompts test verifies a guest can save a named prompt, restore it after reload, use it to populate the composer without submitting a chat request, and delete it. The test uses only guest local storage and the existing mocked Worker route.

### Current automated guest/UI coverage addition

- Saved Prompts can be created, retained across reload, placed into the composer without auto-send, and deleted. The test checks that using a saved prompt does not increase the intercepted chat-request count.
- This is guest/local behavior only. It does not verify signed-in cross-device prompt synchronization.

### Isolation and unchanged release gates

- Saved Prompt test content is synthetic and stored in the isolated guest browser context; no cloud account or real user data is used.
- The deployed suite continues to intercept Combinze AI Worker calls. Image generation remains a fixed mock in the smoke test; attachment tests create in-memory files and do not upload them.
- These additions do not change the separate requirements for real OAuth, authenticated signup/login, live model/image requests, authenticated cloud sync, attachment upload/processing, account recovery/deletion, admin authorization, or billing.
- PR #143 account recovery remains a draft and is not production-ready; hosted staging, ingress/replay, secrets, disposable-account, and session gates remain outstanding.
- PR #144 privacy/terms content remains internal draft material requiring responsible operator and qualified legal review. PR #145 remains a runbook only; account deletion implementation and staging acceptance remain outstanding.
- Older recovery drafts #116 and #125 remain duplicate work and should not be merged independently. PR #1 remains an incomplete Stripe scaffold; checkout, subscription lifecycle, webhook idempotency, and server-side entitlements are not active.

The GitHub Pages workflow continues to publish only its explicit nine-file allowlist. `LAUNCH_READINESS.md` remains internal and is not part of the public Pages artifact.

No production Supabase settings, secrets, migrations, Auth users, Cloudflare Worker routes, paid AI requests, Stripe configuration, or billing state were changed by this documentation checkpoint.


## Verified Projects, Image Creator recovery, and attachment submission (2026-12-19)

This checkpoint supersedes the current-main reference in the preceding Saved Prompts section.

### Latest main deployment

- Current main commit: `11111bc7a241360633aabf72b10e48a496cadca1`.
- Frontend validation run `50543085364` completed successfully.
- GitHub Pages deployment run `50543085377` completed successfully.
- Post-deployment Chromium browser smoke run `50543142701` is running at the time of this documentation update; do not report it as passed until its completion is confirmed.
- The Pages artifact continues to be generated from the explicit public-file allowlist. `LAUNCH_READINESS.md` remains excluded.

### Newly merged guest/browser coverage

- PR #164 adds Image Creator temporary-service failure coverage: a mocked 503 is retried exactly once with the same prompt; the error is shown; the dialog, prompt, and enabled Generate button remain available; and no failed image or assistant message is persisted. PR validation/browser runs `50542570702` and `50542570664` passed. It was merged into the history leading to current main.
- PR #165 adds guest Projects CRUD checks: create, rename, reload persistence, delete, and return to the empty state. The Supabase `projects` endpoint is intercepted fail-closed; tests assert no guest cloud project request. PR validation/browser runs `50542780639` and `50542780649` passed. Main validation/deployment/post-deploy smoke runs `50542869180`, `50542869217`, and `50542905957` passed.
- PR #168 fixes duplicate attachment rendering in `index.html` by removing a duplicate attachment-render block. It adds a guest text-file + GIF send test using the mocked Worker, verifies both attachment payloads, verifies local transcript persistence stores only name/type/size metadata (not raw file contents), checks composer previews clear after send, and verifies each attachment name appears exactly once after reload without a repeat chat request. PR validation/browser runs `50542980937` and `50542980948` passed. Main frontend validation and Pages deployment runs `50543085364` and `50543085377` passed. Post-deploy smoke run `50543142701` is still in progress at the time of writing.
- PR #167 was closed without merging as an earlier version of the attachment-send test; PR #168 supersedes it with the rendering fix and more precise assertions.

### Current automated guest/UI coverage

The deployed browser suite includes the previously documented chat, All Four, chat management, mocked image success/failure, Squad memory, Saved Prompts, local attachment preview/limits, assistant feedback, Projects CRUD, and responsive layout checks. The newly added attachment-send scenario verifies that a user can submit text + GIF through the intercepted mock and that the locally saved transcript retains metadata only.

### Isolation boundaries and unchanged launch gates

- Worker chat/image requests remain intercepted by Playwright. Image success and failure are fixed mock fixtures; no live image generation or paid AI usage occurs.
- Guest conversation, memory, and Projects cloud endpoints are intercepted fail-closed. Guest deletion, memory changes, and Projects CRUD tests assert no cloud write.
- Attachment tests generate files in memory. The mocked send test verifies that raw content is carried only in the intercepted request; the local transcript stores metadata rather than file bytes.
- These guest tests do not prove authenticated cloud sync, real OAuth, authenticated signup/login, live model responses, live image generation, or attachment processing by a live model.
- Recovery (PR #143), account deletion implementation (PR #145), legal review (PR #144), and billing (PR #1) remain outstanding as described above. No production Auth users, Supabase configuration or data, Cloudflare Worker secrets/routes, or Stripe billing state are changed by this checkpoint.
