# Combinze staging account and cloud-sync acceptance runbook

Status: prepared for operator execution. This document is internal and is not part of the GitHub Pages public-file allowlist.

## Purpose

Verify real Supabase Auth and cloud-data isolation on the dedicated staging project before a public beta. This is deliberately separate from the Playwright account-switch test, which uses mocked sign-in responses and only proves browser-local cache separation.

## Staging resources already verified

- Supabase staging project: `combinze-staging`, project ref `dkpxnlfzmpbszodjfljl`, region `us-east-1`.
- Cloudflare chat Worker: `combinze-chat-staging`.
- Its D1 usage database: `combinze-chat-staging`, database id `902c446d-5765-4b76-a58c-6487badebb1b`.
- The staging app tables `conversations`, `projects`, and `squad_memories` have RLS enabled with owner-scoped policies. A least-privilege grant migration was applied and verified on staging.
- At the latest read-only inspection, staging had zero Auth users and zero rows in conversations, projects, squad_memories, and admin_members; app_control has its single emergency-status row. No real staging OAuth sign-in has been recorded.
- **The staging auth path is not wired yet.** The current index.html hard-codes the production Supabase URL and publishable key. The current worker.js also hard-codes the production Supabase URL/key for session verification, admin checks, and the emergency-shutdown lookup. The public Pages site is production, not a staging frontend. Do not use it for this runbook.
- Before this runbook can be executed, create an isolated staging frontend build/preview that points to the staging Supabase project and a staging Worker configured with the staging Supabase URL and publishable key. Confirm the staging Worker emergency-status table and policies are present. Keep the production endpoints as the production defaults; the staging build must explicitly inject the staging values rather than relying on a fallback.

## Required operator preparation

1. First establish the isolated staging frontend origin described above. Then use the Supabase dashboard for the **staging project only** and add that exact staging preview origin to the Auth redirect allowlist. Do not use `https://aniable77.github.io/ai-squad/`; it is the production app.
2. Confirm Google is enabled as an Auth provider in the staging project. Use a dedicated OAuth client owned by the responsible operator and configure its authorised redirect URI using the callback URL displayed by the staging Supabase Auth dashboard. Do not copy the production OAuth client secret into staging.
3. Add only operator-controlled disposable test identities to the Google OAuth test-user allowlist, if the provider is in testing mode. Keep passwords, client secrets, refresh tokens, and access tokens out of GitHub, screenshots, chat messages, and test logs.
4. Verify the staging publishable key and Auth URL are the values used by the staging frontend and staging Worker. Add a fail-closed assertion to the staging test that rejects the production Supabase URL. Do not point the staging test page or browser at production Supabase.
5. Open two separate browser contexts (or devices) with independent storage. Use test accounts A and B. Do not use a real personal account or a production customer account.

## Acceptance procedure

### A. Account A persistence and cross-context sync

1. Sign in as account A using the staging Google sign-in button.
2. Confirm the signed-in identity is account A and the workspace shows the cloud-sync status as synced.
3. Create a conversation with a unique, non-personal marker such as `STAGING-A-CHAT-20261221-01`.
4. Create a project with a unique marker such as `STAGING-A-PROJECT-20261221-01`.
5. Add a user-approved Squad Memory marker such as `STAGING-A-MEMORY-20261221-01`.
6. Wait until conversation, project, and Squad Memory syncs complete. Refresh the page and confirm all three markers remain.
7. In browser context 2, sign in as account A. Confirm the same three markers appear after cloud sync. This verifies actual cross-context persistence rather than localStorage-only survival.

### B. Account isolation

1. In browser context 1, sign out of account A and sign in as account B.
2. Confirm the active workspace has no Account A conversation, project, or memory marker.
3. Create a distinct B conversation, project, and memory marker.
4. Refresh context 1. Confirm B's markers persist and A's markers remain absent.
5. In browser context 2, sign out A and sign in as B. Confirm only B's markers appear.
6. Sign back into A in a separate context and confirm only A's markers appear.

### C. Owner-scoped access checks

1. While signed in as A, verify A can create, read, update, and delete A's own test conversation, project, and memory.
2. While signed in as B, verify B can create, read, update, and delete B's own test data.
3. Confirm the normal app interface never displays A's markers in B's workspace or vice versa.
4. If the operator performs direct API-level RLS tests, use only staging access tokens and the staging project URL. Verify that B cannot select, update, or delete A-owned rows. Never paste bearer tokens or API keys into test output.

### D. Cleanup and evidence

