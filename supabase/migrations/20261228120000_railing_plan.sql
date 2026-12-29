-- Existing sessions have no plan. Public session responses use explicit fields.
alter table public.sessions add column if not exists railing_plan jsonb
  check (railing_plan is null or jsonb_typeof(railing_plan) = 'object');
notify pgrst, 'reload schema';
