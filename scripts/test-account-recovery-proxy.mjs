import assert from "node:assert/strict";
import worker from "../cloudflare/account-recovery-proxy/src/index.ts";

const origin = "https://aniable77.github.io";
const secret = "test-only-secret-that-is-at-least-32-bytes-long";
const body = JSON.stringify({ username: "test_user", recovery_code: "a".repeat(32), new_password: "test-password" });
const originalFetch = globalThis.fetch;
let captured;
globalThis.fetch = async (url, init) => {
  captured = { url, init };
  return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
};

const env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  RECOVERY_PROXY_HMAC_SECRET: secret,
};
const makeRequest = (path = "/recovery/reset", headers = {}) => new Request("https://proxy.example" + path, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.8", ...headers },
  body,
});

try {
  const good = await worker.fetch(makeRequest(), env);
  assert.equal(good.status, 200, "valid request should be forwarded");
  assert.equal(captured.url, "https://example.supabase.co/functions/v1/account-recovery-reset");
  const sent = captured.init.headers;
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
  const canonical = ["POST", "/functions/v1/account-recovery-reset", timestamp, nonce, bodyHash, ip].join("\n");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(signature.match(/../g).map(x => parseInt(x, 16)));
  assert.equal(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(canonical)), true, "proxy HMAC must match the canonical envelope");

  captured = undefined;
  assert.equal((await worker.fetch(makeRequest("/unknown"), env)).status, 404);
  assert.equal(captured, undefined, "unknown routes must never reach Supabase");
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { Origin: "https://evil.example" }), env)).status, 403);
  assert.equal((await worker.fetch(new Request("https://proxy.example/recovery/reset", { method: "GET", headers: { Origin: origin } }), env)).status, 405);
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { "Content-Type": "text/plain" }), env)).status, 415);
  assert.equal((await worker.fetch(makeRequest("/recovery/reset", { "CF-Connecting-IP": "" }), env)).status, 503);
  assert.equal((await worker.fetch(makeRequest(), { ...env, RECOVERY_PROXY_HMAC_SECRET: "short" })).status, 503);

  const huge = new Request("https://proxy.example/recovery/reset", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.8" },
    body: "x".repeat(4097),
  });
  assert.equal((await worker.fetch(huge, env)).status, 413, "oversized streamed bodies must be rejected");
  console.log("Account recovery proxy tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
