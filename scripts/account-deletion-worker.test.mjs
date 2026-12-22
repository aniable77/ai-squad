import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createHash } from "node:crypto";

const workerSource = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const workerModuleUrl = "data:text/javascript;base64," + Buffer.from(workerSource).toString("base64");
const { default: app } = await import(workerModuleUrl);

const ORIGIN = "https://aniable77.github.io";
const USER_ID = "verified-user-123";
const USER_KEY = createHash("sha256").update("combinze-account-deletion:" + USER_ID).digest("hex");
const SERVICE_KEY = "test-service-role-secret-never-return-this";
const TEST_SUPABASE_URL = "https://xijmhboevhtjqlirdsoc.supabase.co";
const TEST_PUBLISHABLE_KEY = "test-publishable-key";
const now = () => Math.floor(Date.now() / 1000);
const SESSION_ID = "f6fd7d8c-62b2-4e8f-9a24-4d43a2c6fb88";
function token(authTime = now()) {
  const payload = Buffer.from(JSON.stringify({
    sub: USER_ID, session_id: SESSION_ID, auth_time: authTime,
    amr: [{ method: "password", timestamp: authTime }]
  })).toString("base64url");
  return "header." + payload + ".signature";
}
function tokenWithoutAuthTime(authTime = now(), method = "password") {
  const payload = Buffer.from(JSON.stringify({
    sub: USER_ID, session_id: SESSION_ID, iat: now(),
    amr: [{ method, timestamp: authTime }]
  })).toString("base64url");
  return "header." + payload + ".signature";
}
function harness(options = {}) {
  const calls = [];
  const batchStatements = [];
  let batchCalls = 0;
  let operation = options.existingOperation
    ? { userKey: USER_KEY, operationId: "existing-operation", status: options.existingOperationStatus || "auth_delete_pending" }
    : null;
  const setOperationStatus = (sql, values) => {
    const match = /SET status='([^']+)'/.exec(sql);
    if (!match || !operation || operation.userKey !== values[1] || operation.operationId !== values[2]) return 0;
    const allowed = sql.includes("status='started'") ? operation.status === "started"
      : sql.includes("status='auth_delete_pending'") ? operation.status === "auth_delete_pending"
      : sql.includes("status IN ('started','auth_delete_pending')") ? ["started", "auth_delete_pending"].includes(operation.status)
      : false;
    if (!allowed) return 0;
    operation.status = match[1];
    return 1;
  };
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            sql, values,
            async first() {
              if (options.operationTableMissing) throw new Error("no such table: account_deletion_operations");
              if (sql.startsWith("SELECT operation_id FROM account_deletion_operations")) {
                return operation && operation.userKey === values[0] ? { operation_id: operation.operationId } : null;
              }
              if (!sql.startsWith("INSERT INTO account_deletion_operations")) throw new Error("Unexpected D1 first(): " + sql);
              if (operation) return null;
              operation = { userKey: values[0], operationId: values[1], status: "started" };
              return { operation_id: values[1] };
            },
            async run() {
              if (sql.startsWith("DELETE FROM account_deletion_operations")) {
                if (options.lockReleaseFailure) throw new Error("simulated operation lock release failure");
                const owned = operation && operation.userKey === values[0] && operation.operationId === values[1] && operation.status === "started";
                if (owned && !options.lockReleaseChangesZero) operation = null;
                return { success: true, meta: { changes: owned && !options.lockReleaseChangesZero ? 1 : 0 } };
              }
              if (sql.startsWith("UPDATE account_deletion_operations SET status='complete'") && options.operationCompleteFailure) {
                throw new Error("simulated operation completion write failure");
              }
              if (sql.startsWith("UPDATE account_deletion_operations SET status=")) {
                const changes = setOperationStatus(sql, values);
                return { success: true, meta: { changes } };
              }
              return { success: true, meta: { changes: 1 } };
            }
          };
        }
      };
    },
    async batch(statements) {
      batchCalls++;
      batchStatements.push(...statements);
      if (options.d1FailureAfterCommit) {
        const transition = statements[2];
        const changes = transition ? setOperationStatus(transition.sql, transition.values) : 0;
        if (changes !== 1) throw new Error("simulated D1 commit acknowledgement loss before state transition");
        throw new Error("simulated lost D1 batch response after commit");
      }
      if (options.d1Failure) throw new Error("simulated D1 failure");
      if (options.d1FailureResult) return statements.map(() => ({ success: false, meta: { changes: 0 } }));
      const transition = statements[2];
      const changes = transition ? setOperationStatus(transition.sql, transition.values) : 0;
      return [
        { success: true, meta: { changes: 1 } },
        { success: true, meta: { changes: 1 } },
        { success: true, meta: { changes }, results: changes ? [{ operation_id: transition.values[2] }] : [] }
      ];
    }
  };
  const env = {
    USAGE_DB: options.noUsageDb ? undefined : db,
    SUPABASE_URL: options.noSupabaseUrl ? undefined : (options.supabaseUrl || TEST_SUPABASE_URL),
    SUPABASE_PUBLISHABLE_KEY: options.noPublishableKey ? undefined : TEST_PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: options.noServiceKey ? undefined : SERVICE_KEY,
    CHAT_LIMITER: options.noChatLimiter ? undefined : { async limit(args) { calls.push({ type: "limit", args }); if (options.limiterFailure) throw new Error("simulated rate-limit outage"); return { success: options.rateLimited !== true }; } }
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const method = init.method || "GET";
    calls.push({ type: "fetch", url: url.toString(), method, headers: init.headers || {} });
    if (url.pathname === "/auth/v1/user") {
      if (options.invalidSession) return new Response("{}", { status: 401 });
      const authorization = new Headers(init.headers || {}).get("Authorization") || "";
      const encodedClaims = (authorization.startsWith("Bearer ") ? authorization.slice(7) : "").split(".")[1] || "";
      let claims = {};
      try { claims = JSON.parse(Buffer.from(encodedClaims, "base64url").toString("utf8")); } catch {}
      const lastSignInAt = options.lastSignInAt ?? new Date((claims.auth_time ?? now()) * 1000).toISOString();
      return new Response(JSON.stringify({ id: USER_ID, last_sign_in_at: lastSignInAt }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/rest/v1/admin_members") {
      if (options.adminLookupFailure) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify(options.admin ? [{ user_id: USER_ID }] : []), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/auth/v1/admin/users/" + USER_ID && method === "DELETE") {
      if (options.authNetworkFailure) throw new Error("simulated Auth network timeout");
      if (options.authDeleteFailure) return new Response("no", { status: 503 });
      if (options.authDeleteStatus) return new Response("unexpected status", { status: options.authDeleteStatus });
      if (options.authAlreadyDeleted) return new Response("not found", { status: 404 });
      return new Response(null, { status: 200 });
    }
    throw new Error("Unexpected upstream request: " + method + " " + url.pathname);
  };
  async function run({ origin = ORIGIN, authToken = token(), confirmation = "DELETE MY ACCOUNT", bodyText, headers = {} } = {}) {
    const body = bodyText ?? JSON.stringify({ confirmation });
    const request = new Request("https://combinze-agent-router.reedyjhaddon.workers.dev/account/delete", {
      method: "POST",
      headers: {
        ...(origin === null ? {} : { Origin: origin }),
        Authorization: authToken ? "Bearer " + authToken : "",
        "Content-Type": "application/json",
        ...headers
      },
      body
    });
    const response = await app.fetch(request, env);
    const payload = await response.json();
    return { response, payload };
  }
  return {
    calls, batchStatements, get batchCalls() { return batchCalls; }, get operation() { return operation && { ...operation }; }, env, run,
    restore() { globalThis.fetch = originalFetch; }
  };
}

test("requires the exact Combinze origin before contacting Supabase or D1", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ origin: "https://attacker.example" });
    assert.equal(response.status, 403);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
  } finally { h.restore(); }
});

