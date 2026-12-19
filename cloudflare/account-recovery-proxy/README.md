# Combinze account-recovery proxy

This Worker is intentionally separate from the production AI router. It signs bounded recovery requests and forwards only the two allowlisted paths to Supabase Edge Functions. After validating the browser Origin against the configured allowlist, it forwards that exact Origin to the Edge Functions, which enforce the same site-origin check.

## Local validation

From the repository root, with Node.js 22:

```sh
node --experimental-strip-types scripts/test-account-recovery-proxy.mjs
node scripts/validate-account-recovery.mjs
node --experimental-strip-types scripts/test-recovery-proxy-verifier.mjs
```

The test uses a fake Supabase endpoint and test-only credentials. It does not deploy or contact a real Supabase project.

## Deployment prerequisites

Do not deploy until all of the following have been reviewed and approved:

- A dedicated recovery hostname and Cloudflare zone/route have been selected.
- The deployed Worker is reachable only through Cloudflare's edge, so `CF-Connecting-IP` is platform-supplied rather than client-controlled.
- Both Supabase Edge Functions have `RECOVERY_PROXY_HMAC_SECRET` set to the same independently generated secret (at least 32 random bytes).
- The Worker has `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the same `RECOVERY_PROXY_HMAC_SECRET` configured as secrets.
- The nonce migration has been applied to the intended Supabase project and the service-role RPC privileges have been verified.
- A coordinated release plan is ready: deploying proxy enforcement to the Supabase functions before the browser uses the Worker will make existing direct recovery calls fail.

## Configure secrets (operator-run only)

Use the Cloudflare dashboard or Wrangler secret prompts; never put secret values in this file, source control, shell history, or CI logs.

```sh
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put RECOVERY_PROXY_HMAC_SECRET
```

Set the matching `RECOVERY_PROXY_HMAC_SECRET`, plus existing recovery secrets, on the Supabase project using its approved secret-management process. Do not reuse `RECOVERY_CODE_PEPPER` as the proxy HMAC secret.

## Route and rollout

The Wrangler config intentionally has no route and disables the workers.dev endpoint. An operator must add an approved custom route after validating the hostname and Cloudflare zone. Do not expose a public route before secrets and Supabase verification are complete.

The frontend must not be switched until the proxy is deployed and tested end-to-end. Deploying function-side signature enforcement and the frontend change must be coordinated so that account recovery is never unintentionally left without a working path. This repository change does not deploy, configure secrets, apply migrations, or modify production.
