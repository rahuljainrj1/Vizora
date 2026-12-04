create function public.catalogue_delete_import(tenant uuid, job uuid)
returns text[] language plpgsql set search_path = '' as $$
declare
  document uuid;
  source_paths text[];
begin
  perform pg_advisory_xact_lock(hashtextextended('catalogue:' || tenant::text, 0));

  select document_id into document
    from public.ingestion_jobs
    where id = job and vendor_id = tenant
      and status in ('review_required', 'completed', 'failed')
    for update;
  if not found then return null; end if;

  select array(
    select file_path from public.catalog_documents where id = document and vendor_id = tenant
    union
    select preview_path from public.catalogue_candidates
      where document_id = document and vendor_id = tenant and preview_path is not null
  ) into source_paths;

  delete from public.catalog_documents where id = document and vendor_id = tenant;
  return source_paths;
end $$;

revoke execute on function public.catalogue_delete_import(uuid,uuid) from public, anon, authenticated;
grant execute on function public.catalogue_delete_import(uuid,uuid) to service_role;
