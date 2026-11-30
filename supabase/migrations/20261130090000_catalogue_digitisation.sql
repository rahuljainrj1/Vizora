create table public.catalog_documents (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name text not null,
  file_path text not null unique,
  file_size integer not null check (file_size between 1 and 20971520),
  file_type text not null default 'application/pdf' check (file_type = 'application/pdf'),
  hints jsonb not null default '{}',
  page_count integer check (page_count > 0),
  created_at timestamptz not null default now(),
  unique (id, vendor_id),
  check (split_part(file_path, '/', 1) = vendor_id::text)
);

create table public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  document_id uuid not null unique,
  status text not null default 'queued'
    check (status in ('queued','processing','review_required','completed','failed')),
  progress integer not null default 0 check (progress between 0 and 100),
  error_message text,
  lease uuid,
  lease_until timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (document_id, vendor_id) references public.catalog_documents(id, vendor_id) on delete cascade
);
create index ingestion_jobs_vendor_idx on public.ingestion_jobs(vendor_id, created_at desc);
create index ingestion_jobs_queue_idx on public.ingestion_jobs(created_at) where status = 'queued';

alter table public.products
  add column brand text,
  add column manufacturer text,
  add column collection text,
  add column status text not null default 'active' check (status in ('active','archived')),
  add column catalogue_attributes jsonb not null default '{}',
  add column source_document_id uuid,
  add column source_page_number integer check (source_page_number > 0),
  add foreign key (source_document_id, vendor_id) references public.catalog_documents(id, vendor_id)
    on delete set null (source_document_id);
create index products_catalogue_idx on public.products(vendor_id, status, updated_at desc, id);
create index products_catalogue_sku_idx on public.products(vendor_id, lower(btrim(sku)));
create index products_catalogue_name_idx on public.products(vendor_id, lower(btrim(name)), lower(btrim(coalesce(brand,''))));

alter table public.product_images
  add column asset_type text not null default 'photograph'
    check (asset_type in ('photograph','material_sample','seamless_texture','technical')),
  add column asset_metadata jsonb not null default '{}';

create table public.catalogue_candidates (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  document_id uuid not null,
  source_page integer not null check (source_page > 0),
  source_index integer not null check (source_index >= 0),
  original jsonb not null,
  fields jsonb not null,
  preview_path text,
  original_image_path text,
  image_path text,
  asset_metadata jsonb not null default '{}',
  status text not null default 'pending_review'
    check (status in ('draft','pending_review','active','rejected')),
  decision text check (decision in ('duplicate','irrelevant','rejected')),
  product_id uuid,
  updated_at timestamptz not null default now(),
  foreign key (document_id, vendor_id) references public.catalog_documents(id, vendor_id) on delete cascade,
  foreign key (product_id, vendor_id) references public.products(id, vendor_id) on delete set null (product_id),
  unique (document_id, source_page, source_index),
  check (image_path is null or split_part(image_path, '/', 1) = vendor_id::text),
  check (preview_path is null or split_part(preview_path, '/', 1) = vendor_id::text)
);
create index catalogue_candidates_vendor_idx on public.catalogue_candidates(vendor_id, status, updated_at desc);
create index catalogue_candidates_product_idx on public.catalogue_candidates(product_id);

do $$
declare relation text;
begin
  foreach relation in array array['catalog_documents','ingestion_jobs','catalogue_candidates'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated', relation);
    execute format('grant select, insert, update, delete on public.%I to service_role', relation);
    execute format('create policy catalogue_server_only on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', relation);
  end loop;
end $$;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('catalogue-sources','catalogue-sources',false,20971520,array['application/pdf','image/jpeg']);
create policy catalogue_source_server_only on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id <> 'catalogue-sources') with check (bucket_id <> 'catalogue-sources');

