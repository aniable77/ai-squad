# Account-recovery proxy rollout and rollback

This is an operator runbook, not authorization to change production. The recovery proxy, migrations, Supabase function updates, and frontend cutover are separate operations. Do not start until the project owner and an authorized adult/operator approve the change window.

## Preconditions

- Confirm the intended Supabase project and Cloudflare account/zone.
- Take and verify the normal database backup/restore checkpoint.
- Confirm the existing account-recovery-code migration is already applied, or plan to apply it before enabling these functions.
- Generate a dedicated random HMAC secret with at least 32 random bytes. It must be separate from `RECOVERY_CODE_PEPPER`.
- Store the same HMAC secret in the Cloudflare Worker and Supabase Edge Function secrets. Never paste secret values into source control, this runbook, tickets, or CI output.
- Configure the Worker with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `RECOVERY_PROXY_HMAC_SECRET`. Configure both Supabase Edge Functions with `RECOVERY_PROXY_HMAC_SECRET`; preserve their existing Supabase environment variables and recovery-code pepper.
- Confirm the dedicated hostname resolves through the intended Cloudflare zone and is not exposed through a workers.dev URL. Keep `workers_dev = false`; attach only the reviewed custom route.

## Forward rollout

The order below keeps the frontend pointed at a working recovery path when signature enforcement is switched on.

1. **Deploy the proxy route first.** Configure its secrets and reviewed custom route. The Worker must be reachable through Cloudflare's edge so its `CF-Connecting-IP` value is platform-supplied. Keep the frontend proxy base URL empty for this stage.
2. **Smoke-test the proxy against the current Edge Functions.** Use a disposable test account and verify the Worker forwards the validated Origin, bearer token for enrollment, JSON bytes, and upstream response. Confirm it does not follow upstream redirects. Do not use a real user's recovery code.
3. **Cut the frontend over to the Worker.** Set `ACCOUNT_RECOVERY_PROXY_BASE_URL` in `index.html` to the dedicated HTTPS origin (no path, query, or fragment). Deploy the frontend and verify enrollment and reset still work through the Worker while the existing Edge Functions are in place.
4. **Apply the nonce migration.** Apply `migrations/20261218120000_account_recovery_proxy_nonces.sql` to the intended Supabase project. Confirm the service-role-only RPC permissions and replay behavior. Do not proceed on a different or unverified project.
5. **Enable Edge Function enforcement.** With the shared secret already configured and nonce migration applied, deploy `account-recovery-enroll` and `account-recovery-reset` from the same revision. Both must use the shared verifier. Immediately run the disposable-account acceptance checks below.
6. **Verify direct-call rejection.** Confirm that calls which bypass the Worker fail proxy authentication, including a reset request without a signed proxy envelope. Confirm valid Worker-originated requests work, and a previously accepted nonce cannot be used again.
7. **Observe and record.** Check Edge Function errors and proxy responses for unexpected 4xx/5xx changes without logging request bodies, passwords, recovery codes, session tokens, or secret values.

## Acceptance checks

- A disposable username account can enroll exactly eight recovery codes after current-password verification.
- The user can reset that disposable account with one valid code through the proxy.
- The same code cannot reset the password a second time.
- Invalid usernames/codes do not disclose whether an account exists.
- Missing, forged, stale, path-mismatched, body-modified, and replayed proxy envelopes are rejected.
- Two concurrent requests carrying one nonce produce exactly one successful nonce consumption.
- Enrollment still requires a valid signed-in session and current password.
- Google-authenticated accounts are not offered username recovery codes.
- The site works from its exact allowed Origin, and an unapproved Origin is rejected.
- Password update failure after code consumption is treated as a recovery incident; do not tell the user the reset succeeded.

## Rollback

- **Before Edge Function enforcement:** revert the frontend proxy base URL to the empty string and redeploy the frontend. The direct Supabase endpoints remain the current handler path.
- **After Edge Function enforcement:** do not simply point the frontend back to direct Supabase URLs. First restore the previous Edge Function revisions/configuration that accepted the direct recovery requests, verify them, and only then revert the frontend proxy base URL. Keep the Worker route available until both Edge Functions and frontend are confirmed back on the previous compatible path.
- Never delete nonce or recovery-code rows as a rollback shortcut. Keep the HMAC secret protected until rollback is complete; rotate it if compromise is suspected.
- If the password update fails after a recovery code is consumed, use an audited, separately authorized account-support procedure. The current application does not implement self-service reactivation of a consumed code.

## Current repository-only state

The Worker scaffold has no route configured, its workers.dev endpoint is disabled, the frontend proxy base URL is empty, and no production deployment, secret configuration, or migration application is performed by this repository change. The runbook does not assert that any live environment is ready.
