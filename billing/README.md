# Combinze billing scaffold — internal draft

**Status: incomplete, not live, and not approved for deployment.** This branch is a monthly-subscription prototype only. It does not configure a Stripe account, create a Price, collect payments, deploy a Worker, or apply a database migration.

## What's included

- `cloudflare/stripe-billing.js`: signed-in Checkout Session creation and a Stripe-signature-verified webhook endpoint.
- `supabase/migrations/202611280001_subscriptions.sql`: a subscription record table with RLS; authenticated users may read only their own row, while browser clients have no write policy.
- Environment-specific configuration for the Stripe restricted API key, webhook signing secret, Supabase project, Price ID, and return URL.

## Configuration expected by the draft route

**Cloudflare Worker secrets**
- `STRIPE_RESTRICTED_KEY`: a restricted Stripe API key with only the permissions required to create Checkout Sessions. Do not use a broad secret key unless a reviewed permission requirement makes it unavoidable.
- `STRIPE_WEBHOOK_SECRET`: the endpoint signing secret.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only key used to persist subscription updates. Never expose it to the browser.

**Cloudflare Worker variables**
- `STRIPE_PRICE_ID`: the approved recurring Price ID.
- `APP_BASE_URL`: the exact HTTPS app base URL, including any path prefix, with no query or fragment. For example, the repository currently declares `https://aniable77.github.io/ai-squad` as its Pages canonical URL; the responsible operator must confirm the active production URL before configuring it. The isolated staging site uses a different host and needs separate staging values.
- `SUPABASE_URL`: the HTTPS URL for the environment's Supabase project.
- `SUPABASE_PUBLISHABLE_KEY`: the publishable key for that same Supabase project.

The route now fails closed when required configuration is absent or the configured app/Supabase URL is not HTTPS. The return URL retains the app's path prefix instead of redirecting to the domain root.

## Open implementation gaps — do not treat this scaffold as launch-ready

1. **Business model is undecided.** The current beta support page describes optional contributions as planned, while this branch implements recurring monthly subscriptions. Do not create a recurring Price or wire a checkout button until the responsible adult/operator chooses between a one-time contribution flow and a subscription product and approves the actual offer.
2. **No pricing or product catalog exists.** Plan names, benefits, price, currency, billing interval, trial policy, cancellation terms, and refund/support process have not been approved.
3. **No frontend pricing or management UI exists.** There is no plan selection screen, customer portal route, cancellation/update-payment-method flow, or clear customer self-service path.
4. **No server-side entitlement enforcement exists.** The current Worker does not gate paid features against an active subscription. A Checkout success redirect or client-visible status must never grant access.
5. **Webhook lifecycle handling is incomplete.** The current code processes only `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Before production, implement and test the appropriate `invoice.paid` and `invoice.payment_failed` handling, plus risk events the service will act on: `charge.dispute.created`, `charge.refunded`, and `radar.early_fraud_warning.created`. Do not subscribe to unrelated events.
6. **Customer-to-user mapping needs a stronger ownership record.** The current webhook writes the Supabase user UUID from subscription metadata. Before production, create and verify an explicit Stripe Customer ID ↔ Supabase user mapping from the authenticated Checkout flow, then resolve subscription and risk events through the Stripe Customer/resource graph. Metadata should not be the sole authority for ownership.
7. **Checkout retry/deduplication needs review.** Test rapid repeated clicks, network timeouts, Stripe retries, duplicate and out-of-order webhook delivery, and reconciliation after a failed database write.
8. **Tax is not configured.** Have the adult operator review tax obligations and registrations. Do not enable Stripe Tax automatic collection until the applicable Stripe Tax setup and active registrations are verified; configure Product tax codes and Price tax behavior as required.
9. **No isolated billing acceptance tests are included yet.** The route, migration, RLS, webhook signature/replay behavior, payment failure, cancellation, refunds, disputes, and access removal need automated and manual acceptance tests in a dedicated Stripe sandbox and isolated staging backend.

## Required review sequence before any launch

1. A responsible adult/operator must own and manage the Stripe merchant account and approve the business details, offer, pricing, refunds, customer support, tax registrations, and payout configuration. The minor developer must not independently activate payment collection or accept legal/financial commitments.
2. Use a dedicated Stripe **sandbox** for development and CI, with separate keys and webhook signing secrets from any production environment. Do not use live mode for acceptance tests.
3. Configure the isolated staging Worker with the staging Supabase project and a staging app URL. Apply and verify the migration only in staging first.
4. Implement the missing Customer mapping, webhook lifecycle/risk handlers, customer portal, and server-side entitlement checks.
5. Test paid, unpaid/incomplete, active, past-due, canceled, refunded, disputed, duplicate-event, and recovery/reconciliation paths.
6. Review the public pricing, subscription terms, privacy disclosures, cancellation/refund policy, and age/audience requirements with the responsible adult/operator and qualified reviewers.
7. Only after staging acceptance and written operator authorization should any production migration, Worker configuration, webhook registration, or payment activation be considered.

## Stripe integration references used for this review

- Use Billing APIs with Checkout Sessions for recurring subscriptions.
- Use Stripe Customer Portal for self-service subscription management.
- Always verify webhook signatures; webhooks are required for subscription lifecycle and asynchronous events.
- Prefer restricted API keys with least-privilege permissions, stored only as Worker secrets.
- Consider Stripe Tax for US/EU sales. Tax collection does not work merely by setting an automatic-tax flag; the account also needs applicable active registrations.

**No live Stripe account, product, price, customer, subscription, payment, production Worker, production Supabase database, or production secret was modified during this review.**
