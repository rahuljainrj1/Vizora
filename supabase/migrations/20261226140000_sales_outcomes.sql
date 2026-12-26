-- Run the entire file after scheduled follow-ups.
begin;
alter table public.sessions
  add column if not exists sale jsonb,
  add column if not exists sale_version integer not null default 0;

create or replace function public.record_sale_outcome(
  p_vendor uuid, p_session uuid, p_version integer, p_result text,
  p_amount text, p_currency text, p_reason text
) returns void language plpgsql security invoker set search_path = '' as $record$
declare
  prior public.sessions%rowtype;
  stamp timestamptz;
  outcome_data jsonb;
begin
  prior := (select s from public.sessions s where s.id=p_session and s.vendor_id=p_vendor for update);
  if prior.id is null then raise sqlstate 'PT404'; end if;
  if prior.sale_version is distinct from p_version then raise sqlstate 'PT409'; end if;
  stamp := clock_timestamp();
  if p_result='won' then
    if coalesce(p_currency,'') not in ('INR','USD','GBP','EUR')
      or coalesce(p_amount,'') !~ '^[0-9]{1,12}[.][0-9]{2}$' or p_amount='0.00'
      or p_amount ~ '^00' then raise sqlstate 'PT422'; end if;
    outcome_data := jsonb_build_object('amount',p_amount,'currency',p_currency);
  elsif p_result='lost' then
    if coalesce(p_reason,'') not in ('Price','Availability','Delivery time','Bought elsewhere','Project paused','No response','Other')
      then raise sqlstate 'PT422'; end if;
    outcome_data := jsonb_build_object('reason',p_reason);
  elsif p_result is distinct from 'open' or prior.sale is null then
    raise sqlstate 'PT422';
  end if;
  if outcome_data is not null then
    outcome_data := outcome_data || jsonb_build_object('result',p_result,'closedAt',
      case when prior.sale->>'result'=p_result then (prior.sale->>'closedAt')::timestamptz else stamp end);
  end if;
  update public.sessions set sale=outcome_data, sale_version=sale_version+1,
    follow_up_handled_through=greatest(follow_up_handled_through,stamp)
    where id=p_session and vendor_id=p_vendor;
  update public.session_follow_ups set closed_at=stamp,outcome='cancelled'
    where session_id=p_session and vendor_id=p_vendor and closed_at is null;
end;
$record$;
revoke all on function public.record_sale_outcome(uuid,uuid,integer,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_sale_outcome(uuid,uuid,integer,text,text,text,text) to service_role;

-- Keep shared links usable, but skip automatic reminders for closed sales.
create or replace function public.check_sale_reminder() returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  perform 1 from public.sessions where id=new.session_id and vendor_id=new.vendor_id and sale is null for update;
  if not found then
    if new.estimate_id is not null then return null; end if;
    raise sqlstate 'PT409';
  end if;
  return new;
end;
$guard$;
drop trigger if exists check_sale_reminder on public.session_follow_ups;
create trigger check_sale_reminder before insert on public.session_follow_ups
  for each row execute function public.check_sale_reminder();
commit;
select to_regprocedure('public.record_sale_outcome(uuid,uuid,integer,text,text,text,text)') is not null as sales_ready;
