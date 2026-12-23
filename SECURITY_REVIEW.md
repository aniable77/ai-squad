# Combinze security and reliability review

Date: 2026-11-29
Scope: Read-only review of the GitHub Pages frontend, the connected Cloudflare Workers, and the existing billing draft PR. No production settings, database schema, secrets, or deployments were changed.

## Confirmed architecture

- The public frontend is hosted at `https://aniable77.github.io`.
- The frontend routes chat and image requests through `combinze-agent-router`.
- The router has a single allowed browser origin (`https://aniable77.github.io`), Supabase user verification for admin routes, D1 usage accounting, and separate chat/image rate-limit bindings.
- The router uses a daily estimated-usage budget in D1. This is an estimate, not a substitute for Cloudflare billing alerts.
- The four specialist Workers require an internal header token, validate JSON/message sizes, and call Workers AI.
- The Maker Worker fans out to the four specialist Workers and has an in-memory rate limiter.
- A separate `ai-squad-backend` Worker remains deployed and has a wildcard CORS policy.

## Findings

### High priority: review the legacy `ai-squad-backend` Worker

The deployed source currently allows `Access-Control-Allow-Origin: *`, accepts chat requests without Supabase authentication or an internal shared-token check, and does not show a rate limiter. It also calls Workers AI directly. This is separate from the frontend's currently configured router URL, so it may be legacy/unreferenced, but its public endpoint should be checked.

Recommended safe action: confirm whether anything still uses this Worker. If unused, disable or remove it only after confirming dependencies and with an explicit owner-approved change. If it must remain, add authentication, rate limiting, strict input validation, and a narrow origin policy. Do not assume CORS is authentication.

### Medium priority: Maker rate limiting is isolate-local

The Maker's rate limiter uses a JavaScript `Map` in one Worker isolate. It can reset when isolates recycle and is not globally consistent across instances. The main router's shared Cloudflare rate-limit bindings are a stronger control. Consider routing Maker requests through shared rate limiting or attaching durable limits at the edge.

### Medium priority: specialist endpoints depend on a shared internal token

The four specialist Workers reject requests without `X-Combinze-Internal` matching `env.INTERNAL_TOKEN`. Verify that each Worker has a strong, unique secret configured and that the value is never exposed in frontend code, logs, or public repositories. Rotate only through a planned coordinated change because the Maker must use the matching value.

### Medium priority: budget controls need billing reconciliation

The router records estimated AI costs and blocks requests after a configured daily estimate. Keep Cloudflare account billing alerts enabled and periodically compare actual invoices with the estimate. Do not describe the estimate as an exact spend cap.

### Billing draft is incomplete and must remain unmerged

PR #1 (`feature/monthly-billing`) is still a draft. It currently supports only one monthly Stripe Price ID. It does not include annual pricing, customer portal/cancellation flow, full webhook event coverage for invoice/payment failures, idempotent event storage, pricing UI, or server-side paid-feature enforcement. The SQL migration has not been applied and the Worker handler has not been mounted or deployed.

Before implementation, decide monthly and annual price points and paid feature entitlements. An eligible adult must manage the merchant account and approve all payment/business settings. Use Stripe test mode first.

## Safe next steps

1. Verify whether `ai-squad-backend` is unused by searching all frontend and deployment references before changing it.
2. Review the full router source and its configured bindings; test malformed requests, unauthorized admin calls, origin rejection, and rate-limit behavior without stressing production.
3. Add annual Stripe price selection to the draft only after price IDs and product tiers are decided.
4. Add webhook idempotency and invoice/payment failure handling before any real billing test.
5. Add a responsive-layout and accessibility pass to the frontend on a separate branch.
6. Do not merge, apply SQL, change secrets, or deploy until the user explicitly approves the exact changes.

## Limitations

This is a source/configuration review, not a penetration test. No live endpoint load tests, secret rotation, production writes, or payment transactions were performed.

## Follow-up: legacy backend dependency check

The current default-branch `index.html` was fetched and searched for both `ai-squad-backend` and `ai-squad-backend.reedyjhaddon.workers.dev`; neither string appears. The frontend does reference `combinze-agent-router` for chat/image API traffic. The current `sw.js` only caches same-origin static shell assets and does not reference the legacy Worker.

This is evidence that the current checked-in frontend does not call the legacy Worker directly. It is not proof that no external client, old deployment, bookmark, or third-party integration uses its public URL. Therefore the Worker should remain untouched until its usage is checked in Cloudflare analytics/logs and any external consumers are ruled out.


## Follow-up: Cloudflare usage confirms legacy Worker activity

Cloudflare Workers Observability usage was checked read-only for the trailing 30-day window ending 2026-11-29 (UTC). The `cloudflare-workers` dataset reported **100 events** for service `ai-squad-backend`, all bucketed on 2026-11-26 (event size reported as 397,600 bytes). This confirms the legacy Worker has recent observed activity; it must **not** be treated as unused or disabled based only on the current repository frontend not referencing it. Next step is to identify the request sources/routes using telemetry or logs, then plan hardening without interrupting legitimate clients.

## Router code-review notes (read-only inspection)

The deployed `combinze-agent-router` source was re-read. Positive controls include an explicit allowed browser origin, per-IP and (when signed in) per-user rate limiting, a D1-backed estimated daily budget, an emergency-shutdown check, Supabase token verification when an Authorization header is supplied, and admin membership checks for admin routes.

Items to validate or improve before changing production:

- The public `/chat` and `/image` routes accept requests without a Supabase bearer token; this may be intentional for guest access, but IP limits alone are not a strong identity or abuse control.
- JSON bodies are parsed before a request-size cap is enforced; message/prompt fields are length-checked afterward. Add a streaming/content-length guard before parsing to reduce oversized-body resource risk.
- Admin routes parse JSON without an explicit body-size cap; add the same bounded parsing.
- CORS allowlisting is a browser control, not authentication. Requests without an Origin header are not rejected by the origin check; rely on actual auth/authorization for protected actions.
- The daily budget is an estimated usage guard, not a Cloudflare billing hard cap; continue reconciling it against actual Cloudflare billing/alerts.

These are review findings only. No deployed Worker, secret, binding, database, or production setting was changed.


## Confirmed live caller evidence (Cloudflare telemetry)

A read-only Workers Observability event query for the trailing 7 days (ending 2026-11-29 UTC) returned events for `ai-squad-backend` whose request origin and referer were `https://aniable77.github.io/`, with requests to `POST /chat` and matching CORS preflights to `OPTIONS /chat`. A grouped query returned 27 OPTIONS events, 20 POST events with outcome `ok`, and 7 POST events with outcome `canceled` for that origin/path grouping. Individual sampled events showed mobile Safari requests. This is strong evidence that a browser session on the current GitHub Pages origin is still reaching the legacy endpoint, despite the currently fetched `main/index.html` pointing at the newer router.

Likely explanations to investigate include an older cached frontend/service-worker client or another still-served frontend asset/version. The telemetry does not identify the exact page/script responsible, and must not be used to infer a particular person's identity. Do not disable the legacy Worker. Next investigation: inspect deployed/current page assets and service-worker cache/version behavior, reproduce safely with browser network diagnostics if available, and map the old endpoint call to its exact client before planning a migration. Treat the legacy Worker as actively depended upon until that is resolved.


## Timeline reconciliation: legacy traffic predates latest frontend commits

