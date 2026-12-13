alter table public.sessions add column selection_version integer not null default 0;

alter table public.session_products
  add column sales_note text not null default '' check (length(sales_note) <= 4000),
  add column unresolved_question text not null default '' check (length(unresolved_question) <= 4000),
  add column sales_note_version integer not null default 0;

alter table public.session_events drop constraint session_events_event_type_check;
alter table public.session_events add constraint session_events_event_type_check check (
  event_type in ('session_opened', 'product_viewed', 'product_shortlisted', 'compare_opened',
    'note_added', 'discussed', 'revisit', 'product_decision')
);
alter table public.session_events add column selection_version integer;
create index session_events_selection_replay_idx on public.session_events
  (vendor_id, session_id, selection_version asc nulls first, created_at, id)
  where event_type in ('product_shortlisted', 'product_decision', 'discussed', 'note_added');

create function public.bump_session_selection() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'session_events' and tg_op = 'INSERT' then
    update public.sessions set selection_version = selection_version + 1
      where id = new.session_id and vendor_id = new.vendor_id
      returning selection_version into new.selection_version;

    if new.event_type = 'product_decision' and not coalesce((
      select metadata -> 'selected' is distinct from 'false'::jsonb
      from public.session_events
      where vendor_id = new.vendor_id and session_id = new.session_id
        and product_id = new.product_id and event_type = 'product_shortlisted'
      order by selection_version desc nulls last, created_at desc, id desc limit 1
    ), false) then
      raise sqlstate 'PT409' using message = 'Shortlist this product before recording a decision.';
    end if;
    return new;
  end if;
  update public.sessions set selection_version = selection_version + 1
    where id = coalesce(new.session_id, old.session_id)
      and vendor_id = coalesce(new.vendor_id, old.vendor_id);
  return null;
end;
$$;

create trigger vizora_selection_event before insert on public.session_events
  for each row when (new.event_type in ('product_shortlisted', 'product_decision', 'discussed', 'note_added'))
  execute function public.bump_session_selection();
create trigger vizora_selection_membership after insert or delete or update on public.session_products
  for each row execute function public.bump_session_selection();

alter table public.estimates
  add column selection_baseline jsonb,
  add column selection_resolutions jsonb not null default '{}';

create table public.estimate_reconciliations (
  estimate_id uuid not null references public.estimates(id) on delete cascade,
  request_id uuid not null,
  request jsonb not null,
  before_lines jsonb not null,
  after_lines jsonb not null,
  estimate_version integer not null,
  created_at timestamptz not null default now(),
  primary key (estimate_id, request_id),
  unique (estimate_id, estimate_version)
);

alter table public.estimate_reconciliations enable row level security;
revoke all on public.estimate_reconciliations from public, anon, authenticated;
grant select, insert on public.estimate_reconciliations to service_role;

create function public.reconcile_estimate(
  p_vendor uuid, p_session uuid, p_estimate uuid, p_version integer, p_selection_version integer,
  p_request_id uuid, p_request jsonb, p_worksheet jsonb, p_totals jsonb, p_resolutions jsonb
) returns public.estimates
language plpgsql set search_path = '' as $$
declare
  current_selection integer;
  current_estimate public.estimates;
  saved_estimate public.estimates;
  prior_request jsonb;
begin
  select selection_version into current_selection from public.sessions
    where id = p_session and vendor_id = p_vendor for update;
  if not found then raise sqlstate 'PT404' using message = 'Session not found.'; end if;

  select * into current_estimate from public.estimates
    where id = p_estimate and vendor_id = p_vendor and session_id = p_session for update;
  if not found then raise sqlstate 'PT404' using message = 'Estimate not found.'; end if;

  select request into prior_request from public.estimate_reconciliations
    where estimate_id = p_estimate and request_id = p_request_id;
  if found then
    if prior_request is distinct from p_request then
      raise sqlstate 'PT409' using message = 'This reconciliation request ID was already used.';
    end if;
    return current_estimate;
  end if;

  if current_selection is distinct from p_selection_version
    or current_estimate.version is distinct from p_version or current_estimate.status <> 'draft' then
    raise sqlstate 'PT409' using message = 'Selections or estimate changed. Review the latest changes again.';
  end if;

  update public.estimates set worksheet = p_worksheet, totals = p_totals,
    version = p_version + 1, last_save_id = p_request_id, selection_resolutions = p_resolutions
    where id = p_estimate and session_id = p_session and vendor_id = p_vendor returning * into saved_estimate;

  insert into public.estimate_reconciliations
    (estimate_id, request_id, request, before_lines, after_lines, estimate_version)
    values (p_estimate, p_request_id, p_request, current_estimate.worksheet -> 'lines',
      saved_estimate.worksheet -> 'lines', saved_estimate.version);

  return saved_estimate;
end;
$$;

revoke all on function public.bump_session_selection() from public, anon, authenticated;
revoke all on function public.reconcile_estimate(uuid, uuid, uuid, integer, integer, uuid, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.reconcile_estimate(uuid, uuid, uuid, integer, integer, uuid, jsonb, jsonb, jsonb, jsonb)
  to service_role;
