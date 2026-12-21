begin;

-- Remove broad defaults so future application tables do not inherit
-- non-row-level client privileges.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, public;

-- Tables may also be created by supabase_admin. Remove that role's broad
-- defaults too, or future tables could regain dangerous grants.
alter default privileges for role supabase_admin in schema public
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

commit;
