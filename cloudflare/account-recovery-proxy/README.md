# Combinze account-recovery proxy

This Worker is separate from the production AI router. It signs bounded recovery requests and forwards only the two allowlisted paths to Supabase Edge Functions. Signatures bind the function-relative path, exact body bytes, timestamp, one-use nonce, source IP, and SHA-256 digest of the forwarded Authorization header. The Edge Functions verify the same canonical envelope and consume the nonce once.

## Local validation

From the repository root with Node.js 22:

```sh
node --experimental-strip-types scripts/test-account-recovery-proxy.mjs
node scripts/validate-account-recovery.mjs
node scripts/test-account-recovery-endpoint-selection.mjs
node --experimental-strip-types scripts/test-recovery-proxy-verifier.mjs
```

The tests use fake upstream responses and test-only values. They do not deploy or contact a real Supabase project.

## Stable endpoint and routing

The connected Cloudflare account currently has no DNS zones attached. Its workers.dev subdomain is `reedyjhaddon`, so the Worker is configured with one stable API origin:

`https://combinze-account-recovery-proxy.reedyjhaddon.workers.dev`

The Wrangler configuration enables `workers_dev` and disables `preview_urls`. Do not enable Preview, Version, or Deployment URLs as alternate entry points. Cloudflare recommends custom domains/routes rather than workers.dev for business-critical services; when a verified Cloudflare zone is available, a custom recovery hostname can replace this origin without changing the HMAC protocol. See [workers.dev routing guidance](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).

## Shared strict IP rate limit

Both `/recovery/enroll` and `/recovery/reset` use the same deterministic Durable Object shard for a given visitor IP. The Worker computes a domain-separated HMAC-SHA256 of Cloudflare's platform-supplied `CF-Connecting-IP` value using the existing `RECOVERY_PROXY_HMAC_SECRET`, then uses the first two hexadecimal characters to select one of **256 fixed SQLite-backed Durable Object shards**. The full 64-character keyed digest is sent as the per-IP key. The selected shard stores only that pseudonymous digest and request timestamps, not the raw IP address; unlike an unkeyed IP hash, the bucket key cannot be feasibly guessed without the secret. A synchronous SQL transaction removes expired rows in that shard, counts active rows for that digest, and inserts an accepted request. This enforces a strict rolling allowance of 20 accepted requests per source IP per hour across both recovery paths.

The fixed shard pool is a deliberate balance: it avoids unbounded per-IP Durable Object creation while avoiding a single global Durable Object becoming a throughput bottleneck. Each visitor IP maps consistently to one shard, so enrollment and reset share the same allowance. Requests from different IPs are spread across 256 independent objects. The shards are created lazily as traffic reaches them. Rotating `RECOVERY_PROXY_HMAC_SECRET` also changes the derived IP bucket keys, so the rolling per-IP counters start fresh after rotation.

The limiter runs before HMAC signing, nonce creation, or any Supabase request. If the selected Durable Object fails or returns an invalid response, the Worker fails closed with 503; an over-limit IP receives 429. Expired rows are cleaned on the next request to the affected shard.

This is an application-layer limiter, not a WAF rule: it protects Supabase and nonce storage after the Worker is invoked. See [Durable Objects](https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/), [SQLite storage transactions](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), and [Cloudflare's Durable Object throughput guidance](https://developers.cloudflare.com/durable-objects/reference/faq/).

### Free-plan capacity and cost guard

Cloudflare documents SQLite-backed Durable Objects as available on Workers Free. Published Free allowances include 100,000 Durable Object requests/day, 13,000 GB-s/day, 5 million SQLite rows read/day, 100,000 rows written/day, and 5 GB aggregate SQLite storage. The Workers Free plan also has a 100,000 incoming Worker-request/day limit and 10 ms CPU per invocation. Each recovery request normally consumes one Worker request and one Durable Object request, plus SQLite reads/writes. The account's actual subscription and current usage must still be verified in its dashboard before deployment. If a quota is reached, recovery can become unavailable; the Worker must fail closed rather than bypass the limit. Do not upgrade to Workers Paid or create paid resources without separate approval; Cloudflare lists Workers Paid at a minimum of $5 USD/month plus usage beyond included allowances. See [Durable Object pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Durable Object limits](https://developers.cloudflare.com/durable-objects/platform/limits/), and [Workers pricing and limits](https://developers.cloudflare.com/workers/platform/pricing/).

## Required configuration

Do not deploy until an authorized project owner/operator approves the change, confirms a database backup/restore checkpoint, and reviews the rollback plan.

- Configure Supabase Edge Function secrets `RECOVERY_CODE_PEPPER` and `RECOVERY_PROXY_HMAC_SECRET` using separate random values with at least 32 bytes of entropy. Never reuse the pepper as the HMAC secret.
- Configure Cloudflare Worker secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the same `RECOVERY_PROXY_HMAC_SECRET`. Keep service-role credentials only in Supabase.
- Apply both recovery migrations to the intended Supabase project and verify the service-role-only RPC permissions.
- Deploy both Edge Functions with the `supabase/config.toml` JWT settings from the same reviewed revision.
- Verify the actual managed Supabase Edge Runtime pathname and gateway behavior, then test the Worker against the live functions using an authorized disposable username/password account.
- Verify one-time enrollment/reset, invalid/reused codes, concurrent replay, the 20-per-hour edge bucket, per-account/IP database limits, Origin checks, body limits, and post-reset token/session behavior.
- Keep the frontend proxy URL empty until the Worker and Edge Functions are deployed and the live acceptance test passes. With the URL empty, the frontend now fails closed instead of calling undeployed direct Supabase endpoints.
- Resolve the consumed-code/Auth-update failure procedure before enabling recovery for users. The current app intentionally does not restore a consumed code and has no audited staff re-enrollment flow.

## Secret setup

Use the Cloudflare dashboard or Wrangler's interactive secret prompts. Never put secret values in this file, source control, shell history, tickets, chat, or CI logs.

```sh
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put RECOVERY_PROXY_HMAC_SECRET
```

Set matching Supabase function secrets through the project's approved secrets interface. Keep `RECOVERY_CODE_PEPPER` and `RECOVERY_PROXY_HMAC_SECRET` independent and securely backed up.

## Release order

The live Supabase inventory currently contains only `username-signup`; neither account-recovery Edge Function exists yet. Do not use the previous "existing direct recovery functions" compatibility sequence. The correct order is:

1. Back up/verify restore, obtain operator approval, and set the separate secrets.
2. Apply the recovery-code migration and proxy-nonce migration to the intended Supabase project.
3. Deploy `account-recovery-enroll` and `account-recovery-reset` with the matching gateway configuration and HMAC enforcement. The current production frontend does not yet contain the recovery UI, so these new endpoints can remain fail-closed until the Worker is ready.
4. Deploy this Worker with its Durable Object migration and Worker secrets. Verify the stable workers.dev origin and Cloudflare ingress IP behavior.
5. Run full hosted acceptance tests with an authorized disposable account. Do not test on a real user's recovery codes.
6. Only after all release gates pass, set `ACCOUNT_RECOVERY_PROXY_BASE_URL` in `index.html` to the stable Worker origin, mark PR #143 ready, merge, and verify the Pages deployment.

The PR remains a draft until the hosted checks and support-recovery gate are resolved. This repository change does not configure secrets, apply live migrations, deploy functions, or change production.
