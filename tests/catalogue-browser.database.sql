begin;
do $$
declare
 tenant uuid:=gen_random_uuid();
 doc uuid:=gen_random_uuid();
 other uuid:=gen_random_uuid();
 job uuid;
 result jsonb;
begin
 insert into public.vendors(id,business_name) values(tenant,'Browser import'),(other,'Other');
 insert into public.catalog_documents(id,vendor_id,name,file_path,file_size,browser_key)
 values(doc,tenant,'sample.pdf',tenant::text||'/original.pdf',120,'hash');
 insert into public.catalogue_browser_pages(vendor_id,document_id,page,entries,issues,assets)
 select tenant,doc,1,jsonb_agg(jsonb_build_object('ordinal',n,'page',1,'fields',f,'eligible',n<>3,
 'original',jsonb_build_object('fields',f,'warnings','[]'::jsonb,'score',100,'engine','browser-1'),'asset','{}'::jsonb)),'[]','[]'
 from (select n,jsonb_build_object('name','Name '||n,'sku','TEST-'||n) f from generate_series(1,3)n) q;
 begin
  perform public.catalogue_browser_finish(tenant,doc,2,0);
  raise exception 'Accepted missing page';
 exception when others then if sqlerrm<>'Missing import pages' then raise; end if; end;
 update public.catalogue_browser_pages set assets='[{"bucket":"product-images","path":"missing","size":123}]' where document_id=doc;
 begin
  perform public.catalogue_browser_finish(tenant,doc,1,0);
  raise exception 'Accepted missing image';
 exception when others then if sqlerrm<>'Missing or incomplete image upload' then raise; end if; end;
 update public.catalogue_browser_pages set assets='[]' where document_id=doc;
 job:=public.catalogue_browser_finish(tenant,doc,1,0);
 if job is distinct from public.catalogue_browser_finish(tenant,doc,1,0) then raise exception 'Retry duplicated job'; end if;
 update public.catalogue_candidates set fields=fields||'{"name":"Changed"}' where source_index=2 and document_id=doc;
 if (public.catalogue_browser_approve(other,doc)->>'approved')::int<>0 then raise exception 'Cross tenant approval'; end if;
 result:=public.catalogue_browser_approve(tenant,doc);
 if result->>'approved'<>'1' or (select count(*) from public.products where vendor_id=tenant)<>1
 or (select count(*) from public.catalogue_candidates where document_id=doc and status='pending_review')<>2 then
 raise exception 'Expected one eligible unchanged product, got %',result; end if;
 if (public.catalogue_browser_approve(tenant,doc)->>'approved')::int<>0 then raise exception 'Duplicate approval'; end if;
end $$;
-- Browser recovery must respect a worker lease and keep the original queue ID.
do $$
declare
 tenant uuid:=gen_random_uuid();
 doc uuid:=gen_random_uuid();
 queued_id uuid:=gen_random_uuid();
begin
 insert into public.vendors(id,business_name) values(tenant,'Queue recovery');
 insert into public.catalog_documents(id,vendor_id,name,file_path,file_size,browser_key)
 values(doc,tenant,'queued.pdf',tenant::text||'/original.pdf',120,'recovery');
 insert into public.ingestion_jobs(id,vendor_id,document_id,status,lease,lease_until)
 values(queued_id,tenant,doc,'processing',gen_random_uuid(),now()+interval '5 minutes');
 insert into public.catalogue_browser_pages(vendor_id,document_id,page,entries,issues,assets)
 values(tenant,doc,1,'[]','[]','[]');
 begin
  perform public.catalogue_browser_finish(tenant,doc,1,0);
  raise exception 'Overwrote active worker';
 exception when others then if sqlerrm<>'The server has started processing this PDF' then raise; end if; end;
 update public.ingestion_jobs set status='queued',lease=null,lease_until=null where id=queued_id;
 if public.catalogue_browser_finish(tenant,doc,1,0) is distinct from queued_id then raise exception 'Changed job ID'; end if;
 if not exists(select 1 from public.ingestion_jobs where id=queued_id and status='completed' and progress=100)
 then raise exception 'Job still waiting'; end if;
end $$;
rollback;
