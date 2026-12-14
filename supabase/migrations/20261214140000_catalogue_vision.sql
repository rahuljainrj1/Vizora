-- Existing ingestion_jobs RLS and service-role grants also govern this report.
alter table public.ingestion_jobs add column extraction_report jsonb;

-- On publication add reviewed options that are genuinely new. Never replace
-- existing labels, SKUs, image bindings or linked products on a reimport.
create function public.catalogue_keep_options() returns trigger
language plpgsql set search_path = '' as $$
declare
  line text;
  code text;
  title text;
begin
  for line in select btrim(value) from regexp_split_to_table(coalesce(new.fields->>'variants',''), E'\r?\n') as t(value)
  loop
    code := case when strpos(line,'|') > 0 then nullif(btrim(split_part(line,'|',1)), '') end;
    title := btrim(substr(line, strpos(line,'|')+1));
    if title <> '' and not exists (
      select 1 from public.product_options o
      where o.vendor_id=new.vendor_id and o.product_id=new.product_id and
        ((code is not null and lower(btrim(o.sku))=lower(code)) or
         (code is null and lower(btrim(o.label))=lower(title)))
    ) then
      insert into public.product_options(vendor_id,product_id,label,sku,sort_order)
        select new.vendor_id,new.product_id,title,code,coalesce(max(o.sort_order),0)+1
        from public.product_options o where o.vendor_id=new.vendor_id and o.product_id=new.product_id;
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.catalogue_keep_options() from public,anon,authenticated;
create trigger catalogue_keep_options after update of status on public.catalogue_candidates
for each row when (old.status <> 'active' and new.status='active' and new.product_id is not null)
execute function public.catalogue_keep_options();
