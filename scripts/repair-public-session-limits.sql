-- Restore only the limiter from 20261214120000 without replacing later session functions.
begin;
create table if not exists public.public_session_rate_limits (
  bucket_key text not null,
  window_start bigint not null,
  request_count integer not null default 0,
  primary key (bucket_key, window_start)
);
alter table public.public_session_rate_limits enable row level security;
revoke all on public.public_session_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.public_session_rate_limits to service_role;

create or replace function public.consume_public_session_rate_limit(
  p_token text, p_ip text, p_scope text,
  p_token_limit integer, p_ip_limit integer, p_window_seconds integer
) returns table (allowed boolean, retry_after integer)
language plpgsql security invoker set search_path = '' as $$
declare
  window_id bigint;
  token_key text;
  ip_key text;
  token_count integer;
  ip_count integer;
  retry integer;
begin
  if p_token_limit < 1 or p_ip_limit < 1 or p_window_seconds < 1
    or length(p_scope) > 40 or length(p_token) > 128 or length(p_ip) > 128 then
    raise exception 'Invalid public rate limit configuration';
  end if;
  window_id := floor(extract(epoch from clock_timestamp()) / p_window_seconds)::bigint;
  token_key := encode(sha256(convert_to('token|' || p_scope || '|' || coalesce(p_token, ''), 'UTF8')), 'hex');
  ip_key := encode(sha256(convert_to('ip|' || p_scope || '|' || coalesce(p_ip, ''), 'UTF8')), 'hex');

  insert into public.public_session_rate_limits as limits (bucket_key, window_start, request_count)
    values (token_key, window_id, 1)
  on conflict (bucket_key, window_start) do update
    set request_count = limits.request_count + 1
  returning request_count into token_count;

  insert into public.public_session_rate_limits as limits (bucket_key, window_start, request_count)
    values (ip_key, window_id, 1)
  on conflict (bucket_key, window_start) do update
    set request_count = limits.request_count + 1
  returning request_count into ip_count;

  if mod(extract(epoch from clock_timestamp())::bigint, 60) = 0 then
    delete from public.public_session_rate_limits where window_start < window_id - 1440;
  end if;

  retry := greatest(1, ((window_id + 1) * p_window_seconds - floor(extract(epoch from clock_timestamp())))::integer);
  return query select token_count <= p_token_limit and ip_count <= p_ip_limit, retry;
end;
$$;
revoke all on function public.consume_public_session_rate_limit(text, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_public_session_rate_limit(text, text, text, integer, integer, integer)
  to service_role;
notify pgrst, 'reload schema';
commit;