create function public.catalogue_enqueue(tenant uuid, document uuid, filename text, object_path text, size_bytes integer, options jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare job_id uuid;
begin
  insert into public.catalog_documents(id,vendor_id,name,file_path,file_size,hints)
    values (document,tenant,filename,object_path,size_bytes,options);
  insert into public.ingestion_jobs(vendor_id,document_id) values (tenant,document) returning id into job_id;
  return job_id;
end $$;

create function public.catalogue_claim()
returns setof public.ingestion_jobs language plpgsql set search_path = '' as $$
begin
  update public.ingestion_jobs set status = 'failed', error_message = 'Worker stopped before finishing. Retry this document.',
    completed_at = now(), lease = null, lease_until = null
    where status = 'processing' and lease_until < now();
  return query update public.ingestion_jobs
    set status = 'processing', started_at = now(), completed_at = null, progress = 1,
        lease = gen_random_uuid(), lease_until = now() + interval '5 minutes'
    where id = (select id from public.ingestion_jobs where status = 'queued'
      order by created_at for update skip locked limit 1)
    returning *;
end $$;

create function public.catalogue_finish(job uuid, token uuid, pages integer, candidates jsonb)
returns boolean language plpgsql set search_path = '' as $$
declare task public.ingestion_jobs;
begin
  select * into task from public.ingestion_jobs
    where id = job and lease = token and status = 'processing' for update;
  if not found then return false; end if;
  update public.catalog_documents set page_count = pages where id = task.document_id and vendor_id = task.vendor_id;
  insert into public.catalogue_candidates
    (vendor_id,document_id,source_page,source_index,original,fields,preview_path,original_image_path,image_path,asset_metadata)
  select task.vendor_id,task.document_id,entry.page,entry.ordinal,entry.original,entry.fields,entry.preview,entry.image,entry.image,entry.asset
  from jsonb_to_recordset(candidates) as entry(page integer,ordinal integer,original jsonb,fields jsonb,preview text,image text,asset jsonb)
  on conflict (document_id,source_page,source_index) do nothing;
  update public.ingestion_jobs set status = case when jsonb_array_length(candidates) > 0 then 'review_required' else 'completed' end,
    progress = 100, completed_at = now(), lease = null, lease_until = null where id = job;
  return true;
end $$;

create function public.catalogue_sku_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.vendor_id = new.vendor_id and lower(btrim(old.sku)) = lower(btrim(new.sku)) then return new; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.vendor_id::text || ':' || lower(btrim(new.sku)), 0));
  if exists (select 1 from public.products where vendor_id = new.vendor_id
      and lower(btrim(sku)) = lower(btrim(new.sku)) and id <> new.id) then
    raise unique_violation using message = 'A product already uses this SKU.';
  end if;
  return new;
end $$;
create trigger catalogue_sku_guard before insert or update of sku,vendor_id on public.products
  for each row execute function public.catalogue_sku_guard();

create function public.catalogue_decide(tenant uuid, candidates uuid[], action text)
returns integer language plpgsql set search_path = '' as $$
declare
  candidate public.catalogue_candidates;
  category uuid;
  product uuid;
  category_name text;
  product_name text;
  changed integer := 0;
