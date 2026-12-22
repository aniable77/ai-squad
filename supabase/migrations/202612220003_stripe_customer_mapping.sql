-- Authoritative Stripe Customer ↔ Supabase user mapping.
-- Checkout creates/reuses the Customer only after authenticating the caller.
-- Apply only in isolated staging after adult/operator review.

create table if not exists public.stripe_customer_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

alter table public.stripe_customer_accounts enable row level security;
revoke all on table public.stripe_customer_accounts from public, anon, authenticated, service_role;

create or replace function public.get_stripe_customer_for_user(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select stripe_customer_id
  from public.stripe_customer_accounts
  where user_id = p_user_id
$$;

revoke all on function public.get_stripe_customer_for_user(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_stripe_customer_for_user(uuid) to service_role;

create or replace function public.register_stripe_customer(
  p_user_id uuid,
  p_customer_id text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  mapped_customer_id text;
begin
  if p_user_id is null or p_customer_id is null or p_customer_id !~ '^cus_[A-Za-z0-9]+$' then
    raise exception 'Valid user and Stripe Customer identifiers are required';
  end if;

  insert into public.stripe_customer_accounts (user_id, stripe_customer_id)
  values (p_user_id, p_customer_id)
  on conflict (user_id) do nothing;

  select stripe_customer_id
    into mapped_customer_id
    from public.stripe_customer_accounts
    where user_id = p_user_id
    for update;

  if mapped_customer_id is distinct from p_customer_id then
    raise exception 'A different Stripe Customer is already mapped to this user';
  end if;

  return mapped_customer_id;
end;
$$;

revoke all on function public.register_stripe_customer(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.register_stripe_customer(uuid, text) to service_role;

-- Require the durable mapping for webhook ownership; metadata is no longer an authority.
create or replace function public.apply_stripe_subscription_event(
  p_event_id text,
  p_event_type text,
  p_event_created bigint,
  p_user_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_price_id text,
  p_status text,
  p_current_period_end timestamptz,
  p_cancel_at_period_end boolean
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  inserted_count integer;
  latest_event_created bigint;
  has_current_row boolean;
  mapped_customer_id text;
  existing_user_id uuid;
  existing_customer_id text;
begin
  if p_event_id is null or p_event_id = '' or
     p_event_type is null or p_event_type = '' or
     p_event_created is null or p_user_id is null or
     p_customer_id is null or p_customer_id = '' or
     p_subscription_id is null or p_subscription_id = '' or
     p_status is null or p_status = '' then
    raise exception 'Required Stripe subscription event fields are missing';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_subscription_id));

  select stripe_customer_id
    into mapped_customer_id
    from public.stripe_customer_accounts
    where user_id = p_user_id;
  if not found or mapped_customer_id is distinct from p_customer_id then
    raise exception 'Stripe Customer ownership mapping does not match this event';
  end if;

  select user_id, stripe_customer_id
    into existing_user_id, existing_customer_id
    from public.subscriptions
    where stripe_subscription_id = p_subscription_id
    for update;
  if found and (existing_user_id is distinct from p_user_id or
                existing_customer_id is distinct from p_customer_id) then
    raise exception 'Subscription ownership cannot be reassigned';
  end if;

  insert into public.stripe_webhook_events (
    stripe_event_id,
    event_type,
    event_created,
    stripe_subscription_id,
    outcome
  )
  values (
    p_event_id,
    p_event_type,
    p_event_created,
    p_subscription_id,
    'received'
  )
  on conflict (stripe_event_id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return 'duplicate';
  end if;

  select stripe_event_created
    into latest_event_created
    from public.subscriptions
    where stripe_subscription_id = p_subscription_id
    for update;
  has_current_row := found;

  if has_current_row and latest_event_created is not null then
    if p_event_created < latest_event_created then
      update public.stripe_webhook_events
        set outcome = 'stale'
        where stripe_event_id = p_event_id;
      return 'stale';
    elsif p_event_created = latest_event_created then
      update public.stripe_webhook_events
        set outcome = 'needs_reconciliation'
        where stripe_event_id = p_event_id;
      return 'needs_reconciliation';
    end if;
  end if;

  insert into public.subscriptions (
    user_id,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    status,
    current_period_end,
    cancel_at_period_end,
    stripe_event_created,
    updated_at
  )
  values (
    p_user_id,
    p_customer_id,
    p_subscription_id,
    p_price_id,
    p_status,
    p_current_period_end,
    coalesce(p_cancel_at_period_end, false),
    p_event_created,
    now()
  )
  on conflict (stripe_subscription_id) do update
  set
    stripe_price_id = excluded.stripe_price_id,
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    stripe_event_created = excluded.stripe_event_created,
    updated_at = now()
  where subscriptions.stripe_event_created is null
     or excluded.stripe_event_created > subscriptions.stripe_event_created;

  update public.stripe_webhook_events
    set outcome = 'applied'
    where stripe_event_id = p_event_id;

  return 'applied';
end;
$$;

revoke all on function public.apply_stripe_subscription_event(
  text, text, bigint, uuid, text, text, text, text, timestamptz, boolean
) from public, anon, authenticated, service_role;
grant execute on function public.apply_stripe_subscription_event(
  text, text, bigint, uuid, text, text, text, text, timestamptz, boolean
) to service_role;
