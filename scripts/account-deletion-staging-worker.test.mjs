import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const source = readFileSync(new URL("../staging/account-deletion-worker.js", import.meta.url), "utf8");
const { default: app } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));

const ORIGIN = "https://aniable77.github.io";
const STAGING_WORKER_ORIGIN = "https://combinze-account-deletion-staging.reedyjhaddon.workers.dev";
const USER_ID = "d97a0a91-bac7-4fc2-8763-9df1711aa234";
const SUPABASE_URL = "https://dkpxnlfzmpbszodjfljl.supabase.co";
const PUBLISHABLE_KEY = "test-staging-publishable";
const SERVICE_KEY = "test-staging-service-role";
const now = () => Math.floor(Date.now() / 1000);
const SESSION_ID = "a905e2c1-65c7-44eb-85b8-d1132b8a109a";
const jwt = (authTime = now()) => {
  const payload = Buffer.from(JSON.stringify({
    sub: USER_ID, session_id: SESSION_ID, auth_time: authTime,
    amr: [{ method: "password", timestamp: authTime }]
  })).toString("base64url");
  return "header." + payload + ".signature";
};
const jwtWithoutAuthTime = (authTime = now(), method = "password") => {
  const payload = Buffer.from(JSON.stringify({
    sub: USER_ID, session_id: SESSION_ID, iat: now(),
    amr: [{ method, timestamp: authTime }]
  })).toString("base64url");
  return "header." + payload + ".signature";
};


function createAcceptanceBrowser(html, { href, storage = new Map(), fetchImpl = async () => ({ ok: false, json: async () => ({}) }) }) {
  const elements = new Map();
  const getElement = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        id, value: "", textContent: "", hidden: false, disabled: false,
        listeners: new Map(),
        addEventListener(name, callback) { this.listeners.set(name, callback); },
        reset() {}
      });
    }
    return elements.get(id);
  };
  const parsed = new URL(href);
  const location = {
    href: parsed.href,
    origin: parsed.origin,
    pathname: parsed.pathname,
    assignedUrl: null,
    assign(url) { this.assignedUrl = String(url); }
  };
  const sessionStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  };
  const scriptStart = html.indexOf("<script>");
  const scriptEnd = html.indexOf("</script>", scriptStart);
  assert.notEqual(scriptStart, -1);
  assert.ok(scriptEnd > scriptStart);
  const script = html.slice(scriptStart + 8, scriptEnd)
    .replace("void completeGoogleOAuthCallback();", "globalThis.__oauthCallbackPromise = completeGoogleOAuthCallback();");
  const context = {
    document: { getElementById: getElement },
    location,
    history: {
      replaceState(_state, _title, path) {
        const next = new URL(path, location.href);
        location.href = next.href;
        location.pathname = next.pathname;
      }
    },
    sessionStorage,
    window: { addEventListener() {} },
    crypto: webcrypto,
    TextEncoder,
    Uint8Array,
    URL,
    btoa(value) { return Buffer.from(value, "binary").toString("base64"); },
    fetch: fetchImpl
  };
  new vm.Script(script).runInNewContext(context);
  return { context, elements, location, storage };
}

