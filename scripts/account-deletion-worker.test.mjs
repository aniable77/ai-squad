import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workerSource = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const workerModuleUrl = "data:text/javascript;base64," + Buffer.from(workerSource).toString("base64");
const { default: app } = await import(workerModuleUrl);

const ORIGIN = "https://aniable77.github.io";
const USER_ID = "verified-user-123";
const SERVICE_KEY = "test-service-role-secret-never-return-this";
const now = () => Math.floor(Date.now() / 1000);
function token(authTime = now()) {
  const payload = Buffer.from(JSON.stringify({ sub: USER_ID, auth_time: authTime })).toString("base64url");
  return "header." + payload + ".signature";
}
function harness(options = {}) {
  const calls = [];
  const batchStatements = [];
  let batchCalls = 0;
  const db = {
    prepare(sql) {
      return { bind(...values) { return { sql, values, async run() { return { success: true }; } }; } };
    },
    async batch(statements) {
      batchCalls++;
      batchStatements.push(...statements);
      if (options.d1Failure) throw new Error("simulated D1 failure");
      return statements.map(() => ({ success: options.d1FailureResult !== true }));
    }
  };
  const env = {
    USAGE_DB: options.noUsageDb ? undefined : db,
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
      return new Response(JSON.stringify({ id: USER_ID }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/rest/v1/admin_members") {
      if (options.adminLookupFailure) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify(options.admin ? [{ user_id: USER_ID }] : []), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/auth/v1/admin/users/" + USER_ID && method === "DELETE") {
      if (options.authDeleteFailure) return new Response("no", { status: 503 });
      if (options.authAlreadyDeleted) return new Response("not found", { status: 404 });
      return new Response(null, { status: 204 });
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
    calls, batchStatements, get batchCalls() { return batchCalls; }, env, run,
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

test("fails closed when the D1 cleanup binding is missing", async () => {
  const h = harness({ noUsageDb: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 0);
    assert.equal(h.calls.filter(c => c.type === "fetch").length, 0);
  } finally { h.restore(); }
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
      "DELETE FROM feedback_submissions WHERE user_id = ?"
    ]);
    assert.deepEqual(h.batchStatements.map(s => s.values[0]), ["user:" + USER_ID, USER_ID]);
    const adminDelete = h.calls.find(c => c.type === "fetch" && c.method === "DELETE");
    assert.ok(adminDelete);
    assert.equal(adminDelete.url, "https://xijmhboevhtjqlirdsoc.supabase.co/auth/v1/admin/users/" + USER_ID);
    assert.equal(adminDelete.headers.Authorization, "Bearer " + SERVICE_KEY);
  } finally { h.restore(); }
});

test("returns a retryable failure if Auth deletion fails after D1 cleanup", async () => {
  const h = harness({ authDeleteFailure: true });
  try {
    const { response } = await h.run();
    assert.equal(response.status, 503);
    assert.equal(h.batchCalls, 1);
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
