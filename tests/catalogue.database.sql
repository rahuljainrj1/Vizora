-- Run on a migrated test database. All fixtures are rolled back.
begin;
do $$
declare
  tenant uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  failed_document uuid := gen_random_uuid();
  job uuid;
  failed_job uuid;
  claim public.ingestion_jobs;
  candidate uuid;
  unnamed uuid;
  published uuid;
  image_path text := tenant::text || '/first.png';
  payload jsonb;
begin
  insert into public.vendors(id,business_name) values (tenant,'Catalogue SQL test'), (other,'Other showroom SQL test');
  job := public.catalogue_enqueue(tenant,doc,'spec.pdf',tenant::text || '/spec.pdf',100,'{}');
  if (select status from public.ingestion_jobs where id = job) <> 'queued' then raise exception 'Document must be queued'; end if;
  select * into claim from public.catalogue_claim();
  if claim.id is distinct from job or claim.status <> 'processing' then raise exception 'Document must be claimed'; end if;
  payload := jsonb_build_array(
    jsonb_build_object('page',1,'ordinal',0,'original','{"evidence":"SKU: P-100"}'::jsonb,
      'fields','{"name":"Original","sku":"P-100","category":"Ceramic tile"}'::jsonb,'image',image_path,'asset','{"format":"png"}'::jsonb),
    jsonb_build_object('page',2,'ordinal',0,'original','{}'::jsonb,'fields','{}'::jsonb,'asset','{}'::jsonb));
  if public.catalogue_finish(job,gen_random_uuid(),2,payload) then raise exception 'Stale lease finished job'; end if;
  if not public.catalogue_finish(job,claim.lease,2,payload) then raise exception 'Job did not finish'; end if;
  if (select status from public.ingestion_jobs where id = job) <> 'review_required' then raise exception 'Review state missing'; end if;
  if public.catalogue_finish(job,claim.lease,2,payload) then raise exception 'Old lease accepted twice'; end if;
  if (select count(*) from public.catalogue_candidates where document_id = doc) <> 2 then raise exception 'Candidate count mismatch'; end if;
  if exists(select from public.products where vendor_id = tenant) then raise exception 'Extraction published a candidate'; end if;
  select id into candidate from public.catalogue_candidates where document_id = doc and source_page = 1;
  select id into unnamed from public.catalogue_candidates where document_id = doc and source_page = 2;
  if public.catalogue_decide(other,array[candidate],'approve') <> 0 then raise exception 'Cross-tenant approval accepted'; end if;
  begin
    perform public.catalogue_decide(tenant,array[unnamed],'approve');
    raise exception 'Accepted product without name';
  exception when raise_exception then
    if sqlerrm <> 'Enter a name before approving a product' then raise; end if;
  end;
  update public.catalogue_candidates set fields = fields || '{"name":"Corrected"}'::jsonb where id = candidate;
  if public.catalogue_decide(tenant,array[candidate],'approve') <> 1 then raise exception 'Approval failed'; end if;
  if public.catalogue_decide(tenant,array[candidate],'approve') <> 0 then raise exception 'Approved twice'; end if;
  select id into published from public.products where vendor_id = tenant and name = 'Corrected' and status = 'active'
    and source_document_id = doc and source_page_number = 1;
  if published is null or not exists(select 1 from public.product_images where product_id = published and storage_path = image_path)
    then raise exception 'Publication lost provenance or image'; end if;
  if not exists(select 1 from public.catalogue_candidates where id = candidate and original->>'evidence' = 'SKU: P-100')
    then raise exception 'Original extraction was lost'; end if;
  update public.catalogue_candidates set fields = '{"name":"Second","sku":" p-100 "}' where id = unnamed;
  if not exists (select 1 from public.catalogue_duplicates(tenant,array[unnamed]) where reason = 'Matching SKU')
    then raise exception 'Duplicate SKU was not detected'; end if;
  begin
    perform public.catalogue_decide(tenant,array[unnamed],'approve');
    raise exception 'Duplicate SKU was published';
  exception when unique_violation then null;
  end;
  update public.products set brand = 'Acme' where id = published;
  update public.catalogue_candidates set fields = '{"name":" corrected ","manufacturer":"ACME"}' where id = unnamed;
  if not exists (select 1 from public.catalogue_duplicates(tenant,array[unnamed]) where reason = 'Matching product name and brand')
    then raise exception 'Duplicate name and brand were not detected'; end if;
  update public.catalogue_candidates set fields = '{"name":"Second"}' where id = unnamed;
  if public.catalogue_decide(tenant,array[unnamed],'approve') <> 1 then raise exception 'Optional SKU blocked approval'; end if;
  if not exists(select 1 from public.products where vendor_id = tenant and name = 'Second' and sku is null)
    then raise exception 'Optional SKU blocked approval'; end if;
  if (select status from public.ingestion_jobs where id = job) <> 'completed' then raise exception 'Job did not complete after review'; end if;
  insert into public.products(vendor_id,sku,name) values (other,'P-100','Other tenant uses same SKU');

  failed_job := public.catalogue_enqueue(tenant,failed_document,'failed.pdf',tenant::text || '/failed.pdf',100,'{}');
  select * into claim from public.catalogue_claim();
  update public.ingestion_jobs set lease_until = now() - interval '1 second' where id = failed_job;
  perform public.catalogue_claim();
  if (select status from public.ingestion_jobs where id = failed_job) <> 'failed' then raise exception 'Stale job did not fail'; end if;
  update public.ingestion_jobs set status = 'queued', progress = 0 where id = failed_job and status = 'failed';
  select * into claim from public.catalogue_claim();
  if claim.id is distinct from failed_job then raise exception 'Failed job did not retry'; end if;
  if not public.catalogue_finish(failed_job,claim.lease,2,payload) then raise exception 'Retry did not finish'; end if;
  if (select count(*) from public.catalogue_candidates where document_id = failed_document) <> 2 then raise exception 'Retry duplicated candidates'; end if;

  if has_table_privilege('authenticated','public.catalog_documents','SELECT') or
    has_table_privilege('authenticated','public.catalogue_candidates','SELECT') or
    has_table_privilege('anon','public.ingestion_jobs','SELECT') or
    has_function_privilege('authenticated','public.catalogue_decide(uuid,uuid[],text)','EXECUTE')
    then raise exception 'Browser role can access restricted data or actions'; end if;
