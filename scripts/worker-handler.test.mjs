import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const workerSource = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const { default: worker } = await import(
  "data:text/javascript;base64," + Buffer.from(workerSource).toString("base64")
);

const ORIGIN = "https://aniable77.github.io";
const BASE = "https://combinze-worker-unit.test";
const originalFetch = globalThis.fetch;
const originalError = console.error;

function makeEnv(options = {}) {
  const {
    reply = "Synthetic unit-test reply.",
    image = "c3ludGhldGljLWltYWdl",
    throwInference = false,
    emptyReply = false,
    budgetAllowed = true,
    dailyAllowed = true,
    rateAllowed = true,
    emergencyShutdown = false,
    missingAI = false,
    missingLimiter = false,
    missingUsageDb = false
  } = options;

  const aiCalls = [];
  const externalRequests = [];
  const dbCalls = [];
  const limiterCalls = [];
  let refundedBudget = false;
  const db = {
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async run() {
              dbCalls.push({ kind: "run", sql, params });
              if (sql.startsWith("UPDATE usage_daily SET estimated_usd=MAX")) {
                refundedBudget = true;
              }
              return { success: true };
            },
            async first() {
              dbCalls.push({ kind: "first", sql, params });
              if (sql.startsWith("UPDATE usage_daily SET estimated_usd=estimated_usd+")) {
                return budgetAllowed ? { estimated_usd: 0.001 } : null;
              }
              if (sql.startsWith("UPDATE account_daily_messages SET call_count")) {
                return dailyAllowed ? { call_count: 1 } : null;
              }
              if (sql.startsWith("SELECT COUNT(*) AS used FROM account_daily_messages")) {
                return { used: dailyAllowed ? 1 : 0 };
              }
              return null;
            }
          };
        }
      };
    }
  };

  const env = {
    ...(missingUsageDb ? {} : { USAGE_DB: db }),
    ...(missingLimiter ? {} : {
      CHAT_LIMITER: {
        async limit(input) {
          limiterCalls.push(input);
          return { success: rateAllowed };
        }
      },
      IMAGE_LIMITER: {
        async limit(input) {
          limiterCalls.push(input);
          return { success: rateAllowed };
        }
      }
    }),
    ...(missingAI ? {} : {
      AI: {
        async run(model, input) {
          aiCalls.push({ model, input });
          if (throwInference) throw new Error("synthetic provider failure");
          if (model === "@cf/black-forest-labs/flux-1-schnell") {
            return image ? { image } : {};
          }
          return emptyReply ? {} : { response: reply };
        }
      }
    })
  };

  return {
    env, aiCalls, externalRequests, dbCalls, limiterCalls,
    get refundedBudget() { return refundedBudget; },
    setEmergency(value) { env.__emergencyShutdown = value; }
  };
}

