# Admin overview RPC hardening

Status: draft migration on a separate branch; not applied to production.

## Live architecture checked

- The dedicated `admin.html` dashboard calls the Cloudflare Agent Router's `GET /admin/overview` endpoint with the signed-in user's bearer token.
- The deployed Router verifies that token against Supabase Auth, then checks `public.admin_members` for that exact verified user before returning dashboard data.
- The deployed Router's `/admin/overview` implementation does not call `public.combinze_admin_overview()`.
- The workspace's old inline Admin panel was unreachable because `openFeature("admin")` immediately redirects to `./admin.html`. That dead panel was removed so no browser source calls the old RPC.

## Change

The migration revokes EXECUTE on `public.combinze_admin_overview()` from `PUBLIC`, `anon`, and `authenticated`, and grants it only to `service_role`. The function remains in place for trusted server-side compatibility; it is not dropped. The current dashboard continues using the already deployed, caller-authenticated Agent Router endpoint.

## Verification and rollout

- CI checks that browser code no longer references the RPC, that the Admin page still calls the Agent Router endpoint with the session bearer token, and that the migration grants only service-role execution.
- Do not apply the migration until the branch is reviewed and CI passes.
- After applying it, rerun Supabase security issues and confirm the `authenticated_security_definer_function_executable` warning no longer includes `combinze_admin_overview()`.
- Test the Admin dashboard with an authorized account and a non-admin account. The non-admin must receive access denied.
- No production schema, role grants, or account data have been changed by this draft.
