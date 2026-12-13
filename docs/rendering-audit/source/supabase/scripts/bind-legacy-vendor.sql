-- In psql, set legacy_vendor_id and legacy_owner_user_id and run in a transaction.
select set_config('vizora.legacy_vendor_id', :'legacy_vendor_id', true);
select set_config('vizora.legacy_owner_user_id', :'legacy_owner_user_id', true);

do $$
declare
  vendor uuid := current_setting('vizora.legacy_vendor_id')::uuid;
  owner uuid := current_setting('vizora.legacy_owner_user_id')::uuid;
begin
  if not exists (
    select 1 from auth.users where id = owner and email_confirmed_at is not null and not is_anonymous
  ) then
    raise exception 'The intended legacy owner must be a confirmed Supabase Auth user';
  end if;
  update public.vendors set owner_user_id = owner
    where id = vendor and (owner_user_id is null or owner_user_id = owner);
  if not found then
    raise exception 'Legacy vendor is missing or already bound to a different user';
  end if;
end;
$$;
