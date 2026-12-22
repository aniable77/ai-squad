-- Read-only discovery and explicit operator-approved reconciliation of stale
-- or same-second Stripe subscription webhook events.
-- Apply only in isolated staging after reviewing the current-main billing draft.

alter table public.subscriptions
  add column if not exists stripe_snapshot_retrieved_at timestamptz;

alter table public.stripe_webhook_events
  add column if not exists reconciled_at timestamptz;

create index if not exists stripe_webhook_events_pending_reconciliation_idx
  on public.stripe_webhook_events (stripe_subscription_id)
  where outcome in ('stale', 'needs_reconciliation')
    and reconciled_at is null;

create or replace function public.list_pending_stripe_subscription_reconciliations()
returns table (
  stripe_subscription_id text,
  pending_event_count bigint,
  latest_event_created bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    events.stripe_subscription_id,
    count(*) as pending_event_count,
    max(events.event_created) as latest_event_created
  from public.stripe_webhook_events as events
  where events.outcome in ('stale', 'needs_reconciliation')
    and events.reconciled_at is null
    and events.stripe_subscription_id is not null
  group by events.stripe_subscription_id
  order by max(events.event_created) asc
$$;

revoke all on function public.list_pending_stripe_subscription_reconciliations()
  from public, anon, authenticated, service_role;
grant execute on function public.list_pending_stripe_subscription_reconciliations()
  to service_role;

-- Make the event webhook path aware of a previously-applied canonical Stripe
-- snapshot. Stripe event.created has second-level precision, so same-second events
-- are held for another readback instead of being guessed into an order.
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
  latest_snapshot_retrieved_at timestamptz;
  snapshot_floor bigint;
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

  insert into public.stripe_webhook_events (
    stripe_event_id, event_type, event_created, stripe_subscription_id, outcome
  )
  values (
    p_event_id, p_event_type, p_event_created, p_subscription_id, 'received'
  )
  on conflict (stripe_event_id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return 'duplicate';
  end if;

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

  select stripe_event_created, stripe_snapshot_retrieved_at
    into latest_event_created, latest_snapshot_retrieved_at
    from public.subscriptions
    where stripe_subscription_id = p_subscription_id
    for update;
  has_current_row := found;

  if has_current_row and latest_snapshot_retrieved_at is not null then
    snapshot_floor := floor(extract(epoch from latest_snapshot_retrieved_at))::bigint;
    if p_event_created < snapshot_floor then
      update public.stripe_webhook_events
        set outcome = 'stale'
        where stripe_event_id = p_event_id;
      return 'stale';
    elsif p_event_created = snapshot_floor then
      update public.stripe_webhook_events
        set outcome = 'needs_reconciliation'
        where stripe_event_id = p_event_id;
      return 'needs_reconciliation';
    end if;
  end if;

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
    user_id, stripe_customer_id, stripe_subscription_id, stripe_price_id,
    status, current_period_end, cancel_at_period_end, stripe_event_created, updated_at
  )
  values (
    p_user_id, p_customer_id, p_subscription_id, p_price_id,
    p_status, p_current_period_end, coalesce(p_cancel_at_period_end, false),
    p_event_created, now()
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

create or replace function public.reconcile_stripe_subscription_snapshot(
  p_user_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_price_id text,
  p_status text,
  p_current_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_snapshot_retrieved_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  mapped_customer_id text;
  existing_user_id uuid;
  existing_customer_id text;
  existing_snapshot_at timestamptz;
  latest_event_created bigint;
  snapshot_floor bigint;
  has_pending_ambiguous_event boolean;
  has_current_row boolean;
begin
  if p_user_id is null or p_customer_id is null or p_customer_id = '' or
     p_subscription_id is null or p_subscription_id = '' or
     p_status is null or p_status = '' or
     p_snapshot_retrieved_at is null then
    raise exception 'Required Stripe subscription snapshot fields are missing';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_subscription_id));

  select stripe_customer_id
    into mapped_customer_id
    from public.stripe_customer_accounts
    where user_id = p_user_id;
  if not found or mapped_customer_id is distinct from p_customer_id then
    raise exception 'Stripe Customer ownership mapping does not match this snapshot';
  end if;

  select user_id, stripe_customer_id, stripe_snapshot_retrieved_at, stripe_event_created
    into existing_user_id, existing_customer_id, existing_snapshot_at, latest_event_created
    from public.subscriptions
    where stripe_subscription_id = p_subscription_id
    for update;
  has_current_row := found;

  if has_current_row and
     (existing_user_id is distinct from p_user_id or
      existing_customer_id is distinct from p_customer_id) then
    raise exception 'Subscription ownership cannot be reassigned';
  end if;

  if has_current_row and existing_snapshot_at is not null and
     p_snapshot_retrieved_at <= existing_snapshot_at then
    return 'older_snapshot_ignored';
  end if;

  snapshot_floor := floor(extract(epoch from p_snapshot_retrieved_at))::bigint;

  -- A webhook accepted after the snapshot's second means this snapshot may be
  -- older than current Stripe state. Same-second ordering is unknowable.
  if has_current_row and latest_event_created is not null and
     latest_event_created >= snapshot_floor then
    return 'snapshot_older_or_ambiguous_than_webhook';
  end if;

  select exists (
    select 1
    from public.stripe_webhook_events as pending_event
    where pending_event.stripe_subscription_id = p_subscription_id
      and pending_event.outcome in ('stale', 'needs_reconciliation')
      and pending_event.reconciled_at is null
      and pending_event.event_created >= snapshot_floor
  )
  into has_pending_ambiguous_event;

  if has_pending_ambiguous_event then
    return 'snapshot_ambiguous_with_pending_event';
  end if;

  insert into public.subscriptions (
    user_id,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    status,
    current_period_end,
    cancel_at_period_end,
    stripe_snapshot_retrieved_at,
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
    p_snapshot_retrieved_at,
    now()
  )
  on conflict (stripe_subscription_id) do update
  set
    stripe_price_id = excluded.stripe_price_id,
    status = excluded.status,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    stripe_snapshot_retrieved_at = excluded.stripe_snapshot_retrieved_at,
    updated_at = now()
  where subscriptions.stripe_snapshot_retrieved_at is null
     or excluded.stripe_snapshot_retrieved_at > subscriptions.stripe_snapshot_retrieved_at;

  update public.stripe_webhook_events
    set reconciled_at = p_snapshot_retrieved_at
    where stripe_subscription_id = p_subscription_id
      and outcome in ('stale', 'needs_reconciliation')
      and reconciled_at is null
      and event_created < snapshot_floor;

  return 'reconciled';
end;
$$;

revoke all on function public.reconcile_stripe_subscription_snapshot(
  uuid, text, text, text, text, timestamptz, boolean, timestamptz
) from public, anon, authenticated, service_role;
grant execute on function public.reconcile_stripe_subscription_snapshot(
  uuid, text, text, text, text, timestamptz, boolean, timestamptz
) to service_role;
