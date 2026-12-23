// One clean final staging run after the isolated bindings were restored.
// Final real-provider and server-side signup acceptance against staging-only bindings.
// One-shot acceptance probe for the isolated staging Worker only.
// Re-run against the current PR-branch Worker revision after isolated staging deploy.
// Uses a synthetic guest prompt and verifies a real Workers AI reply; never production.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const baseUrl = process.env.STAGING_WORKER_URL;
const origin = process.env.STAGING_SMOKE_ORIGIN || "http://127.0.0.1:4173";
if (!baseUrl || !baseUrl.includes("combinze-chat-staging")) {
  throw new Error("STAGING_WORKER_URL must point to the isolated staging router.");
}
if (origin !== "http://127.0.0.1:4173") {
  throw new Error("STAGING_SMOKE_ORIGIN must use the reserved staging-only origin.");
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

let health;
for (let attempt = 0; attempt < 7; attempt++) {
  health = await request("/");
  if (health.response.status === 200) break;
  const isPropagationWindow =
    health.response.status === 503 &&
    /Staging Supabase and origin configuration is required/i.test(health.body.error || "");
  if (!isPropagationWindow || attempt === 6) break;
  await new Promise(resolve => setTimeout(resolve, 2500));
}
assert.equal(
  health.response.status,
  200,
  "Staging router health endpoint must return HTTP 200 after binding propagation. Actual: " +
    health.response.status + " " + JSON.stringify(health.body).slice(0, 500)
);
assert.equal(health.body.status, "online", "Staging router must report online.");

const usageBefore = await request("/usage");
assert.equal(usageBefore.response.status, 200, "Staging daily usage endpoint must be healthy. Actual: " + usageBefore.response.status + " " + JSON.stringify(usageBefore.body).slice(0, 600));
assert.ok(Number.isFinite(usageBefore.body.used), "Usage response must include a numeric used count.");
assert.ok(Number.isFinite(usageBefore.body.limit), "Usage response must include a numeric daily limit.");

const specialists = ["thinker", "creator", "researcher", "builder"];
const oldIntroContext = [
  "USER: What do the Combinze assistants do?",
  "ASSISTANT: Combinze has four specialists: Thinker, Creator, Researcher, and Builder. They help with reasoning, original ideas, factual investigation, and practical implementation."
].join("\n");

const greetingResults = [];
for (const agent of specialists) {
  const result = await request("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agent,
      context: oldIntroContext,
      message: "Hey!",
      dailyMessageId: randomUUID()
    })
  });
  assert.equal(
    result.response.status,
    200,
    agent + " staging greeting must complete real Workers AI inference. Response: " +
      JSON.stringify(result.body).slice(0, 500)
  );
  assert.equal(result.body.agent, agent, agent + " response must preserve specialist routing.");
  assert.equal(typeof result.body.reply, "string", agent + " must return a text reply.");
  const reply = result.body.reply.trim();
  assert.ok(reply.length > 0, agent + " greeting must not be empty.");
  assert.ok(reply.split(/\s+/).length >= 3 && reply.split(/\s+/).length <= 10, agent + " greeting must contain 3–10 words.");
  assert.doesNotMatch(
    reply,
    /\b(Thinker|Creator|Researcher|Builder)\b|I am (the )?(Thinker|Creator|Researcher|Builder)|I specialize in/i,
    agent + " must not repeat the team introduction in response to a greeting."
  );
  greetingResults.push({ agent, replyCharacters: reply.length, words: reply.split(/\s+/).length });
}

const contextResult = await request("/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    agent: "thinker",
    context: oldIntroContext + "\nUSER: Tell me what the four specialists do.",
    message: "What is 9 times 9? Answer directly in one sentence.",
    dailyMessageId: randomUUID()
  })
});
assert.equal(
  contextResult.response.status,
  200,
  "Thinker latest-message regression must complete real inference. Response: " +
    JSON.stringify(contextResult.body).slice(0, 500)
);
assert.equal(contextResult.body.agent, "thinker", "Context regression must preserve specialist routing.");
assert.match(
  String(contextResult.body.reply || ""),
  /\b81\b|eighty[- ]one/i,
  "The Worker must answer the latest math question instead of repeating old conversation context."
);
const contextResultSummary = {
  agent: contextResult.body.agent,
  reply: String(contextResult.body.reply).trim().slice(0, 180)
};

