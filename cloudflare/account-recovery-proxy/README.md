# Combinze account-recovery proxy

This Worker is intentionally separate from the production AI router. It signs bounded recovery requests and forwards only the two allowlisted paths to Supabase Edge Functions. Signatures bind to the function-relative runtime path (`/account-recovery-enroll` or `/account-recovery-reset`), the exact body bytes, timestamp, one-use nonce, IP, and SHA-256 digest of the forwarded Authorization header (empty for reset requests without a bearer token), while the upstream HTTP request still uses the public `/functions/v1/<function>` URL. The verifier also normalizes that public prefix if it is present in the runtime request URL, consistent with Supabase routing guidance. After validating the browser Origin against the configured allowlist, it forwards that exact Origin to the Edge Functions, which enforce the same site-origin check.

## Local validation

From the repository root, with Node.js 22:

```sh
node --experimental-strip-types scripts/test-account-recovery-proxy.mjs
node scripts/validate-account-recovery.mjs
node scripts/test-account-recovery-endpoint-selection.mjs
node --experimental-strip-types scripts/test-recovery-proxy-verifier.mjs
```

The test uses a fake Supabase endpoint and test-only credentials. It does not deploy or contact a real Supabase project.

## Deployment prerequisites

Do not deploy until all of the following have been reviewed and approved:

- A dedicated recovery hostname and Cloudflare zone/route have been selected.
- The deployed Worker is reachable only through Cloudflare's edge, so `CF-Connecting-IP` is platform-supplied rather than client-controlled.
- A Cloudflare edge rate-limit rule (or equivalent upstream control) is configured before the Worker route is public. It must count both `/recovery/enroll` and `/recovery/reset` in one shared per-source-IP bucket so abusive traffic is rejected before it creates signed nonce rows or invokes Supabase. Target the same ceiling as the application IP limiter (20 requests per hour) when the account's WAF plan supports that period; otherwise use an equivalent pre-Worker control and verify its behavior. Start in Log mode, review normal traffic, then enforce Block/Challenge as appropriate. Rate-limit periods and rule availability vary by Cloudflare plan; see https://developers.cloudflare.com/waf/rate-limiting-rules/ and https://developers.cloudflare.com/waf/rate-limiting-rules/best-practices/.
- Both Supabase Edge Functions have `RECOVERY_PROXY_HMAC_SECRET` set to the same independently generated secret (at least 32 random bytes).
- The Worker has `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the same `RECOVERY_PROXY_HMAC_SECRET` configured as secrets.
- The nonce migration has been applied to the intended Supabase project and the service-role RPC privileges have been verified.
- A coordinated release plan is ready: deploying proxy enforcement to the Supabase functions before the browser uses the Worker will make existing direct recovery calls fail.
- An audited support-recovery procedure is approved and tested for the case where a valid recovery code is consumed but Supabase Auth cannot complete the password update. This repository does not implement that support procedure; do not enable live recovery until an authorized operator has one.

## Configure secrets (operator-run only)

Use the Cloudflare dashboard or Wrangler secret prompts; never put secret values in this file, source control, shell history, or CI logs.

```sh
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put RECOVERY_PROXY_HMAC_SECRET
```

Set the matching `RECOVERY_PROXY_HMAC_SECRET`, plus existing recovery secrets, on the Supabase project using its approved secret-management process. Do not reuse `RECOVERY_CODE_PEPPER` as the proxy HMAC secret.

## Route and rollout

The Wrangler config intentionally has no route and explicitly disables both `workers_dev` and `preview_urls`, preventing the standard workers.dev hostname and preview/version URLs. Cloudflare documents that `workers_dev = false` by itself does not disable every version, preview, or deployment URL; keep `preview_urls = false` explicit and verify the dashboard has no alternate URL enabled ([workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/), [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)). An operator must add an approved custom route after validating the hostname and Cloudflare zone. Do not expose a public route before secrets and Supabase verification are complete.

Use this no-downtime rollout order only after an isolated end-to-end test environment and an approved operator are available:

1. Apply the nonce migration and configure the matching secrets on Supabase and the Worker.
2. Deploy the Worker route and test its forwarding against disposable accounts while the Edge Functions still accept the existing direct requests.
3. Switch the frontend to the Worker and verify enrollment and reset through the proxy with disposable accounts.
4. Deploy the hardened Edge Functions and their config immediately afterward. Confirm that direct calls without a valid HMAC/nonce are rejected, while Worker-proxied calls continue to succeed.
5. Monitor both successful and rejected recovery attempts, and keep the PR/deployment reversible until the acceptance checks pass.

The interval before step 4 is a compatibility phase, not the completed security posture: the old direct Edge Function path remains available until signature enforcement is deployed. Do not leave the rollout paused in that state. Do not deploy function-side signature enforcement before the Worker route and frontend are ready, because existing direct recovery calls would fail.

The frontend must not be switched until the proxy is deployed and tested end-to-end. This repository change does not deploy, configure secrets, apply migrations, or modify production.