test("rejects a missing browser origin", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ origin: null });
    assert.equal(response.status, 403);
    assert.equal(h.batchCalls, 0);
  } finally { h.restore(); }
});

test("requires a verified bearer session", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ authToken: "" });
    assert.equal(response.status, 401);
    assert.equal(h.batchCalls, 0);
  } finally { h.restore(); }
});

test("requires a fresh authentication event", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ authToken: token(now() - 301) });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("uses session-scoped AMR timestamp when Supabase JWT omits auth_time", async () => {
  const h = harness({ lastSignInAt: new Date((now() - 3600) * 1000).toISOString() });
  try {
    const { response, payload } = await h.run({ authToken: tokenWithoutAuthTime() });
    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.deleted, true);
    assert.equal(h.batchCalls, 1);
    assert.equal(h.calls.filter(c => c.method === "DELETE" && c.url?.includes("/auth/v1/admin/users/")).length, 1);
  } finally { h.restore(); }
});

test("rejects a stale session AMR even when another sign-in made last_sign_in_at recent", async () => {
  const h = harness({ lastSignInAt: new Date(now() * 1000).toISOString() });
  try {
    const { response } = await h.run({ authToken: tokenWithoutAuthTime(now() - 301) });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("does not treat token_refresh or a recent JWT iat as fresh authentication", async () => {
  const h = harness({ lastSignInAt: new Date(now() * 1000).toISOString() });
  try {
    const { response } = await h.run({ authToken: tokenWithoutAuthTime(now(), "token_refresh") });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("requires the verified user's matching session_id claim", async () => {
  const payload = Buffer.from(JSON.stringify({
    sub: USER_ID, session_id: "", iat: now(), amr: [{ method: "password", timestamp: now() }]
  })).toString("base64url");
  const h = harness();
  try {
    const { response } = await h.run({ authToken: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
  } finally { h.restore(); }
});

test("rejects a session token whose sub differs from the Supabase-verified user", async () => {
  const payload = Buffer.from(JSON.stringify({
    sub: "different-user-id", session_id: SESSION_ID, iat: now(),
    amr: [{ method: "password", timestamp: now() }]
  })).toString("base64url");
  const h = harness();
  try {
    const { response } = await h.run({ authToken: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("fails closed when the D1 cleanup binding is missing", async () => {
  const h = harness({ noUsageDb: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
  } finally { h.restore(); }
});

test("fails closed when the production Supabase URL or publishable key is missing", async () => {
  for (const options of [{ noSupabaseUrl: true }, { noPublishableKey: true }]) {
    const h = harness(options);
    try {
      const { response } = await h.run();
      assert.equal(response.status, 503);
      assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
      assert.equal(h.batchCalls, 0);
    } finally { h.restore(); }
  }
});

test("rejects a non-production Supabase project before any Auth or D1 request", async () => {
  const h = harness({ supabaseUrl: "https://combinze-staging-test.supabase.co" });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
    assert.equal(h.batchCalls, 0);
  } finally { h.restore(); }
});

test("requires the exact Combinze production Supabase URL", async () => {
  for (const supabaseUrl of [
    "https://xijmhboevhtjqlirdsoc.supabase.co.attacker.example",
    "https://xijmhboevhtjqlirdsoc.supabase.co.evil",
    "http://xijmhboevhtjqlirdsoc.supabase.co",
    "https://xijmhboevhtjqlirdsoc.supabase.co/path"
  ]) {
    const h = harness({ supabaseUrl });
    try {
      const { response } = await h.run();
      assert.equal(response.status, 503);
      assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
      assert.equal(h.batchCalls, 0);
    } finally { h.restore(); }
  }
});

test("requires a configured service-role secret before any account operation", async () => {
  const h = harness({ noServiceKey: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 0);
  } finally { h.restore(); }
});

test("blocks administrator accounts before deleting any data", async () => {
  const h = harness({ admin: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 409);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("does not delete the Auth user when D1 cleanup fails", async () => {
  const h = harness({ d1Failure: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 1);
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
    assert.equal(h.operation, null, "A rolled-back cleanup must release the pre-Auth operation lock");
  } finally { h.restore(); }
});

test("retains the operation reference when D1 committed but the batch response was lost", async () => {
  const h = harness({ d1FailureAfterCommit: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 503);
    assert.match(payload.error, /Contact Combinze support before retrying/i);
    assert.equal(payload.reference, h.operation.operationId);
    assert.equal(h.operation.status, "auth_delete_pending");
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("returns an operation reference when a failed D1 batch leaves its lock unreleased", async () => {
  const h = harness({ d1Failure: true, lockReleaseFailure: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 503);
    assert.match(payload.error, /sign-in account was not deleted/i);
    assert.match(payload.error, /Contact Combinze support before retrying/i);
    assert.equal(payload.reference, h.operation.operationId);
    assert.equal(h.operation.status, "started");
    assert.equal(h.calls.some(c => c.url?.includes("/auth/v1/admin/users/")), false);
  } finally { h.restore(); }
});

test("returns an operation reference when lock release reports zero changed rows", async () => {
  const h = harness({ d1Failure: true, lockReleaseChangesZero: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(payload.reference, h.operation.operationId);
    assert.equal(h.operation.status, "started");
  } finally { h.restore(); }
});

test("uses only the verified user ID and deletes only account-linked D1 rows", async () => {
  const h = harness();
  try {
    const { response, payload } = await h.run({ bodyText: JSON.stringify({ confirmation: "DELETE MY ACCOUNT", userId: "attacker-selected-user" }) });
    assert.equal(response.status, 200);
    assert.deepEqual(payload, { success: true, deleted: true });
    assert.equal(h.batchCalls, 1);
    const limiterCall = h.calls.find(c => c.type === "limit");
    assert.deepEqual(limiterCall?.args, { key: "account-delete:" + USER_ID });
    assert.deepEqual(h.batchStatements.map(s => s.sql), [
      "DELETE FROM account_daily_messages WHERE account_key = ?",
      "DELETE FROM feedback_submissions WHERE user_id = ?",
      "UPDATE account_deletion_operations SET status='auth_delete_pending',updated_at=? WHERE user_key=? AND operation_id=? AND status='started' RETURNING operation_id"
    ]);
    assert.deepEqual(h.batchStatements[0].values, ["user:" + USER_ID]);
    assert.deepEqual(h.batchStatements[1].values, [USER_ID]);
    assert.match(h.batchStatements[2].values[1], /^[a-f0-9]{64}$/);
    assert.equal(h.batchStatements[2].values[1], USER_KEY, "The lock key must match the purpose-prefixed SHA-256 digest");
    assert.notEqual(h.batchStatements[2].values[1], USER_ID);
    assert.equal(h.operation.status, "complete", "Successful Auth deletion must leave a durable completed operation");
    const adminDelete = h.calls.find(c => c.type === "fetch" && c.method === "DELETE");
    assert.ok(adminDelete);
    assert.equal(adminDelete.url, TEST_SUPABASE_URL + "/auth/v1/admin/users/" + USER_ID);
    assert.equal(adminDelete.headers.Authorization, "Bearer " + SERVICE_KEY);
    const supabaseCalls = h.calls.filter(c => c.type === "fetch");
    assert.ok(supabaseCalls.length >= 3);
    assert.equal(supabaseCalls.every(c => new URL(c.url).origin === TEST_SUPABASE_URL), true);
    assert.equal(supabaseCalls.find(c => c.url.endsWith("/auth/v1/user"))?.headers?.apikey, TEST_PUBLISHABLE_KEY);
    assert.equal(supabaseCalls.find(c => c.url.includes("/rest/v1/admin_members"))?.headers?.apikey, TEST_PUBLISHABLE_KEY);
  } finally { h.restore(); }
});

test("holds the account lock for operator reconciliation if Auth deletion fails after D1 cleanup", async () => {
  const h = harness({ authDeleteFailure: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 1);
    assert.equal(h.operation.status, "needs_reconciliation");
    assert.match(payload.error, /Contact Combinze support before retrying/);
    assert.equal(payload.reference, h.operation.operationId, "Support response must include the durable non-secret operation reference");
  } finally { h.restore(); }
});

test("rejects an oversized deletion body before upstream calls or D1 writes", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ bodyText: "x".repeat(2048) });
    assert.equal(response.status, 413);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});

test("does not delete the Auth user when D1 reports an unsuccessful batch result", async () => {
  const h = harness({ d1FailureResult: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 1);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
    assert.equal(h.operation.status, "needs_reconciliation");
  } finally { h.restore(); }
});

test("blocks an incorrect confirmation before any upstream calls or D1 writes", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ confirmation: "DELETE" });
    assert.equal(response.status, 400);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
  } finally { h.restore(); }
});

test("fails closed when the account-deletion rate limiter is missing or unavailable", async () => {
  for (const options of [{ noChatLimiter: true }, { limiterFailure: true }]) {
    const h = harness(options);
    try {
      const { response } = await h.run();
      assert.equal(response.status, 503);
      assert.equal(h.batchCalls, 0);
      assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
    } finally { h.restore(); }
  }
});

test("stops before cleanup when the per-user rate limit rejects the request", async () => {
  const h = harness({ rateLimited: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 429);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("treats an already-deleted Auth user as idempotent success after verified D1 cleanup", async () => {
  const h = harness({ authAlreadyDeleted: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 200);
    assert.deepEqual(payload, { success: true, deleted: true });
    assert.equal(h.batchCalls, 1);
  } finally { h.restore(); }
});

test("rejects a bearer token that Supabase cannot verify", async () => {
  const h = harness({ invalidSession: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 401);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects a future-dated authentication event before cleanup", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ authToken: token(now() + 31) });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("fails closed when administrator membership cannot be verified", async () => {
  const h = harness({ adminLookupFailure: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});


test("fails closed when the durable operation table migration is absent", async () => {
  const h = harness({ operationTableMissing: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("blocks a duplicate deletion while an earlier operation owns the account lock", async () => {
  const h = harness({ existingOperation: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 409);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
    assert.equal(h.operation.status, "auth_delete_pending");
    assert.equal(payload.reference, h.operation.operationId);
  } finally { h.restore(); }
});

test("serializes concurrent deletion requests to one cleanup and Auth DELETE", async () => {
  const h = harness();
  try {
    const results = await Promise.all([h.run(), h.run()]);
    const successes = results.filter(x => x.response.status === 200);
    const conflicts = results.filter(x => x.response.status === 409);
    assert.equal(successes.length, 1);
    assert.equal(conflicts.length, 1);
    assert.equal(h.batchCalls, 1, "Only the lock owner may run the D1 cleanup batch");
    assert.equal(h.calls.filter(x => x.type === "fetch" && x.method === "DELETE").length, 1,
      "Only one request may reach the Supabase Auth DELETE");
    assert.equal(conflicts[0].payload.reference, h.operation.operationId);
    assert.equal(h.operation.status, "complete");
  } finally { h.restore(); }
});

test("does not treat an asynchronous Auth 202 response as confirmed deletion", async () => {
  const h = harness({ authDeleteStatus: 202 });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(payload.deleted, undefined);
    assert.match(payload.error, /Contact Combinze support before retrying/);
    assert.equal(payload.reference, h.operation.operationId);
    assert.equal(h.operation.status, "needs_reconciliation");
  } finally { h.restore(); }
});

test("records an uncertain Auth timeout for operator reconciliation", async () => {
  const h = harness({ authNetworkFailure: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 503);
    assert.match(payload.error, /Contact Combinze support before retrying/);
    assert.equal(h.operation.status, "needs_reconciliation");
    assert.equal(payload.reference, h.operation.operationId);
    assert.equal(h.batchCalls, 1);
  } finally { h.restore(); }
});

test("reports reconciliation when Auth deletes the user but D1 completion bookkeeping fails", async () => {
  const h = harness({ operationCompleteFailure: true });
  try {
    const { response, payload } = await h.run();
    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.deleted, true);
    assert.equal(payload.reconciliationRequired, true);
    assert.equal(payload.reference, h.operation.operationId);
    assert.equal(h.operation.status, "auth_delete_pending");
  } finally { h.restore(); }
});

test("retains a durable completion record when Auth reports an already-absent user", async () => {
  const h = harness({ authAlreadyDeleted: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 200);
    assert.equal(h.operation.status, "complete");
  } finally { h.restore(); }
});

test("rejects a non-JSON request body before upstream calls or D1 writes", async () => {
  const h = harness();
  try {
    const { response } = await h.run({
      headers: { "Content-Type": "text/plain" },
      bodyText: JSON.stringify({ confirmation: "DELETE MY ACCOUNT" })
    });
    assert.equal(response.status, 415);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});

test("rejects malformed JSON before upstream calls or D1 writes", async () => {
  const h = harness();
  try {
    const { response } = await h.run({ bodyText: "{" });
    assert.equal(response.status, 400);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});

test("accepts only explicitly approved interactive AMR methods", async () => {
  const h = harness({ lastSignInAt: new Date((now() - 3600) * 1000).toISOString() });
  try {
    const { response, payload } = await h.run({
      authToken: tokenWithoutAuthTime(now(), "sso/saml")
    });
    assert.equal(response.status, 200);
    assert.equal(payload.deleted, true);
    assert.equal(h.batchCalls, 1);
  } finally { h.restore(); }
});

test("rejects recovery, signup, invitation, unknown, and maintenance AMR methods", async () => {
  for (const method of ["recovery", "invite", "email/signup", "email_change", "anonymous", "token_refresh", "custom_unknown"]) {
    const h = harness({ lastSignInAt: new Date(now() * 1000).toISOString() });
    try {
      const { response } = await h.run({ authToken: tokenWithoutAuthTime(now(), method) });
      assert.equal(response.status, 428, method);
      assert.equal(h.batchCalls, 0, method);
      assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false, method);
    } finally { h.restore(); }
  }
});

 
test("accepts a recent session-scoped OAuth AMR timestamp when auth_time is omitted", async () => {
  const h = harness({ lastSignInAt: new Date((now() - 3600) * 1000).toISOString() });
  try {
    const { response, payload } = await h.run({
      authToken: tokenWithoutAuthTime(now(), "oauth")
    });
    assert.equal(response.status, 200);
    assert.equal(payload.deleted, true);
    assert.equal(h.batchCalls, 1);
  } finally { h.restore(); }
});

test("rejects a recent auth_time when the newest AMR method is recovery", async () => {
  const h = harness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      session_id: SESSION_ID,
      auth_time: now(),
      amr: [
        { method: "recovery", timestamp: now() },
        { method: "password", timestamp: now() - 30 }
      ]
    })).toString("base64url");
    const { response } = await h.run({ authToken: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects a recent auth_time when the newest AMR method is token_refresh", async () => {
  const h = harness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      session_id: SESSION_ID,
      auth_time: now(),
      amr: [
        { method: "token_refresh", timestamp: now() },
        { method: "password", timestamp: now() - 30 }
      ]
    })).toString("base64url");
    const { response } = await h.run({ authToken: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects an auth_time-only token without a recognized AMR method", async () => {
  const h = harness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      session_id: SESSION_ID,
      auth_time: now()
    })).toString("base64url");
    const { response } = await h.run({ authToken: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
  } finally { h.restore(); }
});

test("rejects string-typed latest AMR timestamps even when auth_time is present", async () => {
  const h = harness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      session_id: SESSION_ID,
      auth_time: String(now()),
      amr: [{ method: "oauth", timestamp: String(now()) }]
    })).toString("base64url");
    const { response } = await h.run({ authToken: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.some(c => c.type === "fetch" && c.method === "DELETE"), false);
  } finally { h.restore(); }
});
