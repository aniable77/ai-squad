-- Ephemeral PostgreSQL integration checks for the billing migration chain.
-- Run only against the throwaway PostgreSQL service declared in the CI workflow.

do $$
declare
  function_signature text;
begin
  if has_table_privilege('anon', 'public.subscriptions', 'SELECT')
     or has_table_privilege('authenticated', 'public.subscriptions', 'INSERT')
     or has_table_privilege('authenticated', 'public.subscriptions', 'UPDATE')
     or has_table_privilege('authenticated', 'public.subscriptions', 'DELETE') then
    raise exception 'Client roles have unexpected subscriptions table privileges';
  end if;

  if not has_table_privilege('authenticated', 'public.subscriptions', 'SELECT')
     or not has_table_privilege('service_role', 'public.subscriptions', 'SELECT')
     or not has_table_privilege('service_role', 'public.subscriptions', 'INSERT')
     or not has_table_privilege('service_role', 'public.subscriptions', 'UPDATE') then
    raise exception 'Expected subscriptions table privileges are missing';
  end if;

  if has_table_privilege('anon', 'public.stripe_webhook_events', 'SELECT')
     or has_table_privilege('authenticated', 'public.stripe_webhook_events', 'SELECT')
     or has_table_privilege('service_role', 'public.stripe_webhook_events', 'SELECT')
     or has_table_privilege('anon', 'public.stripe_customer_accounts', 'SELECT')
     or has_table_privilege('authenticated', 'public.stripe_customer_accounts', 'SELECT')
     or has_table_privilege('service_role', 'public.stripe_customer_accounts', 'SELECT') then
    raise exception 'Private billing support tables are directly accessible';
  end if;

  foreach function_signature in array array[
    'public.apply_stripe_subscription_event(text,text,bigint,uuid,text,text,text,text,timestamptz,boolean)',
    'public.get_stripe_customer_for_user(uuid)',
    'public.register_stripe_customer(uuid,text)',
    'public.list_pending_stripe_subscription_reconciliations()',
    'public.reconcile_stripe_subscription_snapshot(uuid,text,text,text,text,timestamptz,boolean,timestamptz)'
  ]
  loop
    if has_function_privilege('anon', function_signature::regprocedure, 'EXECUTE')
       or has_function_privilege('authenticated', function_signature::regprocedure, 'EXECUTE') then
      raise exception 'Client role can execute private billing RPC: %', function_signature;
    end if;
    if not has_function_privilege('service_role', function_signature::regprocedure, 'EXECUTE') then
      raise exception 'service_role cannot execute billing RPC: %', function_signature;
    end if;
  end loop;

  if not (select relrowsecurity from pg_class where oid = 'public.subscriptions'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.stripe_webhook_events'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.stripe_customer_accounts'::regclass) then
    raise exception 'RLS must be enabled on all billing tables';
  end if;
end;
$$;

-- Seed one synthetic account/customer mapping in the disposable CI database.
insert into auth.users (id)
values ('00000000-0000-0000-0000-000000000001')
on conflict (id) do nothing;

insert into public.stripe_customer_accounts (user_id, stripe_customer_id)
values ('00000000-0000-0000-0000-000000000001', 'cus_ci_123')
on conflict (user_id) do nothing;

do $$
declare
  result text;
  row_status text;
  snapshot_time timestamptz;
  pending_reconciled timestamptz;
begin
  result := public.apply_stripe_subscription_event(
    'evt_ci_first', 'customer.subscription.created', 100,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(200), false
  );
  if result <> 'applied' then
    raise exception 'First subscription event should apply, got %', result;
  end if;

  result := public.apply_stripe_subscription_event(
    'evt_ci_first', 'customer.subscription.created', 100,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(200), false
  );
  if result <> 'duplicate' then
    raise exception 'Repeated event should be deduplicated, got %', result;
  end if;

  result := public.apply_stripe_subscription_event(
    'evt_ci_older', 'customer.subscription.updated', 99,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'past_due', to_timestamp(190), false
  );
  if result <> 'stale' then
    raise exception 'Older event should be marked stale, got %', result;
  end if;

  result := public.apply_stripe_subscription_event(
    'evt_ci_same_second', 'customer.subscription.updated', 100,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'canceled', to_timestamp(190), true
  );
  if result <> 'needs_reconciliation' then
    raise exception 'Same-second event should be deferred, got %', result;
  end if;

  result := public.apply_stripe_subscription_event(
    'evt_ci_newer', 'customer.subscription.updated', 101,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(210), false
  );
  if result <> 'applied' then
    raise exception 'Newer event should apply, got %', result;
  end if;

  select status into row_status
  from public.subscriptions
  where stripe_subscription_id = 'sub_ci_123';
  if row_status <> 'active' then
    raise exception 'Subscription status was overwritten by an old event: %', row_status;
  end if;

  -- Reconcile old and same-second events using a later canonical snapshot.
  snapshot_time := to_timestamp(102.5);
  result := public.reconcile_stripe_subscription_snapshot(
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(220),
    false, snapshot_time
  );
  if result <> 'reconciled' then
    raise exception 'Older pending events should reconcile, got %', result;
  end if;

  select reconciled_at into pending_reconciled
  from public.stripe_webhook_events
  where stripe_event_id = 'evt_ci_same_second';
  if pending_reconciled is null then
    raise exception 'Snapshot should mark older pending events reconciled';
  end if;

  -- An event in the snapshot's own second is ambiguous and must remain pending.
  result := public.apply_stripe_subscription_event(
    'evt_ci_snapshot_second', 'customer.subscription.updated', 102,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'past_due', to_timestamp(215), false
  );
  if result <> 'needs_reconciliation' then
    raise exception 'Event in snapshot second should be deferred, got %', result;
  end if;

  result := public.reconcile_stripe_subscription_snapshot(
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(220),
    false, to_timestamp(102.9)
  );
  if result <> 'snapshot_ambiguous_with_pending_event' then
    raise exception 'Snapshot must defer while same-second events are pending, got %', result;
  end if;

  result := public.reconcile_stripe_subscription_snapshot(
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(220),
    false, to_timestamp(103)
  );
  if result <> 'reconciled' then
    raise exception 'Later canonical snapshot should resolve old ambiguity, got %', result;
  end if;

  result := public.apply_stripe_subscription_event(
    'evt_ci_after_snapshot', 'customer.subscription.updated', 103,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'past_due', to_timestamp(215), false
  );
  if result <> 'needs_reconciliation' then
    raise exception 'Event at snapshot second should be deferred, got %', result;
  end if;

  result := public.apply_stripe_subscription_event(
    'evt_ci_after_snapshot_newer', 'customer.subscription.updated', 104,
    '00000000-0000-0000-0000-000000000001', 'cus_ci_123',
    'sub_ci_123', 'price_ci_123', 'active', to_timestamp(230), false
  );
  if result <> 'applied' then
    raise exception 'Event after snapshot second should apply, got %', result;
  end if;
end;
$$;

select 'billing migrations and webhook reconciliation integration checks passed' as result;
