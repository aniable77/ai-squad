# Account recovery — security review

Status: source-level review only. No migration or function is deployed. This document is not a substitute for runtime security testing.

## Findings

### Release gate: verify the managed Supabase client-IP trust boundary

Both Edge Functions read `cf-connecting-ip` to form the per-IP HMAC rate-limit key. Cloudflare documents that, for ordinary incoming requests (not Worker subrequests), this header reflects the visitor IP and is overwritten by Cloudflare. Cloudflare also explicitly warns that visitor-IP headers are not authentication credentials: they are safe for rate limiting only when the Cloudflare-to-origin path is trusted and direct-origin bypass is prevented.

This Combinze project invokes the Supabase-hosted Function URL directly from the browser. The expected architecture is that the managed Supabase hostname passes through Supabase's own edge gateway, which supplies the Cloudflare header. However, the project source and current account metadata do not independently prove the managed gateway's exact header sanitization and origin path. Do not label this a confirmed exploitable bypass, but do not mark it verified solely from the header name either.

Before release, verify the managed Supabase endpoint's behavior with a disposable staging project:
- Send a normal request and record only whether the function receives a valid client-IP value (never log the raw IP).
- Send a request containing a forged `CF-Connecting-IP` header and confirm the function receives the actual client address rather than the forged value.
- Confirm the function endpoint cannot be reached through an alternate direct-origin path that bypasses the managed gateway.
- Confirm the same behavior after any custom-domain, proxy, or Worker routing change.

If the trust boundary cannot be demonstrated, remove reliance on this IP value and place the recovery endpoint behind an authenticated proxy or another verified abuse-control mechanism. CORS and exact-Origin checks are browser protections, not caller authentication.

### Known fail-closed recovery-code behavior

The reset function atomically consumes a code before calling the Auth Admin password-update API. If that API fails, the code remains consumed and the user must use a support-assisted recovery/re-enrollment path. This avoids allowing concurrent reuse, but can strand a legitimate user if the downstream update fails. Test this failure path and establish support handling before release.

### Other source-level checks

- Reset lookup uses a synthetic alias derived from normalized username; account existence and invalid-code cases return the same generic success body.
- Code consumption is an atomic conditional update (`consumed_at IS NULL`).
- Recovery hashes use a server-only pepper; raw codes are returned once and not stored in browser storage.
- SQL tables have RLS enabled and client-role privileges revoked; privileged functions are restricted to service_role.
- Enrollment verifies the caller bearer token and current password; reset intentionally has no caller JWT and relies on one-time code validation plus rate limiting.
- Exact-origin checks are useful browser protections, not a replacement for authentication or abuse controls.

## Release gate

Keep this PR in draft until the managed IP-header trust boundary is verified, disposable-account acceptance tests pass, Auth session behavior is verified, and the password-update failure path has a documented support procedure.
