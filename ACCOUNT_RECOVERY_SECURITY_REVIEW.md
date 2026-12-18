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

### Proposed alternative: authenticated Cloudflare recovery proxy (not implemented)

A safer architecture is to make a dedicated Cloudflare Worker the only accepted caller of the two recovery handlers. This is a design proposal, not a deployed change, and it must be implemented and tested in a non-production environment before it can replace the current release gate.

1. The browser calls a dedicated recovery route on the Worker, not the Supabase Function URL. The Worker enforces the exact allowed origin, method, JSON content type, and a small request-body limit.
2. At the Worker ingress, obtain the visitor address from the request's Cloudflare-provided `CF-Connecting-IP` value. Do not accept an IP value supplied in the JSON body or a client-controlled alternate header. This is specifically the ordinary incoming Worker request path; do not derive trust from a Worker subrequest header.
3. Apply a dedicated Cloudflare Rate Limiting binding keyed by a normalized IP value (and route). This is a coarse edge abuse-control layer only: Cloudflare documents that Worker rate limits are approximate, location-local, and can temporarily exceed their configured threshold. Keep the existing database per-account rate limit as the authoritative strict control. Do not claim the Worker binding provides a global strict limit.
4. The Worker forwards the original request body and, for enrollment, the caller's bearer session token to the Supabase Function. It signs a canonical request envelope with a high-entropy server-only HMAC secret shared only by the Worker and the Edge Functions. The signed fields must bind the HTTP method, exact function path, timestamp, unique nonce, body digest, and normalized visitor-IP value. Never put this secret in browser code, a public variable, logs, or Git.
5. Each Edge Function verifies the HMAC with the Web Crypto API's signature-verification operation (not a hand-written string comparison), rejects stale timestamps, and atomically consumes the nonce through a service-role-only database RPC with a uniqueness constraint and short retention. Reject missing, invalid, expired, or reused signatures before rate-limit reservation, username lookup, code consumption, or other sensitive work. A timestamp alone is not replay protection.
6. Only after the proxy signature is verified may the Edge Function use the signed visitor-IP value for its HMAC rate-limit key. Ignore any unsigned client-supplied visitor-IP header. Keep enrollment's user JWT and fresh-password verification, reset's one-time-code validation, atomic code consumption, and database account limits unchanged.
7. The direct Supabase Function URL remains network-reachable, but direct requests without a valid proxy signature must fail closed. CORS and Origin checks remain defense-in-depth only; they are not the proxy authentication mechanism.

Required implementation and acceptance tests:
- Add the proxy Worker as source-controlled code and a separate non-production deployment configuration. Do not edit or redeploy the existing production AI router as a shortcut.
- Store a new random proxy HMAC secret in both non-production services through their secret-management interfaces; never reuse the recovery-code pepper for this purpose.
- Test normal proxied enrollment and reset with disposable accounts.
- Test direct calls to both Supabase URLs with missing, forged, stale, malformed, and replayed signatures; every case must fail before sensitive operations.
- Test tampered method, path, body, timestamp, nonce, and IP fields.
- Test concurrent replay of the same signed request; exactly one nonce consumption may succeed.
- Test Cloudflare per-IP rate limiting as a supplementary control and database per-account limits as the authoritative control.
- Test that a proxy outage fails closed and does not silently fall back to direct Supabase calls.
- Verify that logs never contain raw visitor IPs, bearer tokens, recovery codes, passwords, or signatures.

This architecture reduces dependence on an undocumented Supabase header behavior because the Edge Function trusts only a cryptographically authenticated request envelope. It still requires secure management of the shared secret, correct canonicalization, nonce storage, source-controlled Worker code, and hosted end-to-end verification. Do not mark the IP trust boundary closed until all of these checks pass.
