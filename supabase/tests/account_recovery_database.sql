-- Runs against an isolated PostgreSQL database after applying the recovery migration.
-- This verifies SQL contracts, not Supabase Edge Gateway/IP-header behavior.
\set ON_ERROR_STOP on

DO $$
DECLARE
  v_user uuid := '11111111-1111-4111-8111-111111111111';
  v_codes text[];
  v_ip text := repeat('a', 64);
  v_account text := repeat('b', 64);
  v_other_ip text := repeat('c', 64);
  v_cleanup_ip text := repeat('9', 64);
  v_cleanup_account text := repeat('8', 64);
  v_result boolean;
  v_count integer;
BEGIN
  INSERT INTO auth.users(id, email) VALUES
    (v_user, 'u-' || repeat('1',64) || '@users.combinze.invalid');

  -- Rolling-window cleanup must have a timestamp index, not scan the entire ledger per request.
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'account_recovery_attempts'
      AND indexname = 'account_recovery_attempts_created_at_idx'
  ) THEN
    RAISE EXCEPTION 'Recovery attempt expiry cleanup index is missing';
  END IF;

  IF pg_catalog.pg_get_functiondef(
       'public.reserve_account_recovery_attempt(text,text)'::regprocedure
     ) !~* 'limit[[:space:]]+100[[:space:]]+for update skip locked' THEN
    RAISE EXCEPTION 'Recovery attempt cleanup must be batched and skip locked rows';
  END IF;

  -- Prove the cleanup reaper advances in bounded batches of at most 100.
  INSERT INTO public.account_recovery_attempts(ip_hash, account_hash, created_at)
  SELECT v_cleanup_ip, v_cleanup_account, now() - interval '2 hours'
  FROM generate_series(1, 250);
  PERFORM public.reserve_account_recovery_attempt(v_cleanup_ip, v_cleanup_account);
  SELECT count(*) INTO v_count
  FROM public.account_recovery_attempts
  WHERE created_at < now() - interval '1 hour';
  IF v_count <> 150 THEN
    RAISE EXCEPTION 'First cleanup batch should leave 150 expired rows, found %', v_count;
  END IF;
  PERFORM public.reserve_account_recovery_attempt(v_cleanup_ip, v_cleanup_account);
  SELECT count(*) INTO v_count
  FROM public.account_recovery_attempts
  WHERE created_at < now() - interval '1 hour';
  IF v_count <> 50 THEN
    RAISE EXCEPTION 'Second cleanup batch should leave 50 expired rows, found %', v_count;
  END IF;
  PERFORM public.reserve_account_recovery_attempt(v_cleanup_ip, v_cleanup_account);
  SELECT count(*) INTO v_count
  FROM public.account_recovery_attempts
  WHERE created_at < now() - interval '1 hour';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Third cleanup batch should remove all expired rows, found %', v_count;
  END IF;

  -- Both tables must have RLS enabled and no client-facing policies.
  IF NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class
       WHERE oid = 'public.account_recovery_codes'::regclass AND relrowsecurity
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class
       WHERE oid = 'public.account_recovery_attempts'::regclass AND relrowsecurity
     ) THEN
    RAISE EXCEPTION 'Recovery tables must both have row-level security enabled';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy
    WHERE polrelid IN (
      'public.account_recovery_codes'::regclass,
      'public.account_recovery_attempts'::regclass
    )
  ) THEN
    RAISE EXCEPTION 'Recovery tables must not expose any row-level security policies';
  END IF;

  -- Every privileged RPC must be SECURITY DEFINER with an empty search_path.
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'reserve_account_recovery_attempt',
        'replace_account_recovery_codes',
        'lookup_username_auth_user'
      )
      AND (
        NOT p.prosecdef
        OR NOT coalesce(p.proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""']::text[]
      )
  ) OR (
    SELECT count(*)
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'reserve_account_recovery_attempt',
        'replace_account_recovery_codes',
        'lookup_username_auth_user'
      )
  ) <> 3 THEN
    RAISE EXCEPTION 'Recovery RPCs must all be SECURITY DEFINER with an empty search_path';
  END IF;

  -- Client roles cannot read or mutate recovery material or invoke privileged RPCs.
  IF has_table_privilege('anon', 'public.account_recovery_codes', 'SELECT')
     OR has_table_privilege('authenticated', 'public.account_recovery_codes', 'SELECT')
     OR has_table_privilege('authenticated', 'public.account_recovery_codes', 'INSERT')
     OR has_table_privilege('authenticated', 'public.account_recovery_codes', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.account_recovery_codes', 'DELETE')
     OR has_table_privilege('anon', 'public.account_recovery_attempts', 'SELECT')
     OR has_table_privilege('authenticated', 'public.account_recovery_attempts', 'INSERT')
     OR has_table_privilege('authenticated', 'public.account_recovery_attempts', 'DELETE')
     OR has_function_privilege('anon', 'public.replace_account_recovery_codes(uuid,text[],boolean)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.lookup_username_auth_user(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Client role unexpectedly has recovery privileges';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.account_recovery_codes', 'SELECT,INSERT,UPDATE,DELETE')
     OR NOT has_table_privilege('service_role', 'public.account_recovery_attempts', 'SELECT,INSERT,DELETE')
     OR NOT has_function_privilege('service_role', 'public.replace_account_recovery_codes(uuid,text[],boolean)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.reserve_account_recovery_attempt(text,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.lookup_username_auth_user(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role is missing a required recovery RPC grant';
  END IF;

  SELECT array_agg(lpad(to_hex(n), 64, '0') ORDER BY n)
    INTO v_codes FROM generate_series(1, 8) AS n;

  -- Malformed and duplicate code sets must be rejected before any replacement.
  BEGIN
    PERFORM public.replace_account_recovery_codes(v_user, ARRAY[repeat('a',64)], false);
    RAISE EXCEPTION 'Wrong-sized code set was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'Wrong-sized code set was accepted' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.replace_account_recovery_codes(v_user, array_fill(repeat('a',64), ARRAY[8]), false);
    RAISE EXCEPTION 'Duplicate code hashes were accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'Duplicate code hashes were accepted' THEN RAISE; END IF;
  END;
  BEGIN
    v_codes[1] := 'not-a-valid-hash';
    PERFORM public.replace_account_recovery_codes(v_user, v_codes, false);
    RAISE EXCEPTION 'Malformed code hash was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'Malformed code hash was accepted' THEN RAISE; END IF;
  END;
  SELECT array_agg(lpad(to_hex(n), 64, '0') ORDER BY n)
    INTO v_codes FROM generate_series(1, 8) AS n;

  v_result := public.replace_account_recovery_codes(v_user, v_codes, false);
  IF v_result IS DISTINCT FROM true THEN RAISE EXCEPTION 'Initial enrollment failed'; END IF;

  v_result := public.replace_account_recovery_codes(v_user, v_codes, false);
  IF v_result IS DISTINCT FROM false THEN RAISE EXCEPTION 'Duplicate enrollment was not rejected'; END IF;

  v_result := public.replace_account_recovery_codes(v_user, v_codes, true);
  IF v_result IS DISTINCT FROM true THEN RAISE EXCEPTION 'Explicit replacement failed'; END IF;

  SELECT count(*) INTO v_count FROM public.account_recovery_codes WHERE user_id = v_user;
  IF v_count <> 8 THEN RAISE EXCEPTION 'Expected exactly 8 active recovery rows, got %', v_count; END IF;

  IF public.lookup_username_auth_user('u-' || repeat('1',64) || '@users.combinze.invalid') IS DISTINCT FROM v_user THEN
    RAISE EXCEPTION 'Internal username alias lookup failed';
  END IF;
  IF public.lookup_username_auth_user('attacker@example.com') IS NOT NULL THEN
    RAISE EXCEPTION 'Lookup accepted a non-internal email';
  END IF;

  -- Five attempts per account are allowed; the sixth is denied.
  FOR i IN 1..5 LOOP
    IF NOT public.reserve_account_recovery_attempt(v_ip, v_account) THEN
      RAISE EXCEPTION 'Account/IP attempt % was unexpectedly denied', i;
    END IF;
  END LOOP;
  IF public.reserve_account_recovery_attempt(v_ip, v_account) THEN
    RAISE EXCEPTION 'Sixth account attempt was unexpectedly allowed';
  END IF;

  -- IP limit is independently enforced across distinct accounts.
  FOR i IN 1..15 LOOP
    IF NOT public.reserve_account_recovery_attempt(v_ip, lpad(to_hex(i), 64, '0')) THEN
      RAISE EXCEPTION 'IP attempt % was unexpectedly denied', i + 5;
    END IF;
  END LOOP;
  IF public.reserve_account_recovery_attempt(v_ip, v_other_ip) THEN
    RAISE EXCEPTION 'Twenty-first IP attempt was unexpectedly allowed';
  END IF;

  -- Invalid hash shapes must fail closed.
  BEGIN
    PERFORM public.reserve_account_recovery_attempt('not-a-hash', v_account);
    RAISE EXCEPTION 'Malformed rate-limit key was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'Malformed rate-limit key was accepted' THEN RAISE; END IF;
  END;
END $$;

-- A consumed code cannot be consumed a second time by the same conditional update.
DO $$
DECLARE
  v_user uuid := '11111111-1111-4111-8111-111111111111';
  v_id uuid;
  v_first integer;
  v_second integer;
BEGIN
  SELECT id INTO v_id FROM public.account_recovery_codes
  WHERE user_id = v_user ORDER BY created_at, id LIMIT 1;

  UPDATE public.account_recovery_codes SET consumed_at = now()
  WHERE id = v_id AND consumed_at IS NULL;
  GET DIAGNOSTICS v_first = ROW_COUNT;

  UPDATE public.account_recovery_codes SET consumed_at = now()
  WHERE id = v_id AND consumed_at IS NULL;
  GET DIAGNOSTICS v_second = ROW_COUNT;

  IF v_first <> 1 OR v_second <> 0 THEN
    RAISE EXCEPTION 'One-time consumption invariant failed (first %, second %)', v_first, v_second;
  END IF;
END $$;



-- Proxy nonce storage is private and consumes a nonce exactly once.
DO $nonce$
DECLARE
  v_nonce text := repeat('d', 48);
  v_second text := repeat('e', 48);
  v_first boolean;
  v_replay boolean;
  v_cleanup_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.account_recovery_proxy_nonces'::regclass AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Proxy nonce table must have RLS enabled';
  END IF;
  IF has_table_privilege('anon', 'public.account_recovery_proxy_nonces', 'SELECT')
     OR has_table_privilege('authenticated', 'public.account_recovery_proxy_nonces', 'INSERT')
     OR has_table_privilege('service_role', 'public.account_recovery_proxy_nonces', 'SELECT')
     OR has_table_privilege('service_role', 'public.account_recovery_proxy_nonces', 'INSERT')
     OR has_table_privilege('service_role', 'public.account_recovery_proxy_nonces', 'DELETE')
     OR has_function_privilege('anon', 'public.consume_account_recovery_proxy_nonce(text,timestamp with time zone)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.consume_account_recovery_proxy_nonce(text,timestamp with time zone)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Proxy nonce privileges are not restricted to service_role';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'account_recovery_proxy_nonces'
      AND indexname = 'account_recovery_proxy_nonces_expiry_idx'
  ) THEN
    RAISE EXCEPTION 'Proxy nonce expiry cleanup index is missing';
  END IF;
  IF pg_catalog.pg_get_functiondef(
       'public.consume_account_recovery_proxy_nonce(text,timestamp with time zone)'::regprocedure
     ) !~* 'limit[[:space:]]+100[[:space:]]+for update skip locked' THEN
    RAISE EXCEPTION 'Proxy nonce cleanup must be batched and skip locked rows';
  END IF;

  -- Each nonce consume reaps at most 100 expired rows, then accepts its own
  -- fresh nonce. Three calls must drain a 250-row backlog in 100/100/50 batches.
  INSERT INTO public.account_recovery_proxy_nonces(nonce, expires_at)
  SELECT lpad(pg_catalog.to_hex(n), 48, '0'), now() - interval '2 minutes'
  FROM generate_series(1, 250) AS n;
  IF public.consume_account_recovery_proxy_nonce(repeat('a', 48), now() + interval '2 minutes') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'First nonce consume failed while cleaning expired rows';
  END IF;
  SELECT count(*) INTO v_cleanup_count FROM public.account_recovery_proxy_nonces
  WHERE expires_at <= now();
  IF v_cleanup_count <> 150 THEN
    RAISE EXCEPTION 'First nonce cleanup should leave 150 expired rows, found %', v_cleanup_count;
  END IF;
  IF public.consume_account_recovery_proxy_nonce(repeat('b', 48), now() + interval '2 minutes') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Second nonce consume failed while cleaning expired rows';
  END IF;
  SELECT count(*) INTO v_cleanup_count FROM public.account_recovery_proxy_nonces
  WHERE expires_at <= now();
  IF v_cleanup_count <> 50 THEN
    RAISE EXCEPTION 'Second nonce cleanup should leave 50 expired rows, found %', v_cleanup_count;
  END IF;
  IF public.consume_account_recovery_proxy_nonce(repeat('c', 48), now() + interval '2 minutes') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Third nonce consume failed while cleaning expired rows';
  END IF;
  SELECT count(*) INTO v_cleanup_count FROM public.account_recovery_proxy_nonces
  WHERE expires_at <= now();
  IF v_cleanup_count <> 0 THEN
    RAISE EXCEPTION 'Third nonce cleanup should remove all expired rows, found %', v_cleanup_count;
  END IF;

  IF public.consume_account_recovery_proxy_nonce('invalid', now() + interval '2 minutes') THEN
    RAISE EXCEPTION 'Malformed nonce was accepted';
  END IF;
  IF public.consume_account_recovery_proxy_nonce(v_second, now() - interval '1 second') THEN
    RAISE EXCEPTION 'Expired nonce was accepted';
  END IF;
  v_first := public.consume_account_recovery_proxy_nonce(v_nonce, now() + interval '2 minutes');
  v_replay := public.consume_account_recovery_proxy_nonce(v_nonce, now() + interval '2 minutes');
  IF v_first IS DISTINCT FROM true OR v_replay IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Proxy nonce replay protection failed (first %, replay %)', v_first, v_replay;
  END IF;
END $nonce$;

-- Prove the service role can use the narrow RPC without direct table privileges.
SET ROLE service_role;
DO $service_nonce$
DECLARE
  v_user uuid := '11111111-1111-4111-8111-111111111111';
  v_lookup uuid;
  v_codes text[];
BEGIN
  IF public.consume_account_recovery_proxy_nonce(repeat('f', 48), now() + interval '2 minutes') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Service-role nonce RPC failed';
  END IF;
  IF NOT public.reserve_account_recovery_attempt(repeat('6', 64), repeat('7', 64)) THEN
    RAISE EXCEPTION 'Service-role recovery rate-limit RPC failed';
  END IF;
  v_lookup := public.lookup_username_auth_user('u-' || repeat('1', 64) || '@users.combinze.invalid');
  IF v_lookup IS DISTINCT FROM v_user THEN
    RAISE EXCEPTION 'Service-role username lookup RPC failed';
  END IF;
  SELECT array_agg(lpad(to_hex(n), 64, '0') ORDER BY n)
    INTO v_codes FROM generate_series(1, 8) AS n;
  IF public.replace_account_recovery_codes(v_user, v_codes, false) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Service-role recovery-code replacement unexpectedly bypassed existing-code confirmation';
  END IF;
END $service_nonce$;
RESET ROLE;

SELECT 'account recovery database tests passed' AS result;
