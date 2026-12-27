-- A showroom endorsement is independent of the customer's decision and estimate.
alter table public.session_products
  add column if not exists recommended boolean not null default false;
