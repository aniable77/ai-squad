# Combinze billing scaffold — internal draft

**Status: incomplete, not live, and not approved for deployment.** This branch is a monthly-subscription prototype only. It does not configure a Stripe account, create a Price, collect payments, deploy a Worker, or apply a database migration. Both billing routes return 404 unless the explicit Worker variable `STRIPE_BILLING_ENABLED` is exactly `true`; missing/false values keep Checkout and the webhook disabled even if other secrets are present.

## Current refreshed-draft status — 2026-12-22

The current-main draft adds user-bound Checkout idempotency, a durable Stripe Customer ↔ Supabase user mapping, webhook event-ID deduplication, and conservative ordering protection. The Worker source remains a standalone module and is not mounted by the production router. The feature remains a draft; no payment objects, real customers, live webhook endpoints, secrets, production settings, or database changes were created.

The five proposed SQL migrations must be reviewed and applied in order only in an isolated staging environment after the responsible adult/operator authorizes that specific test:

1. `202611280001_subscriptions.sql` — base subscription table, owner-scoped read policy, and server-only write grants.
2. `202612220001_stripe_webhook_event_ledger.sql` — private event-ID ledger and restricted RPC.
3. `202612220002_stripe_webhook_ordering.sql` — serializes per-subscription updates, records stale/same-second outcomes, and stores the last applied event timestamp.
4. `202612220003_stripe_customer_mapping.sql` — unique Customer ↔ user mapping and webhook ownership verification.
5. `202612220004_stripe_webhook_reconciliation.sql` — pending-event discovery, monotonic snapshot storage, and event reconciliation timestamps.

The ordering guard intentionally does not guess the order of distinct Stripe events sharing the same second-level `event.created` timestamp. It records them as `needs_reconciliation`; the reconciliation utility below reads the canonical Stripe Subscription object and can apply a snapshot only in explicit operator-approved mode. Event-ledger retention/cleanup remains unimplemented.


## What's included

- `cloudflare/stripe-billing.js`: signed-in Checkout Session creation and a Stripe-signature-verified webhook endpoint.
- `supabase/migrations/202611280001_subscriptions.sql`: a subscription record table with RLS; authenticated users may read only their own row, while browser clients have no write policy.
- Environment-specific configuration for the Stripe restricted API key, webhook signing secret, Supabase project, Price ID, and return URL.

## Configuration expected by the draft route

**Cloudflare Worker secrets**
- `STRIPE_RESTRICTED_KEY`: a restricted Stripe API key with only the permissions required to create Customers, create Checkout Sessions, and read Subscriptions for reconciliation. Do not use a broad secret key unless a reviewed permission requirement makes it unavoidable.
- `STRIPE_WEBHOOK_SECRET`: the endpoint signing secret.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only key used to persist subscription updates. Never expose it to the browser.

**Cloudflare Worker variables**
- `STRIPE_BILLING_ENABLED`: must remain unset or `false` in all current environments; only set to the exact string `true` after adult/operator approval, a selected business model, and completed acceptance tests.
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
6. **Customer-to-user mapping is implemented in the refreshed draft.** The authenticated Checkout route reads or creates a Stripe Customer and persists a unique Stripe Customer ID ↔ Supabase user mapping through service-role-only RPCs. The subscription webhook RPC requires that durable mapping and rejects mismatched Customer/user ownership. Metadata is retained as context, not as the ownership authority. CI now tests concurrent idempotent mapping registration with 24 independent PostgreSQL clients and rejects attempts to rebind a user or assign one Customer to a second user. Still required: isolated Stripe sandbox acceptance for concurrent/retried Customer creation, interruption between Stripe Customer creation and database registration, orphan recovery, and mapping deletion/recovery before relying on it.
7. **Checkout retry handling is partially hardened.** The route requires a caller-supplied idempotency key, derives a user-bound Stripe key, and forwards it. The future client must generate one key per attempt and reuse it across retries; browser contract and real sandbox timeout/retry behavior remain untested. Webhook deduplication/order is a separate unresolved item.
8. **Tax is not configured.** Have the adult operator review tax obligations and registrations. Do not enable Stripe Tax automatic collection until the applicable Stripe Tax setup and active registrations are verified; configure Product tax codes and Price tax behavior as required.
9. **Mocked route tests and disposable PostgreSQL migration/concurrency tests run in CI, but end-to-end billing acceptance is still open.** The dedicated GitHub Actions workflow syntax-checks the Worker module, runs mocked Checkout/webhook/reconciliation tests, and starts a disposable PostgreSQL 17 service. The PostgreSQL job applies all five proposed billing migrations in order and executes integration assertions for table grants, RLS, RPC execute permissions, duplicate event IDs, stale and same-second ordering, and snapshot reconciliation. It also runs a focused two-session advisory-lock ordering test and a parallel test with 24 independent PostgreSQL clients; the latest run observed 18 concurrent lock waiters and verified the newest event remained the final persisted state. These tests do not call Stripe or exercise the actual Supabase project, and they are not exhaustive transaction/snapshot-webhook race coverage. Stripe sandbox checkout/webhook delivery, payment failure, cancellation, refunds, disputes, and access removal still require isolated acceptance testing.

