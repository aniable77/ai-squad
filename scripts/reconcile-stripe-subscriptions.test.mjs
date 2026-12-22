import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { reconcilePendingStripeSubscriptions } from "./reconcile-stripe-subscriptions.mjs";

const baseEnv = {
  STRIPE_RESTRICTED_KEY: "rk_test_mock",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-mock",
  SUPABASE_URL: "https://project.example.supabase.co"
};

function stripeSubscription(overrides = {}) {
  return {
    id: "sub_mock123",
    customer: "cus_mock123",
    metadata: { supabase_user_id: "user-123" },
    status: "active",
    current_period_end: 1800000000,
    cancel_at_period_end: false,
    items: { data: [{ price: { id: "price_mock123" } }] },
    ...overrides
  };
}

test("reconciliation defaults to read-only and never calls the write RPC", async () => {
  const calls = [];
  const result = await reconcilePendingStripeSubscriptions({
    env: baseEnv,
    now: () => new Date("2026-12-22T05:00:00.000Z"),
    fetchImpl: async (input, init = {}) => {
      const url = String(input);
      calls.push({ url, method: init.method || "GET" });
      if (url.endsWith("/rpc/list_pending_stripe_subscription_reconciliations")) {
        return new Response(JSON.stringify([
          { stripe_subscription_id: "sub_mock123", pending_event_count: 2, latest_event_created: 1800000000 }
        ]), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url === "https://api.stripe.com/v1/subscriptions/sub_mock123") {
        assert.equal(init.headers.Authorization, "Bearer rk_test_mock");
        return new Response(JSON.stringify(stripeSubscription()), {
          status: 200, headers: { "Content-Type": "application/json" }
        });
      }
      throw new Error("Unexpected request: " + url);
    }
  });
  assert.deepEqual(result, {
    pendingSubscriptions: 1,
    snapshotsRetrieved: 1,
    snapshotsApplied: 0,
    snapshotsDeferred: 0,
    mode: "dry-run"
  });
  assert.equal(calls.some(call => call.url.endsWith("/rpc/reconcile_stripe_subscription_snapshot")), false);
});

test("apply mode requires explicit operator approval before making requests", async () => {
  let fetchCalled = false;
  await assert.rejects(
    reconcilePendingStripeSubscriptions({
      env: baseEnv,
      apply: true,
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error("must not be called");
      }
    }),
    /BILLING_RECONCILIATION_APPROVED=true/
  );
  assert.equal(fetchCalled, false);
});

