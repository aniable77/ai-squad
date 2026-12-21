begin;

-- This migration runs as the project migration owner, postgres. Remove broad
-- defaults for future application tables created by this role. Supabase's
-- internal supabase_admin default ACL cannot be changed by project migrations.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, public;

-- RLS does not constrain TRUNCATE, TRIGGER, REFERENCES, or MAINTAIN.
-- Remove every direct non-owner grant from current app tables that exist.
do $grant_reset$
declare
  table_name text;
begin
  foreach table_name in array array[
    'conversations',
    'projects',
    'squad_memories',
    'admin_members',
    'app_control',
    'username_signup_attempts'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format(
        'revoke all privileges on table public.%I from anon, authenticated, public',
        table_name
      );
    end if;
  end loop;

  -- Cloud-synced user data remains owner-scoped by the existing RLS policies.
  foreach table_name in array array[
    'conversations',
    'projects',
    'squad_memories'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format(
        'grant select, insert, update, delete on table public.%I to authenticated',
        table_name
      );
    end if;
  end loop;

  if to_regclass('public.admin_members') is not null then
    execute 'grant select on table public.admin_members to authenticated';
  end if;

  if to_regclass('public.app_control') is not null then
    execute 'grant select on table public.app_control to anon';
    execute 'grant select, update on table public.app_control to authenticated';
  end if;
end
$grant_reset$;

-- username_signup_attempts intentionally receives no anon/authenticated
-- grants; the signup function accesses it through the service-role client.

commit;