async function invoke(path, payload, fixture, extra = {}) {
  const oldFetch = globalThis.fetch;
  const oldError = console.error;
  globalThis.fetch = async (url, init = {}) => {
    fixture.externalRequests.push({
      url: String(url),
      apikey: init.headers?.apikey || null
    });
    if (String(url).includes("/rest/v1/app_control")) {
      return new Response(JSON.stringify([
        { emergency_shutdown: fixture.env.__emergencyShutdown ?? false }
      ]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (String(url).includes("/auth/v1/user")) {
      const status = fixture.env.__authStatus ?? 200;
      return new Response(JSON.stringify({ id: "verified-unit-user" }), {
        status, headers: { "Content-Type": "application/json" }
      });
    }
    return new Response("unexpected external request", { status: 500 });
  };
  console.error = () => {};
  try {
    const headers = {
      Origin: ORIGIN,
      "Content-Type": "application/json",
      ...(extra.headers || {})
    };
    const body = extra.rawBody ?? JSON.stringify(payload);
    const request = new Request(BASE + path, {
      method: extra.method || "POST",
      headers,
      body: extra.method === "GET" || extra.method === "OPTIONS" ? undefined : body
    });
    return await worker.fetch(request, fixture.env);
  } finally {
    globalThis.fetch = oldFetch;
    console.error = oldError;
  }
}

test("staging Worker fails closed when its Supabase environment is missing", async () => {
  const fixture = makeEnv();
  fixture.env.RUNTIME_ENV = "staging";
  const response = await invoke("/", {}, fixture, {
    method: "GET",
    headers: { Origin: "http://127.0.0.1:4173" }
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Staging Supabase and origin configuration is required/i);
  assert.equal(fixture.externalRequests.length, 0);
});

test("staging Worker uses only its configured Supabase project and allowed origin", async () => {
  const fixture = makeEnv();
  fixture.env.RUNTIME_ENV = "staging";
  fixture.env.SUPABASE_URL = "https://dkpxnlfzmpbszodjfljl.supabase.co";
  fixture.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_staging_unit_test";
  fixture.env.ALLOWED_ORIGINS = "http://127.0.0.1:4173";

  const response = await invoke("/chat", {
    agent: "thinker",
    message: "A synthetic staging-authenticated request."
  }, fixture, {
    headers: {
      Origin: "http://127.0.0.1:4173",
      Authorization: "Bearer synthetic-valid-session"
    }
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://127.0.0.1:4173");
  assert.ok(fixture.externalRequests.length >= 2);
  assert.ok(fixture.externalRequests.every(item =>
    item.url.startsWith("https://dkpxnlfzmpbszodjfljl.supabase.co/")
  ), "All staging auth and emergency-control requests must use the staging project");
  assert.ok(fixture.externalRequests.every(item =>
    item.apikey === "sb_publishable_staging_unit_test"
  ), "All staging Supabase requests must use the staging publishable key");

  const productionOrigin = await invoke("/", {}, fixture, {
    method: "GET",
    headers: { Origin: ORIGIN }
  });
  assert.equal(productionOrigin.status, 403, "The staging Worker must reject the production web origin");
});

test("GET root reports router status without needing bindings", async () => {
  const fixture = makeEnv({ missingAI: true, missingUsageDb: true, missingLimiter: true });
  const response = await invoke("/", {}, fixture, { method: "GET" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.status, "online");
  assert.equal(data.name, "Combinze Agent Router");
});

test("OPTIONS preflight permits the single configured app origin", async () => {
  const fixture = makeEnv();
  const response = await invoke("/chat", {}, fixture, { method: "OPTIONS" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("staging guard rejects production fallback URL, key, and public origin", async () => {
  const blockedConfigs = [
    {
      SUPABASE_URL: "https://xijmhboevhtjqlirdsoc.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_prod_test",
      ALLOWED_ORIGINS: "http://127.0.0.1:4173"
    },
    {
      SUPABASE_URL: "https://staging-example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_gIJWfjFpcTjwjDSmKiy3-Q_zqsMbJA-",
      ALLOWED_ORIGINS: "http://127.0.0.1:4173"
    },
    {
      SUPABASE_URL: "https://staging-example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_staging_test",
      ALLOWED_ORIGINS: "https://aniable77.github.io"
    }
  ];
  for (const bindings of blockedConfigs) {
    const fixture = makeEnv();
    Object.assign(fixture.env, { RUNTIME_ENV: "staging", ...bindings });
    const response = await invoke("/", {}, fixture, {
      method: "GET",
      headers: { Origin: "http://127.0.0.1:4173" }
    });
    assert.equal(response.status, 503, "Staging must reject any production fallback configuration");
  }

  const valid = makeEnv();
  Object.assign(valid.env, {
    RUNTIME_ENV: "staging",
    SUPABASE_URL: "https://staging-example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_staging_test",
    ALLOWED_ORIGINS: "http://127.0.0.1:4173"
  });
  const response = await invoke("/", {}, valid, {
    method: "GET",
    headers: { Origin: "http://127.0.0.1:4173" }
  });
  assert.equal(response.status, 200, "Complete isolated staging bindings should pass the safety guard");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "http://127.0.0.1:4173");
});

test("rejects disallowed browser origins before parsing requests", async () => {
  const fixture = makeEnv();
  const response = await invoke("/chat", {}, fixture, {
    headers: { Origin: "https://not-combinze.example" }
  });
  assert.equal(response.status, 403);
  assert.equal(fixture.aiCalls.length, 0);
});

test("rejects unsupported content types and oversized declared bodies", async () => {
  const fixture = makeEnv();
  const wrongType = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture, {
    headers: { "Content-Type": "text/plain" }
  });
  assert.equal(wrongType.status, 415);

  const oversized = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture, {
    headers: { "Content-Length": String(6 * 1024 * 1024 + 1) }
  });
  assert.equal(oversized.status, 413);
  assert.equal(fixture.aiCalls.length, 0);
});

test("rejects missing AI, usage database, and rate-limit protections", async () => {
  const missingAI = await invoke("/chat", { agent: "thinker", message: "hello" }, makeEnv({ missingAI: true }));
  assert.equal(missingAI.status, 503);
  assert.match((await missingAI.json()).error, /AI binding missing/i);

  const missingDb = await invoke("/chat", { agent: "thinker", message: "hello" }, makeEnv({ missingUsageDb: true }));
  assert.equal(missingDb.status, 503);

  const missingLimiter = await invoke("/chat", { agent: "thinker", message: "hello" }, makeEnv({ missingLimiter: true }));
  assert.equal(missingLimiter.status, 503);
});

test("blocks inference when emergency shutdown is enabled", async () => {
  const fixture = makeEnv({ emergencyShutdown: true });
  fixture.setEmergency(true);
  const response = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture);
  assert.equal(response.status, 503);
  assert.equal(fixture.aiCalls.length, 0);
});

test("routes all four specialists to the standard Workers AI model", async () => {
  for (const agent of ["thinker", "creator", "researcher", "builder"]) {
    const fixture = makeEnv({ reply: "A synthetic " + agent + " reply." });
    const response = await invoke("/chat", {
      agent, message: "Give one brief useful tip."
    }, fixture);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.agent, agent);
    assert.equal(data.name[0].toUpperCase() + data.name.slice(1), agent[0].toUpperCase() + agent.slice(1));
    assert.match(data.reply, new RegExp(agent));
    assert.equal(fixture.aiCalls.length, 1);
    assert.equal(fixture.aiCalls[0].model, "@cf/google/gemma-4-26b-a4b-it");
    assert.equal(fixture.aiCalls[0].input.messages.at(-1).content.at(-1).text, "Give one brief useful tip.");
  }
});

test("Think mode uses Qwen with medium reasoning effort", async () => {
  const fixture = makeEnv({ reply: "**56.** Eight groups of seven equal 56." });
  const response = await invoke("/chat", {
    agent: "thinker", message: "What is 8 times 7?", thinking: true
  }, fixture);
  assert.equal(response.status, 200);
  assert.equal(fixture.aiCalls[0].model, "@cf/qwen/qwen3.8-27b");
  assert.equal(fixture.aiCalls[0].input.reasoning_effort, "medium");
});


test("verifies a signed-in session and applies both IP and user rate limits", async () => {
  const fixture = makeEnv();
  const response = await invoke("/chat", {
    agent: "thinker", message: "A signed-in synthetic request."
  }, fixture, { headers: { Authorization: "Bearer synthetic-valid-session" } });
  assert.equal(response.status, 200);
  assert.equal(fixture.limiterCalls.length, 2);
  assert.ok(fixture.limiterCalls.some(item => String(item.key).startsWith("user:verified-unit-user")));
  assert.equal(fixture.aiCalls.length, 1);
});

test("rejects an expired signed-in session before model inference", async () => {
  const fixture = makeEnv();
  fixture.env.__authStatus = 401;
  const response = await invoke("/chat", {
    agent: "thinker", message: "This request must not reach the model."
  }, fixture, { headers: { Authorization: "Bearer synthetic-expired-session" } });
  assert.equal(response.status, 401);
  assert.equal(fixture.aiCalls.length, 0);
});

test("forwards text and image attachments as structured model content", async () => {
  const fixture = makeEnv();
  const imageData = "data:image/png;base64,c3ludGhldGlj";
  const response = await invoke("/chat", {
    agent: "creator",
    message: "Please review these files.",
    attachments: [
      { name: "brief.txt", type: "text/plain", kind: "text", data: "Keep the answer concise." },
      { name: "mock.png", type: "image/png", kind: "image", data: imageData }
    ]
  }, fixture);
  assert.equal(response.status, 200);
  const content = fixture.aiCalls[0].input.messages.at(-1).content;
  assert.equal(content[0].type, "image_url");
  assert.equal(content[0].image_url.url, imageData);
  assert.equal(content.at(-1).type, "text");
  assert.match(content.at(-1).text, /Attached file brief\.txt:/);
  assert.match(content.at(-1).text, /Keep the answer concise\./);
});

test("rejects invalid agents and blank/oversized messages", async () => {
  const fixture = makeEnv();
  const invalid = await invoke("/chat", { agent: "unknown", message: "hi" }, fixture);
  assert.equal(invalid.status, 400);

  const blank = await invoke("/chat", { agent: "thinker", message: "  " }, fixture);
  assert.equal(blank.status, 400);

  const long = await invoke("/chat", { agent: "thinker", message: "x".repeat(6001) }, fixture);
  assert.equal(long.status, 400);
  assert.equal(fixture.aiCalls.length, 0);
});

test("enforces request rate limits before inference", async () => {
  const fixture = makeEnv({ rateAllowed: false });
  const response = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture);
  assert.equal(response.status, 429);
  assert.equal(fixture.aiCalls.length, 0);
});

test("daily estimated budget blocks before model inference", async () => {
  const fixture = makeEnv({ budgetAllowed: false });
  const response = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture);
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /Daily AI budget reached/i);
  assert.equal(fixture.aiCalls.length, 0);
});

test("daily message quota rejection refunds the reserved estimated budget", async () => {
  const fixture = makeEnv({ dailyAllowed: false });
  const response = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture);
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /Daily message limit reached/i);
  assert.equal(fixture.aiCalls.length, 0);
  assert.equal(fixture.refundedBudget, true);
});

test("inference failure returns 502 and refunds estimated budget", async () => {
  const fixture = makeEnv({ throwInference: true });
  const response = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture);
  assert.equal(response.status, 502);
  assert.equal(fixture.refundedBudget, true);
});

test("empty model responses return 502 and refund estimated budget", async () => {
  const fixture = makeEnv({ emptyReply: true });
  const response = await invoke("/chat", { agent: "thinker", message: "hello" }, fixture);
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /empty response/i);
  assert.equal(fixture.refundedBudget, true);
});

test("image route validates prompts and handles a synthetic image payload", async () => {
  const fixture = makeEnv();
  const blank = await invoke("/image", { prompt: "" }, fixture);
  assert.equal(blank.status, 400);
  assert.equal(fixture.aiCalls.length, 0);

  const response = await invoke("/image", {
    prompt: "A simple synthetic test icon."
  }, fixture);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.image, "data:image/jpeg;charset=utf-8;base64," + "c3ludGhldGljLWltYWdl");
  assert.equal(fixture.aiCalls[0].model, "@cf/black-forest-labs/flux-1-schnell");
  assert.equal(fixture.refundedBudget, false);
});

test("image inference failure returns 502 and refunds estimated budget", async () => {
  const fixture = makeEnv({ throwInference: true });
  const response = await invoke("/image", { prompt: "A synthetic test image." }, fixture);
  assert.equal(response.status, 502);
  assert.equal(fixture.refundedBudget, true);
});
