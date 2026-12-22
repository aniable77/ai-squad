-- Prevent stale Stripe subscription webhooks from overwriting newer state.
-- Equal-second distinct events are marked for reconciliation because Stripe's
-- event.created value has only second-level precision and does not define order.
-- Apply only in isolated staging after operator review.

alter table public.subscriptions
  add column if not exists stripe_event_created bigint;

alter table public.stripe_webhook_events
  add column if not exists outcome text not null default 'received';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stripe_webhook_events_outcome_check'
      and conrelid = 'public.stripe_webhook_events'::regclass
  ) then
    alter table public.stripe_webhook_events
      add constraint stripe_webhook_events_outcome_check
      check (outcome in ('received', 'applied', 'duplicate', 'stale', 'needs_reconciliation'));
  end if;
end;
$$;

create index if not exists stripe_webhook_events_reconciliation_idx
  on public.stripe_webhook_events (event_created, stripe_subscription_id)
  where outcome in ('stale', 'needs_reconciliation');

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
begin
  if p_event_id is null or p_event_id = '' or
     p_event_type is null or p_event_type = '' or
     p_event_created is null or p_user_id is null or
     p_subscription_id is null or p_subscription_id = '' or
     p_status is null or p_status = '' then
    raise exception 'Required Stripe subscription event fields are missing';
  end if;

  -- Serialize all event applications for one subscription, including its first insert.
  perform pg_advisory_xact_lock(hashtext(p_subscription_id));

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
    user_id = excluded.user_id,
    stripe_customer_id = excluded.stripe_customer_id,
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
