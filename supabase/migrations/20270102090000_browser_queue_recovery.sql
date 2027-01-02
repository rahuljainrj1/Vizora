create or replace function public.catalogue_browser_finish(tenant uuid,doc uuid,total integer,repeats integer)
returns uuid language plpgsql set search_path='' as $$
declare
  job uuid;
  entries jsonb;
  previews jsonb;
  issues jsonb;
  report jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('catalogue:'||tenant::text,0));
  perform 1 from public.catalog_documents where vendor_id=tenant and id=doc and browser_key is not null for update;
  if not found then raise exception 'Unknown import'; end if;
  -- Serialize browser completion with catalogue_claim. Never overwrite a worker result.
  select id into job from public.ingestion_jobs where vendor_id=tenant and document_id=doc for update;
  if found then
    if exists(select 1 from public.ingestion_jobs where id=job and status='processing') then
      raise exception 'The server has started processing this PDF';
    end if;
    if not exists(select 1 from public.ingestion_jobs where id=job and status='queued') then return job; end if;
  end if;
  if total not between 1 and 300 or (select count(*) from public.catalogue_browser_pages
     where vendor_id=tenant and document_id=doc and page<=total)<>total then raise exception 'Missing import pages'; end if;
  -- Lock the staged manifest before checking its immutable upload destinations.
  perform 1 from public.catalogue_browser_pages where document_id=doc for update;
  if exists(select 1 from public.catalogue_browser_pages p cross join lateral jsonb_array_elements(p.assets) a
    where p.document_id=doc and not exists(select 1 from storage.objects o
    where o.bucket_id=a->>'bucket' and o.name=a->>'path' and o.metadata->>'mimetype'='image/jpeg'
    and (o.metadata->>'size')::bigint=(a->>'size')::bigint)) then raise exception 'Missing or incomplete image upload'; end if;
  select coalesce(jsonb_agg(e.value order by p.page,e.ord),'[]') into entries
    from public.catalogue_browser_pages p cross join lateral jsonb_array_elements(p.entries) with ordinality e(value,ord)
    where p.document_id=doc and p.page<=total;
  select coalesce(jsonb_object_agg(page,preview) filter(where preview is not null),'{}') into previews
    from public.catalogue_browser_pages where document_id=doc;
  select coalesce(jsonb_agg(jsonb_build_object('page',p.page,'step','browser','reason',i.value)),'[]') into issues
    from public.catalogue_browser_pages p cross join lateral jsonb_array_elements_text(p.issues) i where p.document_id=doc;
  update public.catalog_documents set page_count=total,page_previews=previews where id=doc;
  insert into public.catalogue_candidates(vendor_id,document_id,source_page,source_index,original,fields,
    preview_path,original_image_path,image_path,asset_metadata,extraction_ready)
    select tenant,doc,e.page,e.ordinal,e.original,e.fields,e.preview,e.image,e.image,e.asset,e.eligible
    from jsonb_to_recordset(entries) e(page integer,ordinal integer,original jsonb,fields jsonb,
       preview text,image text,asset jsonb,eligible boolean);
  update public.catalogue_candidates set extraction_ready=false where document_id=doc and id in
    (select candidate_id from public.catalogue_review_conflicts(tenant,array(select id from public.catalogue_candidates where document_id=doc)));
  select jsonb_build_object('engine','browser','pagesProcessed',total,'pagesAnalysed',total-
    (select count(distinct value->>'page') from jsonb_array_elements(issues) where value->>'reason' like 'Page failed%'),
    'products',count(*),'ready',count(*) filter(where extraction_ready),'uncertain',count(*) filter(where not extraction_ready),
    'variants',count(*) filter(where fields->>'variants' is not null),'duplicates',repeats,
    'missingSkus',count(*) filter(where fields->>'sku' is null),'missingImages',count(*) filter(where image_path is null),
    'missingAttributes',count(*) filter(where coalesce(fields->>'specifications',fields->>'material',fields->>'finish',fields->>'dimensions') is null),
    'decorative',0,'rejectedFields',0,
    'reviewPages',array(select distinct page from public.catalogue_browser_pages bp where document_id=doc and bp.issues<>'[]'
       union select source_page from public.catalogue_candidates where document_id=doc and not extraction_ready),
    'failedPages',array(select distinct (value->>'page')::integer from jsonb_array_elements(issues) where value->>'reason' like 'Page failed%'))
    into report from public.catalogue_candidates where document_id=doc;
  if job is not null then
    update public.ingestion_jobs set status=case when entries='[]' then 'completed' else 'review_required' end,
      progress=100, completed_at=now(), extraction_report=report, extraction_issues=issues,
      error_message=null, lease=null, lease_until=null
      where id=job and vendor_id=tenant;
  else
  insert into public.ingestion_jobs(vendor_id,document_id,status,progress,completed_at,extraction_report,extraction_issues)
    values(tenant,doc,case when entries='[]' then 'completed' else 'review_required' end,100,now(),report,issues)
    returning id into job;
  end if;
  delete from public.catalogue_browser_pages where document_id=doc;
  return job;
end $$;
