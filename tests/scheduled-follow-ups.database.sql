-- Run on a disposable database with migrations through P3.
begin;
do $check$
declare
  v uuid := gen_random_uuid();
  s uuid := gen_random_uuid();
  e uuid := gen_random_uuid();
  r uuid;
  shared timestamptz := clock_timestamp();
begin
  assert not has_table_privilege('anon','public.session_follow_ups','select');
  assert not has_table_privilege('authenticated','public.session_follow_ups','insert');
  insert into public.vendors(id,business_name) values(v,'Follow-up test');
  insert into public.sessions(id,vendor_id,title,share_token,public_access)
    values(s,v,'Kitchen',gen_random_uuid()::text,'published');
  insert into public.estimates(id,vendor_id,session_id,revision,worksheet,totals)
    values(e,v,s,1,'{"lines":[]}','{"grandTotal":"100.00"}');
  update public.estimates set status='shared',shared_at=shared,quote_token=gen_random_uuid() where id=e;
  r := (select id from public.session_follow_ups where session_id=s and closed_at is null);
  assert r is not null;
  assert (select due_at=shared + interval '48 hours' and estimate_id=e from public.session_follow_ups where id=r);
  perform public.manage_session_follow_up(v,s,r,1,'schedule',now()+interval '3 days','New time',null);
  begin
    perform public.manage_session_follow_up(v,s,r,1,'done',null,null,null);
    raise exception 'A stale edit succeeded';
  exception when sqlstate 'PT409' then null;
  end;
  update public.estimates set status='changes_requested' where id=e;
  assert (select outcome='responded' from public.session_follow_ups where id=r);
  begin
    perform public.manage_session_follow_up(gen_random_uuid(),s,null,null,'schedule',now()+interval '1 day','',null);
    raise exception 'Cross-workspace edit succeeded';
  exception when sqlstate 'PT404' then null;
  end;
  begin
    perform public.manage_session_follow_up(v,s,null,null,'schedule',now()-interval '1 day','',null);
    raise exception 'Past reminder accepted';
  exception when sqlstate 'PT422' then null;
  end;
  perform public.manage_session_follow_up(v,s,null,null,'schedule',now()+interval '1 day','Call back',shared);
  assert (select follow_up_handled_through=shared from public.sessions where id=s);
  r := (select id from public.session_follow_ups where session_id=s and closed_at is null);
  e := gen_random_uuid();
  insert into public.estimates(id,vendor_id,session_id,revision,worksheet,totals)
    values(e,v,s,2,'{"lines":[]}','{"grandTotal":"200.00"}');
  update public.estimates set status='shared',shared_at=shared,quote_token=gen_random_uuid() where id=e;
  assert (select count(*) from public.session_follow_ups where session_id=s and closed_at is null)=1;
  assert (select note='Call back' and estimate_id is null from public.session_follow_ups where id=r);
  perform public.manage_session_follow_up(v,s,r,1,'done',null,null,null);
  assert (select outcome='done' from public.session_follow_ups where id=r);
  perform public.manage_session_follow_up(v,s,null,null,'schedule',now()+interval '2 days','',null);
  update public.sessions set status='archived' where id=s;
  assert not exists (select 1 from public.session_follow_ups where session_id=s and closed_at is null);
end;
$check$;
rollback;