end $$;
set local role authenticated;
do $$
begin
  begin
    insert into storage.objects(bucket_id,name) values ('catalogue-sources','cross-tenant.pdf');
    raise exception 'Authenticated client bypassed Storage policy';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;

begin;
do $$
declare
  tenant uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  job_id uuid;
  claim public.ingestion_jobs;
  first_id uuid;
  second_id uuid;
  version timestamptz;
  root_id uuid;
  child_id uuid;
  item_id uuid;
begin
  insert into public.vendors(id) values (tenant), (other);
  job_id := public.catalogue_enqueue(tenant,doc,'test.pdf',tenant::text || '/test.pdf',100,'{}');
  select * into claim from public.catalogue_claim();
  if public.catalogue_checkpoint(job_id,gen_random_uuid(),'test',1,'[]',33)
    then raise exception 'Stale lease wrote a checkpoint'; end if;
  if not public.catalogue_checkpoint(job_id,claim.lease,'test',1,'[]',33)
    then raise exception 'Checkpoint was not stored'; end if;
  update public.ingestion_jobs set lease_until = now() - interval '1 second' where id = job_id;
  perform public.catalogue_claim();
  update public.ingestion_jobs set status = 'queued' where id = job_id;
  select * into claim from public.catalogue_claim();
  if claim.extraction_checkpoint #> '{pages,1}' is distinct from '[]'::jsonb
    then raise exception 'Retry lost completed page'; end if;
  if not public.catalogue_finish(job_id,claim.lease,3,
    '[{"page":2,"ordinal":0,"original":{"evidence":"Page 2"},"fields":{"name":"First"},"asset":{}},
      {"page":3,"ordinal":0,"original":{"evidence":"Page 3"},"fields":{"name":"Second"},"asset":{}}]')
    then raise exception 'Could not finish a resumed job'; end if;
  if (select extraction_checkpoint from public.ingestion_jobs where id = job_id) <> '{}'
    then raise exception 'Completed job kept checkpoint'; end if;
  select id,updated_at into first_id,version from public.catalogue_candidates where document_id = doc and source_page = 2;
  select id into second_id from public.catalogue_candidates where document_id = doc and source_page = 3;
  if public.catalogue_revise(other, first_id, version, 'merge',array[second_id],'{}','{}')
    then raise exception 'Cross-tenant merge succeeded'; end if;
  if public.catalogue_revise(tenant, first_id, version - interval '1 second', 'split','{}','{}','{"name":"New"}')
    then raise exception 'Stale split succeeded'; end if;
  if not public.catalogue_revise(tenant, first_id, version, 'merge',array[second_id],
    '{"name":"First","category":"Hardware","subcategory":"Hinges","tags":"Steel, Steel, Nickel",
    "variants":"SKU-01 | Nickel\nSKU-02 | Bronze"}','{}')
    then raise exception 'Merge failed'; end if;
  if (select jsonb_array_length(original->'sources') from public.catalogue_candidates where id = first_id) <> 2
    then raise exception 'Merge lost source evidence'; end if;
  select updated_at into version from public.catalogue_candidates where id = first_id;
  if not public.catalogue_revise(tenant, first_id, version, 'split','{}',
    (select fields from public.catalogue_candidates where id = first_id),'{"name":"Separated"}')
    then raise exception 'Split failed'; end if;
  select id,updated_at into second_id,version from public.catalogue_candidates
    where document_id = doc and source_index = 1 and status = 'pending_review';
  if not public.catalogue_revise(tenant, second_id, version, 'ignore','{}','{}','{}')
    then raise exception 'Could not ignore a single candidate'; end if;
  if public.catalogue_decide(tenant,array[first_id],'approve') <> 1 then raise exception 'Approval failed'; end if;
  select id,category_id,subcategory_id into item_id,root_id,child_id from public.products
    where source_document_id = doc and tags = array['Nickel','Steel'];
  if item_id is null or not exists (select from public.categories where id = child_id and parent_id = root_id and name = 'Hinges') then
    raise exception 'Approval did not preserve hierarchical classification and tags';
  end if;
  if (select count(*) from public.product_options where product_id = item_id and sku in ('SKU-01','SKU-02')) <> 2
    then raise exception 'Approval did not preserve variant SKUs'; end if;
  if has_function_privilege('authenticated','public.catalogue_checkpoint(uuid,uuid,text,integer,jsonb,integer)','EXECUTE') or
    has_function_privilege('anon','public.catalogue_revise(uuid,uuid,timestamptz,text,uuid[],jsonb,jsonb)','EXECUTE')
    then raise exception 'Browser role can call worker or review functions'; end if;