The observed legacy Worker request events were timestamped 2026-11-26. The current default-branch `index.html` was fetched and confirmed to use `combinze-agent-router` for chat and image calls, with no legacy backend URL. GitHub commit history shows subsequent frontend changes on 2026-11-28 (including commits `75593bb`, `5466bfc`, and `9514601`), after the observed legacy traffic. This makes an older deployed/cached page or a previously open client a plausible explanation for the historical events; it does not establish the exact cause. The observed traffic should therefore be treated as historical activity, not proof that the current frontend still calls the legacy Worker. Re-check telemetry after the 2026-11-28 updates to determine whether any new legacy requests occur. Do not disable the legacy Worker until that check and dependency verification are complete.

The current service worker uses a network-first strategy for navigations and caches the latest successful `index.html`; its cache name is `combinze-shell-v4`. This is not, by itself, evidence that the service worker caused the 2026-11-26 requests.


## Production changes after owner authorization (2026-11-29)

The project owner explicitly authorized live changes. Two Workers were updated through the Cloudflare API and the deployed scripts/settings were fetched afterward to verify the uploaded versions.

### Legacy `ai-squad-backend` retired

- A read-only telemetry query covering the period after the latest 2026-11-28 frontend commits returned no recorded events for this Worker in that observed window.
- The Worker was changed to a retirement response: `POST /chat` returns HTTP 410, the root health response identifies the endpoint as retired, and the old wildcard CORS policy was narrowed to the GitHub Pages origin.
- The Worker no longer invokes Workers AI.
- This was a deliberate live change after the user authorized live modifications. Historical 2026-11-26 traffic remains documented above; the telemetry check does not prove that no external client could ever call the endpoint.

### Active router request-size protection

- `combinze-agent-router` now enforces a 24 KiB streaming request-body cap before JSON parsing for `/chat`, `/image`, and `/admin/budget`.
- These routes now require `application/json`.
- Existing AI, D1, and chat/image rate-limit bindings were preserved.
- Cloudflare accepted the deployment and a subsequent script/settings read confirmed the guard and bindings. A live HTTP smoke test could not be completed from the execution environment because outbound requests to the Worker hostname were blocked.

### Maker request validation and shared rate limiting

- `combinze-maker` now enforces a 24 KiB request-body limit using UTF-8 byte length, requires `application/json`, and no longer returns internal exception details to callers.
- The previous isolate-local JavaScript `Map` limiter was replaced with a Cloudflare Workers Rate Limiting binding named `MAKER_LIMITER` (8 requests per 60 seconds per IP key, namespace ID `741003`).
- The limiter fails closed with HTTP 503 if its binding is unavailable.
- The Maker's AI and existing `INTERNAL_TOKEN` bindings were preserved and verified after deployment.
- Cloudflare rate limiting is distributed/approximate and should not be described as a globally exact counter. It is still preferable to the previous isolate-local map for shared edge enforcement.

### Verification limitations and follow-up

- Cloudflare confirmed all three deployments and subsequent read-back confirmed the intended source and bindings.
- The execution environment blocked direct HTTP smoke tests to the Worker hostnames, so runtime behavior has not yet been independently exercised from an external client.
- Next: arrange controlled, low-volume endpoint tests from an allowed client; confirm the legacy endpoint returns 410 and the current frontend still works through the router; monitor Worker telemetry and actual Cloudflare billing.


### Frontend/router contract and Maker architecture check (2026-11-29)

- The production frontend's four Agent Router chat calls were sending JSON bodies with `Content-Type: text/plain;charset=UTF-8`, while the live router correctly requires `application/json`. This contract mismatch caused the router to reject those requests with HTTP 415.
- Updated all four affected calls on `main` to send `application/json`. GitHub read-back confirmed the four calls now match the router's content-type requirement.
- The Maker planner now includes recent conversation context when choosing specialists. The selected specialist calls and final synthesis still go through the Agent Router, so their estimated usage is accounted for by the existing D1 ledger.
- The frontend does not call `MAKER_API_URL`; its Maker mode is currently implemented client-side using the Agent Router. The separate `combinze-maker` Worker fans out directly to specialist Workers and performs its own synthesis without the shared D1 usage ledger. Its per-IP rate limiter is not a substitute for the daily budget.
- Do not switch the frontend to the separate Maker Worker until shared usage accounting or an equivalent enforced budget is implemented and verified. The unused Worker remains a cost-control follow-up; avoid describing Maker's full backend path as unified until that is resolved.
- The frontend changes were committed directly to `main` after the user authorized live changes. Static GitHub read-back verified the request headers and planner prompt. A live browser-to-Worker smoke test remains outstanding because direct HTTP requests from the execution environment are blocked.

- Follow-up refinement: Maker routing context is now sent in the router's dedicated `context` field (which the router bounds) rather than concatenated into the planner's `message` field, avoiding accidental 6,000-character message-limit failures. The unused `MAKER_API_URL` frontend constant was removed so the UI no longer advertises the separate, unbudgeted Worker as its active Maker endpoint.


### Gemma 4 empty-response mitigation (2026-11-29)

- Reproduced the relevant code path by inspection: the Agent Router invokes `@cf/google/gemma-4-26b-a4b-it` for normal chat with a 512-token output cap but did not explicitly disable Gemma 4's thinking mode.
- Cloudflare's current Workers AI example for Gemma 4 sets `chat_template_kwargs.enable_thinking=false` for ordinary chat generation. This is now passed on the Router's inference call to avoid spending the small output budget on hidden reasoning instead of a user-visible answer.
- Deployed Router version tag `c55b397bbdcf4ca9bd7908bc3e1b7c32`, deployment `f192aa1510eb47528d54fbe4c86fbc5c`. Read-back verified the option is present and AI, CHAT_LIMITER, IMAGE_LIMITER, and USAGE_DB bindings remain.
- This is a reasoned mitigation, not yet a confirmed resolution: a real browser-to-Worker chat smoke test is still required. If empty responses persist, inspect the raw Workers AI result metadata/finish reason and verify actual inference behavior before changing model or limits.


## Current-state recheck (2026-12-15)

This section supersedes older status statements above where the repository or deployed configuration has since changed. It is a read-only recheck; no production settings, secrets, database schema, or Workers were modified.

### Confirmed current state

- GitHub `main` is at `55a5049cdce7be928136d3c09df4d6740d71dd34`. The latest observed frontend validation workflow (run `49496615639`) completed successfully, and the associated GitHub Pages deployment run `49496615721` completed successfully. These are CI/deployment checks, not browser end-to-end tests.
- Cloudflare reports the active `combinze-agent-router` deployment created 2026-12-15 07:38 UTC. Its deployed bindings include Workers AI, the D1 usage ledger, and separate chat/image rate-limit bindings. Logs are enabled; traces are disabled. This confirms deployed configuration, not live request correctness.
- Supabase reports the `username-signup` Edge Function as ACTIVE, version 2. Its current source checks the allowed GitHub Pages origin, POST method, JSON content type, a 4 KiB body limit, username/password format, and a service-role-backed rate-limit RPC before creating the user.
- The frontend currently supports Google OAuth and username/password sign-in. New username accounts use an internal `.invalid` email alias and the UI explicitly says no email is required. No password-reset or recovery flow was found in the current frontend auth flow. Because username accounts have no verified recovery address, a reset email cannot recover those accounts as currently designed.
- The current frontend auth screen contains no visible privacy-policy or terms-of-service link. The checked-in repository paths searched did not contain a privacy or terms page.

