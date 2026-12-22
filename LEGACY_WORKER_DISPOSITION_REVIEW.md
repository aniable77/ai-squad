# Legacy Maker and specialist Workers — operator disposition review

> **REVIEW ONLY / NO LIVE CHANGES.** This is a read-only security and dependency review. No Worker was disabled, changed, redeployed, had its secret rotated, or had its route/binding/observability configuration altered. The responsible operator must choose the disposition before any change.

**Gate:** D5 — legacy Maker/specialist Worker disposition  
**Inspection:** 2026-12-21 local / 2026-12-22 UTC  
**Disposition:** Pending operator decision.

## 1. Scope

The review covers these deployed Cloudflare Workers:

- combinze-maker
- combinze-builder
- combinze-creator
- combinze-thinker
- combinze-researcher

It does not cover the separate retired responder ai-squad-backend, the production Agent Router, or the staging account-deletion Worker except where they matter for dependency boundaries.

## 2. Current architecture and controls

A read-only retrieval of the five deployed script sources confirms:

| Worker | Checks internal header | Verifies Supabase bearer/session | Rate-limit code in source | Calls Workers AI |
|---|---:|---:|---:|---:|
| combinze-maker | Yes | No | Yes (isolate-local) | Yes |
| combinze-builder | Yes | No | No | Yes |
| combinze-creator | Yes | No | No | Yes |
| combinze-thinker | Yes | No | No | Yes |
| combinze-researcher | Yes | No | No | Yes |

Additional architecture observations from the prior connected Cloudflare review:

- The Maker is the orchestration entry point. It accepts a user prompt/context, then calls the four specialists using the internal shared-token header and combines their responses.
- The Maker's browser Origin allowlist is not authentication. Non-browser callers can supply or omit an Origin header; security decisions must rely on caller authentication and server-side authorization, not CORS.
- The Maker's rate limiter uses an in-memory JavaScript Map in a Worker isolate. It can reset when the isolate recycles and is not a globally consistent request limit.
- The four specialists authenticate the Maker-to-specialist hop using an internal token, but they do not authenticate the end user. Their token is a service-to-service credential and must remain secret; this review did not retrieve or reveal its value.
- The specialists have Workers AI bindings and invoke their inference model. Their direct Worker endpoints remain separately deployed; the earlier resource inventory reported workers.dev enabled for the Maker and specialists.
- In the current main branch, the public frontend references the Agent Router and does not contain the legacy Maker or specialist Worker names/endpoints. This proves only that current main source does not directly call them; it does not rule out old clients, bookmarks, external integrations or third-party callers.
- The previous seven-day Workers metrics lookup returned no metric rows for this Maker/specialist group. A missing metric row is not proof of zero historical or external use, and no sampled invocation payloads were opened for this review.

## 3. Security and operational implications

The main concern is the Maker's public-facing entry point, not a demonstrated leak of the internal token. Because the Maker does not require a Supabase user session, a caller who can reach its endpoint may submit requests that cause specialist fan-out and Workers AI usage. The Origin header does not prove a request came from the public Combinze frontend. The isolate-local limiter is not a durable account-level or globally consistent control.

The specialist token check is useful as a service-to-service boundary, but it does not solve user authentication at the Maker entry point. If the Maker remains public, its front door should enforce actual signed-in caller verification or a deliberate guest authorization scheme, strict request/body limits, globally consistent rate limits and budget enforcement before invoking AI services. Any redesign must preserve the internal token as a secret and avoid logging prompts, tokens, headers, raw request objects or caught exceptions.

The current main frontend not referencing these Workers is evidence that the public beta has a newer route, but it is not enough by itself to disable a potentially used endpoint.

## 4. Operator decision options

Choose one disposition and record it in Section 26/27 of the Gate 3 checklist. These are options for review, not actions already taken.

### Option A — Keep and secure

Use this only if the operator identifies a current or intended customer-facing use.

