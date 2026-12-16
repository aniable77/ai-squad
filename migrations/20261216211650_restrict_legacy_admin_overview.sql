-- The live Admin dashboard uses the Agent Router's /admin/overview endpoint,
-- which verifies the caller and admin_members membership before returning data.
-- The old PostgREST RPC is no longer used by browser clients.
revoke all on function public.combinze_admin_overview() from public, anon, authenticated;
grant execute on function public.combinze_admin_overview() to service_role;
comment on function public.combinze_admin_overview() is
  'Service-role-only legacy aggregate. Browser clients must use the authenticated Combinze Agent Router admin endpoint.';
