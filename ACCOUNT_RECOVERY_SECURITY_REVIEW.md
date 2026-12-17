# Account recovery — security review

Status: source-level review only. No migration or function is deployed. This document is not a substitute for runtime security testing.

## Findings

### Release blocker: verify the source of the client-IP header

Both Edge Functions currently read `cf-connecting-ip` to form the per-IP HMAC rate-limit key. That header is trustworthy only when the request is guaranteed to pass through Cloudflare and the edge overwrites/controls the header. The Supabase Edge Function URL is independently reachable, and browser CORS plus an exact `Origin` check do not authenticate non-browser callers. A direct caller may be able to supply a forged `cf-connecting-ip` value and evade the per-IP bucket.

The per-account hourly cap (five attempts per account) still applies independently, and recovery codes have 128 bits of random entropy. However, do not count the IP bucket as a reliable abuse control until the deployment path is verified.

Before release, choose and test one of these approaches:
- Route reset traffic through a controlled Cloudflare Worker that overwrites a dedicated client-IP header, require a server-only shared authentication secret between Worker and Supabase Function, and prevent direct untrusted invocation from bypassing that gate; or
- Use a platform-provided client address value whose provenance is documented and verified for Supabase-hosted Edge Functions.

Do not trust a caller-supplied forwarding header merely because it has a familiar name. Add tests that attempt direct invocation with forged IP headers.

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

Keep this PR in draft until the IP-header trust boundary is resolved, disposable-account acceptance tests pass, Auth session behavior is verified, and the password-update failure path has a documented support procedure.
