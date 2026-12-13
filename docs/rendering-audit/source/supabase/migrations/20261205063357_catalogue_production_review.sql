alter table public.products alter column sku drop not null;
alter table public.catalogue_candidates add column reviewed_at timestamptz;
alter table public.catalog_documents add column page_previews jsonb not null default '{}';
alter table public.ingestion_jobs add column extraction_issues jsonb not null default '[]';

-- Refuse to install the index if legacy case-variant conflicts need staff resolution.
create unique index products_vendor_normalized_sku_key
  on public.products(vendor_id, lower(btrim(sku)));
drop index public.products_catalogue_sku_idx;

create or replace function public.catalogue_decide(tenant uuid, candidates uuid[], action text)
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
        select id into category from public.categories where vendor_id = tenant and parent_id is null and lower(name) = lower(category_name) order by id limit 1;
        if category is null then
          insert into public.categories(vendor_id,name,slug) values (tenant,category_name,'import-' || md5(lower(category_name)))
          on conflict (vendor_id,slug) do update set slug = excluded.slug returning id into category;
        end if;
      end if;
      insert into public.products(vendor_id,category_id,sku,name,brand,manufacturer,collection,description,
        material_type,finish_color,catalogue_attributes,source_document_id,source_page_number)
      values (tenant,category,nullif(btrim(candidate.fields->>'sku'),''),
        product_name,candidate.fields->>'brand',candidate.fields->>'manufacturer',candidate.fields->>'collection',
        candidate.fields->>'description',candidate.fields->>'material',candidate.fields->>'finish',
        candidate.fields - array['name','sku','brand','manufacturer','collection','description','material','finish','category'],
        candidate.document_id,candidate.source_page)
      returning id into product;
      if candidate.image_path is not null then
        insert into public.product_images(vendor_id, product_id, storage_path, public_url, alt_text, is_primary, asset_metadata)
        values (tenant,product,candidate.image_path,'',product_name,true,
          jsonb_build_object('sourcePage',candidate.source_page) || candidate.asset_metadata || jsonb_build_object('sourceDocumentId',candidate.document_id));
      end if;
      insert into public.product_options(vendor_id,product_id,label,sku,sort_order)
      select tenant,product,label,option_sku,min(position)::integer
      from (
        select case when strpos(value, '|') > 0 then btrim(substr(value, strpos(value, '|') + 1))
                    else btrim(value) end as label,
          case when strpos(value, '|') > 0 then nullif(btrim(split_part(value,'|',1)), '') end as option_sku,
          position from regexp_split_to_table(
          coalesce(candidate.fields->>'variants',''), E'\\r?\\n'
        ) with ordinality as variant(value, position)
      ) variants where label <> '' group by label,option_sku;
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

create function public.catalogue_finish_review(job uuid, token uuid, pages integer, candidates jsonb, previews jsonb, issues jsonb)
returns boolean language plpgsql set search_path = '' as $$
declare checkpoint jsonb;
begin
  select extraction_checkpoint into checkpoint from public.ingestion_jobs where id = job and lease = token
    and status = 'processing' and lease_until > now() for update;
  if not found then return false; end if;
  if not public.catalogue_finish(job, token, pages, candidates) then return false; end if;
  update public.ingestion_jobs set extraction_issues = issues,
    status = case when jsonb_array_length(candidates) = 0 and jsonb_array_length(issues) > 0
      then 'failed' else status end,
    extraction_checkpoint = case when jsonb_array_length(candidates) = 0 and jsonb_array_length(issues) > 0
      then checkpoint else extraction_checkpoint end where id = job;
  update public.catalog_documents d set page_previews = previews
    from public.ingestion_jobs j where j.id = job and d.id = j.document_id and d.vendor_id = j.vendor_id;
  return true;
end $$;

