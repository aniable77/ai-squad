begin;

-- Existing sequences: client roles must not be able to advance or rewrite
-- server-side sequence state (for example username_signup_attempts_id_seq).
revoke all privileges on all sequences in schema public
  from anon, authenticated, public;

-- Future postgres-owned sequences in public must not inherit client grants.
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, public;

commit;
