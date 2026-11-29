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
