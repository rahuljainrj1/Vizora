-- Run the entire file after interactive estimates, including COMMIT.
begin;

create table if not exists public.session_follow_ups (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  session_id uuid not null,
  estimate_id uuid,
  due_at timestamptz not null,
  note text not null default '' check (length(note) <= 500),
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  outcome text check (outcome in ('done','cancelled','responded','link_closed','archived')),
  check ((closed_at is null) = (outcome is null)),
  foreign key (session_id,vendor_id) references public.sessions(id,vendor_id) on delete cascade,
  foreign key (estimate_id,vendor_id) references public.estimates(id,vendor_id) on delete cascade
);
create unique index if not exists one_open_session_follow_up on public.session_follow_ups(session_id) where closed_at is null;
create index if not exists showroom_due_follow_ups on public.session_follow_ups(vendor_id,due_at,id) where closed_at is null;
create unique index if not exists one_follow_up_per_quote on public.session_follow_ups(estimate_id) where estimate_id is not null;
alter table public.session_follow_ups enable row level security;
revoke all on public.session_follow_ups from public,anon,authenticated;
grant select,insert,update on public.session_follow_ups to service_role;

create or replace function public.sync_quote_follow_up() returns trigger
language plpgsql security invoker set search_path = '' as $sync$
begin
  if new.status = 'shared' and new.quote_token is not null and old.status <> 'shared' then
    insert into public.session_follow_ups(vendor_id,session_id,estimate_id,due_at,note)
      values (new.vendor_id,new.session_id,new.id,new.shared_at + interval '48 hours',
        'Follow up on estimate EST-' || new.estimate_number)
      on conflict do nothing;
  elsif old.status = 'shared' and (new.status <> 'shared' or new.quote_token is null) then
    update public.session_follow_ups set closed_at = clock_timestamp(),
      outcome = case when new.status in ('accepted','changes_requested') then 'responded' else 'link_closed' end
      where estimate_id = new.id and vendor_id = new.vendor_id and closed_at is null;
  end if;
  return new;
end;
$sync$;
drop trigger if exists sync_quote_follow_up on public.estimates;
create trigger sync_quote_follow_up after update of status,quote_token on public.estimates
  for each row execute function public.sync_quote_follow_up();

create or replace function public.archive_session_follow_up() returns trigger
language plpgsql security invoker set search_path = '' as $archive$
begin
  update public.session_follow_ups set closed_at = clock_timestamp(), outcome = 'archived'
    where session_id = new.id and vendor_id = new.vendor_id and closed_at is null;
  return new;
end;
$archive$;
drop trigger if exists archive_session_follow_up on public.sessions;
create trigger archive_session_follow_up after update of status on public.sessions
  for each row when (new.status = 'archived') execute function public.archive_session_follow_up();

-- Serialize with quote responses and reject stale edits from another salesperson.
create or replace function public.manage_session_follow_up(
  p_vendor uuid, p_session uuid, p_id uuid, p_version integer, p_action text,
  p_due timestamptz, p_note text, p_through timestamptz
) returns void language plpgsql security invoker set search_path = '' as $manage$
begin
  perform 1 from public.sessions where vendor_id = p_vendor and id = p_session and status = 'active' for update;
  if not found then raise sqlstate 'PT404'; end if;
  if p_action = 'schedule' then
    if p_due is null or p_due <= clock_timestamp() or length(p_note) > 500 or p_through > clock_timestamp() then
      raise sqlstate 'PT422';
    end if;
    if p_id is null then
      insert into public.session_follow_ups(vendor_id,session_id,due_at,note)
        values(p_vendor,p_session,p_due,coalesce(p_note,'')) on conflict do nothing;
    else
      update public.session_follow_ups set due_at = p_due,note = coalesce(p_note,''),version = version + 1
        where vendor_id = p_vendor and session_id = p_session and id = p_id and version = p_version and closed_at is null;
    end if;
    if not found then raise sqlstate 'PT409'; end if;
    if p_through is not null then
      update public.sessions set follow_up_handled_through = greatest(follow_up_handled_through,p_through)
        where vendor_id = p_vendor and id = p_session;
    end if;
  elsif p_action in ('done','cancelled') then
    update public.session_follow_ups set outcome = p_action,closed_at = clock_timestamp()
      where vendor_id = p_vendor and session_id = p_session and id = p_id and version = p_version and closed_at is null;
    if not found then raise sqlstate 'PT409'; end if;
  else
    raise sqlstate 'PT422';
  end if;
end;
$manage$;

-- Include outstanding links from P2 once, without reviving completed reminders.
insert into public.session_follow_ups(vendor_id,session_id,estimate_id,due_at,note)
  select e.vendor_id,e.session_id,e.id,e.shared_at + interval '48 hours','Follow up on estimate EST-' || e.estimate_number
  from public.estimates e join public.sessions s on s.id = e.session_id and s.vendor_id = e.vendor_id
  where e.status = 'shared' and e.quote_token is not null and e.shared_at is not null and s.status = 'active'
    and (s.follow_up_handled_through is null or s.follow_up_handled_through < e.shared_at)
  on conflict do nothing;

revoke all on function public.sync_quote_follow_up(), public.archive_session_follow_up(),
  public.manage_session_follow_up(uuid,uuid,uuid,integer,text,timestamptz,text,timestamptz) from public,anon,authenticated;
grant execute on function public.sync_quote_follow_up(), public.archive_session_follow_up(),
  public.manage_session_follow_up(uuid,uuid,uuid,integer,text,timestamptz,text,timestamptz) to service_role;
commit;

select to_regclass('public.session_follow_ups') is not null as reminders_ready,
  to_regprocedure('public.manage_session_follow_up(uuid,uuid,uuid,integer,text,timestamptz,text,timestamptz)') is not null as scheduling_ready,
  exists (select 1 from pg_trigger where tgrelid = 'public.estimates'::regclass and tgname = 'sync_quote_follow_up' and tgenabled <> 'D') as automatic_follow_ups_ready;
