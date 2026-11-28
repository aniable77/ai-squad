// Combinze Stripe monthly billing routes for Cloudflare Workers.
// Mount these routes in the existing combinze-agent-router Worker.
// Required secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY
// Required vars: STRIPE_PRICE_ID, APP_ORIGIN (https://aniable77.github.io)
// Do not expose any secret to browser code.

const SUPABASE_URL = "https://xijmhboevhtjqlirdsoc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_gIJWfjFpcTjwjDSmKiy3-Q_zqsMbJA-";
const APP_ORIGIN = "https://aniable77.github.io";

function billingJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

async function getUser(request) {
  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return null;
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization }
  });
  if (!response.ok) return null;
  const user = await response.json();
  return typeof user?.id === "string" ? user : null;
}

async function stripeRequest(env, path, params) {
  const response = await fetch("https://api.stripe.com/v1/" + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.STRIPE_SECRET_KEY,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams(params)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || "Stripe request failed");
  return data;
}

async function verifyStripeSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(",").map(x => x.split("="));
  const timestamp = parts.find(x => x[0] === "t")?.[1];
  const signatures = parts.filter(x => x[0] === "v1").map(x => x[1]);
  if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + "." + rawBody)));
  const expected = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  return signatures.some(sig => {
    if (sig.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}

async function saveSubscription(env, subscription) {
  const userId = subscription.metadata?.supabase_user_id;
  if (!userId || !subscription.id) throw new Error("Subscription metadata is missing");
  const payload = {
    user_id: userId,
    stripe_customer_id: typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id,
    stripe_subscription_id: subscription.id,
    stripe_price_id: subscription.items?.data?.[0]?.price?.id || null,
    status: subscription.status,
    current_period_end: subscription.current_period_end ? new Date(subscription.current_period_end * 1000).toISOString() : null,
    cancel_at_period_end: !!subscription.cancel_at_period_end,
    updated_at: new Date().toISOString()
  };
  const response = await fetch(SUPABASE_URL + "/rest/v1/subscriptions?on_conflict=stripe_subscription_id", {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error("Could not update subscription entitlement");
}

export async function handleBillingRequest(request, env, url) {
  if (url.pathname === "/billing/checkout" && request.method === "POST") {
    if (!env.STRIPE_SECRET_KEY || !env.STRIPE_PRICE_ID) return billingJson({ error: "Monthly billing is not configured yet." }, 503);
    const user = await getUser(request);
    if (!user) return billingJson({ error: "Sign in before choosing a plan." }, 401);
    const form = {
      mode: "subscription",
      "line_items[0][price]": env.STRIPE_PRICE_ID,
      "line_items[0][quantity]": "1",
      "client_reference_id": user.id,
      "metadata[supabase_user_id]": user.id,
      "subscription_data[metadata][supabase_user_id]": user.id,
      "success_url": APP_ORIGIN + "/?billing=success&session_id={CHECKOUT_SESSION_ID}",
      "cancel_url": APP_ORIGIN + "/?billing=cancelled"
    };
    try {
      const session = await stripeRequest(env, "checkout/sessions", form);
      return billingJson({ url: session.url });
    } catch (error) {
      console.error("Stripe checkout creation failed", error);
      return billingJson({ error: "Could not start checkout. Please try again." }, 502);
    }
  }

  if (url.pathname === "/billing/webhook" && request.method === "POST") {
    if (!env.STRIPE_WEBHOOK_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY) return billingJson({ error: "Webhook is not configured." }, 503);
    const rawBody = await request.text();
    const valid = await verifyStripeSignature(rawBody, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET);
    if (!valid) return billingJson({ error: "Invalid webhook signature." }, 400);
    try {
      const event = JSON.parse(rawBody);
      if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
        await saveSubscription(env, event.data.object);
      }
      return billingJson({ received: true });
    } catch (error) {
      console.error("Stripe webhook processing failed", error);
      return billingJson({ error: "Webhook processing failed." }, 500);
    }
  }
  return null;
}