## Required review sequence before any launch

1. A responsible adult/operator must own and manage the Stripe merchant account and approve the business details, offer, pricing, refunds, customer support, tax registrations, and payout configuration. The minor developer must not independently activate payment collection or accept legal/financial commitments.
2. Use a dedicated Stripe **sandbox** for development and CI, with separate keys and webhook signing secrets from any production environment. Do not use live mode for acceptance tests.
3. Configure the isolated staging Worker with the staging Supabase project and a staging app URL. Apply and verify the migration only in staging first.
4. The durable Customer ↔ user mapping is implemented. CI now covers concurrent idempotent database registration and conflicting ownership attempts on disposable PostgreSQL, but the external Stripe Customer-creation/retry and interrupted-registration paths still need isolated sandbox acceptance. Complete and test the remaining webhook lifecycle/risk handlers, customer portal, and server-side entitlement checks before any payment route can be mounted.
5. Test paid, unpaid/incomplete, active, past-due, canceled, refunded, disputed, duplicate-event, and recovery/reconciliation paths.
6. Review the public pricing, subscription terms, privacy disclosures, cancellation/refund policy, and age/audience requirements with the responsible adult/operator and qualified reviewers.
7. Only after staging acceptance and written operator authorization should any production migration, Worker configuration, webhook registration, or payment activation be considered.

## Automated verification currently in the draft

- GitHub Actions workflow: `.github/workflows/stripe-billing-validation.yml`.
- Route tests: `scripts/stripe-billing.test.mjs`.
- The route tests use mocked Supabase Auth, Stripe Checkout, and Supabase REST fetch calls. They do not contain real credentials and do not create a real customer, Checkout Session, subscription, or payment.
- A separate CI job uses a disposable PostgreSQL 17 service with minimal Supabase Auth fixtures, applies the five billing migrations in order, and runs SQL integration assertions for schema execution, grants, RLS, duplicate handling, event ordering, and snapshot reconciliation. It also runs a focused two-session webhook lock-order test, a parallel 24-client webhook-ordering stress test, and a 24-client concurrent Customer-mapping registration test with ownership-conflict assertions. These checks validate selected concurrent-session behavior against disposable PostgreSQL, but they are not Supabase staging acceptance, Stripe sandbox acceptance, or exhaustive concurrency/race coverage.
- Do not apply the migrations to staging or production without the responsible operator's approval of the exact environment.

## Stripe integration references used for this review

- Use Billing APIs with Checkout Sessions for recurring subscriptions.
- Use Stripe Customer Portal for self-service subscription management.
- Always verify webhook signatures; webhooks are required for subscription lifecycle and asynchronous events.
- Prefer restricted API keys with least-privilege permissions, stored only as Worker secrets.
- Consider Stripe Tax for US/EU sales. Tax collection does not work merely by setting an automatic-tax flag; the account also needs applicable active registrations.

**No live Stripe account, product, price, customer, subscription, payment, production Worker, production Supabase database, or production secret was modified during this review.**


## Billing gate audit — 2026-12-22

