-- Disposable database with migrations through P4.
begin;
do $check$
declare
  v uuid := gen_random_uuid();
  s uuid := gen_random_uuid();
  stamp text;
begin
  assert not has_function_privilege('authenticated','public.record_sale_outcome(uuid,uuid,integer,text,text,text,text)','execute');
  insert into public.vendors(id,business_name) values(v,'Sales test');
  insert into public.sessions(id,vendor_id,title,share_token) values(s,v,'Kitchen',gen_random_uuid()::text);
  insert into public.session_follow_ups(vendor_id,session_id,due_at) values(v,s,now()+interval '1 day');
  begin
    perform public.record_sale_outcome(gen_random_uuid(),s,0,'lost',null,null,'Price');
    raise exception 'Cross-workspace write';
  exception when sqlstate 'PT404' then null; end;
  perform public.record_sale_outcome(v,s,0,'won','123.44','INR',null);
  stamp := (select sale->>'closedAt' from public.sessions where id=s);
  assert stamp is not null;
  assert not exists(select from public.session_follow_ups where session_id=s and closed_at is null);
  begin
    perform public.record_sale_outcome(v,s,0,'open',null,null,null);
    raise exception 'Stale write';
  exception when sqlstate 'PT409' then null; end;
  begin
    insert into public.session_follow_ups(vendor_id,session_id,due_at) values(v,s,now()+interval '1 day');
    raise exception 'Reminder after close';
  exception when sqlstate 'PT409' then null; end;
  perform public.record_sale_outcome(v,s,1,'won','123.45','INR',null);
  assert (select sale->>'closedAt'=stamp and sale->>'amount'='123.45' from public.sessions where id=s);
  perform public.record_sale_outcome(v,s,2,'lost',null,null,'Price');
  assert (select sale->>'reason'='Price' and not (sale ? 'amount') from public.sessions where id=s);
  perform public.record_sale_outcome(v,s,3,'open',null,null,null);
  assert (select sale is null and sale_version=4 from public.sessions where id=s);
end;
$check$;
rollback;
