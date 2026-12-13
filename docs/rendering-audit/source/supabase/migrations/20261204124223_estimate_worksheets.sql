create sequence public.estimate_number_seq;

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  session_id uuid not null,
  revision integer not null check (revision > 0),
  estimate_number bigint not null unique default nextval('public.estimate_number_seq'),
  status text not null default 'draft'
    check (status in ('draft', 'shared', 'accepted', 'rejected', 'expired')),
  worksheet jsonb not null check (jsonb_typeof(worksheet -> 'lines') = 'array'),
  totals jsonb not null,
  version integer not null default 1 check (version > 0),
  last_save_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, revision),
  foreign key (session_id, vendor_id) references public.sessions(id, vendor_id)
    on delete no action
);

create index estimates_vendor_session_idx on public.estimates(vendor_id, session_id, revision desc);
create trigger estimates_set_updated_at before update on public.estimates
  for each row execute function public.set_updated_at();

alter table public.estimates enable row level security;
create policy vizora_service_only on public.estimates as restrictive for all
  to anon, authenticated using (false) with check (false);

revoke all on public.estimates from public, anon, authenticated;
revoke all on sequence public.estimate_number_seq from public, anon, authenticated;
grant select, insert, update, delete on public.estimates to service_role;
grant usage on sequence public.estimate_number_seq to service_role;
