-- Preserve existing links while requiring explicit publication for new sessions.
alter table public.sessions add column public_access text not null default 'published'
  check (public_access in ('published', 'unpublished', 'revoked'));
alter table public.sessions alter column public_access set default 'unpublished';

create table public.session_event_requests (
  session_id uuid not null references public.sessions(id) on delete cascade,
  request_id uuid not null,
  payload jsonb not null,
  selection_version integer not null,
  primary key (session_id, request_id)
);
alter table public.session_event_requests enable row level security;
revoke all on public.session_event_requests from public, anon, authenticated;
grant select, insert on public.session_event_requests to service_role;

create function public.record_public_session_event(
  p_token text, p_request_id uuid, p_type text, p_product uuid,
  p_metadata jsonb, p_expected_version integer
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  target public.sessions%rowtype;
  previous public.session_event_requests%rowtype;
  -- Store a fingerprint instead of a second copy of customer notes.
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

  if p_type in ('product_shortlisted', 'product_decision', 'discussed')
    and p_expected_version is distinct from target.selection_version then
    raise sqlstate 'PT409';
  end if;

  if p_type not in ('session_opened', 'compare_opened') and (
    p_product is null or not exists (
      select 1 from public.session_products where session_id = target.id
        and vendor_id = target.vendor_id and product_id = p_product
    )
  ) then raise sqlstate 'PT422'; end if;

  if p_type = 'compare_opened' and exists (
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

-- A single statement gives state, membership and version the same snapshot.
create function public.get_public_session_state(p_token text)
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
      join public.session_products sp using (vendor_id, session_id, product_id)
      where e.session_id = s.id and e.vendor_id = s.vendor_id
        and e.event_type in ('product_shortlisted', 'product_decision', 'discussed', 'note_added')
    ), '[]')
  )
  from public.sessions s where s.share_token = p_token and s.public_access = 'published';
$$;
revoke all on function public.get_public_session_state(text) from public, anon, authenticated;
grant execute on function public.get_public_session_state(text) to service_role;

create function public.get_public_session_image_path(p_token text, p_image uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select i.storage_path
    from public.sessions s
    join public.session_products sp on sp.session_id = s.id and sp.vendor_id = s.vendor_id
    join public.product_images i on i.product_id = sp.product_id and i.vendor_id = sp.vendor_id
    where s.share_token = p_token and s.public_access = 'published' and i.id = p_image
      and split_part(i.storage_path, '/', 1) = s.vendor_id::text;
$$;
revoke all on function public.get_public_session_image_path(text, uuid) from public, anon, authenticated;
grant execute on function public.get_public_session_image_path(text, uuid) to service_role;
