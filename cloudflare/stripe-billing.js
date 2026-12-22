// Combinze Stripe subscription billing routes for Cloudflare Workers.
// Draft scaffold only. Do not mount or deploy until the billing gates in billing/README.md are closed.
// Required secrets: STRIPE_RESTRICTED_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY
// Required vars: STRIPE_PRICE_ID, APP_BASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
// Never expose Stripe or Supabase service-role secrets to browser code.

function billingJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function getSupabaseBaseUrl(env) {
  if (typeof env.SUPABASE_URL !== "string" || !env.SUPABASE_URL.trim()) return null;
  try {
    const parsed = new URL(env.SUPABASE_URL);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
        parsed.pathname !== "/" || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function getAppBaseUrl(env) {
  if (typeof env.APP_BASE_URL !== "string" || !env.APP_BASE_URL.trim()) return null;
  try {
    const parsed = new URL(env.APP_BASE_URL);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
        parsed.search || parsed.hash) return null;
    const basePath = parsed.pathname.replace(/\/+$/, "");
    return parsed.origin + basePath;
  } catch {
    return null;
  }
}

async function getUser(request, env) {
  const supabaseUrl = getSupabaseBaseUrl(env);
  if (!supabaseUrl || typeof env.SUPABASE_PUBLISHABLE_KEY !== "string" ||
      !env.SUPABASE_PUBLISHABLE_KEY) return null;
  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return null;
  const response = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: authorization
    }
  });
  if (!response.ok) return null;
  const user = await response.json();
  return typeof user?.id === "string" ? user : null;
}

async function createCheckoutIdempotencyKey(userId, clientKey) {
  if (typeof clientKey !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(clientKey)) {
    return null;
  }
  const digest = new Uint8Array(await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(userId + ":" + clientKey)
  ));
  const hex = Array.from(digest, value => value.toString(16).padStart(2, "0")).join("");
  return "combinze-checkout-" + hex;
}

