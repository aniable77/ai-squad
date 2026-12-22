-- Durable Stripe webhook event-ID deduplication.
-- Apply only in an isolated staging database after operator review.
-- This migration does not solve out-of-order event reconciliation.

create table if not exists public.stripe_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  event_created bigint not null,
  stripe_subscription_id text,
  received_at timestamptz not null default now()
);

alter table public.stripe_webhook_events enable row level security;
revoke all on table public.stripe_webhook_events from public, anon, authenticated, service_role;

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
begin
  if p_event_id is null or p_event_id = '' or
     p_event_type is null or p_event_type = '' or
     p_event_created is null or p_user_id is null or
     p_subscription_id is null or p_subscription_id = '' or
     p_status is null or p_status = '' then
    raise exception 'Required Stripe subscription event fields are missing';
  end if;

  insert into public.stripe_webhook_events (
    stripe_event_id,
    event_type,
    event_created,
    stripe_subscription_id
  )
  values (
    p_event_id,
    p_event_type,
    p_event_created,
    p_subscription_id
  )
  on conflict (stripe_event_id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return 'duplicate';
  end if;

  insert into public.subscriptions (
    user_id,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    status,
    current_period_end,
    cancel_at_period_end,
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
    now()
  )
  on conflict (stripe_subscription_id) do update
  set
    user_id = excluded.user_id,
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_price_id = excluded.stripe_price_id,
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    updated_at = now();

  return 'applied';
end;
$$;

revoke all on function public.apply_stripe_subscription_event(
  text, text, bigint, uuid, text, text, text, text, timestamptz, boolean
) from public, anon, authenticated, service_role;

grant execute on function public.apply_stripe_subscription_event(
  text, text, bigint, uuid, text, text, text, text, timestamptz, boolean
) to service_role;
