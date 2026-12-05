-- Run after the base schema and migrations in a disposable database.
begin;

do $$
begin
  assert not has_function_privilege('anon',
    'public.reconcile_estimate(uuid,uuid,uuid,integer,integer,uuid,jsonb,jsonb,jsonb,jsonb)', 'execute');
  assert not has_table_privilege('authenticated', 'public.estimate_reconciliations', 'select');
end;
$$;

set local role service_role;
do $$
declare
  vendor uuid;
  other_vendor uuid;
  test_session_id uuid;
  product uuid;
  test_estimate_id uuid;
  test_selection_version integer;
  idempotency_key uuid := gen_random_uuid();
  first_lines jsonb := '[{"snapshot":{"name":"Old sample"},"unitPrice":"50"}]';
  new_lines jsonb := '[{"snapshot":{"name":"New sample"},"unitPrice":"100"}]';
  saved public.estimates;
begin
  insert into public.vendors (business_name) values ('Reconciliation test') returning id into vendor;
  insert into public.vendors (business_name) values ('Other tenant') returning id into other_vendor;
  insert into public.sessions (vendor_id, title, share_token)
    values (vendor, 'Test session', gen_random_uuid()::text) returning id into test_session_id;
  insert into public.products (vendor_id, name, sku) values (vendor, 'Original product', 'TEST-SKU') returning id into product;
  insert into public.session_products (session_id, product_id) values (test_session_id, product);
  begin
    insert into public.session_events (session_id, product_id, event_type, metadata)
      values (test_session_id, product, 'product_decision', '{"decision":"confirmed"}');
    raise exception 'Accepted confirmation outside the shortlist';
  exception when sqlstate 'PT409' then null;
  end;
  insert into public.session_events (session_id, product_id, event_type, metadata)
    values (test_session_id, product, 'product_shortlisted', '{"selected":true}'),
           (test_session_id, product, 'product_decision', '{"decision":"confirmed"}');
  select selection_version into test_selection_version from public.sessions where id = test_session_id;
  insert into public.estimates (vendor_id, session_id, revision, worksheet, totals)
    values (vendor, test_session_id, 1, jsonb_build_object('lines', first_lines), '{}') returning id into test_estimate_id;

  update public.session_products set unresolved_question = 'Check the finish'
    where session_products.session_id = test_session_id and product_id = product;
  begin
    perform public.reconcile_estimate(vendor, test_session_id, test_estimate_id, 1, test_selection_version,
      idempotency_key, '{"actions":["replace"]}', jsonb_build_object('lines', new_lines), '{}', '{}');
    raise exception 'Accepted an outdated selection version';
  exception when sqlstate 'PT409' then null;
  end;
  test_selection_version := test_selection_version + 1;

  begin
    perform public.reconcile_estimate(other_vendor, test_session_id, test_estimate_id, 1, test_selection_version,
      idempotency_key, '{"actions":["replace"]}', jsonb_build_object('lines', new_lines), '{}', '{}');
    raise exception 'Accepted another vendor';
  exception when sqlstate 'PT404' then null;
  end;

  -- Fail the audit write after the estimate update. The statement must roll back both.
  begin
    perform public.reconcile_estimate(vendor, test_session_id, test_estimate_id, 1, test_selection_version,
      gen_random_uuid(), null, jsonb_build_object('lines', new_lines), '{}', '{}');
    raise exception 'Accepted an invalid audit record';
  exception when not_null_violation then null;
  end;
  assert (select version from public.estimates where id = test_estimate_id) = 1;
  assert (select worksheet -> 'lines' from public.estimates where id = test_estimate_id) = first_lines;
  assert not exists (select from public.estimate_reconciliations r where r.estimate_id = test_estimate_id);

  saved := public.reconcile_estimate(vendor, test_session_id, test_estimate_id, 1, test_selection_version,
    idempotency_key, '{"actions":["replace"]}', jsonb_build_object('lines', new_lines), '{"grandTotal":"100.00"}', '{}');
  assert saved.version = 2;
  assert saved.totals ->> 'grandTotal' = '100.00';
  assert (select before_lines from public.estimate_reconciliations r where r.estimate_id = test_estimate_id) = first_lines;
  assert (select after_lines from public.estimate_reconciliations r where r.estimate_id = test_estimate_id) = new_lines;

  saved := public.reconcile_estimate(vendor, test_session_id, test_estimate_id, 1, test_selection_version,
    idempotency_key, '{"actions":["replace"]}', jsonb_build_object('lines', new_lines), '{}', '{}');
  assert saved.version = 2;
  assert (select count(*) from public.estimate_reconciliations r where r.estimate_id = test_estimate_id) = 1;
  assert (select count(*) from public.session_events e where e.session_id = test_session_id) = 2;

  begin
    perform public.reconcile_estimate(vendor, test_session_id, test_estimate_id, 1, test_selection_version,
      gen_random_uuid(), '{"actions":["replace"]}', jsonb_build_object('lines', new_lines), '{}', '{}');
    raise exception 'Accepted an outdated estimate version';
  exception when sqlstate 'PT409' then null;
  end;

  delete from public.vendors where id = vendor;
  assert not exists (select from public.estimates where id = test_estimate_id);
  assert not exists (select from public.estimate_reconciliations r where r.estimate_id = test_estimate_id);
end;
$$;

rollback;
