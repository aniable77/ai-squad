# Combinze public-launch readiness — 2026-12-16

This is an internal engineering handoff, not a legal certification or a claim that the service is ready for unrestricted public launch.

## Verified work

- GitHub Pages frontend validation passed for commit `bc47b4dbac6f880b01190697e2fc9a9a54522d6d` (Actions run `49890980593`).
- GitHub Pages deployment for that commit succeeded on retry, attempt 2 (Actions run `49890980498`). The first deployment attempt failed because the deploy action could not find the uploaded Pages artifact; retry succeeded.
- PR #104 was merged as `6ab2cfbefa6ce10b14dd58aae49a53ea73cc7969`. It synchronized the checked-in `worker.js` with the live `combinze-agent-router` source and recorded the already-applied `combinze_is_admin()` SECURITY INVOKER migration.
- The public README now describes the four configured specialists (Thinker, Creator, Researcher, Builder) and All Four collaboration without claiming a fifth live agent.
- The standalone Code Studio was removed in the earlier release; code display and HTML preview are in chat.

## Current Supabase advisor findings

The latest security advisor result contains:
- Warning: leaked-password protection is disabled. Supabase indicates this requires a higher plan; do not upgrade or enable paid billing without the account holder's approval.
- Warning: `public.combinze_admin_overview()` remains SECURITY DEFINER and executable by authenticated users. Its definition performs an admin membership check. Do not simply revoke execution or change its security mode without a replacement that preserves the admin dashboard's authorization and behavior.
- Info: `public.username_signup_attempts` has RLS enabled and no client policies. The signup Edge Function accesses it using its service-role client; do not add public/authenticated policies just to clear the informational warning.

The `combinze_is_admin()` warning was cleared by changing it to SECURITY INVOKER and recording the migration in PR #104.

## Public launch blockers

1. **Account recovery:** the frontend has username/password signup with an internal `.invalid` email alias and no password reset flow. Username-only accounts currently have no verified recovery factor. Design a verified recovery email or one-time recovery-code process before advertising password recovery.
2. **Privacy and terms:** no privacy-policy or terms-of-service page is present in the public frontend/repository paths checked. Drafts require accurate retention, analytics, AI-provider, storage, contact, and operator details plus responsible adult/legal review before publication.
3. **End-to-end testing:** CI and deployment success do not verify real browser behavior. Test Google OAuth, username signup/login, account switching, chats, Builder output, image generation, attachments, cloud sync, memory controls, feedback, and admin authorization using controlled test accounts.
4. **Live runtime checks:** the connected Cloudflare execution environment only permits Cloudflare API requests and blocked direct requests to Worker and Pages hostnames. No live chat/image request or browser interaction was performed in this pass.
5. **Supabase setting:** leaked-password protection remains disabled due the plan limitation.
6. **Billing:** PR #1 is an unfinished Stripe scaffold and remains a draft. It has no complete subscription lifecycle, pricing UI, idempotent webhook handling, or server-side entitlements. Do not merge or enable live billing until an eligible adult account owner approves prices, business terms, account setup, and test mode verification.

## Safety / deployment notes

- Do not publish legal drafts as final policies without review.
- Do not upgrade Supabase or activate paid Cloudflare/Stripe services without explicit account-holder approval.
- Do not remove the remaining admin function warning by weakening its authorization.
- Keep the Stripe scaffold in draft.
- A successful static deploy is not a guarantee that every feature works for real users.
