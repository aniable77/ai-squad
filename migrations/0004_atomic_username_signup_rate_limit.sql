create or replace function public.reserve_username_signup_attempt(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_ip_hash is null or length(p_ip_hash) <> 64 then
    raise exception 'Invalid IP hash';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_ip_hash, 0));

  delete from public.username_signup_attempts
  where created_at < pg_catalog.now() - interval '1 hour';

  select count(*)::integer
    into v_count
  from public.username_signup_attempts
  where ip_hash = p_ip_hash
    and created_at >= pg_catalog.now() - interval '1 hour';

  if v_count >= 5 then
    return false;
  end if;

  insert into public.username_signup_attempts (ip_hash)
  values (p_ip_hash);

  return true;
end;
$$;

revoke all on function public.reserve_username_signup_attempt(text) from public, anon, authenticated;
grant execute on function public.reserve_username_signup_attempt(text) to service_role;
