#!/usr/bin/env bash
set -euo pipefail

: "${BILLING_TEST_DATABASE_URL:?BILLING_TEST_DATABASE_URL is required}"

readonly user_id="00000000-0000-0000-0000-000000000001"
readonly customer_id="cus_ci_123"
readonly subscription_id="sub_ci_stress_parallel"
readonly first_epoch=301
readonly last_epoch=324
readonly expected_sessions=24
readonly minimum_waiters=12

tmp_dir="$(mktemp -d)"
owner_output="$tmp_dir/lock-owner.out"
owner_error="$tmp_dir/lock-owner.err"
pids=()
trap 'rm -rf "$tmp_dir"' EXIT

# Hold the exact per-subscription advisory lock used by the RPC so the
# independent clients accumulate as real PostgreSQL lock waiters.
psql "$BILLING_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c "
  BEGIN;
  SET LOCAL application_name = 'billing-ci-stress-lock-owner';
  SELECT pg_advisory_xact_lock(hashtext('$subscription_id'));
  SELECT pg_sleep(8);
  COMMIT;
" >"$owner_output" 2>"$owner_error" &
owner_pid=$!

owner_locked=false
for attempt in $(seq 1 100); do
  lock_state="$(psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
    SELECT EXISTS (
      SELECT 1
      FROM pg_locks AS locks
      JOIN pg_stat_activity AS activity USING (pid)
      WHERE activity.application_name = 'billing-ci-stress-lock-owner'
        AND locks.locktype = 'advisory'
        AND locks.granted
    );
  ")"
  if [[ "$lock_state" == "t" ]]; then
    owner_locked=true
    break
  fi
  sleep 0.05
done

if [[ "$owner_locked" != "true" ]]; then
  kill "$owner_pid" 2>/dev/null || true
  wait "$owner_pid" 2>/dev/null || true
  echo "Parallel stress-test owner did not acquire its advisory lock."
  cat "$owner_error"
  exit 1
fi

# Launch 24 separate PostgreSQL client processes with strictly increasing
# event.created values. The lock owner keeps them overlapping at the DB lock.
for event_epoch in $(seq "$first_epoch" "$last_epoch"); do
  event_id="evt_ci_stress_$event_epoch"
  event_status="past_due"
  if [[ "$event_epoch" == "$last_epoch" ]]; then
    event_status="active"
  fi

  psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
    SELECT public.apply_stripe_subscription_event(
      '$event_id', 'customer.subscription.updated', $event_epoch,
      '$user_id', '$customer_id', '$subscription_id',
      'price_ci_123', '$event_status', to_timestamp($event_epoch), false
    );
  " >"$tmp_dir/$event_epoch.out" 2>"$tmp_dir/$event_epoch.err" &
  pids+=("$!")
done

waiter_count=0
for attempt in $(seq 1 100); do
  waiter_count="$(psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
    SELECT count(*)
    FROM pg_stat_activity
    WHERE datname = current_database()
      AND wait_event_type = 'Lock'
      AND query LIKE '%apply_stripe_subscription_event%';
  ")"
  if (( waiter_count >= minimum_waiters )); then
    break
  fi
  sleep 0.05
done

if (( waiter_count < minimum_waiters )); then
  kill "$owner_pid" 2>/dev/null || true
  wait "$owner_pid" 2>/dev/null || true
  echo "Expected at least $minimum_waiters concurrent lock waiters; observed $waiter_count."
  cat "$owner_error"
  exit 1
fi

wait "$owner_pid"
for index in "${!pids[@]}"; do
  if ! wait "${pids[$index]}"; then
    echo "A parallel event delivery process failed."
    cat "$tmp_dir/"*.err
    exit 1
  fi
done

applied_or_stale=0
for event_epoch in $(seq "$first_epoch" "$last_epoch"); do
  result="$(tr -d '[:space:]' <"$tmp_dir/$event_epoch.out")"
  case "$result" in
    applied|stale) ((applied_or_stale += 1)) ;;
    *)
      echo "Unexpected result for event $event_epoch: $result"
      cat "$tmp_dir/$event_epoch.err"
      exit 1
      ;;
  esac
done

if (( applied_or_stale != expected_sessions )); then
  echo "Expected $expected_sessions completed event outcomes; got $applied_or_stale."
  exit 1
fi

final_state="$(psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
  SELECT status || ':' || stripe_event_created::text
  FROM public.subscriptions
  WHERE stripe_subscription_id = '$subscription_id';
")"

if [[ "$final_state" != "active:$last_epoch" ]]; then
  echo "Parallel event ordering produced unexpected final state: $final_state"
  exit 1
fi

echo "Parallel delivery check passed: $expected_sessions independent clients; $waiter_count observed lock waiters; final event $last_epoch persisted."
