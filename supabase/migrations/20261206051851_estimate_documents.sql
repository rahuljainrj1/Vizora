alter table public.estimates add constraint estimates_id_vendor_key unique (id, vendor_id);

create table public.estimate_documents (
  id uuid primary key,
  estimate_id uuid not null,
  vendor_id uuid not null,
  estimate_revision integer not null check (estimate_revision > 0),
  estimate_version integer not null check (estimate_version > 0),
  created_at timestamptz not null default now(),
  generated_at timestamptz,
  cleaned_at timestamptz,
  storage_path text generated always as
    (vendor_id::text || '/' || estimate_id::text || '/' || id::text || '.pdf') stored,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  check ((status = 'ready') = (generated_at is not null)),
  check (cleaned_at is null or status = 'failed'),
  foreign key (estimate_id, vendor_id) references public.estimates(id, vendor_id) on delete cascade
);

create index estimate_documents_history_idx on public.estimate_documents
  (estimate_id, vendor_id, created_at desc);
create index estimate_documents_cleanup_idx on public.estimate_documents
  (vendor_id, created_at) where status <> 'ready' and cleaned_at is null;

alter table public.estimate_documents enable row level security;
create policy estimate_documents_server_only on public.estimate_documents
  as restrictive for all to anon, authenticated using (false) with check (false);
revoke all on public.estimate_documents from public, anon, authenticated;
grant select, insert, update, delete on public.estimate_documents to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estimate-documents', 'estimate-documents', false, 26214400, array['application/pdf']);

create policy estimate_document_objects_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'estimate-documents') with check (bucket_id <> 'estimate-documents');