end $$;
rollback;

begin;
do $$
declare
  tenant uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  job_id uuid;
  original text := tenant::text || '/' || doc::text || '/original.pdf';
  preview text := tenant::text || '/' || doc::text || '/page-1.jpg';
  paths text[];
begin
  insert into public.vendors(id) values (tenant), (other);
  job_id := public.catalogue_enqueue(tenant,doc,'test.pdf',original,100,'{}');
  if public.catalogue_delete_import(tenant,job_id) is not null then raise exception 'Queued import deleted'; end if;
  update public.ingestion_jobs set status = 'processing' where id = job_id;
  if public.catalogue_delete_import(tenant,job_id) is not null then raise exception 'Processing import deleted'; end if;
  update public.ingestion_jobs set status = 'review_required' where id = job_id;
  insert into public.catalogue_candidates(vendor_id,document_id,source_page,source_index,original,fields,preview_path)
    values (tenant,doc,1,0,'{}','{}',preview);
  insert into public.products(vendor_id,name,sku,source_document_id) values (tenant,'Approved product','KEEP',doc);
  if public.catalogue_delete_import(other,job_id) is not null then raise exception 'Cross-tenant import deleted'; end if;
  paths := public.catalogue_delete_import(tenant,job_id);
  if paths is null or not (paths @> array[original,preview]) then raise exception 'Source paths missing'; end if;
  if exists(select from public.catalogue_candidates where document_id = doc) or exists(select from public.ingestion_jobs where id = job_id)
    then raise exception 'Import records remain'; end if;
  if not exists(select from public.products where vendor_id = tenant and sku = 'KEEP' and source_document_id is null)
    then raise exception 'Approved product lost'; end if;
  if has_function_privilege('authenticated','public.catalogue_delete_import(uuid,uuid)','EXECUTE')
    then raise exception 'Authenticated role can bypass review checks'; end if;
end $$;
rollback;

begin;
do $$
declare
  tenant uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  job uuid;
  claimed public.ingestion_jobs;
  chosen uuid;
  duplicate uuid;
  published uuid;
  reviewed timestamptz := clock_timestamp();
  summary jsonb;
