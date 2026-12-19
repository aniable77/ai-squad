-- One-time recovery codes for username/password accounts.
-- Recovery code hashes are keyed in the Edge Function; raw codes are never stored.
create table if not exists public.account_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);
create index if not exists account_recovery_codes_user_id_idx
  on public.account_recovery_codes(user_id);

alter table public.account_recovery_codes enable row level security;
revoke all on table public.account_recovery_codes from public, anon, authenticated;
grant select, insert, update, delete on table public.account_recovery_codes to service_role;

create table if not exists public.account_recovery_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  account_hash text not null check (account_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists account_recovery_attempts_ip_time_idx
  on public.account_recovery_attempts(ip_hash, created_at desc);
create index if not exists account_recovery_attempts_account_time_idx
  on public.account_recovery_attempts(account_hash, created_at desc);
-- The rolling-window cleanup runs on every reservation; avoid a full-ledger scan.
create index if not exists account_recovery_attempts_created_at_idx
  on public.account_recovery_attempts(created_at);

alter table public.account_recovery_attempts enable row level security;
revoke all on table public.account_recovery_attempts from public, anon, authenticated;
grant select, insert, delete on table public.account_recovery_attempts to service_role;

create or replace function public.reserve_account_recovery_attempt(
  p_ip_hash text,
  p_account_hash text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_ip_count integer;
  v_account_count integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$'
     or p_account_hash is null or p_account_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid recovery attempt key';
  end if;

  -- Stable lock order avoids deadlocks when attempts share an IP or account.
  for v_key in
    select k from (values (p_ip_hash), (p_account_hash)) as keys(k) order by k
  loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_key, 0));
  end loop;

  -- Reap a bounded batch of expired rows. SKIP LOCKED prevents unrelated
  -- recovery requests from contending on the same global cleanup set.
  with expired as (
    select id
    from public.account_recovery_attempts
    where created_at < pg_catalog.now() - interval '1 hour'
    order by created_at
    limit 100
    for update skip locked
  )
  delete from public.account_recovery_attempts as attempts
  using expired
  where attempts.id = expired.id;

  select count(*)::integer into v_ip_count
  from public.account_recovery_attempts
  where ip_hash = p_ip_hash
    and created_at >= pg_catalog.now() - interval '1 hour';

  select count(*)::integer into v_account_count
  from public.account_recovery_attempts
  where account_hash = p_account_hash
    and created_at >= pg_catalog.now() - interval '1 hour';

  if v_ip_count >= 20 or v_account_count >= 5 then
    return false;
  end if;

  insert into public.account_recovery_attempts(ip_hash, account_hash)
  values (p_ip_hash, p_account_hash);
  return true;
end;
$$;
revoke all on function public.reserve_account_recovery_attempt(text, text) from public, anon, authenticated;
grant execute on function public.reserve_account_recovery_attempt(text, text) to service_role;

create or replace function public.replace_account_recovery_codes(
  p_user_id uuid,
  p_code_hashes text[],
  p_replace_existing boolean default false
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null
     or p_code_hashes is null
     or cardinality(p_code_hashes) <> 8
     or (select count(distinct code_hash) from unnest(p_code_hashes) as hashes(code_hash)) <> 8
     or exists (select 1 from unnest(p_code_hashes) as hashes(code_hash) where code_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'Invalid recovery code set';
  end if;

  -- Serialize enrollments so two tabs cannot silently invalidate each other's new codes.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  if not coalesce(p_replace_existing, false)
     and exists (select 1 from public.account_recovery_codes where user_id = p_user_id) then
    return false;
  end if;

  delete from public.account_recovery_codes where user_id = p_user_id;
  insert into public.account_recovery_codes(user_id, code_hash)
  select p_user_id, code_hash from unnest(p_code_hashes) as hashes(code_hash);
  return true;
end;
$$;
revoke all on function public.replace_account_recovery_codes(uuid, text[], boolean) from public, anon, authenticated;
grant execute on function public.replace_account_recovery_codes(uuid, text[], boolean) to service_role;

-- Resolve the synthetic username email without exposing auth.users to clients.
create or replace function public.lookup_username_auth_user(p_internal_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users as u
  where u.email = p_internal_email
    and p_internal_email ~ '^u-[0-9a-f]{64}@users[.]combinze[.]invalid$'
  limit 1;
$$;
revoke all on function public.lookup_username_auth_user(text) from public, anon, authenticated;
grant execute on function public.lookup_username_auth_user(text) to service_role;