async function callSupabaseBillingRpc(env, functionName, payload) {
  const supabaseUrl = getSupabaseBaseUrl(env);
  if (!supabaseUrl || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Billing database configuration is missing");
  }
  const response = await fetch(supabaseUrl + "/rest/v1/rpc/" + functionName, {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error("Billing customer mapping request failed");
  return response.json();
}

async function createCustomerIdempotencyKey(userId) {
  const digest = new Uint8Array(await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("combinze-customer:" + userId)
  ));
  const hex = Array.from(digest, value => value.toString(16).padStart(2, "0")).join("");
  return "combinze-customer-" + hex;
}

async function getOrCreateStripeCustomer(env, userId) {
  const existing = await callSupabaseBillingRpc(env, "get_stripe_customer_for_user", {
    p_user_id: userId
  });
  if (typeof existing === "string" && /^cus_[A-Za-z0-9]+$/.test(existing)) {
    return existing;
  }
  if (existing !== null) {
    throw new Error("Stored Stripe Customer mapping is invalid");
  }

  const customer = await stripeRequest(
    env,
    "customers",
    { "metadata[supabase_user_id]": userId },
    await createCustomerIdempotencyKey(userId)
  );
  if (typeof customer?.id !== "string" ||
      !/^cus_[A-Za-z0-9]+$/.test(customer.id) ||
      customer.metadata?.supabase_user_id !== userId) {
    throw new Error("Stripe Customer response could not be verified");
  }

  const registered = await callSupabaseBillingRpc(env, "register_stripe_customer", {
    p_user_id: userId,
    p_customer_id: customer.id
  });
  if (registered !== customer.id) {
    throw new Error("Stripe Customer mapping registration did not match");
  }
  return customer.id;
}

async function stripeRequest(env, path, params, idempotencyKey) {
  const response = await fetch("https://api.stripe.com/v1/" + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.STRIPE_RESTRICTED_KEY,
      "Stripe-Version": "2026-11-18.endive",
      "Idempotency-Key": idempotencyKey,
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
  const timestampSeconds = Number(timestamp);
  if (!timestamp || !/^\d+$/.test(timestamp) || !Number.isSafeInteger(timestampSeconds) ||
      Math.abs(Date.now() / 1000 - timestampSeconds) > 300 || !signatures.length) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + "." + rawBody))
  );
  const expected = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  return signatures.some(sig => {
    if (sig.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}

async function saveSubscription(env, event) {
  const supabaseUrl = getSupabaseBaseUrl(env);
  const subscription = event.data?.object;
  const userId = subscription?.metadata?.supabase_user_id;
  if (!supabaseUrl || !env.SUPABASE_SERVICE_ROLE_KEY ||
      typeof event.id !== "string" || !event.id ||
      typeof event.type !== "string" ||
      !Number.isSafeInteger(event.created) ||
      !userId || !subscription?.id || typeof subscription.status !== "string") {
    throw new Error("Subscription event mapping or server configuration is missing");
  }
  const payload = {
    p_event_id: event.id,
    p_event_type: event.type,
    p_event_created: event.created,
    p_user_id: userId,
    p_customer_id: typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id || null,
    p_subscription_id: subscription.id,
    p_price_id: subscription.items?.data?.[0]?.price?.id || null,
    p_status: subscription.status,
    p_current_period_end: subscription.current_period_end
      ? new Date(subscription.current_period_end * 1000).toISOString()
      : null,
    p_cancel_at_period_end: !!subscription.cancel_at_period_end
  };
  const response = await fetch(
    supabaseUrl + "/rest/v1/rpc/apply_stripe_subscription_event",
    {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(payload)
    }
  );
  if (!response.ok) throw new Error("Could not apply subscription event");
}

export async function handleBillingRequest(request, env, url) {
  const billingPath = url.pathname === "/billing/checkout" || url.pathname === "/billing/webhook";
  if (billingPath && env.STRIPE_BILLING_ENABLED !== "true") {
    return billingJson({ error: "Billing is not enabled." }, 404);
  }

  if (url.pathname === "/billing/checkout" && request.method === "POST") {
    const appBaseUrl = getAppBaseUrl(env);
    const supabaseUrl = getSupabaseBaseUrl(env);
    if (typeof env.STRIPE_RESTRICTED_KEY !== "string" ||
        !/^rk_(?:test|live)_/.test(env.STRIPE_RESTRICTED_KEY) ||
        !env.STRIPE_PRICE_ID || !appBaseUrl || !supabaseUrl ||
        !env.SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return billingJson({ error: "Monthly billing is not configured yet." }, 503);
    }
    const user = await getUser(request, env);
    if (!user) return billingJson({ error: "Sign in before choosing a plan." }, 401);
    const idempotencyKey = await createCheckoutIdempotencyKey(
      user.id,
      request.headers.get("Idempotency-Key")
    );
    if (!idempotencyKey) {
      return billingJson({ error: "A valid checkout idempotency key is required." }, 400);
    }
    const form = {
      mode: "subscription",
      "line_items[0][price]": env.STRIPE_PRICE_ID,
      "line_items[0][quantity]": "1",
      "client_reference_id": user.id,
      "metadata[supabase_user_id]": user.id,
      "subscription_data[metadata][supabase_user_id]": user.id,
      "success_url": appBaseUrl + "/?billing=success&session_id={CHECKOUT_SESSION_ID}",
      "cancel_url": appBaseUrl + "/?billing=cancelled"
    };
    try {
      const customerId = await getOrCreateStripeCustomer(env, user.id);
      form.customer = customerId;
      const session = await stripeRequest(env, "checkout/sessions", form, idempotencyKey);
      return billingJson({ url: session.url });
    } catch (error) {
      console.error("Stripe checkout creation failed", error);
      return billingJson({ error: "Could not start checkout. Please try again." }, 502);
    }
  }

  if (url.pathname === "/billing/webhook" && request.method === "POST") {
    if (!env.STRIPE_WEBHOOK_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY ||
        !getSupabaseBaseUrl(env)) {
      return billingJson({ error: "Webhook is not configured." }, 503);
    }
    const rawBody = await request.text();
    const valid = await verifyStripeSignature(
      rawBody, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET
    );
    if (!valid) return billingJson({ error: "Invalid webhook signature." }, 400);
    try {
      const event = JSON.parse(rawBody);
      if ([
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted"
      ].includes(event.type)) {
        await saveSubscription(env, event);
      }
      return billingJson({ received: true });
    } catch (error) {
      console.error("Stripe webhook processing failed", error);
      return billingJson({ error: "Webhook processing failed." }, 500);
    }
  }
  return null;
}
