# Account recovery — security review

Status: source-level review only. No migration or function is deployed. This document is not a substitute for runtime security testing.

## Findings

### Release gate: verify the managed Supabase client-IP trust boundary

Both Edge Functions read `cf-connecting-ip` to form the per-IP HMAC rate-limit key. Cloudflare documents that, for ordinary incoming requests (not Worker subrequests), this header reflects the visitor IP and is overwritten by Cloudflare. Cloudflare also explicitly warns that visitor-IP headers are not authentication credentials: they are safe for rate limiting only when the Cloudflare-to-origin path is trusted and direct-origin bypass is prevented.

This Combinze project invokes the Supabase-hosted Function URL directly from the browser. The expected architecture is that the managed Supabase hostname passes through Supabase's own edge gateway, which supplies the Cloudflare header. However, the project source and current account metadata do not independently prove the managed gateway's exact header sanitization and origin path. Do not label this a confirmed exploitable bypass, but do not mark it verified solely from the header name either.

The current Supabase Edge Functions documentation describes requests passing through an edge gateway for routing, authentication, and traffic rules, but that description does not itself document whether a caller-supplied `cf-connecting-ip` value is overwritten before this function handler receives it. Cloudflare's current header guidance says visitor-IP headers are not credentials and must only be used for IP-based controls after the Cloudflare-to-origin connection is authenticated; merely observing a Cloudflare source address is not sufficient proof that traffic passed through the intended zone. Therefore, neither platform's general architecture description closes this project-specific trust question. See [Supabase Edge Functions](https://supabase.com/docs/guides/functions) and [Cloudflare HTTP headers — Trust visitor IP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/).

Before release, verify the managed Supabase endpoint's behavior with a disposable staging project:
- Send a normal request and record only whether the function receives a valid client-IP value (never log the raw IP).
- Send a request containing a forged `CF-Connecting-IP` header and confirm the function receives the actual client address rather than the forged value.
- Confirm the function endpoint cannot be reached through an alternate direct-origin path that bypasses the managed gateway.
- Confirm the same behavior after any custom-domain, proxy, or Worker routing change.

If the trust boundary cannot be demonstrated, remove reliance on this IP value and place the recovery endpoint behind an authenticated proxy or another verified abuse-control mechanism. CORS and exact-Origin checks are browser protections, not caller authentication.

### Known fail-closed recovery-code behavior

The reset function atomically consumes a code before calling the Auth Admin password-update API. If that API fails, the code remains consumed and the user may be unable to complete recovery without a separately established support-assisted re-enrollment process; no such process is currently implemented or verified. This avoids allowing concurrent reuse, but can strand a legitimate user if the downstream update fails. Test this failure path and establish support handling before release.

### Session behavior after a recovery password change

Supabase's session documentation says password changes are a session-termination event, and its sign-out documentation distinguishes refresh-token revocation from access-token expiry: revoked refresh tokens cannot mint new sessions, but already-issued access-token JWTs remain valid until their `exp` time. The current recovery handler calls `auth.admin.updateUserById(..., { password })` but does not explicitly invoke a session-revocation operation. Public documentation alone does not establish the exact behavior of this particular Admin API call in the deployed project.

Before release, use disposable accounts with at least two active sessions to verify which refresh tokens remain usable after recovery and whether previously issued access JWTs continue to authorize requests until expiry. If the product requires immediate protection for sensitive actions, consider checking each JWT's `session_id` against `auth.sessions` on those actions; test the performance and coverage of that check. Do not claim immediate global logout unless runtime tests prove it. See [Supabase user sessions](https://supabase.com/docs/guides/auth/sessions) and [Supabase sign-out behavior](https://supabase.com/docs/guides/auth/signout).

### Operational gap: failed password update after code consumption

The reset handler deliberately consumes a matching recovery code before requesting the Auth password update. If the Auth API rejects or fails that update, the handler returns HTTP 503 and the code remains consumed. This prevents replay, but the repository does not currently implement a support-assisted recovery workflow.

Before release, the product owner must define and test a support procedure that:
- verifies account ownership using an established, independent identity-verification process (not merely the username, a failed recovery code, or an email address supplied in the request);
- limits re-enrollment authority to specifically authorized operators;
- records an auditable case and operator action without recording passwords or raw recovery codes;
- issues a fresh enrollment only after the independent verification is complete; and
- never reactivates the consumed code, weakens rate limits, or creates a universal recovery bypass.

Until that procedure exists and has been tested, the user-facing failure message must not imply that support can already complete recovery. Treat this as a release blocker, not as a completed fallback.

### Other source-level checks

- Reset lookup uses a synthetic alias derived from normalized username; account existence and invalid-code cases return the same generic success body.
- Code consumption is an atomic conditional update (`consumed_at IS NULL`).
- Recovery hashes use a server-only pepper; raw codes are returned once and not stored in browser storage.
- SQL tables have RLS enabled and client-role privileges revoked; privileged functions are restricted to service_role.
- Enrollment verifies the caller bearer token and current password; reset intentionally has no caller JWT and relies on one-time code validation plus rate limiting.
- Exact-origin checks are useful browser protections, not a replacement for authentication or abuse controls.

## Release gate

Keep this PR in draft until the managed IP-header trust boundary is verified, disposable-account acceptance tests pass, Auth session behavior is verified, and the password-update failure path has a documented and tested support procedure. The current CI suite passing does not satisfy these runtime gates.
