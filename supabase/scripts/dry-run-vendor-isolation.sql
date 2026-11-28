\set ON_ERROR_STOP on
begin;

-- Rehearse the exact migration under a transaction that always rolls back.
\ir ../migrations/20261128052329_vendor_isolation.sql

\if :{?legacy_vendor_id}
  \ir bind-legacy-vendor.sql
\endif

-- Inventory must match the expected legacy workspace. Any additional root needs review.
select v.id as vendor_id, v.owner_user_id is not null as has_owner, owned.table_name, owned.row_count
from public.vendors v
cross join lateral (values
  ('categories', (select count(*) from public.categories where vendor_id = v.id)),
  ('products', (select count(*) from public.products where vendor_id = v.id)),
  ('product_images', (select count(*) from public.product_images where vendor_id = v.id)),
  ('product_options', (select count(*) from public.product_options where vendor_id = v.id)),
  ('catalogs', (select count(*) from public.catalogs where vendor_id = v.id)),
  ('catalog_sessions', (select count(*) from public.catalog_sessions where vendor_id = v.id)),
  ('catalog_session_visits', (select count(*) from public.catalog_session_visits where vendor_id = v.id)),
  ('sessions', (select count(*) from public.sessions where vendor_id = v.id)),
  ('session_products', (select count(*) from public.session_products where vendor_id = v.id)),
  ('session_events', (select count(*) from public.session_events where vendor_id = v.id))
) as owned(table_name, row_count)
order by v.id, owned.table_name;

select count(*) as catalog_references_outside_vendor
from public.catalogs c
cross join lateral jsonb_array_elements_text(
  case when jsonb_typeof(c.product_order) = 'array' then c.product_order else '[]'::jsonb end
) p(id)
where not exists (
  select 1 from public.products product where product.id::text = p.id and product.vendor_id = c.vendor_id
);

rollback;
