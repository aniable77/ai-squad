# Combinze monthly billing scaffold

This branch prepares Stripe Checkout in **subscription** mode. It is not live and does not deploy anything.

## What's included
- `cloudflare/stripe-billing.js`: authenticated checkout route and signed Stripe webhook handler.
- `supabase/migrations/202611280001_subscriptions.sql`: private subscription-entitlement table; users can read only their own row, while clients cannot write billing state.
- This scaffold deliberately leaves the live router and production database unchanged.

## Before launch
1. An eligible adult must own/manage the Stripe account and approve pricing, tax, business details, refunds, and payout settings.
2. Create one monthly recurring Price in Stripe. Add its Price ID as the Cloudflare Worker variable `STRIPE_PRICE_ID`.
3. Add Worker secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY`. Never put these in GitHub or frontend JavaScript.
4. Apply the SQL migration to the Combinze Supabase project.
5. Mount `handleBillingRequest` into `combinze-agent-router` before its generic POST handling:
   `const billing = await handleBillingRequest(request, env, url); if (billing) return billing;`
   Keep the webhook route exempt from browser CORS assumptions; Stripe calls it server-to-server.
6. Configure the Stripe webhook endpoint as `https://combinze-agent-router.reedyjhaddon.workers.dev/billing/webhook` for:
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
7. Add a signed-in monthly-plan button in the frontend that POSTs to `/billing/checkout` with the Supabase access token, then redirects to the returned `url`.
8. Enforce entitlements server-side on paid features. Do not trust a success redirect or client-side plan label. Check for an active/trialing subscription in the router before granting paid usage.
9. Test checkout, webhook retries, cancellation, failed payment/past-due behavior, and access removal in Stripe test mode before any live deployment.

## Important implementation note
The scaffold currently stores subscription state but does **not** yet gate AI features, choose plan prices, or add pricing UI. Those require agreed plan limits/prices and a product decision about what is paid. Never deploy until the integration is tested end-to-end.