create function public.catalogue_review_conflicts(tenant uuid, candidate_ids uuid[])
returns table(candidate_id uuid, name text, sku text, reason text, product_id uuid)
language sql stable set search_path = '' as $$
  select c.id, match.name, match.sku, match.reason, match.product_id
  from public.catalogue_candidates c
  cross join lateral (
    select p.name, p.sku, 'Matching SKU' as reason, p.id as product_id
    from public.products p
    where p.vendor_id = tenant
      and lower(btrim(p.sku)) = nullif(lower(btrim(c.fields->>'sku')), '')
      and p.id is distinct from c.product_id
    union all
    select other.fields->>'name', other.fields->>'sku', 'Matching candidate SKU', null::uuid
    from public.catalogue_candidates other
    where other.vendor_id = tenant and other.id <> c.id and other.status in ('draft','pending_review')
      and lower(btrim(other.fields->>'sku')) = nullif(lower(btrim(c.fields->>'sku')), '')
    union all
    select p.name, p.sku, 'Matching product name and brand', null::uuid
    from public.products p
    where p.vendor_id = tenant and p.id is distinct from c.product_id
      and lower(btrim(p.sku)) is distinct from nullif(lower(btrim(c.fields->>'sku')), '')
      and lower(btrim(p.name)) = lower(btrim(c.fields->>'name'))
      and lower(btrim(coalesce(p.brand,p.manufacturer,''))) =
        nullif(lower(btrim(coalesce(c.fields->>'brand',c.fields->>'manufacturer'))), '')
    order by reason desc
    limit 20
  ) match
  where c.vendor_id = tenant and c.id = any(candidate_ids);
$$;

-- Edits and split/merge invalidate confirmation of an older version.
create function public.catalogue_reset_review() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.reviewed_at is distinct from new.updated_at then new.reviewed_at := null; end if;
  return new;
end $$;
create trigger catalogue_reset_review before update on public.catalogue_candidates
  for each row execute function public.catalogue_reset_review();

create function public.catalogue_batch_category(tenant uuid, candidates uuid[], category text)
returns integer language sql set search_path = '' as $$
  with changed as (
    update public.catalogue_candidates set
      fields = fields || jsonb_build_object('category', category, 'subcategory', null),
      reviewed_at = null, updated_at = now()
    where vendor_id = tenant and id = any(candidates) and status in ('draft','pending_review')
    returning id
  )
  select count(*)::integer from changed;
$$;

