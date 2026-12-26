-- Run the entire file, including COMMIT. Requires the P1 migration.
begin;

alter table public.estimates
  add column if not exists quote_token uuid unique,
  add column if not exists quote_document_id uuid references public.estimate_documents(id),
  add column if not exists shared_at timestamptz,
  add column if not exists responded_at timestamptz,
  add column if not exists change_request text,
  add column if not exists revised_from uuid unique references public.estimates(id) on delete set null;
alter table public.estimates drop constraint if exists estimates_status_check;
alter table public.estimates add constraint estimates_status_check check
  (status in ('draft','shared','accepted','changes_requested','rejected','expired'));
alter table public.session_events drop constraint if exists session_events_event_type_check;
alter table public.session_events add constraint session_events_event_type_check check (
  event_type in ('session_opened','product_viewed','product_shortlisted','compare_opened',
    'note_added','discussed','revisit','product_decision','comparison_changed','estimate_requested',
    'estimate_accepted','estimate_changes_requested')
);

-- Lock the session before the revision, in the same order for staff and customers.
create or replace function public.manage_estimate_link(
  p_vendor uuid, p_session uuid, p_estimate uuid, p_version integer, p_action text, p_document uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $manage$
declare
  parent public.sessions%rowtype;
  current_quote public.estimates%rowtype;
  new_id uuid;
  link_id uuid;
begin
  parent := (select s from public.sessions s where s.vendor_id = p_vendor and s.id = p_session for update);
  if parent.id is null then raise sqlstate 'PT404'; end if;
  current_quote := (select e from public.estimates e where e.vendor_id = p_vendor and e.session_id = p_session and e.id = p_estimate for update);
  if current_quote.id is null then raise sqlstate 'PT404'; end if;
  if current_quote.version is distinct from p_version then raise sqlstate 'PT409'; end if;
  if p_action = 'revoke' then
    update public.estimates set quote_token = null,
      status = case when status = 'shared' then 'expired' else status end
      where id = p_estimate and quote_token is not null;
    return jsonb_build_object('id',p_estimate);
  end if;
  if parent.status <> 'active' then raise sqlstate 'PT409'; end if;
  if p_action = 'revise' then
    if current_quote.status not in ('changes_requested','shared','expired') then raise sqlstate 'PT409'; end if;
    new_id := (select e.id from public.estimates e where e.revised_from = p_estimate);
    if new_id is null then
      if exists (select 1 from public.estimates where session_id = p_session and revision > current_quote.revision) then
        raise sqlstate 'PT409';
      end if;
      new_id := gen_random_uuid();
      insert into public.estimates (id,vendor_id,session_id,revision,worksheet,totals,selection_baseline,selection_resolutions,revised_from)
      values (new_id,p_vendor,p_session,current_quote.revision+1,current_quote.worksheet,current_quote.totals,
        current_quote.selection_baseline,current_quote.selection_resolutions,p_estimate);
      update public.estimates set quote_token = null,
        status = case when status = 'shared' then 'expired' else status end where id = p_estimate;
    end if;
    return jsonb_build_object('id',new_id);
  end if;
  if p_action is distinct from 'share' or parent.public_access <> 'published' then raise sqlstate 'PT409'; end if;
  if current_quote.status = 'shared' and current_quote.quote_token is not null then
    return jsonb_build_object('id',p_estimate,'token',current_quote.quote_token);
  end if;
  if current_quote.status <> 'draft' or current_quote.totals->>'grandTotal' is null
    or exists (select 1 from public.estimates where session_id = p_session and revision > current_quote.revision)
    or not exists (select 1 from public.estimate_documents d where d.id = p_document and d.vendor_id = p_vendor
      and d.estimate_id = p_estimate and d.estimate_version = p_version and d.status = 'ready')
    then raise sqlstate 'PT409'; end if;
  update public.estimates set quote_token = null, status = case when status = 'shared' then 'expired' else status end
    where session_id = p_session and vendor_id = p_vendor and quote_token is not null;
  link_id := gen_random_uuid();
  update public.estimates set status = 'shared', quote_token = link_id, quote_document_id = p_document, shared_at = clock_timestamp()
    where id = p_estimate;
  return jsonb_build_object('id',p_estimate,'token',link_id);
end;
$manage$;

create or replace function public.respond_to_estimate(p_token uuid, p_decision text, p_note text)
returns text language plpgsql security invoker set search_path = '' as $respond$
declare
  quote public.estimates%rowtype;
  message text := nullif(btrim(p_note),'');
begin
  if p_decision is null or p_decision not in ('accepted','changes_requested')
    or (p_decision = 'changes_requested' and (message is null or length(message)>2000))
    or (p_decision = 'accepted' and message is not null) then raise sqlstate 'PT422'; end if;
  perform 1 from public.sessions s where s.id = (select session_id from public.estimates where quote_token = p_token)
    and s.status = 'active' and s.public_access = 'published' for update;
  if not found then raise sqlstate 'PT404'; end if;
  quote := (select e from public.estimates e where e.quote_token = p_token for update);
  if quote.id is null then raise sqlstate 'PT404'; end if;
  if quote.status = p_decision and quote.change_request is not distinct from message then return quote.status; end if;
  if quote.status <> 'shared' then raise sqlstate 'PT409'; end if;
  update public.estimates set status = p_decision, responded_at = clock_timestamp(), change_request = message
    where id = quote.id;
  insert into public.session_events (vendor_id,session_id,event_type,metadata,created_at)
    values (quote.vendor_id,quote.session_id,'estimate_' || p_decision,
      jsonb_build_object('estimateId',quote.id,'revision',quote.revision,'note',message),clock_timestamp());
  return p_decision;
end;
$respond$;

create or replace function public.close_session_estimate_links() returns trigger
language plpgsql security invoker set search_path = '' as $close$
begin
  update public.estimates set quote_token = null, status = case when status = 'shared' then 'expired' else status end
    where session_id = new.id and vendor_id = new.vendor_id and quote_token is not null;
  return new;
end;
$close$;
drop trigger if exists close_session_estimate_links on public.sessions;
create trigger close_session_estimate_links after update of status,public_access,share_token on public.sessions
  for each row when (new.status <> 'active' or new.public_access <> 'published' or new.share_token is distinct from old.share_token)
  execute function public.close_session_estimate_links();
revoke all on function public.manage_estimate_link(uuid,uuid,uuid,integer,text,uuid),
  public.respond_to_estimate(uuid,text,text), public.close_session_estimate_links() from public,anon,authenticated;
grant execute on function public.manage_estimate_link(uuid,uuid,uuid,integer,text,uuid),
  public.respond_to_estimate(uuid,text,text), public.close_session_estimate_links() to service_role;
commit;

select to_regprocedure('public.manage_estimate_link(uuid,uuid,uuid,integer,text,uuid)') is not null as sharing_ready,
       to_regprocedure('public.respond_to_estimate(uuid,text,text)') is not null as responses_ready;
