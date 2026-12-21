// One-shot acceptance probe for the isolated staging Worker only.
// Uses a synthetic guest prompt and verifies a real Workers AI reply; never production.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const baseUrl = process.env.STAGING_WORKER_URL;
const origin = process.env.STAGING_SMOKE_ORIGIN || "http://127.0.0.1:4173";
if (!baseUrl || !baseUrl.includes("combinze-chat-staging")) {
  throw new Error("STAGING_WORKER_URL must point to the isolated staging router.");
}

async function request(path, init = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    ...init,
    signal: AbortSignal.timeout(45_000),
    headers: {
      Origin: origin,
      ...(init.headers || {})
    }
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

const health = await request("/");
assert.equal(health.response.status, 200, "Staging router health endpoint must return HTTP 200. Actual: " + health.response.status + " " + JSON.stringify(health.body).slice(0, 500));
assert.equal(health.body.status, "online", "Staging router must report online.");

const usageBefore = await request("/usage");
assert.equal(usageBefore.response.status, 200, "Staging daily usage endpoint must be healthy.");
assert.ok(Number.isFinite(usageBefore.body.used), "Usage response must include a numeric used count.");
assert.ok(Number.isFinite(usageBefore.body.limit), "Usage response must include a numeric daily limit.");

const inference = await request("/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    agent: "thinker",
    message: "In one short sentence, explain what the Thinker specialist is designed to do.",
    dailyMessageId: randomUUID()
  })
});
assert.equal(
  inference.response.status,
  200,
  "The staging chat route must complete a real Workers AI request. Response: " +
    JSON.stringify(inference.body).slice(0, 600)
);
assert.equal(inference.body.agent, "thinker", "The Worker must preserve the requested specialist.");
assert.equal(typeof inference.body.reply, "string", "The provider must return a text reply.");
assert.ok(inference.body.reply.trim().length >= 12, "The provider reply must not be empty or trivial.");

const usageAfter = await request("/usage");
assert.equal(usageAfter.response.status, 200, "Usage endpoint must remain healthy after inference.");
assert.ok(
  usageAfter.body.used >= usageBefore.body.used,
  "Daily usage must not move backwards after a successful inference."
);

console.log(JSON.stringify({
  status: "passed",
  target: "isolated staging Worker",
  checks: ["router health", "staging D1 daily-usage read", "real Workers AI chat inference", "post-inference usage read"],
  specialist: inference.body.agent,
  replyCharacters: inference.body.reply.trim().length,
  usageBefore: usageBefore.body.used,
  usageAfter: usageAfter.body.used
}, null, 2));