begin
  if action is null or action not in ('approve','duplicate','irrelevant','reject') then
    raise exception 'Invalid review decision';
  end if;
  -- Serialize reviews for this vendor so simultaneous decisions settle document status consistently.
  perform pg_advisory_xact_lock(hashtextextended('catalogue:' || tenant::text, 0));
  for candidate in select * from public.catalogue_candidates
    where vendor_id = tenant and id = any(candidates) and status in ('draft','pending_review')
    order by id for update
  loop
    if action = 'approve' then
      product_name := nullif(btrim(candidate.fields->>'name'), '');
      if product_name is null then raise exception 'Enter a name before approving a product'; end if;
      category := null;
      category_name := nullif(btrim(candidate.fields->>'category'), '');
      if category_name is not null then
        select id into category from public.categories where vendor_id = tenant and lower(name) = lower(category_name) order by id limit 1;
        if category is null then
          insert into public.categories(vendor_id,name,slug) values (tenant,category_name,'import-' || md5(lower(category_name)))
          on conflict (vendor_id,slug) do update set slug = excluded.slug returning id into category;
        end if;
      end if;
      insert into public.products(vendor_id,category_id,sku,name,brand,manufacturer,collection,description,
        material_type,finish_color,catalogue_attributes,source_document_id,source_page_number)
      values (tenant,category,coalesce(nullif(btrim(candidate.fields->>'sku'),''),'VIZ-' || upper(candidate.id::text)),
        product_name,candidate.fields->>'brand',candidate.fields->>'manufacturer',candidate.fields->>'collection',
        candidate.fields->>'description',candidate.fields->>'material',candidate.fields->>'finish',
        candidate.fields - array['name','sku','brand','manufacturer','collection','description','material','finish','category'],
        candidate.document_id,candidate.source_page)
      returning id into product;
      if candidate.image_path is not null then
        insert into public.product_images(vendor_id, product_id, storage_path, public_url, alt_text, is_primary, asset_metadata)
        values (tenant,product,candidate.image_path,'',product_name,true,
          candidate.asset_metadata || jsonb_build_object('sourceDocumentId',candidate.document_id,'sourcePage',candidate.source_page));
      end if;
      update public.catalogue_candidates set status = 'active', product_id = product, updated_at = now() where id = candidate.id;
    else
      update public.catalogue_candidates set status = 'rejected',
        decision = case when action = 'reject' then 'rejected' else action end, updated_at = now()
        where vendor_id = tenant and document_id = candidate.document_id
          and (id = candidate.id or (action = 'irrelevant' and source_page = candidate.source_page))
          and status in ('draft','pending_review');
    end if;
    update public.ingestion_jobs set status = 'completed'
      where document_id = candidate.document_id and vendor_id = tenant and status = 'review_required'
      and not exists (select 1 from public.catalogue_candidates where document_id = candidate.document_id
        and vendor_id = tenant and status in ('draft','pending_review'));
    changed := changed + 1;
  end loop;
  return changed;
end $$;

revoke execute on function public.catalogue_enqueue(uuid,uuid,text,text,integer,jsonb),
  public.catalogue_claim(), public.catalogue_finish(uuid,uuid,integer,jsonb),
  public.catalogue_decide(uuid,uuid[],text), public.catalogue_sku_guard() from public, anon, authenticated;
grant execute on function public.catalogue_enqueue(uuid,uuid,text,text,integer,jsonb),
  public.catalogue_claim(), public.catalogue_finish(uuid,uuid,integer,jsonb),
  public.catalogue_decide(uuid,uuid[],text) to service_role;

create function public.catalogue_duplicates(tenant uuid, candidate_ids uuid[])
returns table(candidate_id uuid, name text, sku text, reason text)
language sql stable set search_path = '' as $$
  select c.id, matches.name, matches.sku, matches.reason
  from public.catalogue_candidates c
  cross join lateral (
    select p.name, p.sku,
      case when lower(btrim(p.sku)) = lower(btrim(c.fields->>'sku')) then 'Matching SKU'
        else 'Matching product name and brand' end as reason
    from public.products p
    where p.vendor_id = tenant and (
      lower(btrim(p.sku)) = nullif(lower(btrim(c.fields->>'sku')), '') or
      (lower(btrim(p.name)) = lower(btrim(c.fields->>'name')) and
        lower(btrim(coalesce(p.brand,p.manufacturer,''))) =
        nullif(lower(btrim(coalesce(c.fields->>'brand',c.fields->>'manufacturer'))), ''))
    )
    union all
    select other.fields->>'name', other.fields->>'sku', 'Matching candidate SKU'
    from public.catalogue_candidates other
    where other.vendor_id = tenant and other.id <> c.id and other.status in ('draft','pending_review')
      and lower(btrim(other.fields->>'sku')) = nullif(lower(btrim(c.fields->>'sku')), '')
    limit 10
  ) matches
  where c.vendor_id = tenant and c.id = any(candidate_ids);
$$;
revoke execute on function public.catalogue_duplicates(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.catalogue_duplicates(uuid,uuid[]) to service_role;
create index catalogue_candidates_document_status_idx on public.catalogue_candidates(document_id,status);
create index catalogue_candidates_sku_idx on public.catalogue_candidates(vendor_id,lower(btrim(fields->>'sku')))
  where status in ('draft','pending_review');