function createHarness(options = {}) {
  const calls = [];
  const operations = new Map();
  const limits = new Map();
  const cleanup = [];
  const db = {
    prepare(sql) {
      return {
        async first() {
          return await this.bind().first();
        },
        bind(...values) {
          return {
            sql,
            values,
            async first() {
              if (sql.startsWith("SELECT 1 AS ok FROM")) return { ok: 1 };
              if (sql.startsWith("INSERT INTO account_deletion_rate_limits")) {
                const [key, timestamp] = values;
                const current = limits.get(key);
                const next = !current || timestamp - current.window >= 60
                  ? { window: timestamp, attempts: 1 }
                  : { window: current.window, attempts: current.attempts + 1 };
                limits.set(key, next);
                return { attempts: next.attempts };
              }
              if (sql.startsWith("INSERT INTO account_deletion_operations")) {
                const [key, operationId] = values;
                if (operations.has(key)) return null;
                operations.set(key, { operationId, status: "started" });
                return { operation_id: operationId };
              }
              if (sql.startsWith("SELECT operation_id FROM account_deletion_operations")) {
                const current = operations.get(values[0]);
                return current ? { operation_id: current.operationId } : null;
              }
              throw new Error("Unexpected D1 first(): " + sql);
            },
            async run() {
              if (options.rateTableMissing && sql.includes("account_deletion_rate_limits")) throw new Error("missing limiter table");
              if (sql.startsWith("DELETE FROM account_deletion_rate_limits")) return { success: true, meta: { changes: 0 } };
              if (sql.startsWith("UPDATE account_deletion_operations SET status='complete'")) {
                const current = operations.get(values[1]);
                if (!current || current.operationId !== values[2] || current.status !== "auth_delete_pending") {
                  return { success: true, meta: { changes: 0 } };
                }
                current.status = "complete";
                return { success: true, meta: { changes: 1 } };
              }
              throw new Error("Unexpected D1 run(): " + sql);
            }
          };
        }
      };
    },
    async batch(statements) {
      cleanup.push(...statements);
      if (options.d1Failure) throw new Error("synthetic D1 failure");
      const transition = statements[2];
      const [timestamp, key, operationId] = transition.values;
      const current = operations.get(key);
      if (!current || current.operationId !== operationId || current.status !== "started") {
        return statements.map(() => ({ success: false, meta: { changes: 0 } }));
      }
      current.status = "auth_delete_pending";
      current.updatedAt = timestamp;
      return [
        { success: true, meta: { changes: 1 } },
        { success: true, meta: { changes: 1 } },
        { success: true, meta: { changes: 1 } }
      ];
    }
  };
  const env = {
    USAGE_DB: options.noDb ? undefined : db,
    SUPABASE_URL: options.supabaseUrl ?? SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: options.noPublishableKey ? undefined : PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: options.noServiceKey ? undefined : SERVICE_KEY
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const method = init.method || "GET";
    calls.push({ url: url.toString(), method, headers: init.headers || {} });
    if (url.pathname === "/auth/v1/user") {
      if (options.invalidSession) return new Response("invalid", { status: 401 });
      const token = (init.headers || {}).Authorization?.replace(/^Bearer\s+/, "") || "";
      let claims = {};
      try { claims = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8")); } catch {}
      const signInTime = options.lastSignInAt ?? new Date((claims.auth_time ?? now()) * 1000).toISOString();
      return Response.json({ id: USER_ID, last_sign_in_at: signInTime });
    }
    if (url.pathname === "/rest/v1/admin_members") {
      if (options.adminLookupFailure) return new Response("unavailable", { status: 503 });
      return Response.json(options.admin ? [{ user_id: USER_ID }] : []);
    }
    if (url.pathname === "/auth/v1/admin/users/" + USER_ID && method === "DELETE") {
      if (options.authDeleteFailure) return new Response("unavailable", { status: 503 });
      return new Response(null, { status: 200 });
    }
    throw new Error("Unexpected upstream request: " + method + " " + url.pathname);
  };
  async function request(path = "/account/delete", { method = "POST", origin = ORIGIN, token = jwt(), confirmation = "DELETE MY ACCOUNT", contentType = "application/json" } = {}) {
    const headers = {};
    if (origin !== null) headers.Origin = origin;
    if (token) headers.Authorization = "Bearer " + token;
    if (contentType) headers["Content-Type"] = contentType;
    const init = { method, headers };
    if (method !== "GET" && method !== "HEAD") init.body = JSON.stringify({ confirmation });
    const response = await app.fetch(new Request("https://staging.invalid" + path, init), env);
    return { response, payload: await response.json() };
  }
  return { calls, cleanup, operations, limits, env, request, restore() { globalThis.fetch = originalFetch; } };
}

test("health reports only configured staging resources and never exposes secret values", async () => {
  const h = createHarness();
  try {
    const { response, payload } = await h.request("/health", { method: "GET" });
    assert.equal(response.status, 200);
    assert.equal(payload.status, "staging-only");
    assert.equal(payload.deletionEnabled, true);
    assert.equal(payload.supabaseConfigured, true);
    assert.equal(payload.serviceRoleConfigured, true);
    assert.equal(payload.databaseConfigured, true);
    assert.equal(JSON.stringify(payload).includes(SERVICE_KEY), false);
  } finally { h.restore(); }
});

test("serves the isolated acceptance page with public config only and no persisted token", async () => {
  const h = createHarness();
  try {
    const response = await app.fetch(new Request("https://staging.invalid/__acceptance"), h.env);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/html/i);
    assert.match(response.headers.get("content-security-policy") || "", /frame-ancestors 'none'/);
    const html = await response.text();
    assert.match(html, /STAGING ONLY/);
    assert.ok(html.includes(SUPABASE_URL));
    assert.ok(html.includes(PUBLISHABLE_KEY));
    assert.equal(html.includes(SERVICE_KEY), false);
    assert.equal(html.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
    assert.equal(html.includes("localStorage"), false);
  } finally { h.restore(); }
});

test("staging acceptance page offers Google OAuth using PKCE without persisting access tokens", async () => {
  const h = createHarness();
  try {
    const response = await app.fetch(new Request("https://staging.invalid/__acceptance"), h.env);
    const html = await response.text();
    const scriptStart = html.indexOf("<script>");
    const scriptEnd = html.indexOf("</script>", scriptStart);
    assert.notEqual(scriptStart, -1, "staging acceptance page must include its script");
    assert.ok(scriptEnd > scriptStart, "staging acceptance page script must close");
    assert.doesNotThrow(() => new vm.Script(html.slice(scriptStart + 8, scriptEnd)), "embedded staging page JavaScript must parse");
    assert.match(html, /Sign in with Google \(staging\)/);
    assert.ok(html.includes('searchParams.set("provider","google")'));
    assert.ok(html.includes('searchParams.set("redirect_to",location.origin+location.pathname)'));
    assert.ok(html.includes('searchParams.set("code_challenge_method","s256")'));
    assert.equal(html.includes('searchParams.set("state",state)'), false, "the page must not override Supabase Auth's OAuth state");
    assert.equal(html.includes("STAGING_OAUTH_STATE_KEY"), false, "the page must leave OAuth state management to Supabase Auth");
    assert.equal(html.includes("returnedState"), false);
    assert.ok(html.includes('grant_type=pkce'));
    assert.ok(html.includes('JSON.stringify({auth_code:code,code_verifier:verifier})'));
    assert.ok(html.includes("sessionStorage.setItem(STAGING_OAUTH_PKCE_KEY,verifier)"));
    assert.ok(html.includes("sessionStorage.removeItem(STAGING_OAUTH_PKCE_KEY)"));
    assert.ok(html.includes("activateSession(result.access_token,result.user?.email||\"Google staging account\")"));
    assert.ok(html.includes("accessToken=token;"));
    assert.equal(html.includes("localStorage"), false);
    assert.equal(html.includes('sessionStorage.setItem("accessToken"'), false);
  } finally { h.restore(); }
});

test("Google staging sign-in creates a PKCE redirect and exchanges the callback code in the same tab", async () => {
  const h = createHarness();
  try {
    const pageResponse = await app.fetch(new Request("https://staging.invalid/__acceptance"), h.env);
    const html = await pageResponse.text();
    const storage = new Map();
    const start = createAcceptanceBrowser(html, {
      href: "https://staging.invalid/__acceptance",
      storage
    });
    await start.elements.get("google-sign-in").listeners.get("click")();

    assert.ok(start.location.assignedUrl, "Google button should navigate to the Supabase authorize endpoint");
    const authorize = new URL(start.location.assignedUrl);
    assert.equal(authorize.origin, SUPABASE_URL);
    assert.equal(authorize.pathname, "/auth/v1/authorize");
    assert.equal(authorize.searchParams.get("provider"), "google");
    assert.equal(authorize.searchParams.get("redirect_to"), "https://staging.invalid/__acceptance");
    assert.equal(authorize.searchParams.get("code_challenge_method"), "s256");
    assert.equal(authorize.searchParams.has("state"), false, "the page must not override Supabase Auth's state");
    const verifierKey = "combinze_staging_google_pkce_verifier";
    const verifier = storage.get(verifierKey);
    assert.match(verifier || "", /^[a-f0-9]{64}$/);
    const digest = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const expectedChallenge = Buffer.from(new Uint8Array(digest)).toString("base64url");
    assert.equal(authorize.searchParams.get("code_challenge"), expectedChallenge);

    const tokenRequests = [];
    const callback = createAcceptanceBrowser(html, {
      href: "https://staging.invalid/__acceptance?code=one-time-test-code",
      storage,
      fetchImpl: async (input, init = {}) => {
        tokenRequests.push({ url: String(input), method: init.method, headers: init.headers, body: init.body });
        return {
          ok: true,
          async json() {
            return { access_token: "synthetic-staging-access-token", user: { email: "disposable@example.invalid" } };
          }
        };
      }
    });
    await callback.context.__oauthCallbackPromise;

    assert.equal(tokenRequests.length, 1);
    assert.equal(tokenRequests[0].url, SUPABASE_URL + "/auth/v1/token?grant_type=pkce");
    assert.equal(tokenRequests[0].method, "POST");
    assert.equal(tokenRequests[0].headers.apikey, PUBLISHABLE_KEY);
    assert.deepEqual(JSON.parse(tokenRequests[0].body), {
      auth_code: "one-time-test-code",
      code_verifier: verifier
    });
    assert.equal(storage.has(verifierKey), false, "the verifier should be removed after callback exchange");
    assert.equal(callback.elements.get("delete-panel").hidden, false);
    assert.equal(callback.elements.get("delete-account").disabled, false);
    assert.match(callback.elements.get("signed-in-as").textContent, /disposable@example\.invalid/);
    assert.match(callback.elements.get("status").textContent, /Google OAuth staging session verified/);
    assert.equal(tokenRequests.some(x => x.url.endsWith("/account/delete")), false);
  } finally { h.restore(); }
});

test("accepts the staging Worker origin for its own acceptance-page deletion flow", async () => {
  const h = createHarness();
  try {
    const { response } = await h.request("/account/delete", {
      origin: STAGING_WORKER_ORIGIN,
      confirmation: "NOT THE PHRASE"
    });
    assert.equal(response.status, 400);
    assert.equal(h.calls.length, 0);
    assert.equal(h.cleanup.length, 0);
  } finally { h.restore(); }
});

test("exposes no chat or admin routes", async () => {
  const h = createHarness();
  try {
    for (const path of ["/", "/chat", "/admin", "/admin/overview", "/usage"]) {
      const { response } = await h.request(path, { method: "GET" });
      assert.equal(response.status, 404, path);
    }
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});

test("requires the exact allowed origin", async () => {
  const h = createHarness();
  try {
    const { response } = await h.request("/account/delete", { origin: "https://attacker.example" });
    assert.equal(response.status, 403);
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});


test("rejects a missing origin before any external call or database cleanup", async () => {
  const h = createHarness();
  try {
    const { response } = await h.request("/account/delete", { origin: null });
    assert.equal(response.status, 403);
    assert.equal(h.calls.length, 0);
    assert.equal(h.cleanup.length, 0);
  } finally { h.restore(); }
});

test("requires JSON content type before contacting Supabase", async () => {
  const h = createHarness();
  try {
    const { response } = await h.request("/account/delete", { contentType: "text/plain" });
    assert.equal(response.status, 415);
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});

test("requires a valid bearer session and fresh authentication", async () => {
  const h = createHarness();
  try {
    const noToken = await h.request("/account/delete", { token: "" });
    assert.equal(noToken.response.status, 401);
    const stale = await h.request("/account/delete", { token: jwt(now() - 301) });
    assert.equal(stale.response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("uses session-scoped AMR timestamp when Supabase JWT omits auth_time", async () => {
  const h = createHarness({ lastSignInAt: new Date((now() - 3600) * 1000).toISOString() });
  try {
    const { response, payload } = await h.request("/account/delete", { token: jwtWithoutAuthTime() });
    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(h.cleanup.length, 3);
    assert.equal(h.calls.filter(x => x.method === "DELETE").length, 1);
  } finally { h.restore(); }
});

test("rejects stale session AMR even when another sign-in made last_sign_in_at recent", async () => {
  const h = createHarness({ lastSignInAt: new Date(now() * 1000).toISOString() });
  try {
    const { response } = await h.request("/account/delete", { token: jwtWithoutAuthTime(now() - 301) });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("does not treat token_refresh or a recent JWT iat as fresh authentication", async () => {
  const h = createHarness({ lastSignInAt: new Date(now() * 1000).toISOString() });
  try {
    const { response } = await h.request("/account/delete", { token: jwtWithoutAuthTime(now(), "token_refresh") });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects production Supabase configuration before any upstream request", async () => {
  const h = createHarness({ supabaseUrl: "https://xijmhboevhtjqlirdsoc.supabase.co" });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 503);
    assert.equal(h.calls.length, 0);
    assert.equal(h.cleanup.length, 0);
  } finally { h.restore(); }
});

test("rejects any Supabase project other than the exact staging project", async () => {
  const h = createHarness({ supabaseUrl: "https://other-project.supabase.co" });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 503);
    assert.equal(h.calls.length, 0);
  } finally { h.restore(); }
});

test("requires exact destructive confirmation before Supabase or D1 writes", async () => {
  const h = createHarness();
  try {
    const { response } = await h.request("/account/delete", { confirmation: "DELETE" });
    assert.equal(response.status, 400);
    assert.equal(h.calls.length, 0);
    assert.equal(h.cleanup.length, 0);
  } finally { h.restore(); }
});

test("fails closed when the staging service-role secret is missing", async () => {
  const h = createHarness({ noServiceKey: true });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 503);
    assert.equal(h.calls.length, 0);
    assert.equal(h.cleanup.length, 0);
  } finally { h.restore(); }
});

test("blocks an administrator before D1 cleanup or Auth deletion", async () => {
  const h = createHarness({ admin: true });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 409);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("successful deletion targets only the Supabase-verified user and staging services", async () => {
  const h = createHarness();
  try {
    const { response, payload } = await h.request();
    assert.equal(response.status, 200);
    assert.deepEqual(payload, { success: true, deleted: true });
    assert.equal(h.cleanup.length, 3);
    assert.equal(h.cleanup[0].sql, "DELETE FROM account_daily_messages WHERE account_key = ?");
    assert.equal(h.cleanup[1].sql, "DELETE FROM feedback_submissions WHERE user_id = ?");
    assert.equal(h.calls.every(x => new URL(x.url).origin === SUPABASE_URL), true);
    const deletion = h.calls.find(x => x.method === "DELETE");
    assert.equal(deletion.headers.Authorization, "Bearer " + SERVICE_KEY);
    const state = [...h.operations.values()][0];
    assert.equal(state.status, "complete");
    assert.equal([...h.limits.values()][0].attempts, 1);
  } finally { h.restore(); }
});

test("D1 cleanup failure prevents Auth deletion", async () => {
  const h = createHarness({ d1Failure: true });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 503);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});


test("fails closed when the staging D1 rate-limit table is unavailable", async () => {
  const h = createHarness({ rateTableMissing: true });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 503);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("blocks after five deletion attempts in a fixed 60-second window anchored to the first attempt", async () => {
  const h = createHarness();
  try {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await h.request());
    assert.equal(results.slice(0, 5).every(x => x.response.status === 200 || x.response.status === 409), true);
    assert.equal(results[5].response.status, 429);
    assert.equal([...h.limits.values()][0].attempts, 6);
    assert.equal(h.calls.filter(x => x.method === "DELETE").length, 1);
  } finally { h.restore(); }
});

test("rejects missing database or publishable-key configuration", async () => {
  for (const options of [{ noDb: true }, { noPublishableKey: true }]) {
    const h = createHarness(options);
    try {
      const { response } = await h.request();
      assert.equal(response.status, 503);
      assert.equal(h.calls.length, 0);
    } finally { h.restore(); }
  }
});

test("returns preflight headers only for the Combinze and staging acceptance origins", async () => {
  const h = createHarness();
  try {
    for (const origin of [ORIGIN, STAGING_WORKER_ORIGIN]) {
      const allowed = await app.fetch(new Request("https://staging.invalid/account/delete", { method: "OPTIONS", headers: { Origin: origin } }), h.env);
      assert.equal(allowed.status, 200);
      assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), origin);
    }
    const blocked = await app.fetch(new Request("https://staging.invalid/account/delete", { method: "OPTIONS", headers: { Origin: "https://attacker.example" } }), {});
    assert.equal(blocked.status, 403);
  } finally { h.restore(); }
});


test("accepts a recent session-scoped OAuth AMR timestamp when auth_time is omitted", async () => {
  const h = createHarness({ lastSignInAt: new Date((now() - 3600) * 1000).toISOString() });
  try {
    const { response, payload } = await h.request("/account/delete", {
      token: jwtWithoutAuthTime(now(), "oauth")
    });
    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(h.cleanup.length, 3);
    assert.equal(h.calls.filter(x => x.method === "DELETE").length, 1);
  } finally { h.restore(); }
});

test("rejects a fresh-looking AMR timestamp when the signed JWT has no session_id", async () => {
  const h = createHarness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      amr: [{ method: "oauth", timestamp: now() }]
    })).toString("base64url");
    const { response } = await h.request("/account/delete", {
      token: "header." + payload + ".signature"
    });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects a session-bound timestamp when the JWT subject differs from the verified user", async () => {
  const h = createHarness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: "different-user",
      session_id: SESSION_ID,
      amr: [{ method: "oauth", timestamp: now() }]
    })).toString("base64url");
    const { response } = await h.request("/account/delete", {
      token: "header." + payload + ".signature"
    });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects recovery, signup, invitation, unknown, and maintenance AMR methods", async () => {
  for (const method of ["recovery", "invite", "email/signup", "email_change", "anonymous", "token_refresh", "custom_unknown"]) {
    const h = createHarness({ lastSignInAt: new Date(now() * 1000).toISOString() });
    try {
      const { response } = await h.request("/account/delete", { token: jwtWithoutAuthTime(now(), method) });
      assert.equal(response.status, 428, method);
      assert.equal(h.cleanup.length, 0, method);
      assert.equal(h.calls.some(x => x.method === "DELETE"), false, method);
    } finally { h.restore(); }
  }
});

