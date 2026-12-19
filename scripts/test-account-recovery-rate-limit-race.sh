#!/usr/bin/env bash
set -euo pipefail

: "${PGPASSWORD:?PGPASSWORD must be set}"
host="${PGHOST:-localhost}"
port="${PGPORT:-5432}"
user="${PGUSER:-postgres}"
database="${PGDATABASE:-combinze_test}"

ip_hash="$(printf 'd%.0s' {1..64})"
account_hash="$(printf 'e%.0s' {1..64})"

# Leave exactly one account attempt in the bucket, then race two independent
# database sessions. The advisory transaction lock must allow exactly one.
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At \
  -c "SELECT public.reserve_account_recovery_attempt('$ip_hash', '$account_hash')" >/dev/null
for _ in 1 2 3; do
  psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At \
    -c "SELECT public.reserve_account_recovery_attempt('$ip_hash', '$account_hash')" >/dev/null
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At \
  -c "SELECT public.reserve_account_recovery_attempt('$ip_hash', '$account_hash')" >"$tmp/one" &
pid_one=$!
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At \
  -c "SELECT public.reserve_account_recovery_attempt('$ip_hash', '$account_hash')" >"$tmp/two" &
pid_two=$!
wait "$pid_one"
wait "$pid_two"

allowed="$(cat "$tmp/one" "$tmp/two" | grep -c '^t$' || true)"
denied="$(cat "$tmp/one" "$tmp/two" | grep -c '^f$' || true)"
if [[ "$allowed" != "1" || "$denied" != "1" ]]; then
  echo "Expected exactly one concurrent request to pass and one to be denied; got allowed=$allowed denied=$denied"
  cat "$tmp/one" "$tmp/two"
  exit 1
fi


# Also race two independent consumers against the same one-time code. Exactly
# one conditional UPDATE may claim the row; the other must observe it consumed.
user_id="11111111-1111-4111-8111-111111111111"
code_hash="$(printf 'f%.0s' {1..64})"
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 \
  -c "INSERT INTO public.account_recovery_codes(user_id, code_hash) VALUES ('$user_id', '$code_hash') ON CONFLICT (code_hash) DO UPDATE SET consumed_at = NULL" >/dev/null

consume_sql="WITH claimed AS (UPDATE public.account_recovery_codes SET consumed_at = now() WHERE user_id = '$user_id' AND code_hash = '$code_hash' AND consumed_at IS NULL RETURNING id) SELECT EXISTS (SELECT 1 FROM claimed)"
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At -c "$consume_sql" >"$tmp/consume-one" &
consume_one=$!
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At -c "$consume_sql" >"$tmp/consume-two" &
consume_two=$!
wait "$consume_one"
wait "$consume_two"

consumed="$(cat "$tmp/consume-one" "$tmp/consume-two" | awk '$0 == "t" { n++ } END { print n+0 }')"
rejected="$(cat "$tmp/consume-one" "$tmp/consume-two" | awk '$0 == "f" { n++ } END { print n+0 }')"
if [[ "$consumed" != "1" || "$rejected" != "1" ]]; then
  echo "Expected exactly one concurrent recovery-code consumer; got consumed=$consumed rejected=$rejected"
  cat "$tmp/consume-one" "$tmp/consume-two"
  exit 1
fi


# Finally race two independent proxy requests using the same signed nonce.
# The unique nonce constraint plus INSERT ... ON CONFLICT must accept exactly one.
# Generate a fresh 192-bit value so the race fixture cannot collide with the
# deterministic nonce values used by the database assertions above.
nonce="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
if [[ ! "$nonce" =~ ^[0-9a-f]{48}$ ]]; then
  echo "Could not generate a valid 48-character nonce for the concurrency test."
  exit 1
fi
nonce_exists="$(psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At \
  -c "SELECT EXISTS (SELECT 1 FROM public.account_recovery_proxy_nonces WHERE nonce = '$nonce')")"
if [[ "$nonce_exists" != "f" ]]; then
  echo "Fresh concurrency-test nonce unexpectedly already exists."
  exit 1
fi
nonce_sql="SET ROLE service_role; SELECT public.consume_account_recovery_proxy_nonce('$nonce', now() + interval '2 minutes')"
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At -c "$nonce_sql" >"$tmp/nonce-one" &
nonce_one=$!
psql -h "$host" -p "$port" -U "$user" -d "$database" -v ON_ERROR_STOP=1 -At -c "$nonce_sql" >"$tmp/nonce-two" &
nonce_two=$!
wait "$nonce_one"
wait "$nonce_two"

nonce_accepted="$(cat "$tmp/nonce-one" "$tmp/nonce-two" | awk '$0 == "t" { n++ } END { print n+0 }')"
nonce_replayed="$(cat "$tmp/nonce-one" "$tmp/nonce-two" | awk '$0 == "f" { n++ } END { print n+0 }')"
if [[ "$nonce_accepted" != "1" || "$nonce_replayed" != "1" ]]; then
  echo "Expected exactly one concurrent proxy nonce consumer; got accepted=$nonce_accepted replayed=$nonce_replayed"
  cat "$tmp/nonce-one" "$tmp/nonce-two"
  exit 1
fi
echo "Concurrent proxy nonce result: accepted=$nonce_accepted replayed=$nonce_replayed"

echo "Concurrent account recovery rate-limit, one-time-code, and proxy-nonce tests passed."
