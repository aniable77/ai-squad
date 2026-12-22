# Account-recovery proxy rollout and rollback

This is an operator runbook, not authorization to change production. The separate Supabase staging requirement has been waived; no paid branch or plan upgrade will be requested. That does not waive backups, owner/operator approval, disposable-account acceptance tests, secret handling, rollback, or the support-failure gate.

## Preconditions

- Confirm the intended production Supabase project and Cloudflare account. The connected Supabase project is `xijmhboevhtjqlirdsoc`; the Cloudflare account has no DNS zones attached. The account currently reports account-wide two-factor enforcement disabled. Before configuring recovery secrets, verify MFA is active for the authorized Cloudflare and Supabase operators; an account owner should coordinate account-wide enforcement only after all members are ready, to avoid lockouts.
- Take and verify the normal database backup/restore checkpoint before applying additive migrations.
- Confirm neither recovery migration is already applied, then apply `migrations/20261216213000_account_recovery_codes.sql` followed by `migrations/20261218120000_account_recovery_proxy_nonces.sql`.
- Generate independent random values for `RECOVERY_CODE_PEPPER` and `RECOVERY_PROXY_HMAC_SECRET`, each with at least 32 bytes of entropy. Keep them out of source control, logs, CI, tickets, and chat.
- Configure `RECOVERY_CODE_PEPPER` and `RECOVERY_PROXY_HMAC_SECRET` as Supabase Edge Function secrets. Configure the same HMAC secret plus `SUPABASE_URL` and `SUPABASE_ANON_KEY` as Cloudflare Worker secrets. Never expose the Supabase service-role key to Cloudflare or the browser.
- An authorized project owner/operator must approve the production change window. Use a dedicated disposable username/password test account on the intended project; do not use a real user's password or recovery codes.
- The stable Worker origin for this account is `https://combinze-account-recovery-proxy.reedyjhaddon.workers.dev`. Wrangler enables that stable workers.dev route and disables preview URLs. Do not enable alternate Preview, Version, or Deployment URLs. If a Cloudflare DNS zone is later attached, consider moving to a custom recovery hostname.
- The Worker uses a fixed pool of 256 SQLite-backed Durable Object shards. It creates a domain-separated HMAC-SHA256 pseudonym of the platform-supplied `CF-Connecting-IP` using `RECOVERY_PROXY_HMAC_SECRET`, routes by the first two digest hex characters, and stores the full keyed digest plus timestamps in that shard. This avoids per-IP object namespace growth and avoids one global hot object, while keeping both recovery routes for each visitor in the same strict rolling 20-requests-per-hour bucket. Verify the Durable Object binding and SQLite migration are live before exposing the frontend. The limiter fails closed if its selected shard is unavailable or its quota is exhausted.
- Verify the actual Cloudflare plan and remaining free-tier capacity before deployment. Cloudflare documents SQLite-backed Durable Objects on Workers Free with daily limits (100,000 DO requests, 13,000 GB-s, 5 million row reads, 100,000 row writes, and 5 GB aggregate SQLite storage). The Workers Free plan separately has a 100,000 incoming Worker-request/day ceiling and 10 ms CPU per invocation. Quota exhaustion makes recovery unavailable because the Worker fails closed. Do not upgrade to Workers Paid or create paid resources without separate approval; its minimum is $5/month plus applicable overage.
- Resolve and approve an audited support process for a recovery code consumed when the Auth password-update API fails. The app does not re-activate consumed codes or implement staff re-enrollment. Do not release the user-facing feature while this remains unresolved.

## Forward rollout

The production frontend currently has no recovery UI, and the live Supabase inventory has no recovery Edge Functions. Therefore, deploy the complete server path first and merge the frontend last. There is no existing direct recovery endpoint to preserve.