const thinkModeResult = await request("/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    agent: "thinker",
    thinking: true,
    message: "Reply with exactly THINK-MODE-OK.",
    dailyMessageId: randomUUID()
  })
});
assert.equal(
  thinkModeResult.response.status,
  200,
  "Think mode must complete a real Qwen inference. Response: " +
    JSON.stringify(thinkModeResult.body).slice(0, 500)
);
assert.equal(thinkModeResult.body.agent, "thinker");
assert.ok(
  typeof thinkModeResult.body.reply === "string" && thinkModeResult.body.reply.trim().length > 0,
  "Think mode must return a non-empty response."
);
const thinkModeSummary = {
  agent: thinkModeResult.body.agent,
  replyCharacters: thinkModeResult.body.reply.trim().length
};

const imageResult = await request("/image", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    prompt: "A simple friendly flat illustration of four colorful geometric shapes arranged like a small team, plain light background, no words, no logos."
  })
});
assert.equal(
  imageResult.response.status,
  200,
  "The staging image route must complete real Workers AI image generation. Response: " +
    JSON.stringify(imageResult.body).slice(0, 500)
);
assert.equal(typeof imageResult.body.image, "string", "The image provider must return a data URL.");
assert.ok(
  imageResult.body.image.startsWith("data:image/jpeg;charset=utf-8;base64,") &&
    imageResult.body.image.length > 1000,
  "The image provider must return a non-empty encoded image."
);

const usageAfter = await request("/usage");
assert.equal(usageAfter.response.status, 200, "Usage endpoint must remain healthy after inference.");
assert.ok(
  usageAfter.body.used >= usageBefore.body.used,
  "Daily usage must not move backwards after a successful inference."
);

// Verify the actual staging Edge Function rejects new username/password
// account creation before the privileged Auth Admin create-user path.
const stagingSupabaseUrl = process.env.STAGING_SUPABASE_URL;
const stagingPublishableKey = process.env.STAGING_SUPABASE_PUBLISHABLE_KEY;
assert.equal(
  stagingSupabaseUrl,
  "https://dkpxnlfzmpbszodjfljl.supabase.co",
  "Signup probe must target only the dedicated staging Supabase project."
);
assert.ok(stagingPublishableKey?.startsWith("sb_publishable_"),
  "Staging publishable key must be provided to the signup probe.");
const signupResponse = await fetch(stagingSupabaseUrl + "/functions/v1/username-signup", {
  method: "POST",
  signal: AbortSignal.timeout(30_000),
  headers: {
    Origin: origin,
    "Content-Type": "application/json",
    apikey: stagingPublishableKey
  },
  body: JSON.stringify({})
});
const signupBody = await signupResponse.json().catch(() => ({}));
assert.equal(
  signupResponse.status,
  403,
  "The staging signup Edge Function must reject new signups. Response: " +
    JSON.stringify(signupBody).slice(0, 400)
);
assert.match(
  signupBody.error || "",
  /account creation is paused during this beta/i,
  "The staging function must return the explicit server-side signup pause message."
);



console.log(JSON.stringify({
  status: "passed",
  target: "isolated staging Worker",
  checks: ["router health", "staging D1 daily-usage read", "four real specialist greetings", "latest-message context regression", "real Qwen Think-mode inference", "real Workers AI image generation", "post-inference usage read", "server-side Worker staging configuration", "server-side staging username-signup pause"],
  greetingResults,
  contextResultSummary,
  thinkModeSummary,
  imageDataUrlCharacters: imageResult.body.image.length,
  usageBefore: usageBefore.body.used,
  usageAfter: usageAfter.body.used
}, null, 2));

// Recheck the active isolated staging deployment after the latest binding-safe Worker upload.

// One-shot real-provider rerun for the current source hash 8b6b36705708d8fb7227f4be7b26e65a15ec821e.
