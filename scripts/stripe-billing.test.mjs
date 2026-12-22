import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { handleBillingRequest } from "../cloudflare/stripe-billing.js";

const baseEnv = {
  STRIPE_BILLING_ENABLED: "true",
  STRIPE_RESTRICTED_KEY: "rk_test_mock",
  STRIPE_WEBHOOK_SECRET: "webhook-secret-mock",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-mock",
  STRIPE_PRICE_ID: "price-test-mock",
  APP_BASE_URL: "https://app.example.test/ai-squad/",
  SUPABASE_URL: "https://project.example.supabase.co/",
  SUPABASE_PUBLISHABLE_KEY: "publishable-key-mock"
};

test("checkout and webhook routes stay disabled without explicit operator enablement", async () => {
  let fetchCalled = false;
  await withFetch(async () => {
    fetchCalled = true;
    throw new Error("disabled billing must not call external services");
  }, async () => {
    const disabledEnv = { ...baseEnv, STRIPE_BILLING_ENABLED: "false" };
    const missingFlagEnv = { ...baseEnv };
    delete missingFlagEnv.STRIPE_BILLING_ENABLED;

    for (const env of [disabledEnv, missingFlagEnv]) {
      const checkout = new Request("https://worker.example/billing/checkout", { method: "POST" });
      const webhook = new Request("https://worker.example/billing/webhook", { method: "POST" });
      const checkoutResponse = await handleBillingRequest(checkout, env, new URL(checkout.url));
      const webhookResponse = await handleBillingRequest(webhook, env, new URL(webhook.url));
      assert.equal(checkoutResponse.status, 404);
      assert.equal(webhookResponse.status, 404);
    }
    assert.equal(fetchCalled, false);
  });
});

