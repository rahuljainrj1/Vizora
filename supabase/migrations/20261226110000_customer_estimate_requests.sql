-- Run this entire file, including COMMIT, in one query.
begin;

-- Customer requests are separate from purchase decisions and staff estimates.
alter table public.session_events drop constraint if exists session_events_event_type_check;
alter table public.session_events add constraint session_events_event_type_check check (
  event_type in ('session_opened', 'product_viewed', 'product_shortlisted', 'compare_opened',
    'note_added', 'discussed', 'revisit', 'product_decision', 'comparison_changed', 'estimate_requested')
);
create index if not exists session_estimate_requests_idx on public.session_events
  (vendor_id, session_id, created_at desc, id desc) where event_type = 'estimate_requested';

drop trigger if exists vizora_request_event on public.session_events;
create trigger vizora_request_event before insert on public.session_events
  for each row when (new.event_type = 'estimate_requested')
  execute function public.bump_session_selection();

alter table public.estimates add column if not exists request_event_id uuid unique
  references public.session_events(id) on delete set null;

create or replace function public.request_session_estimate(
  p_token text, p_request_id uuid, p_expected_version integer, p_ids uuid[]
) returns integer language plpgsql security invoker set search_path = '' as $request$
declare
  target public.sessions%rowtype;
  receipt public.session_event_requests%rowtype;
  previous jsonb;
  items jsonb;
  payload jsonb := jsonb_build_array('estimate_requested', p_ids, p_expected_version);
begin
  target := (
    select s from public.sessions as s
    where s.share_token = p_token and s.public_access = 'published' and s.status = 'active'
    for update
  );
  if target.id is null then raise sqlstate 'PT404'; end if;
  receipt := (
    select r from public.session_event_requests as r
    where r.session_id = target.id and r.request_id = p_request_id
  );
  if receipt.request_id is not null then
    if receipt.payload <> payload then raise sqlstate 'PT409'; end if;
    return receipt.selection_version;
  end if;
  if p_expected_version is distinct from target.selection_version then raise sqlstate 'PT409'; end if;
  if coalesce(cardinality(p_ids),0) not between 1 and 300 then raise sqlstate 'PT422'; end if;

  -- Read the latest shortlist/decision per product under the same session lock as edits.
  items := (
    with latest as (
      select distinct on (e.product_id) e.product_id, e.event_type, e.metadata
      from public.session_events e
      where e.session_id = target.id and e.vendor_id = target.vendor_id
        and e.product_id = any(p_ids) and e.event_type in ('product_shortlisted','product_decision')
      order by e.product_id, e.selection_version desc nulls last, e.created_at desc, e.id desc
    )
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'sku', p.sku,
      'finish', p.finish_color) order by p.id)
    from latest l join public.session_products sp on sp.product_id = l.product_id
      and sp.session_id = target.id and sp.vendor_id = target.vendor_id
    join public.products p on p.id = sp.product_id and p.vendor_id = sp.vendor_id
    where (l.event_type = 'product_shortlisted' and l.metadata->'selected' is distinct from 'false'::jsonb)
       or (l.event_type = 'product_decision' and l.metadata->>'decision' in ('selected','confirmed','undecided'))
  );
  if coalesce(jsonb_array_length(items),0) <> cardinality(p_ids) then raise sqlstate 'PT422'; end if;

  previous := (
    select e.metadata->'items' from public.session_events e
    where e.vendor_id = target.vendor_id and e.session_id = target.id and e.event_type = 'estimate_requested'
    order by e.created_at desc, e.id desc limit 1
  );
  if previous is distinct from items then
    insert into public.session_events (vendor_id, session_id, event_type, metadata, created_at)
      values (target.vendor_id, target.id, 'estimate_requested', jsonb_build_object('items',items), clock_timestamp());
    target.selection_version := (select s.selection_version from public.sessions s where s.id = target.id);
  end if;
  insert into public.session_event_requests values (target.id, p_request_id, payload, target.selection_version);
  return target.selection_version;
end;
$request$;
revoke all on function public.request_session_estimate(text,uuid,integer,uuid[]) from public, anon, authenticated;
grant execute on function public.request_session_estimate(text,uuid,integer,uuid[]) to service_role;

create or replace function public.get_public_session_state(p_token text)
returns jsonb language sql stable security invoker set search_path = '' as $state$
  select jsonb_build_object(
    'id', s.id, 'vendor_id', s.vendor_id, 'title', s.title, 'customer_name', s.customer_name,
    'selectionVersion', s.selection_version,
    'canRequestEstimate', s.status = 'active',
    'requestedProductIds', coalesce((
      select jsonb_path_query_array(e.metadata, '$.items[*].id')
      from public.session_events e where e.vendor_id = s.vendor_id and e.session_id = s.id
        and e.event_type = 'estimate_requested'
      order by e.created_at desc, e.id desc limit 1
    ), '[]'),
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
$state$;
revoke all on function public.get_public_session_state(text) from public, anon, authenticated;
grant execute on function public.get_public_session_state(text) to service_role;

commit;

select
  to_regprocedure('public.request_session_estimate(text,uuid,integer,uuid[])') is not null as request_function_ready,
  exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'estimates' and column_name = 'request_event_id') as estimate_link_ready,
  exists (select 1 from pg_trigger where tgrelid = 'public.session_events'::regclass
    and tgname = 'vizora_request_event' and tgenabled <> 'D') as request_trigger_ready;
