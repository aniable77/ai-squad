# Admin overview RPC hardening

Status: production privilege hardening applied and verified on 2026-12-16.

## Live architecture checked

- The dedicated `admin.html` dashboard calls the Cloudflare Agent Router's `GET /admin/overview` endpoint with the signed-in user's bearer token.
- The deployed Router verifies that token against Supabase Auth, then checks `public.admin_members` for that exact verified user before returning dashboard data.
- The deployed Router's `/admin/overview` implementation does not call `public.combinze_admin_overview()`.
- The workspace's old inline Admin panel was unreachable because `openFeature("admin")` immediately redirects to `./admin.html`. That dead panel was removed so no browser source calls the old RPC.

## Change

The migration revokes EXECUTE on `public.combinze_admin_overview()` from `PUBLIC`, `anon`, and `authenticated`, and grants it only to `service_role`. The function remains in place for trusted server-side compatibility; it is not dropped. The current dashboard continues using the already deployed, caller-authenticated Agent Router endpoint.

## Verification and rollout

- CI checks that browser code no longer references the RPC, that the Admin page still calls the Agent Router endpoint with the session bearer token, and that the migration grants only service-role execution.
- Applied the grant-restriction migration to the Combinze Supabase project.
- Verified with `has_function_privilege`: `anon=false`, `authenticated=false`, and `service_role=true` for `public.combinze_admin_overview()`.
- Re-ran Supabase security issues. The `authenticated_security_definer_function_executable` warning for this function is gone; the remaining warning is leaked-password protection being disabled. The organization is currently on Supabase Free, and Supabase documents leaked-password protection as Pro-plan-and-above; enabling it would require a plan upgrade, so no paid change was made. See [Supabase password security](https://supabase.com/docs/guides/auth/password-security).
- The migration history contains two entries with the same migration name (recorded seconds apart). The SQL is idempotent and the effective grants are correct, but migration-history duplication should be reconciled during the next migration bookkeeping pass.
- The Admin dashboard's authorized/non-admin live-flow test remains a separate end-to-end check.