create function public.catalogue_publish_review(
  tenant uuid, candidates uuid[], version timestamptz default null, target uuid default null
)
returns jsonb language plpgsql set search_path = '' as $$
declare
  candidate public.catalogue_candidates;
  conflict_id uuid;
  selected_category uuid;
  published_id uuid;
  evidence jsonb;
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

    select p.id into conflict_id from public.products p
      where p.vendor_id = tenant and lower(btrim(p.sku)) = nullif(lower(btrim(candidate.fields->>'sku')), '')
      for update;
    if conflict_id is distinct from target or exists (
      select 1 from public.catalogue_candidates other where other.vendor_id = tenant
        and other.id <> candidate.id and other.status in ('draft','pending_review')
        and lower(btrim(other.fields->>'sku')) = nullif(lower(btrim(candidate.fields->>'sku')), '')
    ) then
      if version is not null then
        raise unique_violation using message = 'A product or candidate already uses this SKU.';
      end if;
      skipped := skipped + 1;
      continue;
    end if;

    evidence := jsonb_build_object('documentId', candidate.document_id, 'page', candidate.source_page,
      'supplierSku', candidate.original->'fields'->'sku',
      'sources', coalesce((select jsonb_agg(value - 'image')
        from jsonb_array_elements(candidate.original->'sources')), '[]'::jsonb));
    begin
      if candidate.asset_metadata->>'origin' = 'source_page_fallback' then
        update public.catalogue_candidates set image_path = null, asset_metadata = '{}' where id = candidate.id;
        candidate.image_path := null;
        candidate.asset_metadata := '{}';
      end if;
      if target is null then
        perform public.catalogue_decide(tenant, array[candidate.id], 'approve');
        select product_id into published_id from public.catalogue_candidates where id = candidate.id;
      else
        select id into selected_category from public.categories
          where vendor_id = tenant and parent_id is null and lower(name) = lower(candidate.fields->>'category')
          order by id limit 1;
        if selected_category is null and nullif(btrim(candidate.fields->>'category'), '') is not null then
          insert into public.categories(vendor_id,name,slug) values
            (tenant, candidate.fields->>'category', 'import-' || md5(lower(candidate.fields->>'category')))
          on conflict (vendor_id,slug) do update set slug = excluded.slug returning id into selected_category;
        end if;
        update public.products p set name = candidate.fields->>'name',
          category_id = coalesce(selected_category, p.category_id),
          description = coalesce(candidate.fields->>'description', p.description),
          brand = coalesce(candidate.fields->>'brand', p.brand),
          manufacturer = coalesce(candidate.fields->>'manufacturer', p.manufacturer),
          collection = coalesce(candidate.fields->>'collection', p.collection),
          material_type = coalesce(candidate.fields->>'material', p.material_type),
          finish_color = coalesce(candidate.fields->>'finish', p.finish_color),
          catalogue_attributes = p.catalogue_attributes ||
            (jsonb_strip_nulls(candidate.fields) - array['name','sku','brand','manufacturer','collection','description','material','finish','category','variants']),
          source_document_id = candidate.document_id, source_page_number = candidate.source_page
          where p.vendor_id = tenant and p.id = target;
        if candidate.image_path is not null then
          update public.product_images set is_primary = false where vendor_id = tenant and product_id = target and is_primary;
          insert into public.product_images(vendor_id,product_id,storage_path,public_url,alt_text,is_primary,asset_metadata)
          values (tenant,target,candidate.image_path,'',candidate.fields->>'name',true,
            jsonb_build_object('sourcePage',candidate.source_page) || candidate.asset_metadata ||
            jsonb_build_object('sourceDocumentId',candidate.document_id));
        end if;
        update public.catalogue_candidates set status = 'active', product_id = target, updated_at = now() where id = candidate.id;
        update public.ingestion_jobs set status = 'completed'
          where document_id = candidate.document_id and vendor_id = tenant and status = 'review_required'
          and not exists (select 1 from public.catalogue_candidates where document_id = candidate.document_id
            and vendor_id = tenant and status in ('draft','pending_review'));
        published_id := target;
      end if;
      insert into public.product_images(vendor_id,product_id,storage_path,public_url,alt_text,sort_order,asset_metadata)
      select tenant,published_id,extra.value->>'path','',candidate.fields->>'name',extra.position::integer,
        jsonb_build_object('sourcePage',extra.value->'page','sourceDocumentId',candidate.document_id,
          'origin','staff_selection','textureStatus','unprepared')
      from jsonb_array_elements(coalesce(candidate.asset_metadata->'additionalImages', '[]')) with ordinality extra(value, position)
      where starts_with(extra.value->>'path', tenant::text || '/' || candidate.document_id::text || '/')
        and not exists (select 1 from public.product_images i where i.vendor_id = tenant
          and i.product_id = published_id and i.storage_path = extra.value->>'path');
      update public.products set catalogue_attributes = jsonb_set(catalogue_attributes, '{importEvidence}',
        coalesce(catalogue_attributes->'importEvidence', '[]'::jsonb) || jsonb_build_array(evidence))
        where vendor_id = tenant and id = published_id;
      approved := approved + 1;
    exception when unique_violation then
      if version is not null then raise; end if;
      skipped := skipped + 1;
    end;
  end loop;
  return jsonb_build_object('approved', approved, 'skipped', skipped);
end $$;

revoke execute on function public.catalogue_finish_review(uuid,uuid,integer,jsonb,jsonb,jsonb),
  public.catalogue_publish_review(uuid,uuid[],timestamptz,uuid), public.catalogue_review_conflicts(uuid,uuid[]),
  public.catalogue_reset_review(), public.catalogue_batch_category(uuid,uuid[],text) from public, anon, authenticated;
grant execute on function public.catalogue_finish_review(uuid,uuid,integer,jsonb,jsonb,jsonb),
  public.catalogue_publish_review(uuid,uuid[],timestamptz,uuid), public.catalogue_review_conflicts(uuid,uuid[]),
  public.catalogue_batch_category(uuid,uuid[],text) to service_role;

create or replace function public.catalogue_delete_import(tenant uuid, job uuid)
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
    select previews.value from public.catalog_documents d
      cross join lateral jsonb_each_text(d.page_previews) previews
      where d.id = document and d.vendor_id = tenant
    union
    select preview_path from public.catalogue_candidates
      where document_id = document and vendor_id = tenant and preview_path is not null
    union
    select checkpoint.value->>'preview'
      from public.ingestion_jobs j
      cross join lateral jsonb_each(j.extraction_checkpoint->'pages') checkpoint
      where j.id = job and j.vendor_id = tenant and checkpoint.value->>'preview' is not null
  ) into source_paths;

  delete from public.catalog_documents where id = document and vendor_id = tenant;
  return source_paths;
end $$;