### Current Supabase security advisor findings

- `auth_leaked_password_protection` is WARN: leaked-password protection is disabled. This is an Auth project setting and was not changed during this review.
- `public.combinze_is_admin()` is `SECURITY INVOKER` and remains executable by authenticated users; it checks membership through RLS on `admin_members`. `public.combinze_admin_overview()` remains `SECURITY DEFINER` but its EXECUTE privilege is now restricted to `service_role` and `postgres`; `PUBLIC`, `anon`, and `authenticated` no longer have EXECUTE. The live Admin dashboard uses the Agent Router `/admin/overview` route, which verifies the bearer token and checks `admin_members` for that verified user. A fresh Supabase security-advisor check after the privilege change no longer reports `authenticated_security_definer_function_executable`; the only remaining security warning is leaked-password protection being disabled.
- `username_signup_attempts` has RLS enabled and no policies. Its current signup function accesses it through the service-role client; the absence of client policies is intentional defense-in-depth, not a reason to add public access.
- The performance advisor returned no findings at this check.

### Remaining work and safe remediation order

1. Enable leaked-password protection in Supabase Auth settings, then verify the setting and rerun the security advisor. This requires an authorized project settings change; it was not performed here.
2. Design a recovery method for username-only accounts before implementing reset UI. Options include adding a verified recovery email for new accounts (with a migration path for existing users) or issuing high-entropy one-time recovery codes at signup. Do not invent an email address, expose a service-role endpoint, or claim existing accounts are recoverable without a verified factor.
3. Draft accurate privacy and terms pages that disclose the actual services, analytics, storage behavior, user content handling, and account limitations; have the responsible adult owner review them before publishing as legal terms.
4. Rework the admin RPC authorization only if a replacement preserves server-side membership checks and the current dashboard behavior. Do not simply revoke authenticated EXECUTE from `combinze_is_admin()` while the frontend depends on it.
5. Run controlled browser/device tests for Google OAuth, username signup/login, account switching, chat, images, attachments, cloud sync, and admin access. CI passing is not a substitute. Avoid tests that consume paid usage or alter real user data.
6. Re-check the legacy `ai-squad-backend` Worker using fresh post-deployment telemetry before changing or retiring it. Historical activity in the earlier audit is not proof of current use or non-use.
7. Keep Stripe billing disabled/incomplete until an eligible adult manages the merchant account and approves the commercial terms, prices, entitlements, and test plan. No live billing, secrets, or subscription migration were activated.

### Verification limitations

No browser automation or physical-device test was available in this review. No production chat/image requests were sent, no account recovery was attempted against real users, no Supabase Auth setting was changed, and no billing or legacy Worker change was made.


## Account lifecycle follow-up audit (2026-12-16)

A fresh read-only inventory of the connected Combinze Supabase project confirms:

- The only application-owned tables outside Supabase-managed schemas are the six `public` tables: `conversations`, `projects`, `admin_members`, `app_control`, `username_signup_attempts`, and `squad_memories`. All have RLS enabled.
- User foreign keys on `conversations`, `projects`, `admin_members`, and `squad_memories` use `ON DELETE CASCADE`. Deleting an Auth user therefore removes that user's conversations, projects, squad memories, and admin membership.
- `app_control` is a global emergency-control record and must never be deleted as part of an individual account deletion.
- `username_signup_attempts` is an IP-based rate-limit ledger without a user foreign key. It needs a short retention/cleanup policy, not per-user deletion.
- No custom non-system schema or Supabase Storage buckets were present in this inventory. Re-check immediately before implementation because future features may add data stores.
- Supabase-managed Auth identity/session/MFA/OAuth records have their own user relationships; most inspected user foreign keys cascade, while `auth.scim_users.user_id` is SET NULL. Do not directly edit Supabase-managed Auth tables.
- The last-admin case needs an explicit guard: deleting the final `admin_members` row would leave the project without an administrator. Require admin transfer or block deletion of the final admin.

The audit is read-only. No users, account data, migrations, Auth settings, or Edge Functions were changed.

## Recovery implementation current state

- Draft PR #116 contains the recovery migration, enrollment/reset Edge Functions, account-settings enrollment UI, and sign-in recovery UI. Its CI validation job passed.
- It is not merged or deployed. The production Supabase project still lists only the `username-signup` Edge Function; the recovery migration and functions are absent from production.
- The recovery pepper is not configured. Existing accounts have not been changed and no recovery codes have been issued.
- Enrollment is opt-in for existing username/password users. The current signup flow does not issue codes automatically.
- Codes are 128-bit random values, stored server-side only as keyed hashes, shown once, and single-use. They do not expire automatically; regenerating a set invalidates the previous set.
- Password reset consumes the code before calling the Auth Admin password-update API. If that update fails, the code remains consumed; support-assisted recovery/re-enrollment is needed. Do not claim a failed update preserves the code.
- The reset flow does not currently demonstrate global session revocation. Supabase's documented server-side sign-out API requires a user's JWT, which an unauthenticated recovery-code request does not possess. Access tokens can remain valid until their expiry even after refresh-token revocation. Resolve this with a supported and tested design before production release.
- Google OAuth accounts are intentionally excluded from this recovery flow.

Keep PR #116 in draft until the pepper is configured securely, session behavior is resolved, the password-update failure path is reviewed, and disposable-account end-to-end tests pass.


## Cloudflare D1 account-data inventory (read-only, 2026-12-16)

