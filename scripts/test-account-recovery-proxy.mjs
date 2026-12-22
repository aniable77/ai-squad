import assert from "node:assert/strict";
import worker from "../cloudflare/account-recovery-proxy/src/index.ts";
import { verifyRecoveryProxySignature } from "../supabase/functions/_shared/recovery-proxy.ts";

const origin = "https://aniable77.github.io";
const secret = "test-only-secret-that-is-at-least-32-bytes-long";
const body = JSON.stringify({ username: "test_user", recovery_code: "a".repeat(32), new_password: "test-password" });
const originalFetch = globalThis.fetch;
let captured;
let simulateUpstreamFailure = false;
let allowAtEdge = true;
const limiterIds = [];
const limiterKeys = [];
globalThis.fetch = async (url, init) => {
  captured = { url, init };
  if (simulateUpstreamFailure) throw new Error("simulated upstream outage");
  return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
};

const env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  RECOVERY_PROXY_HMAC_SECRET: secret,
  RECOVERY_IP_LIMITER: {
    idFromName(name) { limiterIds.push(name); return name; },
    get() {
      return { async fetch(_url, init) {
        limiterKeys.push(new Headers(init?.headers).get("X-Recovery-IP-Hash"));
        return Response.json({ allowed: allowAtEdge }, { status: allowAtEdge ? 200 : 429 });
      }};
    },
  },
};
const makeRequest = (path = "/recovery/reset", headers = {}) => new Request("https://proxy.example" + path, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.8", ...headers },
  body,
});

