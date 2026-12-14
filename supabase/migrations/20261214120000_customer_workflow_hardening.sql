-- Persist the customer's current comparison set as part of the existing event stream.
alter table public.session_events drop constraint session_events_event_type_check;
alter table public.session_events add constraint session_events_event_type_check check (
  event_type in ('session_opened', 'product_viewed', 'product_shortlisted', 'compare_opened',
    'note_added', 'discussed', 'revisit', 'product_decision', 'comparison_changed')
);

drop trigger if exists vizora_selection_event on public.session_events;
create trigger vizora_selection_event before insert on public.session_events
  for each row when (new.event_type in ('product_shortlisted', 'product_decision', 'discussed', 'note_added', 'comparison_changed'))
  execute function public.bump_session_selection();

create or replace function public.record_public_session_event(
  p_token text, p_request_id uuid, p_type text, p_product uuid,
  p_metadata jsonb, p_expected_version integer
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  target public.sessions%rowtype;
  previous public.session_event_requests%rowtype;
  payload jsonb := to_jsonb(sha256(convert_to(
    jsonb_build_array(p_type, p_product, p_metadata, p_expected_version)::text, 'UTF8'
  )));
  revisit boolean := false;
begin
  select * into target from public.sessions
    where share_token = p_token and public_access = 'published' for update;
  if not found then raise sqlstate 'PT404'; end if;

  select * into previous from public.session_event_requests
    where session_id = target.id and request_id = p_request_id;
  if found then
    if previous.payload <> payload then raise sqlstate 'PT409'; end if;
    return previous.selection_version;
  end if;

  if p_type in ('product_shortlisted', 'product_decision', 'discussed', 'comparison_changed')
    and p_expected_version is distinct from target.selection_version then
    raise sqlstate 'PT409';
  end if;

  if p_type not in ('session_opened', 'compare_opened', 'comparison_changed') and (
    p_product is null or not exists (
      select 1 from public.session_products where session_id = target.id
        and vendor_id = target.vendor_id and product_id = p_product
    )
  ) then raise sqlstate 'PT422'; end if;

  if p_type in ('compare_opened', 'comparison_changed') and exists (
    select 1 from jsonb_array_elements_text(coalesce(p_metadata->'compareIds', '[]')) as compared(id)
      where not exists (select 1 from public.session_products where session_id = target.id
        and vendor_id = target.vendor_id and product_id = compared.id::uuid)
  ) then raise sqlstate 'PT422'; end if;

  if p_type = 'session_opened' then
    revisit := p_metadata->>'visitorKey' is not null and exists (
      select 1 from public.session_events where session_id = target.id and vendor_id = target.vendor_id
        and event_type = 'session_opened' and metadata->>'visitorKey' = p_metadata->>'visitorKey'
    );
    p_metadata := p_metadata || jsonb_build_object('isRevisit', revisit);
    update public.sessions set open_count = open_count + 1, last_opened_at = now()
      where id = target.id;
  end if;

  insert into public.session_events (vendor_id, session_id, event_type, product_id, metadata)
    values (target.vendor_id, target.id, p_type, p_product, p_metadata);
  if revisit then
    insert into public.session_events (vendor_id, session_id, event_type, metadata)
      values (target.vendor_id, target.id, 'revisit', p_metadata);
  end if;

  select selection_version into target.selection_version from public.sessions where id = target.id;
  insert into public.session_event_requests values (target.id, p_request_id, payload, target.selection_version);
  return target.selection_version;
end;
$$;
revoke all on function public.record_public_session_event(text, uuid, text, uuid, jsonb, integer)
  from public, anon, authenticated;
grant execute on function public.record_public_session_event(text, uuid, text, uuid, jsonb, integer)
  to service_role;

create or replace function public.get_public_session_state(p_token text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'vendor_id', s.vendor_id, 'title', s.title, 'customer_name', s.customer_name,
    'selectionVersion', s.selection_version,
    'productIds', coalesce((
      select jsonb_agg(sp.product_id order by sp.sort_order, sp.product_id)
      from public.session_products sp where sp.session_id = s.id and sp.vendor_id = s.vendor_id
    ), '[]'),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'event_type', e.event_type, 'product_id', e.product_id, 'metadata', e.metadata
      ) order by e.selection_version nulls first, e.created_at, e.id)
      from public.session_events e
      where e.session_id = s.id and e.vendor_id = s.vendor_id
        and e.event_type in ('product_shortlisted', 'product_decision', 'discussed', 'note_added', 'comparison_changed', 'compare_opened')
        and (e.event_type in ('comparison_changed', 'compare_opened') or exists (
          select 1 from public.session_products sp where sp.vendor_id = e.vendor_id
            and sp.session_id = e.session_id and sp.product_id = e.product_id
        ))
    ), '[]')
  )
  from public.sessions s where s.share_token = p_token and s.public_access = 'published';
$$;
revoke all on function public.get_public_session_state(text) from public, anon, authenticated;
grant execute on function public.get_public_session_state(text) to service_role;

create table public.public_session_rate_limits (
  bucket_key text not null,
  window_start bigint not null,
  request_count integer not null default 0,
  primary key (bucket_key, window_start)
);
alter table public.public_session_rate_limits enable row level security;
revoke all on public.public_session_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.public_session_rate_limits to service_role;

create function public.consume_public_session_rate_limit(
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