begin
  insert into public.vendors(id,business_name) values (tenant,'Production review'), (other,'Other production review');
  job := public.catalogue_enqueue(tenant,doc,'review.pdf',tenant::text || '/review.pdf',100,'{}');
  select * into claimed from public.catalogue_claim();
  if not public.catalogue_finish_review(job,claimed.lease,3, '[
      {"page":1,"ordinal":0,"original":{"fields":{"sku":"W-1"},"sources":[{"page":1,"evidence":"SKU: W-1"}]},
        "fields":{"name":"Worktop","sku":"W-1","price":"450","currency":"INR"},"asset":{}},
      {"page":2,"ordinal":0,"original":{},"fields":{"name":"Other worktop","sku":" w-1 "},"asset":{}}
    ]', jsonb_build_object('1', tenant::text || '/page-1.jpg'), '[{"page":3,"step":"preview"}]')
    then raise exception 'Finish with partial failure failed'; end if;
  select id into chosen from public.catalogue_candidates where document_id = doc and source_page = 1;
  select id into duplicate from public.catalogue_candidates where document_id = doc and source_page = 2;
  if not exists (select from public.catalogue_review_conflicts(tenant, array[chosen]) where reason = 'Matching candidate SKU')
    then raise exception 'Case-variant candidates were not flagged'; end if;
  if (public.catalogue_publish_review(tenant,array[chosen])->>'approved')::int <> 0 then raise exception 'Unreviewed candidate published'; end if;
  update public.catalogue_candidates set reviewed_at = reviewed, updated_at = reviewed where id = chosen;
  if (public.catalogue_publish_review(tenant,array[chosen])->>'approved')::int <> 0 then raise exception 'Duplicate candidate published'; end if;
  if public.catalogue_batch_category(tenant,array[chosen],'Countertops') <> 1 then raise exception 'Batch category failed'; end if;
  if exists(select from public.catalogue_candidates where id = chosen and reviewed_at is not null) then raise exception 'Batch edit retained approval'; end if;
  perform public.catalogue_decide(tenant,array[duplicate],'duplicate');
  update public.catalogue_candidates set reviewed_at = reviewed, updated_at = reviewed where id = chosen;
  summary := public.catalogue_publish_review(tenant,array[chosen],reviewed);
  if summary->>'approved' <> '1' then raise exception 'Reviewed product did not publish: %', summary; end if;
  select product_id into published from public.catalogue_candidates where id = chosen;
  if not exists (select from public.products where id = published
    and catalogue_attributes->>'price' = '450'
    and catalogue_attributes#>>'{importEvidence,0,sources,0,evidence}' = 'SKU: W-1') then
    raise exception 'Product lost commercial information or source evidence';
  end if;
  if exists (select from public.product_images where product_id = published) then raise exception 'Unexpected product image'; end if;
  if (public.catalogue_publish_review(tenant,array[chosen],reviewed)->>'approved')::int <> 1 then raise exception 'Approval replay failed'; end if;
  if (public.catalogue_publish_review(other,array[chosen],reviewed)->>'approved')::int <> 0 then raise exception 'Cross-tenant approval'; end if;
  if has_function_privilege('authenticated','public.catalogue_publish_review(uuid,uuid[],timestamptz,uuid)','EXECUTE')
    then raise exception 'Client could publish independently of application authorization'; end if;
end $$;
rollback;

begin;
do $$
declare
  tenant uuid := gen_random_uuid();
  doc uuid := gen_random_uuid();
  existing uuid;
  candidate uuid;
  version timestamptz := clock_timestamp();
  first_image text;
  second_image text;
begin
  first_image := tenant::text || '/' || doc::text || '/front.jpg';
  second_image := tenant::text || '/' || doc::text || '/back.jpg';
  insert into public.vendors(id,business_name) values (tenant,'Update conflict');
  perform public.catalogue_enqueue(tenant,doc,'update.pdf',tenant::text || '/update.pdf',100,'{}');
  insert into public.products(vendor_id,sku,name,description) values (tenant,'Old-1','Existing','Keep this description')
    returning id into existing;
  insert into public.product_options(vendor_id,product_id,sku,label) values (tenant,existing,'OPT-1','Existing finish');
  insert into public.catalogue_candidates(vendor_id,document_id,source_page,source_index,original,fields,image_path,
      asset_metadata,reviewed_at,updated_at)
    values (tenant,doc,2,0,'{}','{"name":"Updated","sku":"old-1","category":"Hardware","variants":"opt-1 | Incoming label\nOPT-2 | Second finish"}',first_image,
      jsonb_build_object('additionalImages', jsonb_build_array(jsonb_build_object('path',second_image,'page',3))),
      version,version)
    returning id into candidate;
  begin
    perform public.catalogue_publish_review(tenant,array[candidate],version);
    raise exception 'Existing product was updated without explicit permission';
  exception when unique_violation then null;
  end;
  if (public.catalogue_publish_review(tenant,array[candidate],version,existing)->>'approved')::int <> 1 then
    raise exception 'Explicit update failed';
  end if;
  if not exists (select from public.products where id = existing and name = 'Updated' and description = 'Keep this description'
    and source_document_id = doc and source_page_number = 2) then raise exception 'Existing product lost fields or provenance'; end if;
  if (select count(*) from public.product_options where product_id=existing) <> 2 or
     not exists (select from public.product_options where product_id=existing and label='Existing finish') then
    raise exception 'Reviewed variant overwritten, lost or duplicated';
  end if;
  if (select count(*) from public.products where vendor_id = tenant) <> 1 or
    (select count(*) from public.product_images where product_id = existing) <> 2 then
    raise exception 'Conflict resolution duplicated product or lost selected images';
  end if;
end $$;
rollback;