async function withFetch(mockFetch, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("checkout fails closed when required configuration is missing", async () => {
  let fetchCalled = false;
  await withFetch(async () => {
    fetchCalled = true;
    throw new Error("network should not be called");
  }, async () => {
    const request = new Request("https://worker.example/billing/checkout", { method: "POST" });
    const response = await handleBillingRequest(
      request,
      { ...baseEnv, APP_BASE_URL: "" },
      new URL(request.url)
    );
    assert.equal(response.status, 503);
    assert.equal(fetchCalled, false);
  });
});

test("checkout rejects non-HTTPS app and Supabase URLs before network access", async () => {
  let fetchCalled = false;
  await withFetch(async () => {
    fetchCalled = true;
    throw new Error("network should not be called");
  }, async () => {
    const request = new Request("https://worker.example/billing/checkout", { method: "POST" });
    const badApp = await handleBillingRequest(
      request,
      { ...baseEnv, APP_BASE_URL: "http://app.example.test/ai-squad" },
      new URL(request.url)
    );
    const badSupabase = await handleBillingRequest(
      request,
      { ...baseEnv, SUPABASE_URL: "http://project.example.supabase.co" },
      new URL(request.url)
    );
    assert.equal(badApp.status, 503);
    assert.equal(badSupabase.status, 503);
    assert.equal(fetchCalled, false);
  });
});

test("checkout creates and persists one authenticated Stripe Customer before hosted Checkout", async () => {
  let stripeRequest = null;
  let customerRequest = null;
  let registeredMapping = null;
  await withFetch(async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      assert.equal(init.headers.Authorization, "Bearer user-access-token");
      return new Response(JSON.stringify({ id: "user-123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.endsWith("/rpc/get_stripe_customer_for_user")) {
      assert.deepEqual(JSON.parse(init.body), { p_user_id: "user-123" });
      return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url === "https://api.stripe.com/v1/customers") {
      customerRequest = { headers: init.headers, body: new URLSearchParams(init.body) };
      return new Response(JSON.stringify({
        id: "cus_mock123",
        metadata: { supabase_user_id: "user-123" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.endsWith("/rpc/register_stripe_customer")) {
      registeredMapping = JSON.parse(init.body);
      return new Response(JSON.stringify("cus_mock123"), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      stripeRequest = { headers: init.headers, body: new URLSearchParams(init.body) };
      return new Response(JSON.stringify({ url: "https://checkout.stripe.test/session/mock" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("Unexpected mocked fetch URL: " + url);
  }, async () => {
    const request = new Request("https://worker.example/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer user-access-token",
        "Idempotency-Key": "checkout-attempt-1234567890"
      }
    });
    const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { url: "https://checkout.stripe.test/session/mock" });
  });

  assert.ok(customerRequest, "a Stripe Customer should be created after Supabase authentication");
  assert.equal(customerRequest.headers.Authorization, "Bearer rk_test_mock");
  assert.match(customerRequest.headers["Idempotency-Key"], /^combinze-customer-[a-f0-9]{64}$/);
  assert.equal(customerRequest.body.get("metadata[supabase_user_id]"), "user-123");
  assert.deepEqual(registeredMapping, { p_user_id: "user-123", p_customer_id: "cus_mock123" });
  assert.ok(stripeRequest, "Stripe Checkout request should follow the persisted customer mapping");
  assert.equal(stripeRequest.headers.Authorization, "Bearer rk_test_mock");
  assert.equal(stripeRequest.headers["Stripe-Version"], "2026-11-18.endive");
  const expectedDigest = new Uint8Array(await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("user-123:checkout-attempt-1234567890")
  ));
  const expectedKey = "combinze-checkout-" +
    Array.from(expectedDigest, value => value.toString(16).padStart(2, "0")).join("");
  assert.equal(stripeRequest.headers["Idempotency-Key"], expectedKey);
  assert.equal(stripeRequest.body.get("customer"), "cus_mock123");
  assert.equal(stripeRequest.body.get("mode"), "subscription");
  assert.equal(
    stripeRequest.body.get("success_url"),
    "https://app.example.test/ai-squad/?billing=success&session_id={CHECKOUT_SESSION_ID}"
  );
  assert.equal(stripeRequest.body.get("cancel_url"), "https://app.example.test/ai-squad/?billing=cancelled");
  assert.equal(stripeRequest.body.has("integration_identifier"), false);
  assert.equal(stripeRequest.body.has("payment_method_types"), false);
});

test("checkout retry recovers the same Customer after mapping persistence fails once", async () => {
  let customerCreateCalls = 0;
  let registerCalls = 0;
  let customerIdempotencyKey = null;
  let checkoutCalls = 0;
  await withFetch(async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "user-123" }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (url.endsWith("/rpc/get_stripe_customer_for_user")) {
      return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url === "https://api.stripe.com/v1/customers") {
      customerCreateCalls++;
      if (customerIdempotencyKey === null) {
        customerIdempotencyKey = init.headers["Idempotency-Key"];
      } else {
        assert.equal(init.headers["Idempotency-Key"], customerIdempotencyKey);
      }
      return new Response(JSON.stringify({
        id: "cus_retry123",
        metadata: { supabase_user_id: "user-123" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.endsWith("/rpc/register_stripe_customer")) {
      registerCalls++;
      if (registerCalls === 1) return new Response("temporary failure", { status: 503 });
      return new Response(JSON.stringify("cus_retry123"), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      checkoutCalls++;
      return new Response(JSON.stringify({ url: "https://checkout.stripe.test/session/recovered" }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("Unexpected mocked fetch URL: " + url);
  }, async () => {
    const makeRequest = () => new Request("https://worker.example/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer user-access-token",
        "Idempotency-Key": "checkout-attempt-recover-123"
      }
    });
    const first = await handleBillingRequest(
      makeRequest(), baseEnv, new URL("https://worker.example/billing/checkout")
    );
    assert.equal(first.status, 502);
    const retry = await handleBillingRequest(
      makeRequest(), baseEnv, new URL("https://worker.example/billing/checkout")
    );
    assert.equal(retry.status, 200);
  });
  assert.equal(customerCreateCalls, 2);
  assert.equal(registerCalls, 2);
  assert.equal(checkoutCalls, 1);
  assert.match(customerIdempotencyKey, /^combinze-customer-[a-f0-9]{64}$/);
});

test("checkout reuses an existing durable Stripe Customer mapping", async () => {
  let customerCreateCalled = false;
  let stripeRequest = null;
  await withFetch(async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "user-123" }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (url.endsWith("/rpc/get_stripe_customer_for_user")) {
      return new Response(JSON.stringify("cus_existing123"), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (url === "https://api.stripe.com/v1/customers") {
      customerCreateCalled = true;
      throw new Error("an existing mapping must be reused");
    }
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      stripeRequest = new URLSearchParams(init.body);
      return new Response(JSON.stringify({ url: "https://checkout.stripe.test/session/existing" }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("Unexpected mocked fetch URL: " + url);
  }, async () => {
    const request = new Request("https://worker.example/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer user-access-token",
        "Idempotency-Key": "checkout-attempt-existing-123"
      }
    });
    const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
    assert.equal(response.status, 200);
  });
  assert.equal(customerCreateCalled, false);
  assert.equal(stripeRequest.get("customer"), "cus_existing123");
});

test("checkout rejects missing or malformed idempotency keys before creating a Stripe session", async () => {
  let stripeCalled = false;
  await withFetch(async input => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "user-123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    stripeCalled = true;
    throw new Error("Stripe must not be called without a valid idempotency key");
  }, async () => {
    for (const key of [null, "short", "contains spaces and is too long"]) {
      const headers = { Authorization: "Bearer user-access-token" };
      if (key !== null) headers["Idempotency-Key"] = key;
      const request = new Request("https://worker.example/billing/checkout", {
        method: "POST",
        headers
      });
      const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
      assert.equal(response.status, 400);
    }
  });
  assert.equal(stripeCalled, false);
});

test("checkout returns 401 when Supabase does not authenticate the bearer token", async () => {
  await withFetch(async input => {
    assert.ok(String(input).endsWith("/auth/v1/user"));
    return new Response(JSON.stringify({ message: "invalid token" }), { status: 401 });
  }, async () => {
    const request = new Request("https://worker.example/billing/checkout", {
      method: "POST",
      headers: { Authorization: "Bearer invalid-token" }
    });
    const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
    assert.equal(response.status, 401);
  });
});

test("webhook rejects an invalid signature without writing to Supabase", async () => {
  let fetchCalled = false;
  await withFetch(async () => {
    fetchCalled = true;
    throw new Error("invalid webhook must not write");
  }, async () => {
    const request = new Request("https://worker.example/billing/webhook", {
      method: "POST",
      headers: { "Stripe-Signature": "t=1,v1=invalid" },
      body: JSON.stringify({ type: "customer.subscription.updated", data: { object: {} } })
    });
    const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
    assert.equal(response.status, 400);
    assert.equal(fetchCalled, false);
  });
});

test("webhook verifies the signature before storing a subscription update", async () => {
  const rawBody = JSON.stringify({
    id: "evt-mock-123",
    type: "customer.subscription.updated",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: "sub-mock-123",
        customer: "cus_mock123",
        metadata: { supabase_user_id: "user-123" },
        status: "active",
        current_period_end: 1800000000,
        cancel_at_period_end: false,
        items: { data: [{ price: { id: "price-test-mock" } }] }
      }
    }
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(baseEnv.STRIPE_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(timestamp + "." + rawBody))
  );
  const signature = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  let savedPayload = null;

  await withFetch(async (input, init = {}) => {
    const url = String(input);
    assert.equal(url, "https://project.example.supabase.co/rest/v1/rpc/apply_stripe_subscription_event");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer service-role-mock");
    savedPayload = JSON.parse(init.body);
    return new Response(null, { status: 204 });
  }, async () => {
    const request = new Request("https://worker.example/billing/webhook", {
      method: "POST",
      headers: { "Stripe-Signature": `t=${timestamp},v1=${signature}` },
      body: rawBody
    });
    const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { received: true });
  });

  assert.equal(savedPayload.p_event_id, "evt-mock-123");
  assert.equal(savedPayload.p_event_type, "customer.subscription.updated");
  assert.equal(savedPayload.p_user_id, "user-123");
  assert.equal(savedPayload.p_customer_id, "cus_mock123");
  assert.equal(savedPayload.p_subscription_id, "sub-mock-123");
  assert.equal(savedPayload.p_status, "active");
});


test("subscription migration explicitly limits table grants", () => {
  const migrationPath = fileURLToPath(
    new URL("../supabase/migrations/202611280001_subscriptions.sql", import.meta.url)
  );
  const migration = readFileSync(migrationPath, "utf8");
  assert.match(
    migration,
    /revoke all on table public\.subscriptions from public, anon, authenticated, service_role;/i
  );
  assert.match(migration, /grant select on table public\.subscriptions to authenticated;/i);
  assert.match(
    migration,
    /grant select, insert, update on table public\.subscriptions to service_role;/i
  );
  assert.doesNotMatch(migration, /grant [^;]*(?:insert|update|delete|truncate)[^;]* to (?:public|anon|authenticated)\s*;/i);
  assert.match(migration, /alter table public\.subscriptions enable row level security;/i);
  assert.match(migration, /create policy/i);
  assert.match(
    migration,
    /for select\s+to authenticated\s+using\s*\(\s*auth\.uid\(\)\s*=\s*user_id\s*\)/i
  );
  const ledgerPath = fileURLToPath(
    new URL("../supabase/migrations/202612220001_stripe_webhook_event_ledger.sql", import.meta.url)
  );
  const ledger = readFileSync(ledgerPath, "utf8");
  assert.match(ledger, /create table if not exists public\.stripe_webhook_events/i);
  assert.match(ledger, /stripe_event_id text primary key/i);
  assert.match(ledger, /on conflict \(stripe_event_id\) do nothing/i);
  assert.match(ledger, /create or replace function public\.apply_stripe_subscription_event/i);
  assert.match(ledger, /revoke all on function public\.apply_stripe_subscription_event/i);
  assert.match(ledger, /grant execute on function public\.apply_stripe_subscription_event/i);
  assert.match(ledger, /alter table public\.stripe_webhook_events enable row level security/i);
  const orderingPath = fileURLToPath(
    new URL("../supabase/migrations/202612220002_stripe_webhook_ordering.sql", import.meta.url)
  );
  const ordering = readFileSync(orderingPath, "utf8");
  assert.match(ordering, /stripe_event_created bigint/i);
  assert.match(ordering, /outcome text not null default 'received'/i);
  assert.match(ordering, /pg_advisory_xact_lock/i);
  assert.match(ordering, /p_event_created < latest_event_created/i);
  assert.match(ordering, /p_event_created = latest_event_created/i);
  assert.match(ordering, /needs_reconciliation/i);
  const customerMappingPath = fileURLToPath(
    new URL("../supabase/migrations/202612220003_stripe_customer_mapping.sql", import.meta.url)
  );
  const customerMapping = readFileSync(customerMappingPath, "utf8");
  assert.match(customerMapping, /create table if not exists public\.stripe_customer_accounts/i);
  assert.match(customerMapping, /user_id uuid primary key/i);
  assert.match(customerMapping, /stripe_customer_id text not null unique/i);
  assert.match(customerMapping, /revoke all on table public\.stripe_customer_accounts/i);
  assert.match(customerMapping, /create or replace function public\.get_stripe_customer_for_user/i);
  assert.match(customerMapping, /create or replace function public\.register_stripe_customer/i);
  assert.match(customerMapping, /grant execute on function public\.get_stripe_customer_for_user\(uuid\) to service_role/i);
  assert.match(customerMapping, /grant execute on function public\.register_stripe_customer\(uuid, text\) to service_role/i);
  assert.match(customerMapping, /Stripe Customer ownership mapping does not match this event/i);
  assert.match(customerMapping, /Subscription ownership cannot be reassigned/i);
  const reconciliationPath = fileURLToPath(
    new URL("../supabase/migrations/202612220004_stripe_webhook_reconciliation.sql", import.meta.url)
  );
  const reconciliation = readFileSync(reconciliationPath, "utf8");
  assert.match(reconciliation, /stripe_snapshot_retrieved_at timestamptz/i);
  assert.match(reconciliation, /reconciled_at timestamptz/i);
  assert.match(reconciliation, /list_pending_stripe_subscription_reconciliations/i);
  assert.match(reconciliation, /reconcile_stripe_subscription_snapshot/i);
  assert.match(reconciliation, /Stripe Customer ownership mapping does not match this snapshot/i);
  assert.match(reconciliation, /older_snapshot_ignored/i);
  assert.match(reconciliation, /create or replace function public\.apply_stripe_subscription_event/i);
  assert.match(reconciliation, /stripe_snapshot_retrieved_at/i);
  assert.match(reconciliation, /p_event_created < snapshot_floor/i);
  assert.match(reconciliation, /p_event_created = snapshot_floor/i);
  assert.match(reconciliation, /latest_event_created >= snapshot_floor/i);
  assert.match(reconciliation, /event_created < snapshot_floor/i);
  assert.match(reconciliation, /snapshot_ambiguous_with_pending_event/i);
  assert.match(reconciliation, /grant execute on function public\.reconcile_stripe_subscription_snapshot/i);
});


test("checkout rejects a non-restricted Stripe key before network access", async () => {
  let fetchCalled = false;
  await withFetch(async () => {
    fetchCalled = true;
    throw new Error("network should not be called");
  }, async () => {
    const request = new Request("https://worker.example/billing/checkout", { method: "POST" });
    const response = await handleBillingRequest(
      request,
      { ...baseEnv, STRIPE_RESTRICTED_KEY: "sk_test_not-allowed" },
      new URL(request.url)
    );
    assert.equal(response.status, 503);
    assert.equal(fetchCalled, false);
  });
});

test("webhook rejects a malformed timestamp before doing any write", async () => {
  let fetchCalled = false;
  await withFetch(async () => {
    fetchCalled = true;
    throw new Error("malformed timestamp must not write");
  }, async () => {
    const request = new Request("https://worker.example/billing/webhook", {
      method: "POST",
      headers: { "Stripe-Signature": "t=not-a-number,v1=invalid" },
      body: JSON.stringify({ type: "customer.subscription.updated", data: { object: {} } })
    });
    const response = await handleBillingRequest(request, baseEnv, new URL(request.url));
    assert.equal(response.status, 400);
    assert.equal(fetchCalled, false);
  });
});