try {
  const good = await worker.fetch(makeRequest("/recovery/reset", { apikey: "untrusted-client-key", "X-Forwarded-For": "198.51.100.77" }), env);
  assert.equal(good.status, 200, "valid request should be forwarded");
  assert.match(limiterIds[0], /^recovery-ip-shard-[0-9a-f]{2}$/, "each visitor must map to one of 256 fixed Durable Object shards");
  assert.match(limiterKeys[0], /^[0-9a-f]{64}$/, "the per-IP database key must be a 256-bit keyed digest");
  const limiterKeyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expectedLimiterDigest = new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    limiterKeyMaterial,
    new TextEncoder().encode("recovery-ip-rate-limit:203.0.113.8"),
  ));
  const expectedLimiterKey = [...expectedLimiterDigest].map(value => value.toString(16).padStart(2, "0")).join("");
  assert.equal(limiterKeys[0], expectedLimiterKey, "per-IP bucket keys must be domain-separated HMACs, not guessable plain IP hashes");
  assert.equal(limiterIds[0], "recovery-ip-shard-" + expectedLimiterKey.slice(0, 2), "the keyed digest prefix must deterministically select the shard");
  assert.equal(captured.url, "https://example.supabase.co/functions/v1/account-recovery-reset");
  assert.equal(captured.init.redirect, "manual", "proxy must not follow upstream redirects");
  assert.ok(captured.init.signal, "upstream fetch must have a bounded abort signal");
  const sent = captured.init.headers;
  assert.equal(sent.get("Origin"), origin, "validated site origin must be forwarded to Supabase");
  assert.equal(sent.get("apikey"), env.SUPABASE_ANON_KEY, "Worker must use its configured API key, never a client-supplied key");
  assert.equal(sent.has("Authorization"), false, "password reset must not forward or invent a bearer token");
  const timestamp = sent.get("X-Recovery-Proxy-Timestamp");
  const nonce = sent.get("X-Recovery-Proxy-Nonce");
  const ip = sent.get("X-Recovery-Proxy-IP");
  const signature = sent.get("X-Recovery-Proxy-Signature");
  assert.match(timestamp, /^\d{10}$/);
  assert.match(nonce, /^[0-9a-f]{48}$/);
  assert.equal(ip, "203.0.113.8");
  assert.match(signature, /^[0-9a-f]{64}$/);

  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
  const bodyHash = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  const authorization = sent.get("Authorization") || "";
  const authorizationDigest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(authorization)));
  const authorizationHash = [...authorizationDigest].map(x => x.toString(16).padStart(2, "0")).join("");
  const canonical = ["POST", "/account-recovery-reset", timestamp, nonce, bodyHash, authorizationHash, ip].join("\n");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(signature.match(/../g).map(x => parseInt(x, 16)));
  assert.equal(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(canonical)), true, "proxy HMAC must match the canonical envelope");

  const edgeRequest = new Request(captured.url, {
    method: captured.init.method,
    headers: captured.init.headers,
    body: captured.init.body,
  });
  const edgeVerified = await verifyRecoveryProxySignature(
    edgeRequest, body, "/account-recovery-reset", secret, Number(timestamp),
  );
  assert.deepEqual(edgeVerified, {
    ip,
    nonce,
    expiresAt: new Date((Number(timestamp) + 120) * 1000).toISOString(),
  }, "the Supabase verifier must accept the exact envelope produced by the Cloudflare Worker");

  const resetEnvelope = await verifyRecoveryProxySignature(
    new Request(captured.url, captured.init),
    body,
    "/account-recovery-reset",
    secret,
  );
  assert.equal(resetEnvelope?.ip, "203.0.113.8", "Supabase verifier must accept the exact Worker reset request");
  assert.equal(resetEnvelope?.nonce, nonce, "Supabase verifier must return the exact Worker nonce");

  captured = undefined;
  assert.equal((await worker.fetch(makeRequest("/recovery/enroll"), env)).status, 401, "enrollment must require a bearer session");
  assert.equal(captured, undefined, "unauthenticated enrollment must not reach Supabase");
  const enrolled = await worker.fetch(makeRequest("/recovery/enroll", { Authorization: "Bearer test-session-token" }), env);
  assert.equal(enrolled.status, 200, "authenticated enrollment should be forwarded");
  assert.equal(captured.url, "https://example.supabase.co/functions/v1/account-recovery-enroll");
  assert.equal(captured.init.headers.get("Authorization"), "Bearer test-session-token");
  assert.equal(limiterIds[1], limiterIds[0], "enroll and reset from the same IP must share one deterministic Durable Object shard");
  assert.equal(limiterKeys[1], limiterKeys[0], "enroll and reset from the same IP must share one IP bucket");
  assert.equal(captured.init.headers.get("Origin"), origin);
  assert.equal(captured.init.redirect, "manual");
  assert.ok(captured.init.signal);
  const enrollEnvelope = await verifyRecoveryProxySignature(
    new Request(captured.url, captured.init),
    body,
    "/account-recovery-enroll",
    secret,
  );
  assert.equal(enrollEnvelope?.ip, "203.0.113.8", "Supabase verifier must accept the exact Worker enrollment request");

  const secondVisitorIp = "198.51.100.44";
  const secondVisitor = await worker.fetch(
    makeRequest("/recovery/reset", { "CF-Connecting-IP": secondVisitorIp }),
    env,
  );
  assert.equal(secondVisitor.status, 200, "a second source IP should receive its own bucket");
  assert.notEqual(limiterKeys[2], limiterKeys[0], "different source IPs must get different keyed bucket digests");
  const secondVisitorDigest = new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    limiterKeyMaterial,
    new TextEncoder().encode("recovery-ip-rate-limit:" + secondVisitorIp),
  ));
  const secondVisitorKey = [...secondVisitorDigest].map(value => value.toString(16).padStart(2, "0")).join("");
  assert.equal(limiterKeys[2], secondVisitorKey, "the second source IP must be keyed independently");
  assert.equal(limiterIds[2], "recovery-ip-shard-" + secondVisitorKey.slice(0, 2), "the second source IP must route by its own keyed digest");
  allowAtEdge = false;
  captured = undefined;
  const deniedByLimiter = await worker.fetch(makeRequest("/recovery/reset"), env);
  assert.equal(deniedByLimiter.status, 429, "rate limiter denial must be returned to the browser");
  assert.equal(captured, undefined, "denied requests must not be forwarded to Supabase");
  allowAtEdge = true;

  const preflight = await worker.fetch(new Request("https://proxy.example/recovery/reset", { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Headers": "authorization,content-type" } }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Headers"), "authorization, content-type");
  const unknownPreflight = await worker.fetch(new Request("https://proxy.example/unknown", {
    method: "OPTIONS",
    headers: { Origin: origin },
  }), env);
  assert.equal(unknownPreflight.status, 404, "unknown routes must be rejected before preflight succeeds");
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { Origin: "" }), env)).status, 403);

  captured = undefined;
  assert.equal((await worker.fetch(makeRequest("/unknown"), env)).status, 404);
  assert.equal(captured, undefined, "unknown routes must never reach Supabase");
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { Origin: "https://evil.example" }), env)).status, 403);
  assert.equal((await worker.fetch(new Request("https://proxy.example/recovery/reset", { method: "GET", headers: { Origin: origin } }), env)).status, 405);
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { "Content-Type": "text/plain" }), env)).status, 415);
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { "CF-Connecting-IP": "", "X-Forwarded-For": "198.51.100.77" }), env)).status, 503);
  assert.equal((await worker.fetch(makeRequest(), { ...env, RECOVERY_PROXY_HMAC_SECRET: "short" })).status, 503);
  captured = undefined;
  assert.equal((await worker.fetch(makeRequest(), { ...env, SUPABASE_URL: "http://example.supabase.co" })).status, 503, "non-HTTPS upstream URLs must be rejected");
  assert.equal(captured, undefined, "invalid upstream URLs must never be contacted");
  assert.equal((await worker.fetch(makeRequest(), { ...env, SUPABASE_URL: "https://example.supabase.co/functions/v1" })).status, 503, "upstream URLs with a path must be rejected");
  assert.equal(captured, undefined, "path-bearing upstream URLs must never be contacted");

  for (const unsafeUrl of [
    "not-a-url",
    "https://user:pass@example.supabase.co",
    "https://example.supabase.co?apikey=unexpected",
    "https://example.supabase.co#unexpected",
  ]) {
    captured = undefined;
    assert.equal(
      (await worker.fetch(makeRequest(), { ...env, SUPABASE_URL: unsafeUrl })).status,
      503,
      "malformed, credential-bearing, query-bearing, and fragment-bearing upstream URLs must be rejected",
    );
    assert.equal(captured, undefined, "unsafe upstream URLs must never be contacted");
  }

  const huge = new Request("https://proxy.example/recovery/reset", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.8" },
    body: "x".repeat(4097),
  });
  assert.equal((await worker.fetch(huge, env)).status, 413, "oversized streamed bodies must be rejected");
  simulateUpstreamFailure = true;
  assert.equal((await worker.fetch(makeRequest(), env)).status, 503, "upstream failures must become a controlled unavailable response");
  simulateUpstreamFailure = false;

  console.log("Account recovery proxy tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