1. **Prepare and back up.** Obtain the authorized operator's approval and verify restore readiness. Confirm the project/account IDs and current migration/function inventory.
2. **Apply the two migrations.** Apply the recovery-code migration first, then the proxy-nonce migration. Verify both recovery tables have RLS enabled, client roles have no access, and the service role has only the intended privileged RPC grants.
3. **Configure secrets.** Set the separate recovery-code pepper and HMAC secret on Supabase. Configure the matching HMAC secret and Supabase URL/publishable key on Cloudflare. Never echo secret values in command output.
4. **Deploy the Edge Functions.** Deploy `account-recovery-enroll` with JWT verification enabled and `account-recovery-reset` using the reviewed `verify_jwt = false` gateway setting, both from the same reviewed commit as `supabase/config.toml`. Confirm direct calls without a valid signed envelope fail before account lookup, rate reservation, or code consumption.
5. **Deploy the Worker.** Deploy `combinze-account-recovery-proxy` with the SQLite Durable Object migration and its secrets. Confirm the stable workers.dev URL is live, preview URLs remain disabled, and Cloudflare supplies the ingress visitor IP. Check that a denied IP request is rejected before a signed envelope or upstream call is created.
6. **Run hosted disposable-account acceptance tests.** Verify the actual Supabase Edge Runtime pathname, request body/Origin forwarding, enrollment bearer-token binding, one-time nonce consumption, one-time code enrollment/reset, rate limits, invalid-code non-disclosure, replay/concurrency, and post-reset refresh/access-token behavior. Record the results without recording secrets, passwords, session tokens, or recovery codes.
7. **Enable the frontend last.** Set `ACCOUNT_RECOVERY_PROXY_BASE_URL` to `https://combinze-account-recovery-proxy.reedyjhaddon.workers.dev` in `index.html`. Confirm the endpoint-selection tests pass and that the selector cannot fall back to direct Supabase URLs. Only then mark PR #143 ready, merge it, and verify the GitHub Pages deployment.
8. **Observe.** Monitor Worker and Edge Function error rates and test results. Do not log request bodies or credential material.

## Acceptance checks

- A disposable username/password account can enroll exactly eight codes only after a fresh current-password check.
- The eight codes display once; regeneration requires explicit confirmation and invalidates the old set.
- One valid code resets the disposable account; reusing it fails.
- Unknown usernames and invalid codes have indistinguishable public responses.
- Missing, forged, stale, wrong-path, modified-body, substituted-bearer, and replayed proxy envelopes are rejected.
- Simultaneous requests with the same nonce permit at most one nonce consumption.
- Requests from one source IP share a single rolling count across both Worker routes; the first 20 in an hour are allowed and the 21st is denied. Worker/DO errors fail closed.
- Enrollment requires a valid signed-in session and the current password. Google OAuth accounts are not offered this username/password recovery path.
- Requests from the exact site Origin succeed; unapproved origins, methods, content types, and oversized bodies are rejected.
- Direct Supabase calls that bypass the Worker fail proxy authentication.
- Password-update failure after code consumption is handled through the approved incident/support procedure; never report the reset as successful or restore a consumed code without the approved audited process.
- Refresh-token reuse and residual access-JWT behavior after password reset are documented from hosted tests; do not claim immediate global logout without evidence.

## Rollback

- **Before the frontend merge:** keep the frontend unchanged. Disable the Worker endpoint if needed. The deployed Edge Functions require valid HMAC envelopes and therefore remain fail-closed when the Worker is unavailable.
- **After the frontend merge:** revert the frontend release to the previous revision or disable the recovery UI, then disable the Worker endpoint. Do not set the proxy base URL back to an empty string to resume direct calls; the Edge Functions intentionally reject unsigned direct requests, and no older direct recovery handlers exist.
- Keep the additive migrations and recovery secrets in place during rollback unless a separate reviewed removal plan is approved. Do not delete nonce or recovery-code rows as a rollback shortcut.
- If a valid recovery code is consumed but the Auth password update fails, do not reactivate the code. Use only the separately approved and audited support procedure; if it has not been approved, escalate and do not promise recovery.

## Current state

This repository contains the draft implementation only. No production migrations, Edge Functions, Worker, secrets, or frontend cutover have been deployed by this work. The frontend selector now fails closed while the proxy URL is blank. The feature must remain in draft until hosted acceptance tests and the support-failure gate are complete.
