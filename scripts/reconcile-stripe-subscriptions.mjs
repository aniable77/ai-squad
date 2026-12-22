import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const STRIPE_API_VERSION = "2026-11-18.endive";

function requiredEnv(env, name) {
  const value = env[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Missing required environment variable: " + name);
  }
  return value.trim();
}

function getSupabaseOrigin(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
      parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("SUPABASE_URL must be an HTTPS project origin without a path");
  }
  return parsed.origin;
}

async function postSupabaseRpc(fetchImpl, supabaseOrigin, serviceRoleKey, name, payload) {
  const response = await fetchImpl(supabaseOrigin + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      Authorization: "Bearer " + serviceRoleKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error("Supabase reconciliation RPC failed: " + name + " (HTTP " + response.status + ")");
  }
  return response.json();
}

function normalizeSubscriptionSnapshot(subscription, expectedSubscriptionId, retrievedAt) {
  if (!subscription || subscription.id !== expectedSubscriptionId ||
      typeof subscription.status !== "string" || !subscription.status) {
    throw new Error("Stripe returned an invalid subscription snapshot");
  }
  const customerId = typeof subscription.customer === "string"
    ? subscription.customer
    : subscription.customer?.id;
  const userId = subscription.metadata?.supabase_user_id;
  if (typeof customerId !== "string" || !/^cus_[A-Za-z0-9]+$/.test(customerId) ||
      typeof userId !== "string" || !userId) {
    throw new Error("Stripe subscription is missing its mapped Customer or Combinze user metadata");
  }

  const currentPeriodEnd = Number.isSafeInteger(subscription.current_period_end)
    ? new Date(subscription.current_period_end * 1000).toISOString()
    : null;
  const firstPriceId = subscription.items?.data?.[0]?.price?.id;
  return {
    p_user_id: userId,
    p_customer_id: customerId,
    p_subscription_id: subscription.id,
    p_price_id: typeof firstPriceId === "string" ? firstPriceId : null,
    p_status: subscription.status,
    p_current_period_end: currentPeriodEnd,
    p_cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    p_snapshot_retrieved_at: retrievedAt
  };
}

/**
 * Retrieves canonical subscription snapshots for pending stale/ambiguous events.
 * By default this is read-only. Applying snapshots requires both apply=true and
 * BILLING_RECONCILIATION_APPROVED=true in the operator's environment.
 */
export async function reconcilePendingStripeSubscriptions({
  env = process.env,
  fetchImpl = globalThis.fetch,
  apply = false,
  now = () => new Date()
} = {}) {
  if (apply && env.BILLING_RECONCILIATION_APPROVED !== "true") {
    throw new Error("Applying reconciliation requires BILLING_RECONCILIATION_APPROVED=true");
  }
  if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required");

  const stripeKey = requiredEnv(env, "STRIPE_RESTRICTED_KEY");
  if (!/^rk_(?:test|live)_[A-Za-z0-9_]+$/.test(stripeKey)) {
    throw new Error("STRIPE_RESTRICTED_KEY must be a restricted Stripe key");
  }
  const serviceRoleKey = requiredEnv(env, "SUPABASE_SERVICE_ROLE_KEY");
  const supabaseOrigin = getSupabaseOrigin(requiredEnv(env, "SUPABASE_URL"));

  const pending = await postSupabaseRpc(
    fetchImpl,
    supabaseOrigin,
    serviceRoleKey,
    "list_pending_stripe_subscription_reconciliations",
    {}
  );
  if (!Array.isArray(pending)) {
    throw new Error("Pending reconciliation RPC returned an invalid response");
  }
  const uniqueIds = [...new Set(pending.map(row => row?.stripe_subscription_id))];
  if (uniqueIds.some(id => typeof id !== "string" || !/^sub_[A-Za-z0-9]+$/.test(id))) {
    throw new Error("Pending reconciliation list contained an invalid Stripe subscription ID");
  }

  // Fetch and validate every snapshot before making any database writes.
  const snapshots = [];
  for (const subscriptionId of uniqueIds) {
    const response = await fetchImpl(
      "https://api.stripe.com/v1/subscriptions/" + encodeURIComponent(subscriptionId),
      {
        method: "GET",
        headers: {
          Authorization: "Bearer " + stripeKey,
          "Stripe-Version": STRIPE_API_VERSION
        }
      }
    );
    if (!response.ok) {
      throw new Error("Stripe subscription read failed (HTTP " + response.status + ")");
    }
    const subscription = await response.json();
    snapshots.push(normalizeSubscriptionSnapshot(
      subscription,
      subscriptionId,
      now().toISOString()
    ));
  }

  let appliedCount = 0;
  let deferredCount = 0;
  if (apply) {
    for (const snapshot of snapshots) {
      const result = await postSupabaseRpc(
        fetchImpl,
        supabaseOrigin,
        serviceRoleKey,
        "reconcile_stripe_subscription_snapshot",
        snapshot
      );
      if (result === "reconciled") {
        appliedCount++;
      } else if ([
        "older_snapshot_ignored",
        "snapshot_older_or_ambiguous_than_webhook",
        "snapshot_ambiguous_with_pending_event"
      ].includes(result)) {
        deferredCount++;
      } else {
        throw new Error("Unexpected subscription reconciliation result");
      }
    }
  }

  return {
    pendingSubscriptions: uniqueIds.length,
    snapshotsRetrieved: snapshots.length,
    snapshotsApplied: appliedCount,
    snapshotsDeferred: deferredCount,
    mode: apply ? "apply" : "dry-run"
  };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const result = await reconcilePendingStripeSubscriptions({ apply });
  console.log(
    "Stripe subscription reconciliation " + result.mode + ": " +
    result.pendingSubscriptions + " pending, " +
    result.snapshotsRetrieved + " snapshots retrieved, " +
    result.snapshotsApplied + " snapshots applied, " +
    result.snapshotsDeferred + " deferred for a newer/ambiguous webhook."
  );
  if (!apply) {
    console.log("Read-only dry run. No subscription or event-ledger rows were changed.");
    console.log("Use --apply only after the responsible operator approves the target environment.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error("Stripe subscription reconciliation failed:", error.message);
    process.exitCode = 1;
  });
}
