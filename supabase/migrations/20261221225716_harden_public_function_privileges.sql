begin;

-- Public RPCs must be explicitly granted to the intended client roles.
-- A future SECURITY DEFINER function must not become callable by default.
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, public;

commit;
