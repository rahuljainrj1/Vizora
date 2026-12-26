-- Run on a disposable database after applying the migrations. No fixture is committed.
begin;
do $test$
declare
  v uuid := gen_random_uuid();
  s uuid := gen_random_uuid();
  e uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  link uuid;
  revised uuid;
  result jsonb;
begin
  assert not has_function_privilege('anon','public.respond_to_estimate(uuid,text,text)','execute');
  assert not has_function_privilege('authenticated','public.manage_estimate_link(uuid,uuid,uuid,integer,text,uuid)','execute');
  insert into public.vendors(id,business_name) values(v,'Quote check');
  insert into public.sessions(id,vendor_id,title,share_token,public_access)
    values(s,v,'Kitchen',gen_random_uuid()::text,'published');
  insert into public.estimates(id,vendor_id,session_id,revision,worksheet,totals)
    values(e,v,s,1,'{"lines":[{"name":"Oak"}]}','{"grandTotal":"100.00"}');
  begin
    perform public.manage_estimate_link(v,s,e,1,'share',doc);
    raise exception 'Missing PDF was shared';
  exception when sqlstate 'PT409' then null;
  end;
  insert into public.estimate_documents(id,vendor_id,estimate_id,estimate_version,estimate_revision,status,generated_at)
    values(doc,v,e,1,1,'ready',now());
  begin
    perform public.manage_estimate_link(gen_random_uuid(),s,e,1,'share',doc);
    raise exception 'Foreign showroom shared an estimate';
  exception when sqlstate 'PT404' then null;
  end;
  result := public.manage_estimate_link(v,s,e,1,'share',doc);
  link := (result->>'token')::uuid;
  assert link is not null;
  assert result = public.manage_estimate_link(v,s,e,1,'share',doc);
  assert public.respond_to_estimate(link,'changes_requested','Change finish') = 'changes_requested';
  assert public.respond_to_estimate(link,'changes_requested','Change finish') = 'changes_requested';
  assert (select count(*) from public.session_events where session_id = s and event_type = 'estimate_changes_requested') = 1;
  begin
    perform public.respond_to_estimate(link,'accepted',null);
    raise exception 'Decision overwritten';
  exception when sqlstate 'PT409' then null;
  end;
  revised := (public.manage_estimate_link(v,s,e,1,'revise',null)->>'id')::uuid;
  assert revised <> e and revised is not null;
  assert (public.manage_estimate_link(v,s,e,1,'revise',null)->>'id')::uuid = revised;
  assert (select status = 'draft' and revision = 2 and worksheet->'lines'->0->>'name' = 'Oak' from public.estimates where id = revised);
  assert (select change_request = 'Change finish' and quote_token is null from public.estimates where id = e);
  begin
    perform public.respond_to_estimate(link,'accepted',null);
    raise exception 'Superseded quote accepted';
  exception when sqlstate 'PT404' then null;
  end;
  doc := gen_random_uuid();
  insert into public.estimate_documents(id,vendor_id,estimate_id,estimate_version,estimate_revision,status,generated_at)
    values(doc,v,revised,1,2,'ready',now());
  link := (public.manage_estimate_link(v,s,revised,1,'share',doc)->>'token')::uuid;
  assert public.respond_to_estimate(link,'accepted',null) = 'accepted';
  assert public.respond_to_estimate(link,'accepted',null) = 'accepted';
  assert (select count(*) from public.session_events where session_id = s and event_type = 'estimate_accepted') = 1;
  perform public.manage_estimate_link(v,s,revised,1,'revoke',null);
  assert (select status = 'accepted' and quote_token is null from public.estimates where id = revised);
end;
$test$;
rollback;
