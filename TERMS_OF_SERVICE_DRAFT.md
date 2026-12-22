# Combinze terms of service — review draft

**DRAFT ONLY — NOT APPROVED FOR PUBLICATION OR EFFECTIVE USE**

Prepared 2026-12-18 as an internal starting point. This is not legal advice or an enforceable final agreement. The responsible adult/operator and a qualified legal reviewer must complete the placeholders, confirm the service's audience and jurisdiction, and approve the final terms before publication or user acceptance.

## 1. Operator and contact

- Legal operator: **[REQUIRED — legal name/entity]**
- Contact address: **[REQUIRED — monitored contact method]**
- Governing law and venue: **[REQUIRED — qualified legal review]**
- Effective date: **[REQUIRED]**

## 2. The service

Combinze is an AI workspace that provides chat and related features through a web application. Features, models, limits, availability, and integrations may change. Some features may be experimental, unavailable, or subject to usage limits.

## 3. Eligibility and accounts

**[REQUIRED LEGAL/OPERATOR DECISION]** The operator must set a lawful minimum age, determine whether parental/guardian consent is required, and implement any necessary age-appropriate protections before accepting users. Do not publish or rely on a minimum-age statement until reviewed for the service's intended audience and applicable law.

Users must provide accurate account information, keep sign-in credentials private, and promptly report suspected account compromise through the verified support contact once the operator supplies it.

### Internal beta account-enrollment note — not a public promise

On the open draft PR #186 branch only, new username/password account creation is paused in both the browser UI and the proposed `username-signup` Supabase Edge Function. Existing username/password sign-in remains implemented. The draft interface offers Google sign-in and guest mode, but provider activation and successful OAuth acceptance must be tested against the intended deployed Auth project. This is a proposed beta behavior, not the current production behavior. Reconfirm the actual enrollment methods at the release head before describing them in the final Terms.

## 4. Acceptable use

Users must not:
- use Combinze to violate laws or others' rights;
- attempt to access another person's account or data;
- interfere with, disrupt, probe, or overload the service;
- upload malicious code or content intended to compromise systems;
- use the service to harass, threaten, exploit, or deceive others;
- submit content they do not have the right to share;
- attempt to bypass safety, security, or usage controls.

The final policy should add clear reporting and enforcement procedures.

## 5. User content and AI output

Users retain whatever rights they have in the content they submit. Users are responsible for ensuring they have the necessary rights and permissions to submit it. To operate the service, Combinze and its providers may process submitted prompts, conversation context, and attachments as described in the approved Privacy Notice.

AI-generated output may be inaccurate, incomplete, outdated, or unsuitable. Users must independently review important outputs and must not treat AI responses as professional legal, medical, financial, or other expert advice.

**[REQUIRED]** The operator/legal reviewer must define a narrow, appropriate license to process user content for providing, securing, and improving the service, if any. Do not add a broad ownership transfer or training license without an explicit reviewed decision and matching privacy disclosures.

## 6. Availability and changes

The service is provided on an evolving basis. The operator may change, suspend, or discontinue features for maintenance, security, legal compliance, or operational reasons. The final agreement must explain any notice obligations and user options.

## 7. Contributions and payments

The current support page states checkout is not connected and does not collect payment details or charge users. Verify that remains true. No contribution, subscription, or paid feature should be represented as available until the payment provider, prices, refund/cancellation terms, taxes, and adult-managed merchant account are configured and reviewed.

**Internal engineering note — not a public promise:** open draft PR #193 contains the technical scaffold for recurring monthly subscriptions. It now includes durable Customer-to-user mapping, webhook event deduplication/order protection, reconciliation safeguards, and a default-off `STRIPE_BILLING_ENABLED` switch; the module is not mounted in the production Worker. Mocked route tests and disposable PostgreSQL 17 migration/concurrency tests pass, including targeted 24-client webhook-ordering and Customer-mapping checks. These tests do not constitute Stripe sandbox acceptance or verification against the real Supabase projects. There is still no approved product/price, pricing UI or customer self-service portal, server-side paid-feature entitlement enforcement, or complete webhook lifecycle/risk handling. No payment has been accepted. The product decision between an optional one-time contribution and a recurring subscription remains unresolved and must be made by the responsible adult/operator before any payment flow is presented to users.

## 8. Privacy

Use of the service is also subject to the approved Combinze Privacy Notice. That notice must be published and linked before users are asked to accept these terms.

## 9. Suspension and termination

**[REQUIRED]** Define fair, proportionate suspension and termination rules, notice/appeal handling where appropriate, and what happens to user content and account data. Do not promise account deletion until the complete Supabase and Cloudflare data-deletion workflow is implemented and tested.


**Current engineering status — reviewer note, not a user-facing commitment:** As of 2026-12-20, account deletion is only a guarded prototype in open draft PR #185. It is not deployed, the D1 operation-ledger migration is not applied, and live Supabase Auth/D1 acceptance has not passed. Do not describe account deletion as an available user right or operational capability until the final implementation, data inventory, retention process, support path, and qualified legal review are complete.

## 10. Disclaimers and liability

**[REQUIRED LEGAL REVIEW]** Any warranty disclaimer, limitation of liability, indemnity, dispute-resolution, arbitration, class-action, and consumer-rights language must be drafted by a qualified reviewer for the actual operator and jurisdictions. Do not insert generic clauses or assume they are enforceable.

## 11. Changes and contact

The final agreement must state how changes are communicated and provide a monitored contact method: **[REQUIRED]**.

---

## Publication checklist — all must be completed

- [ ] Confirm legal operator, contact, jurisdiction, and effective date.
- [ ] Set minimum age and guardian-consent requirements after qualified review.
- [ ] Approve acceptable-use, enforcement, user-content license, and termination rules.
- [ ] Confirm privacy notice is complete, accurate, published, and linked.
- [ ] Confirm checkout remains disabled or complete full payment/refund/cancellation disclosures before enabling it.
- [ ] Complete consumer-rights, liability, dispute, and other legal review.
- [ ] Have the responsible adult/operator and qualified legal reviewer approve the final text.
- [ ] Only then publish and require acceptance where appropriate.



### Payment capability verification — 2026-12-22 (internal reviewer note)

A read-only review confirmed the recurring-subscription prototype remains separate from production: the deployed production Worker has no Stripe Checkout or webhook handler mounted and no Stripe/billing binding was present in the Worker settings; the current production and staging Supabase projects both return `null` for `to_regclass('public.subscriptions')`, so the draft subscription migration is unapplied in both. Billing PR #193 remains open/draft/unmerged. Its latest billing workflow ([run 51180930792](https://github.com/aniable77/ai-squad/actions/runs/51180930792)) and frontend validation ([run 51180930810](https://github.com/aniable77/ai-squad/actions/runs/51180930810)) passed, including disposable PostgreSQL migration, ordering, webhook, and Customer-mapping concurrency checks. These tests do not call Stripe or exercise the real Supabase projects, and no payment was accepted. No live Stripe product, Price, Customer, subscription, payment, or webhook was created or modified during this review. The adult/operator decision between an optional one-time contribution and a recurring subscription remains unresolved. Keep the existing public statement that checkout is not connected until a separately approved release changes it.
