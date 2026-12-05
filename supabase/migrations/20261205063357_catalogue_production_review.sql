alter table public.catalogue_candidates add column reviewed_at timestamptz;
alter table public.catalog_documents add column page_previews jsonb not null default '{}';
alter table public.ingestion_jobs add column extraction_issues jsonb not null default '[]';

-- Refuse to install the index if legacy case-variant conflicts need staff resolution.
create unique index products_vendor_normalized_sku_key
  on public.products(vendor_id, lower(btrim(sku)));
drop index public.products_catalogue_sku_idx;

create function public.catalogue_finish_review(job uuid, token uuid, pages integer, candidates jsonb, previews jsonb, issues jsonb)
returns boolean language plpgsql set search_path = '' as $$
begin
  if not public.catalogue_finish(job, token, pages, candidates) then return false; end if;
  update public.ingestion_jobs set extraction_issues = issues where id = job;
  update public.catalog_documents d set page_previews = previews
    from public.ingestion_jobs j where j.id = job and d.id = j.document_id and d.vendor_id = j.vendor_id;
  return true;
end $$;

create function public.catalogue_publish_review(tenant uuid, candidates uuid[], version timestamptz default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  candidate public.catalogue_candidates;
  approved integer := 0;
  skipped integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('catalogue:' || tenant::text, 0));
  for candidate in select * from public.catalogue_candidates
    where vendor_id = tenant and id = any(candidates) order by id for update
  loop
    if candidate.status = 'active' then
      approved := approved + 1;
      continue;
    end if;
    if candidate.status not in ('draft','pending_review')
       or nullif(btrim(candidate.fields->>'name'), '') is null
       or candidate.reviewed_at is distinct from candidate.updated_at
       or candidate.reviewed_at is null
       or (version is not null and candidate.updated_at <> version) then
      skipped := skipped + 1;
      continue;
    end if;
    if exists (select 1 from public.catalogue_duplicates(tenant, array[candidate.id]) d
      where d.reason in ('Matching SKU','Matching candidate SKU')) then
      if version is not null then
        raise unique_violation using message = 'A product or candidate already uses this SKU.';
      end if;
      skipped := skipped + 1;
      continue;
    end if;
    begin
      approved := approved + public.catalogue_decide(tenant, array[candidate.id], 'approve');
    exception when unique_violation then
      if version is not null then raise; end if;
      skipped := skipped + 1;
    end;
  end loop;
  return jsonb_build_object('approved', approved, 'skipped', skipped);
end $$;

revoke execute on function public.catalogue_finish_review(uuid,uuid,integer,jsonb,jsonb,jsonb),
  public.catalogue_publish_review(uuid,uuid[],timestamptz) from public, anon, authenticated;
grant execute on function public.catalogue_finish_review(uuid,uuid,integer,jsonb,jsonb,jsonb),
  public.catalogue_publish_review(uuid,uuid[],timestamptz) to service_role;
