-- Existing vendor roots keep their IDs. The operator binds the legacy owner separately.
alter table public.vendors
  add column owner_user_id uuid unique references auth.users(id) on delete restrict;

-- These are the three existing child tables that had no explicit owner.
alter table public.session_products add column vendor_id uuid references public.vendors(id) on delete cascade;
alter table public.session_events add column vendor_id uuid references public.vendors(id) on delete cascade;
alter table public.catalog_session_visits add column vendor_id uuid references public.vendors(id) on delete cascade;

update public.session_products child set vendor_id = parent.vendor_id
from public.sessions parent where child.session_id = parent.id;
update public.session_events child set vendor_id = parent.vendor_id
from public.sessions parent where child.session_id = parent.id;
update public.catalog_session_visits child set vendor_id = parent.vendor_id
from public.catalog_sessions parent where child.session_id = parent.id;

alter table public.session_products alter column vendor_id set not null;
alter table public.session_events alter column vendor_id set not null;
alter table public.catalog_session_visits alter column vendor_id set not null;

-- Old writers can omit vendor_id. Explicit mismatches fail the composite keys below.
create function public.vizora_fill_session_vendor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.vendor_id is null then
    if tg_table_name = 'catalog_session_visits' then
      select vendor_id into new.vendor_id from public.catalog_sessions where id = new.session_id;
    else
      select vendor_id into new.vendor_id from public.sessions where id = new.session_id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.vizora_fill_session_vendor() from public, anon, authenticated;
grant execute on function public.vizora_fill_session_vendor() to service_role;

create trigger vizora_fill_vendor before insert or update on public.session_products
for each row execute function public.vizora_fill_session_vendor();
create trigger vizora_fill_vendor before insert or update on public.session_events
for each row execute function public.vizora_fill_session_vendor();
create trigger vizora_fill_vendor before insert or update on public.catalog_session_visits
for each row execute function public.vizora_fill_session_vendor();

alter table public.categories add unique (id, vendor_id);
alter table public.products add unique (id, vendor_id);
alter table public.product_images add unique (id, vendor_id);
alter table public.catalogs add unique (id, vendor_id);
alter table public.catalog_sessions add unique (id, vendor_id);
alter table public.sessions add unique (id, vendor_id);

-- Existing FKs continue to handle ON DELETE behavior. These keys validate ownership.
alter table public.products add constraint products_category_vendor_fk
  foreign key (category_id, vendor_id) references public.categories(id, vendor_id);
alter table public.product_images add constraint product_images_product_vendor_fk
  foreign key (product_id, vendor_id) references public.products(id, vendor_id);
alter table public.product_options
  add constraint product_options_product_vendor_fk
    foreign key (product_id, vendor_id) references public.products(id, vendor_id),
  add constraint product_options_linked_product_vendor_fk
    foreign key (linked_product_id, vendor_id) references public.products(id, vendor_id),
  add constraint product_options_image_vendor_fk
    foreign key (image_id, vendor_id) references public.product_images(id, vendor_id);
alter table public.catalog_sessions add constraint catalog_sessions_catalog_vendor_fk
  foreign key (catalog_id, vendor_id) references public.catalogs(id, vendor_id);
alter table public.sessions add constraint sessions_catalog_vendor_fk
  foreign key (catalog_id, vendor_id) references public.catalogs(id, vendor_id);
alter table public.session_products
  add constraint session_products_session_vendor_fk
    foreign key (session_id, vendor_id) references public.sessions(id, vendor_id),
  add constraint session_products_product_vendor_fk
    foreign key (product_id, vendor_id) references public.products(id, vendor_id);
alter table public.session_events
  add constraint session_events_session_vendor_fk
    foreign key (session_id, vendor_id) references public.sessions(id, vendor_id),
  add constraint session_events_product_vendor_fk
    foreign key (product_id, vendor_id) references public.products(id, vendor_id);
alter table public.catalog_session_visits add constraint catalog_session_visits_session_vendor_fk
  foreign key (session_id, vendor_id) references public.catalog_sessions(id, vendor_id);

create index session_products_vendor_idx on public.session_products(vendor_id, session_id);
create index session_events_vendor_idx on public.session_events(vendor_id, session_id, created_at);
create index catalog_session_visits_vendor_idx on public.catalog_session_visits(vendor_id, session_id);

-- These tables are server-only. Grant the service role explicitly for new projects.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'vendors', 'categories', 'products', 'product_images', 'product_options',
    'catalogs', 'catalog_sessions', 'catalog_session_visits', 'sessions',
    'session_products', 'session_events'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format(
      'create policy vizora_service_only on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',
      table_name
    );
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', table_name);
  end loop;
end;
$$;

-- Restrictive even if the project has broader, existing permissive object policies.
-- Keep the auth/storage managed schemas and their grants intact.
create policy vizora_server_only_objects on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id not in ('product-images', 'catalog-assets'))
with check (bucket_id not in ('product-images', 'catalog-assets'));

update storage.buckets set public = false where id in ('product-images', 'catalog-assets');
