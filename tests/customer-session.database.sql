-- Apply schema.sql and all migrations to a disposable PostgreSQL database first.
begin;

do $$
begin
  assert not has_function_privilege('anon', 'public.get_public_session_state(text)', 'execute');
  assert not has_function_privilege('authenticated', 'public.get_public_session_image_path(text,uuid)', 'execute');
  assert not has_function_privilege('anon', 'public.record_public_session_event(text,uuid,text,uuid,jsonb,integer)', 'execute');
  assert not has_function_privilege('anon', 'public.consume_public_session_rate_limit(text,text,text,integer,integer,integer)', 'execute');
  assert not has_function_privilege('anon', 'public.request_session_estimate(text,uuid,integer,uuid[])', 'execute');
  assert not has_table_privilege('authenticated', 'public.session_event_requests', 'select');
  assert not has_table_privilege('anon', 'public.public_session_rate_limits', 'select');
end;
$$;

set local role service_role;
do $$
declare
  vendor uuid;
  other_vendor uuid;
  session uuid;
  product uuid;
  foreign_product uuid;
  image uuid;
  token text := replace(gen_random_uuid()::text, '-', '');
  rotated text := replace(gen_random_uuid()::text, '-', '');
  request uuid := gen_random_uuid();
  pricing uuid := gen_random_uuid();
  opened uuid := gen_random_uuid();
  opened_again uuid := gen_random_uuid();
  version integer;
  saved integer;
  compared integer;
  rate_ok boolean;
begin
  insert into public.vendors (business_name) values ('Session test') returning id into vendor;
  insert into public.vendors (business_name) values ('Other showroom') returning id into other_vendor;
  insert into public.sessions (vendor_id, title, share_token) values (vendor, 'Test', token) returning id into session;
  insert into public.products (vendor_id, name, sku) values (vendor, 'Product', 'SESSION-1') returning id into product;
  insert into public.products (vendor_id, name, sku) values (other_vendor, 'Other product', 'SESSION-2') returning id into foreign_product;
  insert into public.product_images (vendor_id, product_id, storage_path, public_url)
    values (vendor, product, vendor || '/test.png', '') returning id into image;
  insert into public.session_products (session_id, product_id, sales_note) values (session, product, 'Private salesperson note');

  assert public.get_public_session_state(token) is null;
  begin
    perform public.record_public_session_event(token, request, 'note_added', product, '{"note":"Blocked"}', null);
    raise exception 'Unpublished write accepted';
  exception when sqlstate 'PT404' then null;
  end;

  update public.sessions set public_access = 'published', status = 'archived' where id = session
    returning selection_version into version;
  assert public.get_public_session_image_path(token, image) = vendor || '/test.png';
  assert public.get_public_session_state(token)::text not like '%Private salesperson note%';

  compared := public.record_public_session_event(token, gen_random_uuid(), 'comparison_changed', null,
    jsonb_build_object('compareIds', jsonb_build_array(product)), version);
  assert compared = version + 1;
  version := compared;
  assert public.get_public_session_state(token)::text like '%comparison_changed%';
  begin
    perform public.record_public_session_event(token, gen_random_uuid(), 'comparison_changed', null,
      jsonb_build_object('compareIds', jsonb_build_array(foreign_product)), compared);
    raise exception 'Foreign comparison product accepted';
  exception when sqlstate 'PT422' then null;
  end;

  select allowed into rate_ok from public.consume_public_session_rate_limit(token, '127.0.0.1', 'test', 1, 10, 60);
  assert rate_ok;
  select allowed into rate_ok from public.consume_public_session_rate_limit(token, '127.0.0.1', 'test', 1, 10, 60);
  assert not rate_ok;

  saved := public.record_public_session_event(token, request, 'product_shortlisted', product, '{"selected":true}', version);
  assert saved = version + 1;
  assert public.record_public_session_event(token, request, 'product_shortlisted', product, '{"selected":true}', version) = saved;
  assert (select count(*) from public.session_events where session_id = session and event_type = 'product_shortlisted') = 1;
  begin
    perform public.record_public_session_event(token, gen_random_uuid(), 'product_shortlisted', product, '{"selected":false}', version);
    raise exception 'Stale change accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.record_public_session_event(token, request, 'product_shortlisted', product, '{"selected":false}', saved);
    raise exception 'Changed request accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.record_public_session_event(token, gen_random_uuid(), 'note_added', foreign_product, '{"note":"Blocked"}', null);
    raise exception 'Foreign product accepted';
  exception when sqlstate 'PT422' then null;
  end;

  perform public.record_public_session_event(token, opened, 'session_opened', null, '{"visitorKey":"same-visitor"}', null);
  assert (select count(*) from public.session_events where session_id = session and event_type = 'session_opened' and metadata->>'isRevisit' = 'false') = 1;
  perform public.record_public_session_event(token, opened, 'session_opened', null, '{"visitorKey":"same-visitor"}', null);
  perform public.record_public_session_event(token, opened_again, 'session_opened', null, '{"visitorKey":"same-visitor"}', null);
  assert (select open_count from public.sessions where id = session) = 2;
  assert (select count(*) from public.session_events where session_id = session and event_type = 'revisit') = 1;
  assert (select count(*) from public.session_events where session_id = session and event_type = 'session_opened' and metadata->>'isRevisit' = 'true') = 1;

  begin
    perform public.request_session_estimate(token, gen_random_uuid(), saved, array[foreign_product]);
    raise exception 'Unlisted item accepted';
  exception when sqlstate 'PT422' then null;
  end;
  begin
    perform public.request_session_estimate(token, gen_random_uuid(), saved - 1, array[product]);
    raise exception 'Stale request accepted';
  exception when sqlstate 'PT409' then null;
  end;
  version := saved;
  saved := public.request_session_estimate(token, pricing, version, array[product]);
  assert saved = version + 1;
  assert public.request_session_estimate(token, pricing, version, array[product]) = saved;
  assert public.request_session_estimate(token, gen_random_uuid(), saved, array[product]) = saved;
  assert (select count(*) from public.session_events where session_id = session and event_type = 'estimate_requested') = 1;
  assert public.get_public_session_state(token)->'requestedProductIds' = jsonb_build_array(product);
  assert (select metadata->'items'->0->>'sku' from public.session_events where session_id = session and event_type = 'estimate_requested') = 'SESSION-1';

  update public.sessions set public_access = 'revoked' where id = session;
  begin
    perform public.request_session_estimate(token, pricing, version, array[product]);
    raise exception 'Revoked request accepted';
  exception when sqlstate 'PT404' then null;
  end;
  update public.sessions set status = 'active' where id = session;
  assert public.get_public_session_state(token) is null;
  assert public.get_public_session_image_path(token, image) is null;
  begin
    perform public.record_public_session_event(token, request, 'product_shortlisted', product, '{"selected":true}', version);
    raise exception 'Revoked replay accepted';
  exception when sqlstate 'PT404' then null;
  end;
  update public.sessions set public_access = 'published', share_token = rotated where id = session;
  assert public.get_public_session_state(token) is null;
  assert (public.get_public_session_state(rotated)->>'selectionVersion')::integer = saved;
end;
$$;

rollback;