The `combinze-usage-ledger` D1 database was inspected read-only. It contains five application tables: `account_daily_messages`, `analytics_errors`, `budget_settings`, `feedback_submissions`, and `usage_daily` (plus Cloudflare's internal `_cf_KV`). The table definitions and deployed Agent Router source show:

- `account_daily_messages.account_key` is `user:<verified Supabase user ID>` for signed-in users and `guest:<SHA-256 of IP>` for guests. These records are account-linked usage metadata and should be removed for a deleting user; guest rows are not directly attributable to an account.
- `feedback_submissions` stores a plain `user_id` and free-text feedback, so the user's feedback records are part of the account deletion inventory.
- `usage_daily` is global aggregate usage/cost data and `budget_settings` is global configuration; neither should be removed for one account.
- `analytics_errors` stores endpoint/status/time without user identity; handle it under operational log retention.

No D1 data was modified. A complete deletion flow must include a server-side Router cleanup operation for the two user-linked tables before deleting the Auth user. The Router must derive the user ID from a verified bearer token, never from a browser-supplied identifier. Define a retry-safe cross-service sequence before implementation.


The deployed Router source currently contains no D1 deletion statements for `account_daily_messages` or `feedback_submissions`, and no `scheduled()` cleanup handler was found. Therefore neither per-user deletion nor age-based cleanup of guest usage rows, feedback, analytics errors, or daily aggregates is currently automated. Define retention periods and implement verified cleanup before treating account deletion or data minimization as complete.

## Documentation status correction (2026-12-16)

The active recovery implementation is draft PR #116 (rebased on current main). It is undergoing CI and security review and is not deployed. The D1 account-data audit was merged in PR #114; it is read-only and did not modify user data or production configuration.


## Fresh security recheck (2026-12-16)

A fresh Supabase security-issues query returned:
- **Warning:** leaked-password protection remains disabled. Enable it in Supabase Auth settings, then verify the setting and rerun the security advisor. It was not changed by this audit.
- **Informational:** `public.username_signup_attempts` has RLS enabled and no client policies. This is intentional: the signup Edge Function accesses the table through its service-role client. Do not add public or authenticated policies merely to silence the linter.

A read-only fetch of the deployed `username-signup` Edge Function found that its IP rate limiter previously trusted `X-Forwarded-For` when `CF-Connecting-IP` was absent. PR #115 removed that fallback, uses only Cloudflare's `CF-Connecting-IP`, retains the shared `unknown` bucket if the trusted header is absent, and added a CI assertion. PR #115 was merged to `main`; the Edge Function was deployed as ACTIVE version 3 and read back to verify that the deployed source uses only `cf-connecting-ip`.

The recovery PR #116 also received the same trusted-header-only correction in both recovery endpoints; its CI validation passed. Recovery remains a draft and is not deployed.

No Supabase Auth settings, production Edge Functions, secrets, or user records were changed during this recheck.


## Current deployment and repository recheck (2026-12-16)

- GitHub Pages deployment for main commit `1faced8fc3872878407f4576a8474b265e3f182b` completed successfully (run `49910591963`). Frontend validation for the same commit also completed successfully (run `49910591990`). The new deployment retry step was skipped because the first deployment attempt succeeded.
- The Pages workflow now retries the same uploaded artifact once if the first `actions/deploy-pages` call fails. It still fails the job if both attempts fail. This is a mitigation for the intermittent artifact-lookup failure, not a guarantee that GitHub's deployment service cannot fail.
- The deployed `username-signup` Edge Function is ACTIVE version 3. Its source read-back confirms the trusted `CF-Connecting-IP`-only rate-limit behavior from PR #115.
- Recovery PR #116 remains a draft and is not deployed. Its branch was refreshed to retain the current main frontend-validation workflow while adding the recovery validator; a fresh CI run is required after that branch update.
- Supabase's current security-issues check still reports only the warning that leaked-password protection is disabled. No Auth setting was changed.
- Account deletion remains unimplemented. The D1 and Supabase inventories are documented in `ACCOUNT_RECOVERY_DELETION_PLAN.md`; no account records were deleted or modified.


## Current-state refresh (2026-12-16, later read-only check)

This section supersedes earlier deployment/run IDs and any older statement about the legacy Worker being absent or unused.

- GitHub Pages deployment run `49920311128` for main commit `008a7fff71dca395ca251db629ab9f58fae50903` completed successfully. Frontend validation run `49920311105` for the same commit also completed successfully. These checks do not replace browser/device end-to-end testing.
- The current Supabase project is `ACTIVE_HEALTHY` in `us-east-2`, PostgreSQL 17. The only deployed application Edge Function remains `username-signup`, ACTIVE version 3. The recovery migration and both recovery functions remain absent from production.
- The latest Supabase security checks completed. The only warning remains disabled leaked-password protection. The informational no-policy finding on `username_signup_attempts` is intentional because client-role access is revoked and the signup function uses the service role.
- The legacy `ai-squad-backend` Worker remains deployed and publicly addressable as a retirement responder; it was not disabled. Observability showed no events for it in the trailing 7-day window checked on 2026-12-16, but did show 100 events on each of 2026-11-26 and 2026-11-27 in the trailing 30-day window. Historical traffic is not proof of a current dependency, and a quiet week is not proof that no external client exists. Keep the Worker unchanged until its consumers and retirement behavior are verified.
- The current frontend source does not reference `ai-squad-backend`; it uses `combinze-agent-router`. This only rules out direct references in the checked-in frontend, not external clients or old cached deployments.
- PR #121 added `ACCOUNT_RECOVERY_SESSION_REVIEW.md` and was merged after its frontend validation completed successfully. It is internal engineering documentation only; it does not authorize a recovery rollout.
- PR #116 remains a draft, diverged from `main`, and is not deployed. Do not force-update or merge it without reconciling its 18-ahead/6-behind history and completing disposable-account testing.
- Account deletion remains design-only. The Supabase and D1 inventory still requires a verified, retry-safe cross-service deletion flow, including last-admin protection and a clear retention policy.

No production Worker, Supabase setting, database row, secret, user account, or billing configuration was changed during this refresh.


## Pages deployment retry correction (2026-12-16)

PR #123 changed the GitHub Actions retry/failure conditions in `.github/workflows/deploy-pages.yml` to use the deployment step's final `conclusion` rather than its `outcome`. This matters because a step configured with `continue-on-error: true` can have an unsuccessful outcome while its final conclusion is success. The prior condition could therefore trigger an unnecessary second deployment attempt after a successful first attempt.

PR #123 was merged as `6494a690d68c9df26f52c761fa19ccbc34239ddd`. Frontend validation run `49947098100` and Pages deployment run `49947098130` both completed successfully for that commit. This verifies CI and deployment workflow behavior, not browser-level functionality.

Recovery PR #116 remains a draft, 18 commits ahead and 9 behind main, and is reported as not mergeable. Its static checks do not establish end-to-end correctness. Production recovery migration/functions/pepper remain absent. Do not release until the disposable-account, session, failure-path, and staging gates in the recovery review are complete.


## Current-state security refresh — 2026-12-21

This addendum supersedes the earlier description of the deployed legacy `ai-squad-backend` endpoint. It records read-only checks only.

### Legacy Worker retirement verification

The deployed `ai-squad-backend` Worker was fetched from Cloudflare's Worker Script Content API. Its current source is a retirement responder:
- CORS is restricted to `https://aniable77.github.io`.
- It only handles `GET / ` (returns a retired status), `POST /chat` (returns HTTP 410), OPTIONS preflight, and 404 for other routes.
- It does not call `env.AI.run`, does not accept AI chat requests, and does not contain the prior wildcard CORS behavior.
- Its AI binding remains configured but is not used by this retirement source.

Therefore the older finding that this deployed endpoint still provides unauthenticated wildcard-CORS AI chat is no longer accurate for the source read on 2026-12-21. Keep the retirement Worker in place until any remaining external callers are understood; do not delete it solely because the current app uses the newer router.

### Current Supabase security issues

A fresh production Supabase security-issues query on 2026-12-21 completed and returned:
- **Warning:** Auth leaked-password protection remains disabled. This remains an operator decision; no plan upgrade or Auth setting change was made.
- **Informational:** `public.username_signup_attempts` has RLS enabled and no policies. This is intentional because the signup Edge Function uses service-role access; do not grant client access merely to clear the informational finding.

A fresh staging Supabase query returned no reported issues; security, performance, and health checks were complete. Staging has no Auth test users yet, so this is not an end-to-end acceptance result.

### Live router prompt drift

The currently deployed `combinze-agent-router` Worker source was read directly from Cloudflare on 2026-12-21. Its deployed guard is older than the proposed PR #186 version: it does not contain the new short-greeting rule, the no-unsolicited-introduction rule, or the “latest user message only” rule. The provider-level inference tests for the proposed branch prompts do not update the deployed Worker. PR #186 remains draft and undeployed; the public app may therefore continue to show the old greeting/introduction behavior until an authorized operator approves and deploys the reviewed Worker change.

### Scope

All checks in this addendum were read-only. No Worker source, deployment, secret, route, database row, Supabase Auth setting, account, or payment configuration was changed.


## Production Supabase authorization recheck — 2026-12-21

Read-only checks against the production Combinze Supabase project returned the following:

- The `conversations`, `projects`, and `squad_memories` tables have owner-scoped SELECT/UPDATE/DELETE policies using `auth.uid() = user_id`; INSERT policies use the same ownership predicate in `WITH CHECK`. UPDATE policies have both `USING` and `WITH CHECK`.
- `admin_members` allows an authenticated user to read only their own membership row.
- `app_control` allows public read of the emergency-status control and restricts update to callers whose ID appears in `admin_members`, with both `USING` and `WITH CHECK`.
- The only active production Edge Function listed is `username-signup`, version 3, with JWT verification disabled at the platform gateway. The function's own request validation and rate-limit controls must therefore remain in place; do not assume the platform gateway is authenticating callers.
- `combinze_is_admin()` is SECURITY INVOKER, executable by authenticated users but not anon. `combinze_admin_overview()` is SECURITY DEFINER but executable only by postgres/service_role (not anon or authenticated). `reserve_username_signup_attempt()` is SECURITY DEFINER but likewise not executable by anon or authenticated, only postgres/service_role.
- Current Supabase security/performance/health checks are complete. The only security warning remains disabled leaked-password protection. The no-policy finding on `username_signup_attempts` is informational and intentional because client roles do not have execution/access to its service-only rate-limit path.

### Remaining security acceptance

These static policy and grant checks are positive evidence, not a full adversarial authorization test. No two-user test verified that account A cannot read/update/delete account B's cloud records. No live penetration test, abuse/load test, staging OAuth test, or production data operation was performed. The responsible operator must review the leaked-password protection plan limitation and approve the remaining controls before the security checklist item can be closed.


## Critical SQL privilege finding and staging mitigation — 2026-12-21

### Production finding (read-only)

A fresh production Supabase inspection found that RLS was enabled and the row-ownership policies were correctly scoped, but the underlying table ACLs were over-broad:

- `anon` and `authenticated` both had direct table privileges on `public.squad_memories`, including non-row-level privileges. `has_table_privilege` confirmed that both roles had TRUNCATE on that table.
- `authenticated` also had TRUNCATE on `public.conversations` and `public.projects`. TRUNCATE is not constrained by row-level security, so owner-filtered RLS policies do not neutralize this permission.
- The `postgres` role's default privileges for the `public` schema also gave future tables broad grants to `anon` and `authenticated`, including TRUNCATE, TRIGGER, REFERENCES and MAINTAIN. All six current application tables are owned by `postgres`, so the default ACL applies to the migration owner used for app-schema changes.
- Existing production data was not changed. Read-only inventory reported 31 conversation rows and 3 Squad Memory rows; no row content was read or modified.

This is a **critical release blocker**. RLS alone is insufficient while these direct table-level privileges remain. Do not claim the production database is secure or ready for beta until an approved privilege-hardening migration is applied and re-read checks confirm the resulting grants.

### Staging mitigation completed and verified

The separate, empty `combinze-staging` Supabase project received migration `harden_public_table_privileges` (recorded as version `20261221203113`). Verification confirmed:

- `anon` has no SELECT, INSERT, UPDATE, DELETE, or TRUNCATE privileges on staging `conversations`, `projects`, `squad_memories`, or `admin_members`.
- `authenticated` retains SELECT/INSERT/UPDATE/DELETE on conversations, projects, and squad memories; it has no TRUNCATE on any of them.
- `authenticated` retains SELECT only on `admin_members`.
- The `postgres` default ACL for newly created `public` tables no longer grants privileges to `anon` or `authenticated`.
- Existing owner-scoped RLS policies were preserved unchanged. Staging still has zero Auth users and zero application rows, so no account data was affected.

### Draft PR implementation

PR #186 now includes:
- `supabase/migrations/20261221203113_harden_public_table_privileges.sql`, which revokes broad table and default privileges and restores only application-required CRUD, membership read, and public emergency-status read grants.
- `scripts/validate-supabase-privileges.mjs`, a static guard against reintroducing broad table grants or disabling RLS.
- Frontend-validation workflow integration so the new SQL privilege intent is checked in CI.

The migration is **not applied to production**. Production grants and defaults remain unchanged until the responsible operator reviews and approves the production migration. This investigation made no production SQL, Auth, account, data, secret, or deployment changes.

### Scope limits

The staging acceptance verifies catalog privileges and policy preservation, not a full two-user adversarial RLS test. That test still requires controlled staging accounts. The Auth leaked-password protection warning remains a separate operator review item.


## Username-signup deployment drift — 2026-12-21

A fresh read-only inspection of production Supabase shows the `username-signup` Edge Function is ACTIVE version 3 with platform JWT verification disabled. Its deployed source still contains the privileged Auth Admin user-creation path and does not contain the draft branch's `USERNAME_SIGNUPS_ENABLED = false` early-return guard. The endpoint continues to enforce strict origin handling and a database-backed rate limit, but those controls do not implement the intended beta signup pause. A browser-only hidden signup UI is not a server-side disable.

PR #186's source now has the server-side pause guard, and `scripts/validate-signup-rate-limit.mjs` asserts that the guard occurs before the privileged user-creation call. This change has not been deployed to the production Edge Function. Keep this as a release blocker until the responsible operator approves and deploys the exact reviewed function version, then reads back the deployed source and confirms the pause guard is active. No function deployment or Auth mutation occurred in this review.


### Staging verification of the signup pause — 2026-12-21

The branch's `username-signup` source was deployed to the empty `combinze-staging` Supabase project as Edge Function version 1. Read-back confirmed the function is ACTIVE, the `USERNAME_SIGNUPS_ENABLED = false` constant is present, and the 403 pause guard appears before the Auth Admin create-user call. This validates the deployed staging source and deployment artifact, but not an HTTP invocation: the runtime used for this session could not resolve the staging Supabase hostname for the final POST probe. No Auth users were created, and production version 3 was not changed.


## CI status for reviewed beta draft — 2026-12-21 20:38 UTC

PR #186 head `d815b10762a65cf42b7d642ad7958bda2ac258b0` is still a draft and both its Frontend validation run `50893679519` and Browser smoke run `50893679581` completed successfully. The validation workflow includes the new least-privilege Supabase SQL validator and server-side username-signup pause validator. The browser test still uses mocked Worker/Supabase responses and is not a real OAuth or cloud-sync acceptance test. These CI results do not remediate either production finding: production table grants still allow TRUNCATE, and production `username-signup` version 3 lacks the new early-return pause guard. No production changes were made.


## Production table-privilege finding — 2026-12-21

A fresh catalog-level inspection of the production Supabase project on 2026-12-21 found a high-priority privilege issue:

- The production `public.squad_memories` table has direct table privileges for the `anon` role, including `TRUNCATE`, `INSERT`, `UPDATE`, `DELETE`, and `SELECT`. The `authenticated` role also has non-row-level privileges including `TRUNCATE`.
- The existing `squad_memories` RLS policies are owner-scoped, but PostgreSQL row-level security does not constrain `TRUNCATE`. The direct grant therefore creates a table-wide data-loss risk that is not mitigated by the row ownership policies.
- A catalog inspection found broad default table privileges for both `postgres` and internal `supabase_admin` in production. The later ownership check found zero `supabase_admin`-owned public objects in either environment, so only the `postgres` defaults are a current application-object exposure; see the 2026-12-21 correction at the end of this review.
- The production catalog currently reports the expected app tables: `conversations`, `projects`, `squad_memories`, `admin_members`, `app_control`, and `username_signup_attempts`. RLS remains enabled on these tables.

### Mitigation prepared in draft PR #186

- The isolated staging project had previously applied migration `20261221203113_harden_public_table_privileges`, which removes the direct table-level grants from the six app tables and restores the minimum intended privileges. Read-only ACL inspection confirms the staging tables no longer grant direct privileges to `anon`; authenticated CRUD remains for the owner-scoped user-data tables.
- The original staging migration removed broad defaults for `postgres` but did not affect the managed `supabase_admin` defaults. That is expected: the later ownership review found no public application objects owned by `supabase_admin`, and its defaults do not apply to `postgres`-owned project objects. The draft migration correctly hardens the `postgres` owner path only.
- The migration preserves existing RLS policies and restores only: authenticated CRUD on conversations/projects/squad memories, authenticated SELECT on admin_members, anon/authenticated SELECT on app_control, and authenticated UPDATE on app_control. username_signup_attempts remains unavailable to browser roles.
- The CI validator `scripts/validate-supabase-privileges.mjs` requires revocation of the `postgres` default grants and explicitly rejects an `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin` statement. It also checks the conditional current-table grant reset and least-privilege grants. The frontend validation workflow runs this validator.

### Release gate

**This is a production security finding, not a completed fix.** The updated migration is only in draft PR #186; it has not been applied to production or staging after the latest default-privilege amendment. Do not merge or apply it automatically. The responsible project operator must review the exact grants and migration, approve the production change, apply it through the normal migration process, and then re-query effective privileges and RLS policies to verify the resulting access matrix. Until that happens, treat production Squad Memory table-wide privileges as an unresolved release blocker.

No production query changed data or privileges. No `TRUNCATE`, `INSERT`, `UPDATE`, or `DELETE` was executed as part of this inspection.


## Follow-up: managed supabase_admin default ACL boundary — 2026-12-21

A later read-only inspection found broad default table ACLs for both `postgres` and the internal `supabase_admin` role on production, with matching `supabase_admin` defaults also present in staging. The earlier staging verification that referred to postgres defaults applied only to the postgres-owned migration path; it did not clear the supabase_admin ACL.

An attempt to revoke the `supabase_admin` default table grants on the staging project using the project migration role failed with PostgreSQL `42501 permission denied to change default privileges`. Supabase identifies `supabase_admin` as an internal role used for platform administration/upgrades; it is not a role that this project migration role can administer. No role membership, elevated grants, or internal-role privileges were changed.

Current staging application tables are all owned by `postgres`. A fresh effective-privilege check confirmed for the four account-data/admin tables that anon has no SELECT or TRUNCATE, authenticated has no TRUNCATE, authenticated SELECT remains where intended, and the first migration removed the postgres default grants. Staging remains empty. The `supabase_admin` default ACL remains visible in catalog metadata, but the later ownership check found no public objects owned by that role. It is not a current application-object exposure; treat it only as a future extension-placement guardrail.

Production still has the current table-level privilege findings and broad `postgres` defaults. The draft migration addresses existing app tables and the `postgres`-owned future-object defaults. Do not attempt to change the internal `supabase_admin` defaults: the later ownership check found no public objects owned by that role, and Supabase documents that those defaults apply only to objects it creates. Production remains blocked pending the effective current-table grant fix and the `postgres` default-ACL migration.


## Final effective-privilege and deployment status — 2026-12-21 21:08 UTC

A fresh read-only comparison of production and staging confirms:

| Effective check | Production | Staging |
|---|---:|---:|
| anon TRUNCATE on squad_memories | **true** | false |
| authenticated TRUNCATE on squad_memories | **true** | false |
| authenticated TRUNCATE on conversations | **true** | false |
| authenticated TRUNCATE on projects | **true** | false |
| broad postgres default table ACL | present | revoked |
| broad supabase_admin default table ACL metadata | present | present (no public objects currently owned by this managed role; not a current app-object exposure) |

The production signup function remains ACTIVE v3 with no server-side beta pause guard. Staging has ACTIVE v1 with USERNAME_SIGNUPS_ENABLED = false and the early 403 guard before the Auth Admin create-user path. No production migration, grant change, Edge Function deployment, account change, or data change was performed.

The current PR migration handles current app tables conditionally, revokes direct grants from anon/authenticated/public, grants only intended operations, revokes the postgres-owned future-table defaults, and deliberately does not attempt to mutate Supabase's internal supabase_admin defaults. CI validates that distinction. Current staging app-table privileges remain least-privilege. The broad managed-role defaults remain visible in catalog metadata but no public objects are currently owned by that role.

**Historical release decision (managed-role clause superseded by the 2026-12-21 ownership check):** production table-level TRUNCATE grants must be remediated by the responsible operator under an approved migration, then re-queried. No current `supabase_admin`-owned public objects were found, so no managed-role platform resolution is required for the current schema. Production username signup must also receive the reviewed function version before the pause can be considered enforced server-side. The PR remains draft and undeployed.


## Staging signup pause end-to-end checkpoint — 2026-12-21

The staging Edge Function `username-signup` was deployed as active version 3 from the reviewed PR branch. Read-back confirms project-derived CORS, local-preview origin only for the dedicated staging project, production Pages origin for the production project, and the disabled signup guard before privileged Auth Admin user creation. The staging live smoke [50905146657](https://github.com/aniable77/ai-squad/actions/runs/50905146657) completed a real HTTP POST to the staging function and received the expected 403 beta-pause message. No user was created.

Production remains untouched and its deployed `username-signup` function is still v3 without the pause. Keep production rollout as an explicit release gate requiring responsible operator approval and post-deploy read-back.


## Additional production sequence privilege finding — 2026-12-21

The full public-schema sweep found one public sequence in production: `public.username_signup_attempts_id_seq`. The attempts table itself has RLS enabled with no client policies and effective INSERT permission only for `service_role`; however, the sequence ACL directly granted `SELECT`, `UPDATE`, and `USAGE` to both `anon` and `authenticated`. Sequence privileges are not governed by table RLS. Client access can expose sequence state and allow sequence manipulation/advancement, creating an avoidable integrity/availability risk in the server-side signup-rate-limit mechanism.

The public-schema sequence default ACL grants `SELECT`, `UPDATE`, and `USAGE` to client roles for sequences created by `postgres`; the managed-role defaults are visible in catalog metadata but no public sequences are currently owned by `supabase_admin`.

### Staging fix and verification

PR #186 now includes `supabase/migrations/20261221214126_harden_public_sequence_privileges.sql`:
- Revoke all privileges on existing public sequences from `anon`, `authenticated`, and `PUBLIC`.
- Revoke future default sequence privileges from `anon`, `authenticated`, and `PUBLIC` for sequences created by `postgres`.
- Keep service-role permissions intact.

The migration was applied to the empty staging project. A temporary `public.combinze_sequence_privilege_probe` sequence was created and read back: anon USAGE/SELECT/UPDATE were all false; authenticated USAGE/SELECT/UPDATE were all false; service_role USAGE remained true. The probe sequence was then dropped. This proves the postgres-owned sequence default path and current-sequence revocation in staging.

The internal `supabase_admin` sequence default ACL remains outside the project migration privileges; do not elevate roles or attempt to modify Supabase-managed role defaults. The later ownership check found no public sequences owned by `supabase_admin`, so this is not a current application-sequence exposure. For application-owned sequences, keep migrations under the `postgres` owner path and explicitly revoke default grants. Production remains unchanged: `username_signup_attempts_id_seq` and the `postgres` sequence default ACL still require the authorized production migration before beta approval.


## Direct production-versus-staging privilege readback — 2026-12-21

A further read-only SQL comparison used `has_table_privilege`, `has_sequence_privilege`, `pg_default_acl`, and table-owner metadata. No SQL mutation or migration was run.

### Effective privileges on current application tables

**Production (`xijmhboevhtjqlirdsoc`):**

- `public.conversations` and `public.projects`: `authenticated` has `TRUNCATE` in addition to expected row CRUD; `anon` does not have `TRUNCATE`. Authenticated has INSERT/SELECT as expected, but TRUNCATE bypasses RLS and must be removed.
- `public.squad_memories`: both `anon` and `authenticated` have SELECT, INSERT, UPDATE, DELETE, and TRUNCATE. This is the most severe current app-table grant finding.
- `public.admin_members`: `authenticated` has SELECT only; `anon` has no direct table grant.
- `public.app_control`: `anon` has SELECT; `authenticated` has SELECT/UPDATE. No client TRUNCATE, INSERT, DELETE, REFERENCES, or TRIGGER privileges were observed in this check.
- `public.username_signup_attempts`: no direct table privilege was observed for `anon` or `authenticated`; its no-policy RLS state remains intentional for service-role access.

**Staging (`dkpxnlfzmpbszodjfljl`):**

- `conversations`, `projects`, and `squad_memories` are owned by `postgres`; `authenticated` has SELECT/INSERT/UPDATE/DELETE only; `anon` has no direct table grant; TRUNCATE/REFERENCES/TRIGGER are false for both client roles.
- `admin_members` is authenticated SELECT only.
- `app_control` permits anon SELECT and authenticated SELECT/UPDATE.
- `username_signup_attempts` is absent from this staging snapshot, so staging does not currently provide an equivalent live table/sequence check for that rate-limit table.

### Sequence ACL

- Production has `public.username_signup_attempts_id_seq`; `anon` and `authenticated` both have USAGE, SELECT, and UPDATE.
- The same sequence is absent in the current staging project, so do not claim its current-sequence revoke was directly verified by this latest comparison. A prior temporary staging probe was removed after testing the postgres-owned default path.

### Default privileges for future objects

- Production `postgres` default ACLs still grant broad table and sequence privileges to `anon` and `authenticated`; the project migration that revokes future postgres-owned defaults has not been applied in production.
- Staging `postgres` default ACLs now show no anon/authenticated grants for tables or sequences; service-role defaults remain.
- The `supabase_admin` default ACL still includes broad client table and sequence grants in catalog metadata in **both** production and staging. A later ownership query found no public objects owned by that role in either project, so this is not a current application-object exposure. Do not try to change its defaults through a project migration, `SET ROLE`, or privilege escalation; treat it as a future extension-placement guardrail.

### Release consequence

Production remains a hard security blocker. The prepared table/sequence migrations are present in PR #186 and have been applied only to staging. They have **not** been applied to production. Before beta authorization, the responsible adult/operator must coordinate the production `postgres`-owned grant/default-ACL remediation, then repeat these exact effective-privilege and default-ACL queries against production and verify the least-privilege grants without breaking normal owner-scoped sync or signup rate limiting. No `supabase_admin` platform resolution is currently required because no public objects are owned by that role.


## Correction: managed supabase_admin defaults are not a current object exposure — 2026-12-21

A follow-up ownership query was run after reviewing Supabase's current Knowledge Base article, updated 2026-11-04:

https://supabase.com/kb/troubleshooting/cant-change-the-default-privileges-of-supabase_admin-in-the-public-schema-448af9

The broad `supabase_admin` default ACL entries observed earlier are **not, by themselves, a current application-table exposure**. Supabase documents that these defaults apply only to objects that `supabase_admin` creates in `public`; objects created by the project `postgres` role receive `postgres` default privileges instead.

The documented ownership query returned **zero `public` objects owned by `supabase_admin` in both production and staging**. No rows appeared for tables, sequences, views, or functions. Therefore:
- Do not describe the managed-role ACL as a current production blocker or claim an existing application table is exposed through it.
- Do not attempt `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin`, grant role membership, `SET ROLE supabase_admin`, or revoke grants on objects owned by that role. Supabase explicitly documents these attempts as unsupported/ineffective.
- Keep this as a future-installation guardrail: avoid placing extensions in `public` when they can use the `extensions` schema; if a future `supabase_admin`-owned public object appears, identify its owner/extension and follow the Supabase KB's move-extension or support workflow.
- The **project `postgres` default ACL remains a separate live issue**. Production still has broad defaults for future postgres-owned tables and sequences, while staging's postgres defaults are already narrowed. This is controlled by the project's own migration and remains part of the production remediation gate.

This correction supersedes earlier notes in this file that treated the `supabase_admin` default ACL itself as an outstanding managed-role support blocker. The direct production table and sequence findings described above remain unchanged; no production SQL or configuration was modified.


## Exact production/staging privilege matrix and migration-version reconciliation — 2026-12-21

This read-only checkpoint supersedes older table/sequence summaries above where more precise. No SQL was applied during this review.

### Production effective grants

All six application tables are owned by `postgres` and report RLS enabled. The fresh `has_table_privilege` matrix for `anon` and `authenticated` found:

| Object | Role | Row-level privileges | Extra SQL-level privileges |
|---|---|---|---|
| `conversations` | `authenticated` | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `projects` | `authenticated` | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `squad_memories` | `anon` | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `squad_memories` | `authenticated` | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `app_control` | `anon` | SELECT | MAINTAIN |
| `app_control` | `authenticated` | SELECT, UPDATE | MAINTAIN |
| `admin_members` | `authenticated` | SELECT | none |
| `username_signup_attempts` | `anon`, `authenticated` | none | none |

The `anon` role has no direct table privileges on `conversations` or `projects`. The service-role grants are intentionally broad and are not client privileges.

Production `public.username_signup_attempts_id_seq` also grants `USAGE`, `SELECT`, and `UPDATE` to both `anon` and `authenticated`. The table itself has no client grants.

RLS policies remain enabled and preserve owner-scoped CRUD for conversations, projects, and Squad Memories, admin self-read on `admin_members`, and public emergency-status read/admin update on `app_control`. The signup-attempt table intentionally has no client policies and is service-role-only.

**Interpretation:** `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` are SQL-level grants; they are not ordinary PostgREST row CRUD operations. Supabase documents that these privileges require a SQL session, and the `anon`/`authenticated` API roles cannot directly connect as database users. This finding does not prove that an unauthenticated visitor can issue a TRUNCATE request through the normal Data API. It is nevertheless excessive privilege on client roles and must be removed as least-privilege defense-in-depth. RLS does not constrain SQL-level TRUNCATE.

### Staging effective grants

On the separate staging project:
- `anon` and `authenticated` have no TRUNCATE, REFERENCES, TRIGGER, or MAINTAIN on any of the five current app tables.
- `authenticated` has only SELECT/INSERT/UPDATE/DELETE on conversations, projects, and Squad Memories; `anon` has no direct privileges on those user-data tables.
- `authenticated` has SELECT only on admin membership; `app_control` retains anon SELECT and authenticated SELECT/UPDATE.
- Staging has no `username_signup_attempts` table or `username_signup_attempts_id_seq`, so it cannot directly verify the corresponding production object grants.
- Staging's `postgres` default table and sequence ACLs no longer grant privileges to anon/authenticated.

### Migration history now matches the repository

The staging migration table records:
- `20261221203113_harden_public_table_privileges`
- `20261221214126_harden_public_sequence_privileges`

The repository now contains matching files:
- `supabase/migrations/20261221203113_harden_public_table_privileges.sql`
- `supabase/migrations/20261221214126_harden_public_sequence_privileges.sql`

The staging `schema_migrations.statements` record for sequence migration `20261221214126` was read directly and matches the SQL in the renamed repository file. The previous local filename `20261221214000_harden_public_sequence_privileges.sql` was removed, and `scripts/validate-supabase-sequences.mjs` now targets the exact applied migration version. This resolves the local/staging version mismatch; it does not apply either migration to production.

Production migration history still contains neither hardening migration. Production `postgres` default table/sequence privileges remain broad for future objects. No production migration or grant change was made.

### Managed-role ACL correction

A catalog ownership query returned zero `public` objects owned by `supabase_admin` in both production and staging. Its managed default ACL is therefore not a current app-object exposure and is not an active release blocker on its own. Do not attempt to alter that managed role through project SQL, role membership, or `SET ROLE`. Keep it as a future extension-placement guardrail only.

### Release consequence

Production remains a hard release blocker until the responsible operator reviews and authorizes the postgres-owned table/sequence hardening migrations, applies them through the normal migration process, and repeats the effective-grant/RLS/default-ACL checks against production. Do not use production as a test environment. The staging results are evidence of the intended ACL outcome, not evidence that production is fixed.


## Production username-signup function version gap — 2026-12-21

A fresh read-only Supabase Edge Function inventory and source retrieval found:

- **Production** project `xijmhboevhtjqlirdsoc`: active `username-signup` version **3**, `verify_jwt=false`. Its deployed source validates the username/password and proceeds to the service-role Auth Admin `createUser` call. It contains no `USERNAME_SIGNUPS_ENABLED = false` guard and no beta-pause response.
- **Staging** project `dkpxnlfzmpbszodjfljl`: active `username-signup` version **6**, `verify_jwt=false`. Its source contains `USERNAME_SIGNUPS_ENABLED = false` and returns the expected HTTP 403 pause response before privileged user creation. It selects CORS origins from its own `SUPABASE_URL`, keeping staging hosts out of production.
- **Current PR #186 source** `supabase/functions/username-signup/index.ts` contains the same paused-signup guard and project-specific origin selection. The static signup validator enforces the false flag, the pre-create guard, trusted Cloudflare client-IP hashing, database-backed rate limiting, and origin allowlist.

This is a real production/deployment gap: the proposed server-side pause is present in staging and PR source, but is not active in production while version 3 remains deployed. The responsible adult/operator must review and explicitly deploy the reviewed PR function to the production Supabase project through the normal release process, preserving the production Pages-only CORS origin and existing username/password **sign-in** for current accounts. Do not change production provider settings or account data as part of this review.

No test account, Auth user, rate-limit row, production Edge Function, secret, or project setting was modified during this inspection. Account recovery remains a separate future project, not part of this signup-pause task.

## Future public-function EXECUTE defaults — staging-tested hardening — 2026-12-21

A fresh read-only production catalog audit shows the current public functions are individually safe from client execution, but the defaults for future functions created by `postgres` are too permissive.

### Existing production functions

| Function | SECURITY DEFINER | anon EXECUTE | authenticated EXECUTE | service_role EXECUTE |
|---|---:|---:|---:|---:|
| `combinze_admin_overview()` | yes | no | no | yes |
| `reserve_username_signup_attempt(text)` | yes | no | no | yes |
| `rls_auto_enable()` | yes | no | no | yes |
| `combinze_is_admin()` | no (SECURITY INVOKER) | no | yes | yes |

No existing production SECURITY DEFINER function was found executable by `anon` or `authenticated` in this readback. Preserve the explicit service-role-only grants and the authenticated invoker grant for `combinze_is_admin()`.

### Future-function defaults in production

- PostgreSQL's implicit global default grants EXECUTE to PUBLIC for new functions unless revoked.
- Production's `postgres`-owned `public` function default ACL also lists EXECUTE for `anon` and `authenticated` (as well as owner/service role).
- This is a future-object privilege hazard, not evidence that a currently existing SECURITY DEFINER function is exposed.

### Staging hardening applied and verified

Two staging migrations were applied and are now represented by matching repository files:
- `20261221225716_harden_public_function_privileges.sql`: revokes schema-specific default EXECUTE from anon, authenticated, and public for future postgres-owned functions in `public`.
- `20261221225818_revoke_global_public_function_execute.sql`: revokes PostgreSQL's global default EXECUTE from PUBLIC for future postgres-owned functions. This is a separate statement because a schema-specific default revoke cannot cancel the global default. Explicit schema-specific Storage defaults for anon/authenticated remain in place.

Staging default-ACL readback now shows:
- Global function default: postgres only.
- `public` schema function defaults: postgres and service_role only.
- `storage` schema retains its explicit anon/authenticated grants and was not changed by the public-schema migration.

A disposable staging SECURITY DEFINER probe function, owned by postgres, was created after both migrations. Effective checks returned:
- anon EXECUTE: false
- authenticated EXECUTE: false
- service_role EXECUTE: true

The probe function was immediately dropped. No application data was written.

### Production release gate

Production migration history currently contains none of the table, sequence, schema-function, or global-function hardening migrations. The complete staging-tested release migration set is:
1. `20261221203113_harden_public_table_privileges.sql`
2. `20261221214126_harden_public_sequence_privileges.sql`
3. `20261221225716_harden_public_function_privileges.sql`
4. `20261221225818_revoke_global_public_function_execute.sql`

The responsible adult/operator must review and authorize application to production through the normal Supabase migration process, then verify the effective table/sequence/function grants and defaults. Do not apply these migrations to production from this review.


## PostgreSQL function default-privilege hardening — 2026-12-21

Two project-owner default-privilege migrations have now been applied and verified in the isolated staging project only:

- `20261221225716_harden_public_function_privileges` revokes default EXECUTE on future `public` functions from `anon`, `authenticated`, and `PUBLIC`.
- `20261221225818_revoke_global_public_function_execute` revokes PostgreSQL's global default EXECUTE grant to `PUBLIC` for future functions created by `postgres`.

The repository files use the exact staging-applied migration versions. Direct reads of `supabase_migrations.schema_migrations` confirm that the stored SQL statements match both repository migrations.

The staging `pg_default_acl` now reports:
- Global function defaults: `{postgres=X/postgres}` — no implicit PUBLIC EXECUTE.
- `public` schema function defaults: `{postgres=X/postgres,service_role=X/postgres}` — no default EXECUTE for `anon` or `authenticated`.
- `storage` schema defaults still include `anon` and `authenticated` EXECUTE grants. Those schema-specific Storage API defaults are intentionally preserved; the global PUBLIC revoke does not remove those explicit per-schema grants.

Production remains unchanged. Its current `public` and `storage` schema-specific function default ACLs still include `anon` and `authenticated`. A fresh production audit found **zero current public SECURITY DEFINER functions executable by either client role**, so this is a future-function hardening gap, not a finding that a current SECURITY DEFINER RPC is publicly executable.

The function-default migration is an additional production hardening item to review alongside the table and sequence migrations. It must be reviewed and applied only by the responsible project operator through the normal migration process, followed by a readback of global, `public`, and `storage` defaults and a check of existing function grants. No production SQL, function ACL, migration history, or service configuration was changed during this review.
