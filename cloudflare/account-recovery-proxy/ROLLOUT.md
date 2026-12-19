# Account-recovery proxy rollout and rollback

This is an operator runbook, not authorization to change production. The recovery proxy, migrations, Supabase function updates, and frontend cutover are separate operations. Do not start until the project owner and an authorized adult/operator approve the change window.

## Preconditions

- Confirm the intended Supabase project and Cloudflare account/zone.
- Take and verify the normal database backup/restore checkpoint.
- Confirm the account-recovery-code migration (`migrations/20261216213000_account_recovery_codes.sql`) is already applied, or apply it before enabling these functions.
- Generate a dedicated random HMAC secret with at least 32 random bytes. It must be separate from `RECOVERY_CODE_PEPPER`.
- Store the same HMAC secret in the Cloudflare Worker and Supabase Edge Function secrets. Never paste secret values into source control, this runbook, tickets, or CI output.
- Approve and test an audited support-recovery procedure for the failure case where a valid code is consumed but the Auth password update fails. The current app does not implement this procedure; keep live recovery disabled until an authorized operator has one.
- Configure the Worker with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `RECOVERY_PROXY_HMAC_SECRET`. Configure both Supabase Edge Functions with `RECOVERY_PROXY_HMAC_SECRET`; preserve their existing Supabase environment variables and recovery-code pepper.
- Confirm the dedicated hostname resolves through the intended Cloudflare zone. Keep both `workers_dev = false` and `preview_urls = false`; check the dashboard for Version URLs, Preview URLs, Deployment URLs, or any alternate host that could bypass the reviewed route. Cloudflare notes that disabling `workers.dev` does not, by itself, disable all URL types ([official routing guidance](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)). Attach only the reviewed custom route.
- Configure an edge-level rate limit before exposing the route. One per-source-IP counter must cover both recovery paths together, so requests are filtered before Worker signing and nonce insertion. Target 20 requests per hour to match the application-wide IP ceiling where the WAF plan supports a one-hour period. If not supported, use an equivalent upstream/edge control; do not expose an unthrottled public proxy. Start in Log mode to validate normal traffic, then enforce a suitable blocking/challenge action. Cloudflare rule availability and periods vary by plan (https://developers.cloudflare.com/waf/rate-limiting-rules/).

## Forward rollout

The order below avoids interrupting recovery while switching callers to the proxy. The brief compatibility phase before Edge Function enforcement is **not** the completed security posture and must not be left running unattended.

1. **Prepare Supabase first.** Apply `migrations/20261218120000_account_recovery_proxy_nonces.sql` to the intended project. Verify the service-role-only RPC permissions and replay behavior. Confirm the same dedicated HMAC secret is configured on both Edge Functions and the Worker. Do not proceed against an unverified project.
2. **Enable the edge rate limit, then deploy the Worker route.** Verify that both recovery paths share the same source-IP counter and that the rate-limit action occurs before the Worker executes. Add the reviewed custom route and configure its secrets. The Worker must be reachable through Cloudflare's edge so `CF-Connecting-IP` is platform-supplied. Keep `workers_dev = false` and `preview_urls = false`. Leave the frontend proxy base URL empty for this stage.
3. **Smoke-test the Worker against the current Edge Functions.** Use disposable test accounts. Verify the validated Origin, enrollment bearer token, exact JSON body, and upstream response are forwarded correctly, and redirects are not followed. Do not use a real user's recovery code.
4. **Cut the frontend over to the Worker.** Set `ACCOUNT_RECOVERY_PROXY_BASE_URL` in `index.html` to the dedicated HTTPS origin (no path, query, or fragment). Deploy the frontend and verify enrollment and reset through the Worker while the existing Edge Functions remain compatible.
5. **Immediately enable Edge Function enforcement.** Deploy `account-recovery-enroll`, `account-recovery-reset`, and the matching `supabase/config.toml` from the same reviewed revision. Confirm valid Worker-originated requests still work and calls that bypass the Worker are rejected. Do not pause the rollout before this step.
6. **Run the disposable-account acceptance checks below.** Verify valid enrollment and reset, one-time code consumption, invalid-code non-disclosure, stale/forged/mismatched/replayed proxy-envelope rejection, and concurrent nonce behavior.
7. **Observe and record.** Check Edge Function errors and proxy responses for unexpected 4xx/5xx changes without logging request bodies, passwords, recovery codes, session tokens, or secret values.

During steps 2–4, existing direct Edge Function recovery requests remain accepted for compatibility. The edge rate limit must already be active before step 2 exposes the Worker. That temporary window is a deliberate trade-off to avoid locking users out during cutover; schedule the steps as one coordinated change and do not leave the rollout paused before step 5.

## Acceptance checks

- A disposable username account can enroll exactly eight recovery codes after current-password verification.
- The user can reset that disposable account with one valid code through the proxy.
- The same code cannot reset the password a second time.
- Invalid usernames/codes do not disclose whether an account exists.
- Missing, forged, stale, path-mismatched, body-modified, bearer-token-substituted, and replayed proxy envelopes are rejected.
- Two concurrent requests carrying one nonce produce exactly one successful nonce consumption while running with the service-role permissions used by Edge Functions.
- Enrollment still requires a valid signed-in session and current password.
- Google-authenticated accounts are not offered username recovery codes.
- The site works from its exact allowed Origin, and an unapproved Origin is rejected.
- Direct calls that bypass the Worker fail proxy authentication after Edge Function enforcement is enabled.
- Password update failure after code consumption is treated as a recovery incident; do not tell the user the reset succeeded.

## Rollback

- **Before Edge Function enforcement:** revert the frontend proxy base URL to the empty string and redeploy the frontend. The current direct Supabase handler path remains available.
- **After Edge Function enforcement:** do not simply point the frontend back to direct Supabase URLs. First restore the previous Edge Function revisions/configuration that accepted direct recovery requests, verify them, and only then revert the frontend proxy base URL. Keep the Worker route available until both Edge Functions and frontend are confirmed back on the previous compatible path.
- Never delete nonce or recovery-code rows as a rollback shortcut. Keep the HMAC secret protected until rollback is complete; rotate it if compromise is suspected.
- If the password update fails after a recovery code is consumed, use an audited, separately authorized account-support procedure. The current application does not implement self-service reactivation of a consumed code.

## Current repository-only state

The Worker scaffold has no route configured, its `workers_dev` and `preview_urls` endpoints are explicitly disabled, the frontend proxy base URL is empty, and no production deployment, secret configuration, or migration application is performed by this repository change. The runbook does not assert that any live environment is ready.
