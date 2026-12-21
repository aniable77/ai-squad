-- Restrict app-facing table privileges to the minimum required by the
-- existing owner-scoped RLS policies. RLS does not protect TRUNCATE.
--
-- A matching hardening migration was applied to the isolated combinze-staging
-- project on 2026-12-21. This production migration is proposed only; do not
-- apply it until the responsible project operator reviews and approves it.

REVOKE ALL PRIVILEGES ON TABLE public.conversations
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.projects
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.squad_memories
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.admin_members
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.app_control
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.username_signup_attempts
  FROM PUBLIC, anon, authenticated;

-- User-owned data: authenticated clients get normal CRUD, with row ownership
-- enforced by the existing RLS policies. They do not get TRUNCATE or DDL rights.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.squad_memories TO authenticated;

-- Admin membership is only readable by the signed-in account itself.
GRANT SELECT ON TABLE public.admin_members TO authenticated;

-- The public status UI may read the emergency-stop flag. Only authenticated
-- admins pass the existing UPDATE policy.
GRANT SELECT ON TABLE public.app_control TO anon, authenticated;
GRANT UPDATE ON TABLE public.app_control TO authenticated;

-- Signup-attempt accounting is accessed only through the service-role-backed
-- username-signup function. No browser role receives table privileges.

-- Prevent the broad project defaults from re-granting client access to future
-- public tables created by either role observed in the production catalog.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
