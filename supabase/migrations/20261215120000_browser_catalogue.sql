-- A browser upload has no runnable job until every page has been staged.
alter table public.catalog_documents add column browser_key text,
  add constraint browser_document unique(vendor_id,browser_key);
alter table public.catalogue_candidates add column extraction_ready boolean not null default false;
create table public.catalogue_browser_pages (
  vendor_id uuid not null, document_id uuid not null, page integer not null check(page between 1 and 300),
  entries jsonb not null, preview text, issues jsonb not null, assets jsonb not null,
  primary key(document_id,page),
  foreign key(document_id,vendor_id) references public.catalog_documents(id,vendor_id) on delete cascade
);
alter table public.catalogue_browser_pages enable row level security;
revoke all on public.catalogue_browser_pages from public,anon,authenticated;
grant select,insert,update,delete on public.catalogue_browser_pages to service_role;

create function public.catalogue_browser_finish(tenant uuid,doc uuid,total integer,repeats integer)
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
  select id into job from public.ingestion_jobs where vendor_id=tenant and document_id=doc;
  if found then return job; end if;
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
  insert into public.ingestion_jobs(vendor_id,document_id,status,progress,completed_at,extraction_report,extraction_issues)
    values(tenant,doc,case when entries='[]' then 'completed' else 'review_required' end,100,now(),report,issues)
    returning id into job;
  delete from public.catalogue_browser_pages where document_id=doc;
  return job;
end $$;

create function public.catalogue_browser_changed() returns trigger language plpgsql set search_path='' as $$
begin
 if new.updated_at is distinct from old.updated_at or new.fields is distinct from old.fields
   or new.image_path is distinct from old.image_path or new.status<>'pending_review' then new.extraction_ready=false; end if;
 return new;
end $$;
create trigger browser_changed before update on public.catalogue_candidates for each row execute function public.catalogue_browser_changed();

-- The owner explicitly confirms this batch. Preserve review guards for every other workflow.
create function public.catalogue_browser_approve(tenant uuid,doc uuid)
returns jsonb language plpgsql set search_path='' as $$
declare ids uuid[]; result jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('catalogue:'||tenant::text,0));
 with ready as (
   update public.catalogue_candidates set reviewed_at=updated_at
   where vendor_id=tenant and document_id=doc and status='pending_review' and extraction_ready
    and fields=original->'fields' and image_path is not distinct from original_image_path
    and original->>'engine'='browser-1' and (original->>'score')::integer>=95 and original->'warnings'='[]'
   returning id
 ) select array_agg(id) into ids from ready;
 if ids is null then return jsonb_build_object('approved',0,'skipped',0); end if;
 result:=public.catalogue_publish_review(tenant,ids,null,null);
 update public.catalogue_candidates set reviewed_at=null,extraction_ready=false where id=any(ids) and status='pending_review';
 update public.ingestion_jobs set extraction_report=extraction_report||jsonb_build_object('ready',0,
   'uncertain',(select count(*) from public.catalogue_candidates where document_id=doc and status='pending_review'))
   where vendor_id=tenant and document_id=doc;
 return result;
end $$;
revoke execute on function public.catalogue_browser_finish(uuid,uuid,integer,integer),
 public.catalogue_browser_approve(uuid,uuid) from public,anon,authenticated;
grant execute on function public.catalogue_browser_finish(uuid,uuid,integer,integer),
 public.catalogue_browser_approve(uuid,uuid) to service_role;

-- Preserve structured supplier facts in the product's existing JSON attributes.
-- A subsequent human correction to options takes precedence over the source.
create function public.catalogue_browser_attributes() returns trigger language plpgsql set search_path='' as $$
begin
 update public.products set catalogue_attributes=catalogue_attributes||jsonb_strip_nulls(jsonb_build_object(
   'parentSku',new.original->'parent',
   'pricedOptions',case when new.fields->'variants'=new.original->'fields'->'variants' then new.original->'options' end))
 where id=new.product_id and vendor_id=new.vendor_id and source_document_id=new.document_id;
 return new;
end $$;
revoke execute on function public.catalogue_browser_attributes() from public,anon,authenticated;
create trigger browser_attributes after update of status on public.catalogue_candidates
 for each row when (old.status<>'active' and new.status='active' and new.original->>'engine'='browser-1')
 execute function public.catalogue_browser_attributes();
