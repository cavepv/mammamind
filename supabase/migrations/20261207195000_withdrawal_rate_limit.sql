create table public.withdrawal_rate_limits (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null
);

create index withdrawal_rate_limits_created_at_idx
  on public.withdrawal_rate_limits (created_at);
create index withdrawal_rate_limits_ip_hash_created_at_idx
  on public.withdrawal_rate_limits (ip_hash, created_at);

create extension if not exists pg_cron;

select cron.schedule(
  'withdrawal-rate-limit-cleanup',
  '* * * * *',
  $$delete from public.withdrawal_rate_limits where created_at <= now() - interval '10 minutes'$$
);

alter table public.withdrawal_rate_limits enable row level security;
revoke all on public.withdrawal_rate_limits from public, anon, authenticated;

create or replace function public.consume_withdrawal_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_request_count bigint;
begin
  if p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid IP hash';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_ip_hash, 0));
  v_now := pg_catalog.clock_timestamp();

  delete from public.withdrawal_rate_limits
  where created_at <= v_now - interval '10 minutes';

  select count(*) into v_request_count
  from public.withdrawal_rate_limits
  where ip_hash = p_ip_hash
    and created_at > v_now - interval '10 minutes';

  if v_request_count >= 5 then
    return false;
  end if;

  insert into public.withdrawal_rate_limits (ip_hash, created_at)
  values (p_ip_hash, v_now);

  return true;
end;
$$;

revoke all on function public.consume_withdrawal_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_withdrawal_rate_limit(text) to service_role;
