import assert from "node:assert/strict";

const pagesUrl = (process.env.STAGING_PAGES_URL || "https://combinze-staging.pages.dev").replace(/\/$/, "");
const workerUrl = (process.env.STAGING_WORKER_URL || "https://combinze-chat-staging.reedyjhaddon.workers.dev").replace(/\/$/, "");
const supabaseUrl = (process.env.STAGING_SUPABASE_URL || "").replace(/\/$/, "");
const publishableKey = process.env.STAGING_SUPABASE_PUBLISHABLE_KEY || "";
const origin = new URL(pagesUrl).origin;
const timeout = ms => AbortSignal.timeout(ms);

async function jsonResponse(response, label) {
  const raw = await response.text();
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(label + " returned non-JSON response (HTTP " + response.status + "): " + raw.slice(0, 300));
  }
}

const page = await fetch(pagesUrl + "/", { signal: timeout(30_000) });
assert.equal(page.status, 200, "Hosted staging Pages root must return HTTP 200.");
const html = await page.text();
assert.match(html, /<title>\[STAGING\]/i, "Staging page title must be visibly marked.");
assert.match(html, /<meta name="robots" content="noindex,nofollow">/i, "Staging frontend must be noindex.");
assert.ok(html.includes(workerUrl), "Staging HTML must point at the dedicated staging Worker.");
assert.ok(html.includes(supabaseUrl), "Staging HTML must point at the dedicated staging Supabase project.");
for (const forbidden of [
  "https://xijmhboevhtjqlirdsoc.supabase.co",
  "sb_publishable_gIJWfjFpcTjwjDSmKiy3-Q_zqsMbJA-",
  "https://combinze-agent-router.reedyjhaddon.workers.dev",
  "https://aniable77.github.io"
]) {
  assert.equal(html.includes(forbidden), false, "Production reference must be absent from staging HTML: " + forbidden);
}

for (const path of ["/admin.html", "/status.html", "/support.html"]) {
  const response = await fetch(pagesUrl + path, { signal: timeout(30_000) });
  assert.equal(response.status, 200, "Staging static page must return HTTP 200: " + path);
  const body = await response.text();
  assert.match(body, /<meta name="robots" content="noindex,nofollow">/i, path + " must be noindex.");
}

const healthResponse = await fetch(workerUrl + "/", {
  headers: { Origin: origin },
  signal: timeout(30_000)
});
assert.equal(healthResponse.status, 200, "Staging Worker must accept the hosted Pages origin.");
assert.equal(healthResponse.headers.get("access-control-allow-origin"), origin,
  "Staging Worker must echo the hosted Pages origin, not the production origin.");
const health = await jsonResponse(healthResponse, "Staging Worker health");
assert.equal(health.name, "Combinze Agent Router");

const usageResponse = await fetch(workerUrl + "/usage", {
  headers: { Origin: origin },
  signal: timeout(30_000)
});
assert.equal(usageResponse.status, 200, "Staging Worker /usage must work from hosted Pages.");
assert.equal(usageResponse.headers.get("access-control-allow-origin"), origin);
const usage = await jsonResponse(usageResponse, "Staging Worker usage");
assert.ok(Number.isFinite(usage.used) && Number.isFinite(usage.limit),
  "Usage response must expose numeric counters.");

const preflight = await fetch(supabaseUrl + "/functions/v1/username-signup", {
  method: "OPTIONS",
  headers: {
    Origin: origin,
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "apikey,content-type"
  },
  signal: timeout(30_000)
});
assert.equal(preflight.status, 200, "Staging signup CORS preflight must allow the hosted staging origin.");
assert.equal(preflight.headers.get("access-control-allow-origin"), origin);

const signup = await fetch(supabaseUrl + "/functions/v1/username-signup", {
  method: "POST",
  headers: {
    Origin: origin,
    "Content-Type": "application/json",
    apikey: publishableKey
  },
  body: JSON.stringify({}),
  signal: timeout(30_000)
});
const signupBody = await jsonResponse(signup, "Staging signup pause");
assert.equal(signup.status, 403, "Hosted staging username signup must be paused server-side.");
assert.equal(signup.headers.get("access-control-allow-origin"), origin);
assert.match(signupBody.error || "", /account creation is paused during this beta/i);

console.log(JSON.stringify({
  status: "passed",
  pagesOrigin: origin,
  pages: "root, admin, status, support returned HTTP 200 and noindex",
  worker: "health and usage routes returned HTTP 200 with staging CORS",
  signup: "staging CORS preflight passed; server-side signup pause returned expected HTTP 403",
  usage: { used: usage.used, limit: usage.limit }
}, null, 2));
