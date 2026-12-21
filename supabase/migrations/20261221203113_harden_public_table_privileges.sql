begin;

-- This migration runs as the project migration owner, postgres. Remove broad
-- defaults for future application tables created by this role.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, public;

-- RLS controls row access, but does not constrain TRUNCATE, TRIGGER,
-- REFERENCES, or MAINTAIN. Start from no client privileges and grant only
-- normal application operations required by the current frontend.
revoke all privileges on table
  public.conversations,
  public.projects,
  public.squad_memories,
  public.admin_members,
  public.app_control,
  public.username_signup_attempts
from anon, authenticated, public;

-- Cloud-synced user data: RLS policies continue to restrict each row to its
-- owning Supabase user. Clients need CRUD, but never table-wide privileges.
grant select, insert, update, delete on table
  public.conversations,
  public.projects,
  public.squad_memories
to authenticated;

-- Admin membership: authenticated users may inspect only their own row under
-- the existing admin_members SELECT policy.
grant select on table public.admin_members to authenticated;

-- Emergency status is intentionally public-readable. Only admins may update
-- it, enforced by the existing app_control UPDATE policy.
grant select on table public.app_control to anon;
grant select, update on table public.app_control to authenticated;

-- username_signup_attempts intentionally receives no anon/authenticated
-- grants; the signup function uses the service-role client.

-- Supabase manages the internal supabase_admin role's default ACL. Project
-- migration roles cannot alter those defaults (42501 permission denied).
-- Use postgres-owned migrations for future app tables and grant explicitly.

commit;
