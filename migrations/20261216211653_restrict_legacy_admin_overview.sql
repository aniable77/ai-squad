revoke all on function public.combinze_admin_overview() from public, anon, authenticated;
grant execute on function public.combinze_admin_overview() to service_role;
comment on function public.combinze_admin_overview() is
  'Service-role-only legacy aggregate. Browser clients must use the authenticated Combinze Agent Router admin endpoint.';