test("approved apply mode reads every snapshot then calls the restricted reconciliation RPC", async () => {
  const calls = [];
  const result = await reconcilePendingStripeSubscriptions({
    env: { ...baseEnv, BILLING_RECONCILIATION_APPROVED: "true" },
    apply: true,
    now: () => new Date("2026-12-22T05:00:00.000Z"),
    fetchImpl: async (input, init = {}) => {
      const url = String(input);
      calls.push({ url, method: init.method || "GET", body: init.body });
      if (url.endsWith("/rpc/list_pending_stripe_subscription_reconciliations")) {
        return new Response(JSON.stringify([
          { stripe_subscription_id: "sub_mock123", pending_event_count: 2, latest_event_created: 1800000000 }
        ]), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url === "https://api.stripe.com/v1/subscriptions/sub_mock123") {
        return new Response(JSON.stringify(stripeSubscription()), {
          status: 200, headers: { "Content-Type": "application/json" }
        });
      }
      if (url.endsWith("/rpc/reconcile_stripe_subscription_snapshot")) {
        assert.equal(init.headers.Authorization, "Bearer service-role-mock");
        const payload = JSON.parse(init.body);
        assert.equal(payload.p_user_id, "user-123");
        assert.equal(payload.p_customer_id, "cus_mock123");
        assert.equal(payload.p_subscription_id, "sub_mock123");
        assert.equal(payload.p_status, "active");
        assert.equal(payload.p_price_id, "price_mock123");
        assert.equal(payload.p_snapshot_retrieved_at, "2026-12-22T05:00:00.000Z");
        return new Response(JSON.stringify("reconciled"), {
          status: 200, headers: { "Content-Type": "application/json" }
        });
      }
      throw new Error("Unexpected request: " + url);
    }
  });
  assert.deepEqual(result, {
    pendingSubscriptions: 1,
    snapshotsRetrieved: 1,
    snapshotsApplied: 1,
    snapshotsDeferred: 0,
    mode: "apply"
  });
  assert.equal(calls[0].url.endsWith("/rpc/list_pending_stripe_subscription_reconciliations"), true);
  assert.equal(calls[1].method, "GET");
  assert.equal(calls[2].url.endsWith("/rpc/reconcile_stripe_subscription_snapshot"), true);
});

test("approved apply defers a snapshot when webhook state is newer or same-second ambiguous", async () => {
  const calls = [];
  const result = await reconcilePendingStripeSubscriptions({
    env: { ...baseEnv, BILLING_RECONCILIATION_APPROVED: "true" },
    apply: true,
    fetchImpl: async (input, init = {}) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/rpc/list_pending_stripe_subscription_reconciliations")) {
        return new Response(JSON.stringify([
          { stripe_subscription_id: "sub_mock123", pending_event_count: 1, latest_event_created: 1800000000 }
        ]), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url === "https://api.stripe.com/v1/subscriptions/sub_mock123") {
        return new Response(JSON.stringify(stripeSubscription()), {
          status: 200, headers: { "Content-Type": "application/json" }
        });
      }
      if (url.endsWith("/rpc/reconcile_stripe_subscription_snapshot")) {
        return new Response(JSON.stringify("snapshot_ambiguous_with_pending_event"), {
          status: 200, headers: { "Content-Type": "application/json" }
        });
      }
      throw new Error("Unexpected request: " + url);
    }
  });
  assert.deepEqual(result, {
    pendingSubscriptions: 1,
    snapshotsRetrieved: 1,
    snapshotsApplied: 0,
    snapshotsDeferred: 1,
    mode: "apply"
  });
  assert.equal(calls.some(url => url.endsWith("/rpc/reconcile_stripe_subscription_snapshot")), true);
});

test("reconciliation rejects snapshots without a valid Customer/user mapping before writes", async () => {
  let writeCalled = false;
  await assert.rejects(
    reconcilePendingStripeSubscriptions({
      env: { ...baseEnv, BILLING_RECONCILIATION_APPROVED: "true" },
      apply: true,
      fetchImpl: async input => {
        const url = String(input);
        if (url.endsWith("/rpc/list_pending_stripe_subscription_reconciliations")) {
          return new Response(JSON.stringify([
            { stripe_subscription_id: "sub_mock123", pending_event_count: 1, latest_event_created: 1800000000 }
          ]), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url === "https://api.stripe.com/v1/subscriptions/sub_mock123") {
          return new Response(JSON.stringify(stripeSubscription({
            metadata: { supabase_user_id: "" }
          })), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.endsWith("/rpc/reconcile_stripe_subscription_snapshot")) writeCalled = true;
        throw new Error("Unexpected request: " + url);
      }
    }),
    /missing its mapped Customer or Combinze user metadata/
  );
  assert.equal(writeCalled, false);
});

test("reconciliation fails closed when an RPC or Stripe read fails", async () => {
  await assert.rejects(
    reconcilePendingStripeSubscriptions({
      env: baseEnv,
      fetchImpl: async input => {
        const url = String(input);
        if (url.endsWith("/rpc/list_pending_stripe_subscription_reconciliations")) {
          return new Response("denied", { status: 403 });
        }
        throw new Error("Unexpected request: " + url);
      }
    }),
    /Supabase reconciliation RPC failed/
  );
});

test("reconciliation migration uses balanced PL/pgSQL dollar-quoted function bodies", async () => {
  const sql = await readFile(
    new URL("../supabase/migrations/202612220004_stripe_webhook_reconciliation.sql", import.meta.url),
    "utf8"
  );
  assert.equal((sql.match(/\\bas\\s+\\$\\$/gmi) || []).length, 3);
  assert.equal((sql.match(/^\\$\\$;$/gm) || []).length, 3);
  assert.doesNotMatch(sql, /^as \\$$/m);
  assert.doesNotMatch(sql, /^\\$;$/m);
});