1. Capture a redacted pass/fail record showing browser context, test account label (A/B only), feature type, and result. Do not capture credentials or token values.
2. Remove only the synthetic marker records from the staging environment once both contexts have passed. Delete disposable staging Auth users only through the staging dashboard after all sync and cleanup checks complete.
3. Re-run the staging table-privilege query and confirm RLS remains enabled and client grants remain least-privilege.

## Pass criteria

All of the following must pass:
- Google OAuth sign-in succeeds for two independently controlled staging identities.
- A's conversation, project, and Squad Memory sync survive reload and appear in a second browser context.
- B's workspace never displays A's data, before or after refresh, sign-out, or account switching.
- B's data similarly remains private from A.
- Both accounts can perform normal CRUD on their own data.
- No test request, Auth user, storage row, D1 record, OAuth configuration, or credential is written to production.

Any cross-account visibility, ambiguous active identity, failed sign-out, stale cloud-sync response, or failure to isolate the project is an automatic fail and release blocker. Stop the test and preserve the redacted evidence; do not retry using production accounts.

## Current status

**Not ready to execute with real accounts.** The repository's Playwright test covers synthetic account-switch/cache isolation only. Staging currently has no test accounts, and the frontend/Worker still hard-code production Supabase configuration. First build and verify the isolated staging frontend plus Worker environment configuration; then the responsible project operator must configure staging OAuth and provide two controlled test identities.


## Updated staging resource state — 2026-12-21

The earlier section saying the staging Worker was not wired is superseded by the following verified deployment state:

