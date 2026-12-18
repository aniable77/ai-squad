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

echo "Concurrent account recovery rate-limit test passed."