Required work before reopening or continuing public use:

1. Require a valid Supabase access token or another explicitly approved caller-identity mechanism at the Maker entry point. Derive identity server-side and fail closed on invalid/expired tokens.
2. Define guest behavior explicitly. Do not turn an Origin allowlist or a public project key into an authentication claim.
3. Add a durable shared rate limiter and account/IP controls at the entry point, with a request budget that includes specialist fan-out.
4. Add server-side per-user and global estimated-cost controls; keep them aligned with the production Agent Router's usage/budget system rather than relying on the isolate-local Map.
5. Restrict or remove direct public reachability of specialist endpoints where possible, while keeping the Maker-to-specialist service-token path functional. Confirm whether workers.dev must remain enabled; make a coordinated plan before disabling it.
6. Keep the shared internal token in Cloudflare secret storage only. Rotate it only as a coordinated operation across Maker and all specialists.
7. Bring all five scripts under a version-controlled source-of-truth and a staged deployment process. Do not keep untracked dashboard-only production source as the only copy.
8. Apply the common static-message-only error-log validator to every maintained Worker. The account-wide source audit found raw caught-exception log arguments in these scripts; PR #189 has review-only redacted snapshots, not deployed fixes.
9. Test in isolated staging with synthetic prompts and bounded request volume. Check rejection, limits, budgets, specialist timeout/failure and log redaction before any production release.

### Option B — Retire after dependency verification

Use this only if the operator confirms there are no required consumers.

Before disabling or removing the Workers:

1. Identify known consumers, bookmarks, integrations and deployment references. Search the current and previous frontend deployments as well as Cloudflare request counts over a suitable period.
2. Record any external callers that the owner knows about; no invocation metrics in a short window are not enough.
3. Provide a migration or notice window if a supported integration is still in use.
4. Confirm the current frontend is fully on the Agent Router and no rollback/client version depends on Maker.
5. Capture source, bindings and a final read-only usage/configuration snapshot for rollback/recovery.
6. Have the responsible operator approve the exact Worker(s), route(s), workers.dev setting and rollback plan before making a change.

Do not disable the Maker or specialists solely because they are absent from the latest main frontend or because a seven-day metrics query returned no rows.

### Option C — Keep deployed but temporarily restrict

This may reduce unintended exposure while dependency investigation continues, but it still requires an explicit operator plan. Any temporary restriction must preserve a documented recovery path and should not interrupt an identified consumer without notice. Do not change routes, authentication, secrets or availability under this option without the operator approving the exact scope.

## 5. Recommended review order

1. Decide whether the Maker is an active supported feature or a legacy/parked service.
2. Verify consumers and historical usage before any retirement or access restriction.
3. If retained, approve an authentication, rate-limit, budget and source-control design.
4. Reconcile the exact source and logging remediation across Maker/specialists before any rollout.
5. Stage and verify first; production changes remain a separate, explicitly authorized release.

## 6. Evidence and remaining unknowns

Confirmed by read-only inspection:

- The five live scripts exist and call Workers AI.
- All five use the internal shared-token hop.
- None of the five verifies a Supabase bearer/session in its entry source.
- The Maker has a source-level limiter, but it is isolate-local.
- The current main frontend does not reference the five legacy Worker names.
- The prior seven-day metrics lookup did not return rows for this Worker group.

Not established by this inspection:

- Whether a customer, external integration, old browser build, direct API client or third-party service still calls these endpoints.
- Whether every endpoint has received no traffic historically. Missing seven-day metric rows are not proof of non-use.
- Whether the legacy entry point has been documented to users as a supported feature.
- Whether the operator prefers to secure, retire or temporarily restrict the group.

## 7. Current disposition

**D5 remains Pending.** No Maker/specialist Worker, route, workers.dev setting, binding, secret, rate limit or deployment was changed. Do not merge, disable, retire, expose or rotate credentials for this group until the responsible operator records a specific decision and an approved change plan.
