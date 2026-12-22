#!/usr/bin/env bash
set -euo pipefail

: "${BILLING_TEST_DATABASE_URL:?BILLING_TEST_DATABASE_URL is required}"

readonly user_id="00000000-0000-0000-0000-000000000002"
readonly other_user_id="00000000-0000-0000-0000-000000000003"
readonly customer_id="cus_ci_mapping_stress"
readonly expected_sessions=24
readonly minimum_waiters=12
readonly lock_seconds=8

tmp_dir="$(mktemp -d)"
pids=()
owner_pid=""
cleanup() {
  if [[ -n "$owner_pid" ]] && kill -0 "$owner_pid" 2>/dev/null; then
    kill "$owner_pid" 2>/dev/null || true
    wait "$owner_pid" 2>/dev/null || true
  fi
  for pid in "${pids[@]}"; do
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done
  rm -rf "$tmp_dir"
}
trap cleanup EXIT

# Synthetic identities only; this script runs against the disposable CI database.
psql "$BILLING_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c "
  INSERT INTO auth.users (id)
  VALUES ('$user_id'), ('$other_user_id')
  ON CONFLICT (id) DO NOTHING;
"

# Hold an uncommitted first mapping so independent RPC calls all contend on
# the same unique user_id key. The production function itself is not modified.
PGAPPNAME=billing-ci-mapping-lock-owner psql "$BILLING_TEST_DATABASE_URL" \
  -v ON_ERROR_STOP=1 -c "
    BEGIN;
    INSERT INTO public.stripe_customer_accounts (user_id, stripe_customer_id)
    VALUES ('$user_id', '$customer_id');
    SELECT pg_sleep($lock_seconds);
    COMMIT;
  " >"$tmp_dir/owner.out" 2>"$tmp_dir/owner.err" &
owner_pid=$!

owner_ready=false
for attempt in $(seq 1 100); do
  ready="$(psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
    SELECT EXISTS (
      SELECT 1
      FROM pg_stat_activity
      WHERE application_name = 'billing-ci-mapping-lock-owner'
        AND state = 'active'
        AND query LIKE '%pg_sleep%'
    );
  ")"
  if [[ "$ready" == "t" ]]; then
    owner_ready=true
    break
  fi
  sleep 0.05
done

if [[ "$owner_ready" != "true" ]]; then
  echo "Customer-mapping lock owner did not reach its controlled wait."
  cat "$tmp_dir/owner.err"
  exit 1
fi

# Every independent client invokes the actual service-role RPC with the same
# user/customer pair. They must all observe the single durable mapping.
for index in $(seq 1 "$expected_sessions"); do
  PGAPPNAME=billing-ci-mapping-client psql "$BILLING_TEST_DATABASE_URL" \
    -At -v ON_ERROR_STOP=1 -c "
      SELECT public.register_stripe_customer('$user_id', '$customer_id');
    " >"$tmp_dir/client-$index.out" 2>"$tmp_dir/client-$index.err" &
  pids+=("$!")
done

waiter_count=0
for attempt in $(seq 1 100); do
  waiter_count="$(psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
    SELECT count(*)
    FROM pg_stat_activity
    WHERE application_name = 'billing-ci-mapping-client'
      AND wait_event_type = 'Lock';
  ")"
  if (( waiter_count >= minimum_waiters )); then
    break
  fi
  sleep 0.05
done

if (( waiter_count < minimum_waiters )); then
  echo "Expected at least $minimum_waiters concurrent mapping waiters; observed $waiter_count."
  cat "$tmp_dir/owner.err"
  exit 1
fi

wait "$owner_pid"
owner_pid=""

for index in $(seq 1 "$expected_sessions"); do
  if ! wait "${pids[$((index - 1))]}"; then
    echo "A concurrent Customer mapping RPC failed."
    cat "$tmp_dir/client-$index.err"
    exit 1
  fi
  result="$(tr -d '[:space:]' <"$tmp_dir/client-$index.out")"
  if [[ "$result" != "$customer_id" ]]; then
    echo "Mapping client $index returned an unexpected Customer ID: $result"
    exit 1
  fi
done
pids=()

final_mapping="$(psql "$BILLING_TEST_DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "
  SELECT count(*) || ':' || min(stripe_customer_id)
  FROM public.stripe_customer_accounts
  WHERE user_id = '$user_id';
")"
if [[ "$final_mapping" != "1:$customer_id" ]]; then
  echo "Concurrent registration did not leave exactly one mapping: $final_mapping"
  exit 1
fi

# A user cannot be rebound to a different Stripe Customer.
if psql "$BILLING_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c "
  SELECT public.register_stripe_customer('$user_id', 'cus_ci_conflict');
" >"$tmp_dir/user-conflict.out" 2>&1; then
  echo "A conflicting Customer ID was unexpectedly accepted for the same user."
  exit 1
fi
if ! grep -Fq "A different Stripe Customer is already mapped to this user" "$tmp_dir/user-conflict.out"; then
  echo "The conflicting Customer ID failed for an unexpected reason:"
  cat "$tmp_dir/user-conflict.out"
  exit 1
fi

# One Stripe Customer cannot be mapped to a second Supabase user.
if psql "$BILLING_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c "
  SELECT public.register_stripe_customer('$other_user_id', '$customer_id');
" >"$tmp_dir/owner-conflict.out" 2>&1; then
  echo "A Stripe Customer was unexpectedly mapped to two Supabase users."
  exit 1
fi
if ! grep -Fq "duplicate key value violates unique constraint" "$tmp_dir/owner-conflict.out"; then
  echo "The duplicate Customer ownership failed for an unexpected reason:"
  cat "$tmp_dir/owner-conflict.out"
  exit 1
fi

echo "Customer mapping concurrency check passed: $expected_sessions independent clients, $waiter_count observed lock waiters, one durable mapping; conflicting ownership rejected."