This is a read-only implementation review of draft PR [#1](https://github.com/aniable77/ai-squad/pull/1), branch `feature/monthly-billing`. It does not authorize or enable payment collection.

### Verified state

- PR #1 remains open, draft, and unmerged.
- The production Worker source on `main` does not import `cloudflare/stripe-billing.js`, call `handleBillingRequest`, or route `/billing/checkout` or `/billing/webhook`.
- The production frontend has no live billing/checkout handler connected to this module.
- The billing migration is only a file on the draft feature branch. It has not been applied to production.
- `STRIPE_BILLING_ENABLED` defaults to the fail-closed state: both billing endpoints return 404 unless the Worker variable is exactly `true`.
- The dedicated Stripe billing GitHub Actions run [50922517035](https://github.com/aniable77/ai-squad/actions/runs/50922517035) passed. It syntax-checks the Worker module and runs mocked tests; the mocks do not contact Stripe or Supabase or create a real checkout session, customer, subscription, or payment.

### Additional implementation findings

1. **Checkout request idempotency is not implemented.** The Checkout Session POST does not send Stripe's `Idempotency-Key` header. The random `integration_identifier` body parameter is not a substitute for an API v1 idempotency key. A network retry or repeated submit can therefore create multiple Checkout Sessions. Before any checkout UI is built, define a stable per-attempt key in the client contract, bind it to the authenticated user on the server, and use it on every retry of that same attempt.
2. **Webhook ordering protection is implemented in the refreshed draft; reconciliation remains open.** The unique event ledger deduplicates repeated `event.id` values. The ordering migration serializes updates per subscription and applies only events whose `event.created` value is strictly newer. Older events are recorded as `stale`; distinct events with the same second-level timestamp are recorded as `needs_reconciliation` because Stripe's timestamp does not establish their order. A read-from-Stripe reconciliation process and ledger retention/cleanup policy are still required before webhook state can drive entitlements.
3. **The subscription lifecycle is incomplete.** The handler processes only `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. It does not process invoice payment success/failure or paused/resumed states, and the dispute/refund/fraud response paths already listed above remain unimplemented. Choose the exact events based on the business model, then test every state transition and the corresponding entitlement change.
4. **Customer ownership is still based only on subscription metadata.** There is no separately persisted, unique mapping between the authenticated Combinze user and Stripe Customer ID. Do not treat webhook metadata alone as the complete ownership authority.
5. **No paid entitlement is enforced.** Even a valid subscription row would not currently grant/revoke product access, because server-side entitlement checks are not mounted into the production request path.

### Required safe next sequence

- Keep the branch in draft and keep `STRIPE_BILLING_ENABLED` unset/false.
- Have the responsible adult/operator select and approve the business model (one-time contribution vs monthly subscription), the offer, price, currency, refund/cancellation/support terms, and applicable tax obligations. No recurring price or checkout activation should be inferred from this monthly-only prototype.
- After that decision, use a dedicated Stripe sandbox and isolated staging Supabase/Worker only. Implement idempotency, a durable customer mapping, event deduplication/order protection, lifecycle handling, and server-side entitlement enforcement before writing any payment-integration code that can be mounted.
- Run the Stripe sandbox integration tests only after the adult/operator has configured the sandbox. Production migration, Worker secrets, webhook registration, and live payment activation remain separate operator-approved release actions.

### Current Stripe documentation consulted

- [API v1 idempotent requests](https://docs.stripe.com/api/idempotent_requests) and [advanced error handling](https://docs.stripe.com/error-low-level#idempotency): API v1 POST retries use the `Idempotency-Key` header; clients should persist and reuse a key for each operation.
- [Using webhooks with subscriptions](https://docs.stripe.com/billing/subscriptions/webhooks): subscription integrations need to react to asynchronous subscription status and payment-failure changes.
- [Webhook endpoint best practices](https://docs.stripe.com/events/manage-webhook-endpoints): record processed event IDs and skip duplicates; subscribe only to the events the integration actually handles.
- [Existing customers and Checkout](https://docs.stripe.com/payments/existing-customers?platform=web&ui=stripe-hosted): Checkout can reuse an existing Stripe Customer when a verified mapping is available.

**No Stripe account, Product, Price, Customer, Subscription, payment, webhook endpoint, production Worker setting, production Supabase migration, or secret was created or changed during this audit.**

## Live deployment and database verification — 2026-12-22

This section records read-only checks performed against the current GitHub main branch, deployed Cloudflare Worker, and both Supabase projects. It does not authorize activation.

### Production Worker wiring

- The current GitHub `main` Worker entrypoint (`worker.js`) does not mount `handleBillingRequest` and contains no Stripe Checkout endpoint, Stripe API call, or Stripe webhook handler.
- The deployed Cloudflare `combinze-agent-router` script was read directly. Its deployed content likewise has no Stripe Checkout route, Stripe API integration, or billing webhook handler.
- The deployed production Worker settings expose existing AI, rate-limit, and D1 bindings only. No binding name containing Stripe or billing was present. This settings check does not reveal secret values and is not a substitute for an operator-owned secrets inventory.
- The isolated `combinze-agent-router-staging` Worker has the same result: no Stripe/billing binding names.
- The billing helper remains a separate source file on this draft branch; it is not imported or mounted by the deployed router.

### Supabase schema state

Read-only checks of `to_regclass('public.subscriptions')` returned `null` for both the production project and the staging project. The migration `supabase/migrations/202611280001_subscriptions.sql` has therefore not created a subscriptions table in either environment. No production or staging database schema was changed by this review.

### Repository and test state

- Billing PR [#1](https://github.com/aniable77/ai-squad/pull/1) is still open, draft, unmerged, and based on `main`.
- The current head's Stripe billing validation workflow passed: [run 50922517182](https://github.com/aniable77/ai-squad/actions/runs/50922517182). The frontend validation run associated with the PR also passed: [run 50922517035](https://github.com/aniable77/ai-squad/actions/runs/50922517035).
- The billing test suite mocks Supabase Auth, Stripe Checkout, and Supabase REST requests. It validates fail-closed behavior, authentication, URL validation, Checkout request shape, restricted-key format, webhook signature verification, and static migration assertions. It does not connect to Stripe, create a real Checkout Session, deliver a real webhook, apply the migration, or prove production entitlement enforcement.
- This review did not access or modify a Stripe merchant catalog, Price, Customer, subscription, payment, or webhook endpoint. No secret values were read, created, or changed.

### Additional code-review gaps to resolve before a sandbox acceptance test

1. **Webhook ordering and deduplication:** repeated delivery is mostly row-upsert idempotent, but there is no persisted Stripe event ID or monotonic event-order guard. An older signed event delivered after a newer one could overwrite the current subscription row with stale status. Add event deduplication and an ordering/reconciliation strategy before relying on this row as an entitlement source.
2. **Customer ownership:** the webhook currently trusts `subscription.metadata.supabase_user_id` as the user-to-subscription mapping. The authenticated Checkout route sets this metadata, but a durable Customer ID ↔ Supabase user mapping and Stripe object-graph resolution should be established and verified before processing lifecycle or risk events.
3. **Lifecycle/risk handling:** the current webhook only writes `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. It does not yet process the needed invoice-paid/payment-failed events or the selected refund, dispute, and early-fraud-warning events. Entitlements cannot be considered correct until these state transitions are handled and tested.
4. **Entitlement enforcement:** no production feature currently reads this subscription table to gate paid capabilities. Never grant access based only on a Checkout return URL or browser state.
5. **SDK/client pattern:** the current helper uses direct HTTP `fetch` against Stripe's REST API. The current Stripe integration guidance prefers an instantiated `StripeClient`; review the Workers compatibility and dependency choice before productionizing this direct-HTTP helper.

These findings are code-review items only. They are not reasons to turn billing on or to create a Stripe product before the business model and actual offer have been approved.

### Billing gate decision

**Gate 2 is not ready for release.** The open decision remains whether Combinze will offer a one-time voluntary contribution or recurring monthly subscriptions. The current code is only a monthly subscription prototype. Keep the routes disabled, keep the migration unapplied, and do not create a recurring Price or wire a checkout button until the responsible adult/operator selects the model and approves the customer offer, pricing, currency, cancellation/refund/support terms, tax approach, and age/audience requirements.

For any US or EU customer charging, the operator must consider Stripe Tax. Do not turn on automatic tax until registrations and the Product tax code / Price tax behavior are correctly configured. See [Collect taxes for recurring payments](https://docs.stripe.com/billing/taxes/collect-taxes.md).

## Billing scaffold latest CI closeout — 2026-12-22

The current billing branch head was validated by:
- Stripe billing scaffold tests on latest PR head `7f8434e5b4024050864a79414e93e0d193f7d84e`: [run 50931746508](https://github.com/aniable77/ai-squad/actions/runs/50931746508) — success (**10 tests passed, 0 failed**).
- Frontend validation on the same head: [run 50931746516](https://github.com/aniable77/ai-squad/actions/runs/50931746516) — success.

These are syntax/mocked tests, not a Stripe sandbox acceptance. The test suite verifies the default-off routes, configuration failures, HTTPS URL restrictions, auth bearer verification, restricted-key guard, signed-webhook handling, and the static migration/RLS clauses. It does not verify a real Checkout Session, webhook delivery, replay/idempotency, customer mapping, lifecycle transitions, or paid feature entitlement.

The audit remains unchanged: current feature PR is monthly subscription-only, while the supported offer/business model is not yet approved. Do not create a recurring Price, mount the module, configure a payment page, apply the migration, add live secrets, register a production webhook, or enable payment collection as a guess. The production Worker and frontend remain unmodified by this scaffold.

### Database deployment check — 2026-12-22

Read-only checks against both Supabase projects confirmed:
- Production Combinze: `to_regclass('public.subscriptions')` returned `null`; migration history does not contain `202611280001_subscriptions`.
- Staging Combinze: `to_regclass('public.subscriptions')` returned `null`; migration history does not contain `202611280001_subscriptions`.

The billing SQL migration remains only in the draft Git branch. No billing table, production or staging migration, or subscription record was created.

## Current-main refresh — 2026-12-22

This review-only scaffold was refreshed onto the current `main` baseline in draft PR [#193](https://github.com/aniable77/ai-squad/pull/193). The older PR #1 branch was 221 commits behind current `main`; PR #193 is a separate branch with the current billing implementation and migrations. The branch is currently 42 commits ahead and zero commits behind its `main` base.

The earlier mocked results belonged to an older branch head and are historical only. Current-head verification is recorded in the engineering verification section below. No production Worker, Supabase schema, Stripe configuration, or payment setting was changed by this refresh.

## Checkout idempotency hardening — 2026-12-22

The current-main draft now requires a caller-supplied `Idempotency-Key` for every Checkout attempt. The route validates its format, derives a stable SHA-256 key bound to the authenticated Supabase user, and forwards that key through Stripe's API v1 `Idempotency-Key` header. The client contract must generate one key per checkout attempt and reuse the exact same key for retries; a new user-initiated attempt needs a new key. The previous random request parameter was removed so the Checkout request body stays deterministic across retries.

Mocked tests now assert the user-bound Stripe header and reject missing/malformed keys before calling Stripe. This closes the missing Checkout-request idempotency-header gap in the draft route, but it does **not** solve durable webhook event deduplication or out-of-order webhook protection. The route remains unmounted and disabled; no Stripe call was made during this code change.

This note supersedes earlier historical audit bullets that said Checkout request idempotency was entirely absent. Webhook event deduplication/order, customer mapping, lifecycle handling, and entitlement enforcement remain open.

## Durable webhook event-ID deduplication — 2026-12-22

The current-main draft now records Stripe subscription event IDs in a private `stripe_webhook_events` table and applies the event plus subscription upsert in one restricted database function transaction. The unique event ID prevents the same Stripe event from being applied twice. The table has RLS enabled, no direct browser/service-role table grants, and the RPC is executable only by `service_role`.

The Worker now calls that RPC with the verified event ID, type, creation timestamp, and subscription fields. Mocked tests assert the RPC payload, and the migration-content test checks the unique event key and restricted function grant.

**Remaining limitation:** this deduplicates repeated event IDs but does not yet prevent an older, distinct event from overwriting a newer subscription state. Out-of-order reconciliation, Customer-to-user mapping, event-ledger retention/cleanup, lifecycle/risk handling, and entitlement enforcement remain open. The migration is proposed only; it has not been applied to staging or production. Billing remains unmounted and disabled.

## Webhook ordering safeguards — 2026-12-22

The refreshed draft adds `stripe_event_created` to the subscription row and an outcome field to the private event ledger. The database function obtains a transaction-scoped advisory lock per subscription before deduplication and applying the event. A previously unseen event with an older `event.created` second is recorded as `stale` and does not update the subscription. A distinct event with the same second-level timestamp is recorded as `needs_reconciliation` and does not update state because Stripe's second-resolution timestamp does not reveal ordering. Only a strictly newer event updates the subscription.

This avoids silently overwriting a newer state with an older webhook. The dedicated canonical-snapshot reconciliation utility is described below. Event-ledger retention/cleanup and full lifecycle/risk handling must still be completed before this data is used for access decisions.

## Durable Stripe Customer ownership — 2026-12-22

The refreshed Checkout route now authenticates the caller through Supabase before customer lookup or Stripe calls. It reads the caller's saved Stripe Customer ID through a service-role-only RPC, reuses that Customer when mapped, or creates a Customer with a stable user-bound Stripe idempotency key and the Supabase user UUID in Customer metadata. It persists a one-to-one user ↔ Stripe Customer mapping through a service-role-only registration RPC before creating Checkout and sends the mapped Customer ID explicitly to Checkout.

The webhook database function requires the stored mapping to match the event's user and Customer IDs and rejects subscription ownership reassignment. The mapping table has RLS enabled, no direct grants, a primary key on Supabase user ID, and a unique constraint on Stripe Customer ID. Customer metadata is not trusted by itself for ownership.

Remaining acceptance includes concurrent/retried customer creation, an interrupted Stripe-create/database-register sequence, mapping conflicts, Customer recovery/orphan cleanup, and actual Stripe sandbox behavior. The new mapping migration is proposed only and has not been applied to staging or production.

## Flagged-webhook reconciliation utility

The internal script `scripts/reconcile-stripe-subscriptions.mjs` reads subscriptions with pending `stale` or `needs_reconciliation` events, retrieves each canonical Subscription object from Stripe, verifies the Customer/user metadata is present, and prepares a snapshot for the restricted Supabase reconciliation RPC.

Required process environment variables:
- `STRIPE_RESTRICTED_KEY` — restricted key with Subscription read permission.
- `SUPABASE_URL` — exact HTTPS project origin.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only key; never put it in the repository or browser code.

**Default mode is read-only:**

```sh
node scripts/reconcile-stripe-subscriptions.mjs
```

To apply the verified snapshots, the responsible operator must deliberately set `BILLING_RECONCILIATION_APPROVED=true` in the process environment and pass `--apply`:

```sh
BILLING_RECONCILIATION_APPROVED=true node scripts/reconcile-stripe-subscriptions.mjs --apply
```

The script fetches and validates every pending Stripe snapshot before making any database writes. The database RPC verifies the Customer ↔ user mapping, rejects ownership changes, ignores snapshots older than the last applied snapshot, updates the subscription state, and marks only pending events strictly older than the snapshot's retrieval second as reconciled.

The ordering boundary is deliberately conservative because Stripe `event.created` has second-level precision:
- A late webhook with `event.created` before the last canonical snapshot's second is recorded as stale and cannot overwrite the snapshot.
- A webhook in the same second is recorded as `needs_reconciliation`; the handler does not guess whether it came before or after the snapshot.
- Before applying a snapshot, the RPC checks for already-applied webhook state or pending ambiguous events at/after the snapshot second. When the snapshot may be older than that webhook state, it returns a deferred result instead of writing.
- The script reports how many snapshots were applied versus deferred. A deferred subscription can be retried by a later read-only/apply reconciliation run.

This prevents a snapshot read from being overwritten by an older event delivered late, and prevents an older snapshot fetched before a newer webhook from overwriting that webhook's state. The remaining ambiguity is resolved conservatively by deferring until a later readback. The ephemeral PostgreSQL CI integration test executes the migration chain and sequential event/reconciliation cases, a focused two-connection advisory-lock ordering check, and a parallel multi-session ordering test. The parallel test launches 24 independent PostgreSQL clients against one subscription while a lock-holder keeps them queued; CI observed 18 concurrent lock waiters and verified that event 324 (the newest event) was the final persisted state. These are targeted regression/stress checks, not exhaustive concurrency or snapshot/webhook race coverage. The script has not been run against staging or production; no credentials or live calls were used during implementation. The new SQL migrations remain draft-only and must be applied in the approved environment before the script can work.


## Current engineering verification — 2026-12-22

PR #193 latest head: `10b14b892e975433ead7ab8d01a0ca64c9d74ed3` (48 commits; draft PR remains unmerged). The latest code-bearing commit tested by CI is `a33265083540a7f455e5c87656cdfdc4cc82c297`; the PR-head README update is documentation-only.

- Dedicated billing workflow [run 51176483809](https://github.com/aniable77/ai-squad/actions/runs/51176483809) — success.
- Frontend validation [run 51176483983](https://github.com/aniable77/ai-squad/actions/runs/51176483983) — success.
- The billing workflow applied all five proposed migrations to a disposable PostgreSQL 17 service and passed grants/RLS/RPC, event deduplication, stale/same-second ordering, and reconciliation assertions.
- The focused two-session test passed: a newer event persisted while an older event waiting on the same subscription lock was subsequently marked stale.
- The new parallel ordering test launched 24 independent PostgreSQL clients against one subscription while a lock-holder queued deliveries. CI observed 18 concurrent lock waiters and verified the newest event (created value 324) was the final persisted state.
- Mocked billing route and reconciliation tests passed on the same PR head.

This provides stronger automated evidence for the proposed SQL and event-ordering behavior, but it is not exhaustive transaction stress testing, real Supabase staging parity, or Stripe sandbox acceptance. It does not authorize applying migrations, creating payment objects, enabling billing, or deploying production changes.