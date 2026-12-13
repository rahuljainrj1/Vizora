do $$
begin
  if to_regclass('public.ingestion_jobs') is null
    or to_regclass('public.catalog_documents') is null
    or to_regclass('public.catalogue_candidates') is null then
    raise exception 'The catalogue digitisation migration is required'
      using hint = 'Apply 20261130090000_catalogue_digitisation.sql to this Supabase project before retrying.';
  end if;
end $$;

alter table public.ingestion_jobs add column extraction_checkpoint jsonb not null default '{}';

create function public.catalogue_checkpoint(job uuid, token uuid, signature text, page integer, entries jsonb, percentage integer)
returns boolean language sql set search_path = '' as $$
  with saved as (
    update public.ingestion_jobs
    set extraction_checkpoint = case when extraction_checkpoint->>'signature' = signature
      then jsonb_set(extraction_checkpoint, array['pages', page::text], entries)
      else jsonb_build_object('signature', signature, 'pages', jsonb_build_object(page::text, entries))
      end,
      progress = percentage, lease_until = now() + interval '5 minutes'
    where id = job and lease = token and status = 'processing' and lease_until > now()
    returning id
  )
  select exists(select from saved);
$$;

create function public.catalogue_clear_checkpoint()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('review_required','completed') then new.extraction_checkpoint := '{}'; end if;
  return new;
end $$;

create trigger catalogue_clear_checkpoint before update of status on public.ingestion_jobs
for each row execute function public.catalogue_clear_checkpoint();

alter table public.categories
  add unique (id, vendor_id),
  add column parent_id uuid,
  add foreign key (parent_id, vendor_id) references public.categories(id, vendor_id) on delete cascade,
  add check (parent_id is distinct from id);
create index catalogue_category_parent_idx on public.categories(parent_id) where parent_id is not null;

alter table public.products
  add column subcategory_id uuid,
  add foreign key (subcategory_id, vendor_id) references public.categories(id, vendor_id) on delete set null (subcategory_id);
create index catalogue_product_subcategory_idx on public.products(subcategory_id) where subcategory_id is not null;

-- Populate the child relation while keeping the existing root category filter.
create function public.catalogue_product_details()
returns trigger language plpgsql set search_path = '' as $$
declare
  child_name text := nullif(btrim(new.catalogue_attributes->>'subcategory'), '');
begin
  if tg_op = 'UPDATE' then
    if new.category_id is distinct from old.category_id then
      new.subcategory_id := null;
      new.catalogue_attributes := new.catalogue_attributes - 'subcategory';
    end if;
    return new;
  end if;
  if new.source_document_id is null then return new; end if;
  if new.category_id is not null and child_name is not null then
    insert into public.categories(vendor_id, name, slug, parent_id)
    select new.vendor_id, child_name, 'child-' || md5(parent.id::text || ':' || lower(child_name)), parent.id
      from public.categories parent
      where parent.vendor_id = new.vendor_id and parent.id = new.category_id and parent.parent_id is null
    on conflict (vendor_id,slug) do update set slug = excluded.slug
    returning id into new.subcategory_id;
  end if;
  if nullif(btrim(new.catalogue_attributes->>'tags'), '') is not null then
    new.tags := array(
      select distinct btrim(tag) from unnest(string_to_array(new.catalogue_attributes->>'tags', ',')) tag
      where btrim(tag) <> '' order by btrim(tag)
    );
  end if;
  return new;
end $$;

create trigger catalogue_product_details before insert or update of category_id on public.products
for each row execute function public.catalogue_product_details();

alter table public.product_options add column sku text;

-- The same vendor lock as catalogue_decide serializes split/merge with approval.
create function public.catalogue_revise(tenant uuid, target uuid, version timestamptz, operation text,
  others uuid[], correction jsonb, second jsonb)
