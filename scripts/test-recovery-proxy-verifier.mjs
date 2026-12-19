import assert from "node:assert/strict";
import { verifyRecoveryProxySignature } from "../supabase/functions/_shared/recovery-proxy.ts";

const secret = "test-only-proxy-secret-with-at-least-32-bytes";
const pathName = "/account-recovery-reset";
const body = JSON.stringify({ username: "sample_user", recovery_code: "a".repeat(32), new_password: "new-test-password" });
const now = 1_800_000_000;
const nonce = "b".repeat(48);
const ip = "203.0.113.42";

async function signedRequest({ route = pathName, method = "POST", raw = body, timestamp = String(now), nonceValue = nonce, ipValue = ip, authorization = "" } = {}) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)));
  const bodyHash = [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
  const canonicalPath = route.startsWith("/functions/v1/") ? route.slice("/functions/v1".length) : route;
  const authorizationDigest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(authorization)));
  const authorizationHash = [...authorizationDigest].map(x => x.toString(16).padStart(2, "0")).join("");
  const canonical = ["POST", canonicalPath, timestamp, nonceValue, bodyHash, authorizationHash, ipValue].join("\n");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical)))].map(x => x.toString(16).padStart(2, "0")).join("");
  return new Request("https://project.supabase.co" + route, {
    method,
    headers: {
      "X-Recovery-Proxy-Timestamp": timestamp,
      "X-Recovery-Proxy-Nonce": nonceValue,
      "X-Recovery-Proxy-IP": ipValue,
      "X-Recovery-Proxy-Signature": signature,
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: method === "GET" ? undefined : raw,
  });
}

const valid = await signedRequest();
const accepted = await verifyRecoveryProxySignature(valid, body, pathName, secret, now);
assert.deepEqual(accepted, { ip, nonce, expiresAt: new Date((now + 120) * 1000).toISOString() });

const functionRelativeRequest = new Request("http://edge-runtime.local" + pathName.replace("/functions/v1", ""), {
  method: "POST",
  headers: Object.fromEntries(valid.headers),
  body,
});
assert.deepEqual(
  await verifyRecoveryProxySignature(functionRelativeRequest, body, pathName.replace("/functions/v1", ""), secret, now),
  accepted,
  "the verifier must accept the function-relative pathname used inside Supabase Edge Runtime",
);

const publicGatewayPath = await signedRequest({ route: "/functions/v1/account-recovery-reset" });
assert.deepEqual(
  await verifyRecoveryProxySignature(publicGatewayPath, body, pathName, secret, now),
  { ip, nonce, expiresAt: new Date((now + 120) * 1000).toISOString() },
  "public gateway prefix must normalize to the function-relative path",
);

const enrollPath = "/account-recovery-enroll";
const enrollRequest = await signedRequest({ route: "/functions/v1/account-recovery-enroll" });
assert.deepEqual(
  await verifyRecoveryProxySignature(enrollRequest, body, enrollPath, secret, now),
  { ip, nonce, expiresAt: new Date((now + 120) * 1000).toISOString() },
  "enrollment route signature must verify independently",
);

assert.equal(await verifyRecoveryProxySignature(await signedRequest(), body + " ", pathName, secret, now), null, "body tampering rejected");
assert.equal(await verifyRecoveryProxySignature(await signedRequest({ timestamp: String(now - 61) }), body, pathName, secret, now), null, "stale signature rejected");
assert.equal(await verifyRecoveryProxySignature(await signedRequest({ timestamp: String(now + 61) }), body, pathName, secret, now), null, "future timestamp rejected");

const sessionSigned = await signedRequest({ authorization: "Bearer original-session-token" });
const sessionTampered = new Request(sessionSigned.url, {
  method: "POST",
  headers: { ...Object.fromEntries(sessionSigned.headers), Authorization: "Bearer substituted-session-token" },
  body,
});
assert.equal(
  await verifyRecoveryProxySignature(sessionTampered, body, pathName, secret, now),
  null,
  "substituting an enrollment bearer token after signing must be rejected",
);

function withHeader(name, value) {
  const headers = new Headers(valid.headers);
  if (value === null) headers.delete(name);
  else headers.set(name, value);
  return new Request(valid.url, { method: "POST", headers, body });
}
assert.equal(
  await verifyRecoveryProxySignature(withHeader("X-Recovery-Proxy-IP", "203.0.113.43"), body, pathName, secret, now),
  null,
  "changing the signed IP header rejected",
);
assert.equal(
  await verifyRecoveryProxySignature(withHeader("X-Recovery-Proxy-Nonce", "c".repeat(48)), body, pathName, secret, now),
  null,
  "changing the signed nonce header rejected",
);
assert.equal(
  await verifyRecoveryProxySignature(withHeader("X-Recovery-Proxy-Timestamp", String(now + 1)), body, pathName, secret, now),
  null,
  "changing a still-fresh timestamp without resigning rejected",
);
assert.equal(
  await verifyRecoveryProxySignature(withHeader("X-Recovery-Proxy-Signature", null), body, pathName, secret, now),
  null,
  "missing signature header rejected",
);
assert.equal(
  await verifyRecoveryProxySignature(withHeader("X-Recovery-Proxy-Signature", "abc"), body, pathName, secret, now),
  null,
  "malformed signature length rejected",
);
assert.equal(await verifyRecoveryProxySignature(await signedRequest({ route: "/functions/v1/account-recovery-enroll" }), body, pathName, secret, now), null, "wrong path rejected");
assert.equal(await verifyRecoveryProxySignature(await signedRequest({ method: "GET" }), body, pathName, secret, now), null, "wrong method rejected");
assert.equal(await verifyRecoveryProxySignature(await signedRequest({ ipValue: "203.0.113.42, 10.0.0.1" }), body, pathName, secret, now), null, "ambiguous IP rejected");
assert.equal(await verifyRecoveryProxySignature(valid, body, pathName, "short", now), null, "short secret rejected");

const forged = new Request(valid.url, { method: "POST", headers: { ...Object.fromEntries(valid.headers), "X-Recovery-Proxy-Signature": "0".repeat(64) }, body });
assert.equal(await verifyRecoveryProxySignature(forged, body, pathName, secret, now), null, "forged signature rejected");
console.log("Supabase recovery proxy verifier tests passed.");