- The isolated staging Supabase project is `dkpxnlfzmpbszodjfljl`; its publishable key is configured as a Worker binding, not embedded in the Worker source.
- The staging-only `combinze-chat-staging` Worker has been deployed using the exact current PR branch `worker.js` source (source SHA `dc6af27eb85afba500af0107a86acf8b54e6f3cc` at last verification). It has `RUNTIME_ENV=staging`, `SUPABASE_URL` set to the staging project, `SUPABASE_PUBLISHABLE_KEY` set as an isolated binding, `ALLOWED_ORIGINS=http://127.0.0.1:4173`, the separate `combinze-chat-staging` D1 database, Workers AI, and separate chat/image rate-limit namespaces. Its workers.dev subdomain is enabled and previews are disabled.
- The Worker source keeps its production Supabase values only as fallback constants. The staging runtime guard returns 503 if the staging URL/key/origin is missing, if the runtime is not staging, or if the staging environment resolves to the production fallback.
- `scripts/stage-staging-pages.mjs` now builds an isolated `dist-staging` artifact. It requires the staging Supabase URL, staging publishable key, and staging Worker URL from environment variables; replaces production URLs/keys in the staging HTML; rejects any remaining production Supabase or Worker URL; and marks the artifact noindex. It does not deploy the artifact to a public Pages project.
- The staging Worker has passed real current-PR-source provider acceptance (workflow run [50902924396](https://github.com/aniable77/ai-squad/actions/runs/50902924396), retry attempt 2): four specialist greetings, latest-message/context regression, real Qwen Think-mode inference, real Workers AI image generation, and before/after isolated D1 usage reads. The smoke uses synthetic prompts and a local-preview Origin. This does not create Auth users or test cloud sync.

### Remaining prerequisite before real account sync

The remaining account/cloud-sync acceptance is **not executable yet** because there is no deployed, reachable staging frontend URL and no staging Google OAuth provider/client + redirect allowlist prepared by the responsible owner/operator. The build script is ready to produce a safe artifact, but an artifact build is not a hosted OAuth callback target.

Before continuing, a responsible operator must create or select a staging Pages hosting target, deploy only `dist-staging`, register that staging URL in the staging Supabase Auth redirect allowlist, and configure an operator-owned staging Google OAuth client with the exact callback URL shown by Supabase. The production GitHub Pages URL must not be reused as the staging app Origin or OAuth callback. The Worker currently allows only the local preview origin for the CI smoke; update its staging-only `ALLOWED_ORIGINS` binding to the selected hosted staging URL before browser-based live OAuth acceptance. Keep production bindings unchanged.

At the last read-only inspection, staging still had zero Auth users and zero rows in conversations, projects, squad_memories, and admin_members. The only staging app_control row is the emergency-status flag. The Supabase project has no pgTAP test-helper extension or Auth user-creation test helper installed. No real two-account Auth or cross-device sync test has passed.

Do not create fake rows directly in `auth.users`, disable constraints, grant broad database roles, or bypass Auth internals to simulate two users. Use two operator-managed disposable staging identities, then run Sections A–D above and delete only those staging identities and markers after independent verification.


## Updated live signup-pause test result — 2026-12-21

Staging `username-signup` is now deployed with project-specific CORS and the existing early 403 beta-pause guard. The branch-push smoke [50905146657](https://github.com/aniable77/ai-squad/actions/runs/50905146657) sent a real HTTP POST to the staging function from `http://127.0.0.1:4173`, using only the staging project URL and publishable key. It returned HTTP 403 with the explicit “account creation is paused during this beta” response. The guard runs before any Auth Admin createUser call, so no test user was created.

This is a staging endpoint test only. Production username-signup has not been deployed or modified. Real Google OAuth/cross-device sync remains open until a hosted staging frontend, owner-managed staging OAuth client/redirect, and two controlled disposable accounts are available.


## Correction: isolated staging Pages artifact now built, not hosted — 2026-12-21

The earlier “not ready to execute” section is updated by this checkpoint:

- `scripts/stage-staging-pages.mjs` and `scripts/validate-staging-pages.mjs` now produce and verify a seven-file `dist-staging/` artifact using the dedicated staging Supabase URL, staging publishable key, and `combinze-chat-staging` Worker URL.
- Staging builder output removes the production canonical URL, Open Graph URL, and JSON-LD application URL; sets all four HTML pages to `noindex,nofollow`; and fails if production Supabase, production Worker, or production Pages URLs remain.
- CI workflow [50905735709](https://github.com/aniable77/ai-squad/actions/runs/50905735709) succeeded and uploaded artifact `combinze-staging-preview-6de896d6d8f92829ef07b622630e74a1ac083777` (69,301 bytes; expires 2026-12-28 21:41 UTC).
- This is **not a hosted staging app**. The artifact has not been deployed to a Pages project or custom domain, and no public staging URL or OAuth callback target exists yet.
- The production source files still contain production defaults by design; only the generated `dist-staging/` HTML uses staging endpoints. The active staging Worker separately uses verified staging bindings and refuses production fallback configuration.

Real Google OAuth, two-account cloud sync, account isolation at the Supabase API/RLS boundary, and cross-device persistence remain untested. An authorized operator still needs to select and deploy a staging host, register its exact origin/redirect with staging Supabase Auth, configure an operator-owned staging Google OAuth client, update only the staging Worker `ALLOWED_ORIGINS` binding, and provide two controlled disposable staging identities. No credentials should be placed in the repository or test logs. Keep the account/cloud-sync beta gate open until Sections A–D above pass.


## Latest verified staging source/build status — 2026-12-21 21:45 UTC

This section supersedes the older staging Worker source SHA and the earlier wording that the staging frontend configuration was not yet buildable:

- The active staging Worker source is byte-for-byte identical to PR branch `worker.js` blob `0e612fdc639e83a5125fa70dce9fdae5e191c18b`. Active staging version: `15585531-81f1-4928-b340-144944c262e8`. It has staging-only runtime/Supabase/D1 config and allows only the local preview origin at present.
- Real current-source provider acceptance passed in run [50905146657](https://github.com/aniable77/ai-squad/actions/runs/50905146657), including all four specialists, latest-message context, Think mode, live image generation, staging usage accounting, and HTTP 403 from the staging username-signup pause.
- Staging Pages artifact build passed in [50906010538](https://github.com/aniable77/ai-squad/actions/runs/50906010538). The latest artifact is `combinze-staging-preview-575846ec7dfb4b30d15c5b5f41c047caea092ae4`, artifact ID `17482083287`, 69,301 bytes, retained until 2026-12-28 21:42 UTC. It contains seven files and passed checks for noindex metadata and absence of production endpoints/URLs. An independent ZIP inspection confirmed those properties in the actual artifact contents.
- The artifact has **not** been deployed to the Pages project. A dedicated `combinze-staging` Pages project is now present with subdomain `combinze-staging.pages.dev`, no deployments, no custom domains, and no Git source. Its creation source was not established; no project settings were changed in this inspection. The subdomain is reserved, but there is no live staging URL or OAuth callback target yet. The remaining safe next step requires the responsible operator to approve a staging host and configure the owner-controlled Google OAuth client/redirect for the staging Supabase project. Do not use production Pages or production OAuth credentials.

The current PR head also passed frontend validation and Chromium browser smoke: [50906011014](https://github.com/aniable77/ai-squad/actions/runs/50906011014) and [50906010524](https://github.com/aniable77/ai-squad/actions/runs/50906010524). These synthetic browser tests still do not count as real cloud sync acceptance.


## Staging host remains an operator decision — 2026-12-21

A read-only Cloudflare Pages inventory returned no existing Pages projects. The validated artifact was independently inspected and contains the expected seven files, four noindex HTML pages, staging Supabase/Worker URLs, and no production endpoints or Pages origin.

A `combinze-staging` Pages project now exists with a reserved `combinze-staging.pages.dev` subdomain but no deployments; no project settings were changed during this inspection. No public deployment was made. The staging Worker is currently configured to accept only the local preview origin, and the staging Google OAuth provider/redirect is not configured. Do not publish the artifact as a seemingly finished account-sync preview until the responsible operator approves the public staging hostname and guest-AI exposure, adds the hostname only to staging Worker/Edge Function CORS allowlists, and configures the staging Google OAuth client/redirect. Publishing the site before then would leave sign-in and cross-device cloud sync unavailable; widening the Worker origin to a public host also allows that host to call the guest AI path, subject to the staging D1 daily budget guard.

The CI artifact is a build/validation checkpoint only, not a hosted URL or live OAuth callback target.


## PWA isolation in the staging artifact — 2026-12-21 21:49 UTC

The staging builder now also:
- Prefixes all four browser-tab titles with `[STAGING]`.
- Rewrites the `apple-mobile-web-app-title` metadata to `Combinze Staging`.
- Rewrites the copied service worker cache key from the production cache namespace to `combinze-staging-shell-v31`.
- Fails validation unless every HTML title is visibly marked staging and the service worker uses the staging-only cache key.

The latest artifact build [50907160727](https://github.com/aniable77/ai-squad/actions/runs/50907160727) passed. Artifact `combinze-staging-preview-3f38eb9ed61d32df8af1a260b3f61af5e5a9e1e5` (ID `17482044254`, 69,358 bytes, expires 2026-12-28 21:48 UTC) was downloaded and inspected: seven files, four staging-titled/noindex HTML pages, isolated staging PWA name/cache, and no production endpoint markers. No hosting or Pages project has been created.

## Final staging hosting and CI state — 2026-12-21 21:51 UTC

A read-only Pages list initially returned no projects; direct lookup then found an existing empty project named combinze-staging, subdomain combinze-staging.pages.dev, direct-upload source, no deployments, and no custom domains. No Pages settings were changed. The artifact has not been uploaded or deployed to this project.

Current PR head ec00ed936b07ff3de774ab057647be2bbfd09532 passed frontend validation (run 50907657164), Chromium browser smoke (run 50907657264), and staging Pages artifact build (run 50907657123). The browser run covers synthetic account-switch/cache isolation only. The artifact builder separately checks noindex, staging title, staging manifest identity, no production endpoint markers, and unique PWA cache namespace.

The remaining live cloud-sync gate is not a software-build blocker; it requires the responsible operator to approve hosting and guest-AI exposure, deploy the artifact to the existing empty staging Pages project, configure the staging Supabase Auth URL/redirect and operator-owned Google OAuth client, update only staging Worker/Edge Function CORS origins, and provide two controlled disposable staging accounts. Keep all production configuration untouched.

## Hosted staging preview is now available — 2026-12-21

The separate Pages project `combinze-staging` has been direct-upload deployed:
- Stable URL: `https://combinze-staging.pages.dev`
- Current deployment URL: `https://a4636c34.combinze-staging.pages.dev`

The hosted smoke [50908685952](https://github.com/aniable77/ai-squad/actions/runs/50908685952) confirmed the Pages root/admin/status/support pages return 200 with noindex metadata; staging-only Supabase/Worker endpoints are used; Worker health and usage accept the stable Pages origin; and the staged signup endpoint returns HTTP 403 with correct CORS. No login account was created.

The staging Worker and staging Edge Function CORS allow the stable project URL, current deployment URL, and local CI preview only. Production Pages origin is not allowed by the staging Worker/function. Production configuration remains untouched.

The previous OAuth blocker is now reduced to the owner-managed OAuth setup and actual acceptance:
1. Register a Google OAuth client owned by the responsible adult/operator for the staging app.
2. Add Supabase's exact staging callback URL to that OAuth client.
3. Confirm `https://combinze-staging.pages.dev` and the current deployment URL are in the staging Supabase Auth redirect allowlist/site URL configuration.
4. Enable Google only in the staging Supabase project; do not change the production provider configuration.
5. Create two disposable staging identities and run the two-account/cross-device synchronization and RLS ownership tests in Sections A–D above.

Until those steps are completed, guest mode and static page delivery are accepted, but Google sign-in, cross-device cloud sync, and two-user RLS acceptance remain open. No Auth users have been created in staging yet.


## Hosted staging guest-browser check passed — 2026-12-21

The hosted staging browser acceptance run [50909468875](https://github.com/aniable77/ai-squad/actions/runs/50909468875) passed using Chromium against `https://combinze-staging.pages.dev`.

The browser completed Get Started → guest mode, showed the app workspace and composer, and reported `innerWidth=390` and `documentWidth=390` on the 390px mobile viewport. It performed a browser-side fetch to the dedicated staging Worker's `/usage` route and received HTTP 200 with numeric counters. It made zero requests to production Pages/Supabase/Worker hosts and logged zero uncaught page errors.

This verifies hosted staging delivery and guest-mode browser operation. It is not a Google OAuth acceptance and does not test real signed-in cloud sync or row-level access between two Auth users.


## Live staging preflight refresh — 2026-12-21

A new read-only check against staging project `dkpxnlfzmpbszodjfljl` found:

- Project state: `ACTIVE_HEALTHY`, region `us-east-1`, Postgres 17.
- Current tables: `conversations`, `projects`, `squad_memories`, `admin_members`, and `app_control`. RLS is enabled on all five.
- Current row counts: 0 Auth users; 0 rows in `conversations`, `projects`, `squad_memories`, and `admin_members`; one `app_control` emergency-status row.
- The only deployed staging Edge Function is `username-signup` v6 with `verify_jwt=false`; its handler performs its own early beta-pause response. This function is not the Google OAuth provider and does not establish that Google sign-in is configured.
- Supabase security issue scan completed and returned no findings for staging.
- Direct `pg_policies` readback confirms the owner predicates on conversation/project/memory SELECT, UPDATE, and DELETE; INSERT uses the matching owner predicate in `WITH CHECK`; UPDATE uses both `USING` and `WITH CHECK`. The admin-membership SELECT policy only permits the caller's own row.

These are schema/policy observations, **not** real two-user acceptance. No staging Auth users were created, no rows were inserted, and no OAuth or production configuration was changed.

### Exact staging Google OAuth setup for the responsible adult/operator

The current staging frontend calls Supabase OAuth with `redirectTo: location.origin + location.pathname`. For the stable staging site, that is:

- **Staging app origin / Google Authorized JavaScript origin:** `https://combinze-staging.pages.dev`
- **Staging app redirect URL to allow in Supabase Auth:** `https://combinze-staging.pages.dev/`
- **Supabase callback URL to register in Google Cloud's Authorized redirect URIs:** `https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback`

Before entering the callback, the operator must confirm it exactly matches the callback URL shown on the **staging project's** Supabase Auth → Providers → Google screen. Do not use the production project's callback, production OAuth client, or production Pages URL.

Operator steps (staging only):

1. In an adult/operator-managed Google Cloud project, create a dedicated Web application OAuth client for Combinze staging. Add only `https://combinze-staging.pages.dev` as an Authorized JavaScript origin. Add the verified staging Supabase callback above as an Authorized redirect URI.
2. Configure the Google Auth consent screen with only the required OpenID profile scopes (`openid`, `email`, `profile`). If the OAuth app is in Testing mode, allowlist only the two disposable staging test identities controlled by the operator.
3. In the staging Supabase project's Google provider settings, enable Google and enter the staging OAuth client ID and secret. Keep the secret in the provider settings only; never put it in Git, Pages HTML, browser code, screenshots, or chat.
4. Set the staging Supabase Auth Site URL to `https://combinze-staging.pages.dev` and add `https://combinze-staging.pages.dev/` to the staging redirect allowlist. Keep any required temporary preview origin limited to the staging project and remove it after testing.
5. Verify the hosted staging Worker and staging Edge Function allow the stable staging Pages origin. The current staging app-to-Worker/Edge route must remain staging-only; do not widen production CORS.
6. Only after the operator confirms setup, run the two-disposable-account procedure in Sections A–D. Record redacted pass/fail evidence and clean up only synthetic staging data and the disposable staging users after acceptance.

Official setup references:
- Supabase Google sign-in guide: https://supabase.com/docs/guides/auth/social-login/auth-google
- Supabase redirect URL guide: https://supabase.com/docs/guides/auth/redirect-urls

**Current blocker:** the software and hosted staging preview are ready for the operator's OAuth setup, but provider configuration and two controlled identities have not been verified through the connected read interface. No live Google sign-in has been accepted. Until the operator-managed setup and Sections A–D pass, real cloud sync and two-user RLS acceptance remain open.


## Fresh hosted staging and isolation recheck — 2026-12-21

A read-only Cloudflare inspection after the latest staging deploy confirmed:

- The stable Pages origin is `https://combinze-staging.pages.dev`. The current successful Pages production deployment is `af5e5076-e61a-4aba-9bfe-41ba30e917bd`, at `https://af5e5076.combinze-staging.pages.dev`, created 2026-12-21 23:14:44 UTC from commit `4f747802637e3eefa923338887a7115c74261e38` ("Publish validated beta with performance telemetry disabled").
- The Pages project has no custom domains. Its Preview and Production environment variable maps are empty; neither contains `POSTHOG_PROJECT_TOKEN` nor `POSTHOG_API_HOST`. Cloudflare Web Analytics tag/token are also unset. This supports the expected fail-closed staging behavior; it is not evidence that production PostHog has been turned off.
- The deployed HTML source at that commit contains the deferred consent-first PostHog loader, keeps `capture_performance: false`, disables console-log capture and DOM autocapture, and requires a saved/granted choice before SDK initialization. Since no PostHog credentials are injected into this Pages project, the app reports analytics unavailable and should not load the SDK or contact PostHog.
- The staging Worker reports `RUNTIME_ENV=staging`. Its current `ALLOWED_ORIGINS` includes the stable Pages origin and local CI preview origin. It also retains an older preview origin (`https://a4636c34.combinze-staging.pages.dev`); the newest deployment's preview alias is `https://af5e5076.combinze-staging.pages.dev`. The stable origin is allowed and is the intended operator-facing URL. The older preview allowlist entry should be reviewed and removed when the operator confirms no workflow still depends on it; no CORS binding was changed in this inspection.
- The latest source commit deployed to Pages is separate from the latest PR #186 head. The PR contains the corrected consent description ("performance measurements and session recordings are currently off") and a validator for that copy, but this correction has not been deployed to this Cloudflare Pages revision. The current staging build has no analytics credentials, so the optional-analytics banner is not shown; keep the text correction in the next approved staging build.
- The last recorded hosted browser smoke passed guest-mode operation, a 390px viewport overflow check, staging Worker usage HTTP 200, zero production-origin requests, and zero PostHog requests. That earlier run is not a browser re-test of the newer Pages deployment above. Run the hosted smoke again against the current stable origin before treating this exact deployment as freshly browser-accepted.

This is a read-only deployment/configuration check. No Cloudflare Pages deployment, Worker binding, Pages variable, OAuth provider, Supabase Auth redirect, or production resource was changed.

### Remaining owner-managed OAuth prerequisite

The current stable staging origin and the exact callback information documented above are ready for the responsible operator to configure in the staging-only Google OAuth client and staging Supabase Auth settings. Provider configuration and two disposable identities are still not independently verified. Do not use production OAuth credentials or create test accounts in the production project.


### Fresh staging data and signup endpoint check — 2026-12-21

A direct read-only count against the isolated staging Supabase project returned:
- Auth users: 0
- conversations: 0
- projects: 0
- squad_memories: 0
- admin_members: 0
- app_control: 1 (the emergency-status row)

The only deployed staging Edge Function is `username-signup` version 6, ACTIVE, with `verify_jwt=false`; its code performs the explicit beta-pause response before any Auth Admin create-user call. This is consistent with no staging username/password users being created. It is not a check of the Google OAuth provider configuration, and it does not create or authorize test accounts.

**Conclusion:** Do not claim real two-account acceptance. It remains blocked on responsible-operator Google OAuth configuration and two controlled disposable staging identities.

## OAuth wiring and control-plane verification — 2026-12-21

A read-only source and hosting review confirms:

- The dedicated Pages project is `combinze-staging`; the stable origin is `https://combinze-staging.pages.dev`.
- The latest Cloudflare Pages deployment inspected is successful: `af5e5076-e61a-4aba-9bfe-41ba30e917bd`, preview URL `https://af5e5076.combinze-staging.pages.dev`, source commit `4f747802637e3eefa923338887a7115c74261e38`.
- The staging build script requires the exact staging Supabase URL, a staging publishable key, and the staging Worker URL. It replaces the production endpoint/key defaults in the generated `dist-staging` HTML, then fails if any production Supabase/Worker/Pages markers remain. The deployed Pages project is configured to serve `dist-staging`.
- The deployed-source Google sign-in handler calls `signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } })`. Thus, on the stable Pages origin, the requested post-login redirect is `https://combinze-staging.pages.dev/`.
- The staging project's Supabase callback URL is `https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback`. The responsible operator must confirm this exact callback from the staging Supabase Auth → Providers → Google page before registering it in the operator-owned Google OAuth Web client.
- The active staging Worker has `RUNTIME_ENV=staging` and its current `ALLOWED_ORIGINS` includes the stable staging origin and the local CI preview origin. An older preview alias remains in the allowlist for review; production origins are not included.
- The Supabase connection available for this review exposes project/database/function operations but not the Google provider Client ID/secret or Auth URL-configuration readback. Therefore, this inspection cannot establish whether Google is currently enabled, whether the Client ID/secret are saved, or whether the stable redirect URL is allowlisted. No OAuth secrets were read, created, or changed.
- Staging still has zero Auth users and no user-data rows; no two-account run can pass until two operator-controlled disposable test identities exist.

### Exact operator-owned staging Google setup

Use a separate Web application OAuth client for staging only:

| Setting | Exact value |
|---|---|
| Google Authorized JavaScript origin | `https://combinze-staging.pages.dev` |
| Google Authorized redirect URI | `https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback` |
| Supabase Auth Site URL | `https://combinze-staging.pages.dev` |
| Supabase Auth Redirect URL allowlist | `https://combinze-staging.pages.dev/` |

The callback above must be confirmed against the Google-provider screen of the staging project. Keep the OAuth Client Secret only in staging Supabase provider settings; never commit it, inject it into Pages, or paste it into chat or logs. Use only operator-controlled disposable staging accounts.

This setup follows Supabase's current [Google sign-in instructions](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls). Supabase requires the requested `redirectTo` to match the redirect allowlist and the Google OAuth client's Authorized redirect URI to contain the project's callback URL.

No Google OAuth provider, redirect allowlist, client secret, Auth user, production endpoint, or production resource was changed in this review.

### Hosted staging browser rerun — 2026-12-21 23:43 UTC

A fresh rerun of the hosted staging Chromium guest smoke completed successfully (workflow run [50909468875](https://github.com/aniable77/ai-squad/actions/runs/50909468875), job attempt completed successfully).

Verified against `https://combinze-staging.pages.dev`:
- Hosted app loaded and guest mode entered successfully.
- Mobile viewport was 390px wide and document width was also 390px (no horizontal overflow).
- The isolated staging Worker usage endpoint returned HTTP 200 with usage 0 / limit 20.
- The test assertions passed for zero production-origin requests, zero PostHog requests, no loaded PostHog SDK/script, analytics unavailable with consent still pending, and zero uncaught browser errors.

This is a repeatable hosted guest-mode and analytics-off check. It is **not** an OAuth login, not a test of Supabase Auth's Google provider configuration, and not an A/B cross-device cloud-sync or RLS acceptance test.

### OAuth provider configuration access boundary — 2026-12-21

The connected project tooling available for this review can inspect Supabase database, migrations, edge functions, and project metadata, but does not expose Auth provider secrets or redirect-allowlist management. A direct attempt through the Cloudflare API execution surface to query the Supabase Auth settings endpoint was rejected because that execution surface is scoped to Cloudflare's API only; it did not reach Supabase and provides no evidence about whether Google is enabled.

The Google provider and redirect settings must therefore be verified by the responsible operator inside the **staging Supabase Auth → Providers → Google** and URL Configuration screens. Do not paste a Google OAuth client secret into GitHub, source code, chat, logs, or browser builds. The staging Supabase callback URL remains:
`https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback`

After the operator configures the dedicated OAuth client and two disposable identities, repeat the existing acceptance procedure A–D. No staging Auth users have been created yet, and the latest read-only count remains 0.

### Credential-free Google redirect probe added to hosted smoke — 2026-12-21

The hosted browser smoke script now includes a second isolated browser context that:

1. Opens the stable staging Pages origin.
2. Opens the sign-in screen and clicks Continue with Google.
3. Requires navigation to Google's `accounts.google.com` authorization page.
4. Requires a configured OAuth client ID and checks that Google's redirect URI is exactly `https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback`.
5. Rejects any request to production Supabase, Worker, or Pages hosts.
6. Closes the browser at the Google authorization page without entering credentials, selecting an identity, granting consent, or creating an Auth user.

This probe distinguishes a configured provider/redirect from a disabled or broken provider, without handling OAuth secrets or authenticating a test identity. The code is committed in the current draft branch. **It has not yet been executed by GitHub Actions**; the GitHub connection did not return a new workflow run/status for the latest generated commit. Do not treat this probe as passed until a run of the updated script completes.

The separate two-account acceptance still requires the responsible operator to configure the staging OAuth client and provide two controlled disposable identities. No credentials or personal accounts are requested in this test.

### First live OAuth redirect probe result — 2026-12-21

The first hosted Chromium run with the credential-free Google redirect probe failed at the expected handoff boundary (workflow [50929889412](https://github.com/aniable77/ai-squad/actions/runs/50929889412)):

- The app sent a GET request to the staging project's `/auth/v1/authorize` endpoint with provider=google, the app's staging `redirect_to`, and prompt=select_account.
- The staging Auth endpoint returned HTTP 400.
- It did not provide a redirect to `accounts.google.com`.
- No production Supabase/Worker/Pages request was reported; no Google credentials were entered; no user or session was created.

This proves the hosted staging app can initiate the OAuth request, but the staging Auth service rejects it before Google. This result does not yet distinguish a disabled/unconfigured Google provider from a rejected staging redirect or another Auth configuration error.

A follow-up diagnostic browser test records only the Auth response status, redirect host, error code/message, and query-parameter names (no credentials or tokens) so the exact reason can be identified. That follow-up is committed in the current PR branch and its hosted run is pending. Keep Google sign-in, two-account sync, and real RLS acceptance as release blockers until the staging provider and redirect pass, followed by the two-identity acceptance procedure.

### Confirmed Google provider-disabled finding — 2026-12-21

The follow-up diagnostic hosted Chromium run confirmed the exact Auth error (workflow [50930141674](https://github.com/aniable77/ai-squad/actions/runs/50930141674)):

- The staging app requested `GET https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/authorize?provider=google...`.
- Supabase Auth returned HTTP 400 with the response message: `Unsupported provider: provider is not enabled`.
- The browser remained on the staging Supabase Auth host; no redirect to Google occurred.
- No Google client ID or client secret was sent to the browser; no sign-in, consent, session, or Auth user was created.

**Root cause confirmed: Google is disabled in the staging Supabase Auth provider configuration.** This is no longer just an unknown redirect/client setting. The next corrective action belongs in the staging Supabase dashboard: the responsible operator must enable the Google provider with a dedicated staging-only OAuth Web client, save its Client ID and Secret in the staging Auth provider settings, and ensure the exact redirect/site URL values in the operator setup table above. Never enable Google in production as part of this staging fix.

The connected Supabase tools available to this workflow do not provide Auth provider secret or URL-allowlist configuration management, so no credential-bearing change was attempted. The Google OAuth configuration remains a manual operator prerequisite.

The hosted browser test now retains the failure diagnostics while exposing no tokens or secrets. Once the operator enables Google in staging, the same smoke must reach `accounts.google.com` and assert the callback URI before the two controlled identities are used. Until then, Google sign-in and the two-account cloud-sync / RLS acceptance remain blocked.

This finding supersedes the earlier statement that the connected tooling could not establish whether Google was enabled: the hosted request itself now confirms the provider is disabled.

### Definitive Google-provider diagnostic — 2026-12-21

The follow-up diagnostic run [50930141674](https://github.com/aniable77/ai-squad/actions/runs/50930141674) captured the staging Auth response body:

- Request reached `https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/authorize` with `provider=google`.
- Auth returned HTTP 400 with `Unsupported provider: provider is not enabled`.
- No redirect host was returned; Google was never contacted.
- This is definitive evidence that **Google is disabled/not configured as an enabled external Auth provider in the staging Supabase project**. The general redirect allowlist and Google OAuth client callback still need checking after the provider is enabled; this probe does not validate them because Auth rejected the request first.
- No account credentials were entered and no user/session was created. Production was not contacted.

The next operator action is to enable Google in the staging Supabase Auth provider settings using a dedicated operator-owned Google OAuth Web client, and configure the exact callback URI documented above. Once the operator has confirmed the staging-only configuration is saved, rerun the hosted OAuth redirect probe. Only after that probe passes should two operator-controlled disposable identities be used for acceptance procedures A–D.
