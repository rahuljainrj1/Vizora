alter table public.sessions
  add column customer_email text,
  add column customer_phone text,
  add column assigned_salesperson text;
