# Combinze public-launch readiness — 2026-12-16

This is an internal engineering handoff, not a legal certification or a claim that the service is ready for unrestricted public launch.

## Verified work

- Latest GitHub Pages frontend validation succeeded: Actions run `49902722414`.
- Latest GitHub Pages deployment succeeded on attempt 2 after a transient artifact lookup failure: Actions run `49902722568`.
- PR #104 was merged as `6ab2cfbefa6ce10b14dd58aae49a53ea73cc7969`. It synchronized the checked-in `worker.js` with the live `combinze-agent-router` source and recorded the already-applied `combinze_is_admin()` SECURITY INVOKER migration.
- The public README describes the four configured specialists (Thinker, Creator, Researcher, Builder) and All Four collaboration without claiming a fifth live agent.
- The standalone Code Studio was removed in the earlier release; code display and HTML preview are in chat.
- PR #1, “Prepare monthly billing scaffold,” remains open, unmerged, and draft. Its description confirms that production Worker and database were not changed.

## Supabase security review

The latest security advisor result contains:
- Warning: leaked-password protection is disabled. Supabase indicates this requires a higher plan; do not upgrade or enable paid billing without the account holder's approval.
- Warning: `public.combinze_admin_overview()` remains SECURITY DEFINER and executable by authenticated users. Its body explicitly checks `auth.uid()` against `public.admin_members` before returning aggregate counts. Its empty search_path is pinned. Keep the check and preserve admin dashboard behavior; do not blindly revoke execution or change its security mode.
- Info: `public.username_signup_attempts` has RLS enabled and no client policies. The signup Edge Function uses the service-role-only `reserve_username_signup_attempt(text)` RPC; its grants exclude `anon` and `authenticated`. Do not add client policies just to clear the informational warning.

Read-only policy audit confirmed:
- `conversations`, `projects`, and `squad_memories` have owner-scoped SELECT/INSERT/UPDATE/DELETE policies using `auth.uid() = user_id`; UPDATE policies include both USING and WITH CHECK.
- `admin_members` permits authenticated users to read only their own membership row.
- `app_control` allows public read of the emergency status and restricts updates to existing admins, with matching USING and WITH CHECK predicates.
- `combinze_is_admin()` is SECURITY INVOKER. The remaining SECURITY DEFINER functions reviewed are the admin overview (with its in-function admin gate) and the signup rate-limit RPC (service-role-only).

The `combinze_is_admin()` warning was cleared by changing it to SECURITY INVOKER and recording the migration in PR #104.

## Public launch blockers

1. **Account recovery:** username signup creates an internal `.invalid` email alias and the frontend has no password reset or verified recovery-factor enrollment. Username-only accounts currently have no verified recovery factor. Do not advertise password recovery until a verified email or one-time recovery-code process is designed and tested.
2. **Account deletion:** the current frontend has sign-out/account switching and data export, but no account-deletion control or server-side deletion workflow. A safe implementation must reauthenticate/confirm ownership, revoke sessions, delete or appropriately retain user-owned data, and handle Auth deletion through a trusted server-side function. Do not expose the service-role key or let a client choose an arbitrary user ID.
3. **Privacy and terms:** no privacy-policy or terms-of-service page is present in the public frontend/repository paths checked. Drafts require accurate retention, analytics, AI-provider, storage, contact, and operator details plus responsible adult/legal review before publication.
4. **End-to-end testing:** CI and deployment success do not verify real browser behavior. Test Google OAuth, username signup/login, account switching, chats, Builder output, image generation, attachments, cloud sync, memory controls, feedback, and admin authorization using controlled test accounts.
5. **Live runtime checks:** the connected Cloudflare execution environment blocked direct requests to Worker and Pages hostnames. No live chat/image request or browser interaction was performed in this pass.
6. **Supabase setting:** leaked-password protection remains disabled due the plan limitation.
7. **Billing:** PR #1 is an unfinished Stripe scaffold. It has no complete subscription lifecycle, pricing UI, idempotent webhook handling, or server-side entitlements. Keep it draft until an eligible adult account owner approves prices, business terms, account setup, and test-mode verification.

## Safety / deployment notes

- Do not publish legal drafts as final policies without review.
- Do not upgrade Supabase or activate paid Cloudflare/Stripe services without explicit account-holder approval.
- Do not remove the remaining admin function warning by weakening its authorization.
- Keep the Stripe scaffold in draft.
- A successful static deploy is not a guarantee that every feature works for real users.