test("accepts the documented SAML AMR method", async () => {
  const h = createHarness({ lastSignInAt: new Date((now() - 3600) * 1000).toISOString() });
  try {
    const { response, payload } = await h.request("/account/delete", {
      token: jwtWithoutAuthTime(now(), "sso/saml")
    });
    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(h.cleanup.length, 3);
  } finally { h.restore(); }
});

test("stops before cleanup when Supabase rejects the bearer session", async () => {
  const h = createHarness({ invalidSession: true });
  try {
    const { response } = await h.request();
    assert.equal(response.status, 401);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects a recent auth_time when the newest AMR method is recovery", async () => {
  const h = createHarness();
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
    const { response } = await h.request("/account/delete", {
      token: "header." + payload + ".signature"
    });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects a recent auth_time when the newest AMR method is token_refresh", async () => {
  const h = createHarness();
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
    const { response } = await h.request("/account/delete", {
      token: "header." + payload + ".signature"
    });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});

test("rejects an auth_time-only token without a recognized AMR method", async () => {
  const h = createHarness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      session_id: SESSION_ID,
      auth_time: now()
    })).toString("base64url");
    const { response } = await h.request("/account/delete", {
      token: "header." + payload + ".signature"
    });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
  } finally { h.restore(); }
});

test("rejects string-typed latest AMR timestamps even when auth_time is present", async () => {
  const h = createHarness();
  try {
    const payload = Buffer.from(JSON.stringify({
      sub: USER_ID,
      session_id: SESSION_ID,
      auth_time: String(now()),
      amr: [{ method: "oauth", timestamp: String(now()) }]
    })).toString("base64url");
    const { response } = await h.request("/account/delete", { token: "header." + payload + ".signature" });
    assert.equal(response.status, 428);
    assert.equal(h.cleanup.length, 0);
    assert.equal(h.calls.some(x => x.method === "DELETE"), false);
  } finally { h.restore(); }
});
