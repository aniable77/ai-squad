-- One-time replay protection for authenticated account-recovery proxy requests.
create table if not exists public.account_recovery_proxy_nonces (
  nonce text primary key check (nonce ~ '^[0-9a-f]{48}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists account_recovery_proxy_nonces_expiry_idx on public.account_recovery_proxy_nonces(expires_at);
alter table public.account_recovery_proxy_nonces enable row level security;
revoke all on table public.account_recovery_proxy_nonces from public, anon, authenticated, service_role;
-- Service-role callers use the SECURITY DEFINER RPC; they do not need table access.

create or replace function public.consume_account_recovery_proxy_nonce(p_nonce text,p_expires_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_nonce is null or p_nonce !~ '^[0-9a-f]{48}$' or p_expires_at is null
     or p_expires_at <= pg_catalog.now() or p_expires_at > pg_catalog.now() + interval '10 minutes' then
    return false;
  end if;
  -- Reap an indexed, bounded batch so a burst of expired rows cannot make
  -- one valid recovery request perform unbounded cleanup work.
  with expired as (
    select nonce
    from public.account_recovery_proxy_nonces
    where expires_at <= pg_catalog.now()
    order by expires_at, nonce
    limit 100
    for update skip locked
  )
  delete from public.account_recovery_proxy_nonces as nonces
  using expired
  where nonces.nonce = expired.nonce;
  insert into public.account_recovery_proxy_nonces(nonce,expires_at) values(p_nonce,p_expires_at)
    on conflict(nonce) do nothing;
  return found;
end; $$;
revoke all on function public.consume_account_recovery_proxy_nonce(text,timestamptz) from public,anon,authenticated;
grant execute on function public.consume_account_recovery_proxy_nonce(text,timestamptz) to service_role;
