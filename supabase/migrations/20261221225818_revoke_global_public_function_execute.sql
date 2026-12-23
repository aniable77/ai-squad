begin;

-- PostgreSQL's global default is EXECUTE for PUBLIC on newly created functions.
-- Remove that implicit grant for future postgres-owned functions in every schema.
-- Schema-specific defaults (for example Storage's explicit API grants) remain
-- separately controlled by their own per-schema ACLs.
alter default privileges for role postgres
  revoke execute on functions from public;

commit;
