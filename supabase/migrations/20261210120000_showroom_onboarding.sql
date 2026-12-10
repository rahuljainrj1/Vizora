-- NULL identifies workspaces created before onboarding was introduced.
alter table public.vendors
  add column city text,
  add column state text,
  add column country text,
  add column business_category text,
  add column onboarding jsonb;

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  email text not null check (email = lower(btrim(email))),
  role text not null default 'sales' check (role = 'sales'),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed', 'accepted')),
  attempt_id uuid not null,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  accepted_at timestamptz,
  accepted_user_id uuid references auth.users(id) on delete cascade,
  unique (vendor_id, email),
  check ((status = 'accepted') = (accepted_user_id is not null)),
  check ((status = 'accepted') = (accepted_at is not null)),
  check ((status in ('sent', 'accepted')) = (sent_at is not null))
);

create index workspace_invitations_member_idx
  on public.workspace_invitations (accepted_user_id, accepted_at desc)
  where status = 'accepted';

alter table public.workspace_invitations enable row level security;
create policy vizora_service_only on public.workspace_invitations
  as restrictive for all to anon, authenticated using (false) with check (false);
revoke all on public.workspace_invitations from public, anon, authenticated;
grant select, insert, update, delete on public.workspace_invitations to service_role;