returns boolean language plpgsql set search_path = '' as $$
declare
  primary_row public.catalogue_candidates;
  extra public.catalogue_candidates;
  source_rows jsonb;
  new_index integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('catalogue:' || tenant::text, 0));
  select * into primary_row from public.catalogue_candidates
    where vendor_id = tenant and id = target and updated_at = version and status in ('draft','pending_review')
    for update;
  if not found then return false; end if;

  if operation = 'merge' then
    -- Review links can use the same signed PDF for every merged source.
    if cardinality(others) < 1 or target = any(others) then return false; end if;
    perform id from public.catalogue_candidates
      where vendor_id = tenant and id = any(others) and document_id = primary_row.document_id
        and status in ('draft','pending_review') order by id for update;
    if (select count(*) from public.catalogue_candidates where vendor_id = tenant and id = any(others)
      and document_id = primary_row.document_id and status in ('draft','pending_review')) <> cardinality(others)
      then return false; end if;
    source_rows := coalesce(primary_row.original->'sources', jsonb_build_array(jsonb_build_object(
      'page',primary_row.source_page,'ordinal',primary_row.source_index,'evidence',primary_row.original->>'evidence')));
    for extra in select * from public.catalogue_candidates where vendor_id = tenant and id = any(others)
      order by source_page, source_index
    loop
      source_rows := source_rows || coalesce(extra.original->'sources', jsonb_build_array(jsonb_build_object(
        'page',extra.source_page,'ordinal',extra.source_index,'evidence',extra.original->>'evidence')));
      if primary_row.image_path is null and extra.image_path is not null then
        primary_row.image_path := extra.image_path;
        primary_row.asset_metadata := extra.asset_metadata || '{"associationConfidence":"low"}'::jsonb;
      end if;
    end loop;
    update public.catalogue_candidates set fields = correction, original = original || jsonb_build_object('sources',source_rows),
      image_path = primary_row.image_path, asset_metadata = primary_row.asset_metadata, updated_at = now()
      where id = target and vendor_id = tenant;
    update public.catalogue_candidates set status = 'rejected', decision = 'duplicate', updated_at = now()
      where id = any(others) and vendor_id = tenant;

  elsif operation = 'split' then
    select coalesce(max(source_index), -1) + 1 into new_index from public.catalogue_candidates
      where document_id = primary_row.document_id and source_page = primary_row.source_page and vendor_id = tenant;
    insert into public.catalogue_candidates(vendor_id,document_id,source_page,source_index,original,fields,preview_path,status)
      values (tenant,primary_row.document_id,primary_row.source_page,new_index,
        (primary_row.original - array['scores','fieldScores','thresholds']) || '{"confidence":"low"}'::jsonb,
        second,primary_row.preview_path,'pending_review');
    update public.catalogue_candidates set fields = correction, updated_at = now() where id = target and vendor_id = tenant;

  elsif operation = 'ignore' then
    update public.catalogue_candidates set status = 'rejected', decision = 'irrelevant', updated_at = now()
      where id = target and vendor_id = tenant;
    update public.ingestion_jobs set status = 'completed'
      where document_id = primary_row.document_id and vendor_id = tenant and status = 'review_required'
      and not exists (select from public.catalogue_candidates where document_id = primary_row.document_id
        and vendor_id = tenant and status in ('draft','pending_review'));
  else return false;
  end if;
  return true;
end $$;

revoke execute on function public.catalogue_checkpoint(uuid,uuid,text,integer,jsonb,integer),
  public.catalogue_clear_checkpoint(), public.catalogue_product_details(),
  public.catalogue_revise(uuid,uuid,timestamptz,text,uuid[],jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.catalogue_checkpoint(uuid,uuid,text,integer,jsonb,integer),
  public.catalogue_revise(uuid,uuid,timestamptz,text,uuid[],jsonb,jsonb) to service_role;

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
      values (tenant,category,coalesce(nullif(btrim(candidate.fields->>'sku'),''),'VIZ-' || upper(candidate.id::text)),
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
