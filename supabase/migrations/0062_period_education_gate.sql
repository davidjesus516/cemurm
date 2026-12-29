-- Apply after 0056, including upgrades of databases with existing periods.
-- Separate from the date validator replaced in 0058. PostgreSQL runs this
-- trigger first by name, before date checks and audit side effects.
create function private.check_period_education() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  -- INSERT runs before RLS WITH CHECK. Leave unauthorized client inserts to
  -- academic_periods_insert so they get the original RLS error, not module state.
  -- UPDATE already filters unauthorized rows through its USING policy.
  if tg_op = 'INSERT' and current_setting('role') = 'authenticated'
     and private.session_role_in(auth.uid(), new.org_id, array['org_owner', 'org_admin']) is not true then
    return new;
  end if;
  perform private.assert_module_enabled(new.org_id, 'education');
  return new;
end $$;
revoke execute on function private.check_period_education() from public, anon, authenticated, service_role;
create trigger check_period_education
  before insert or update on public.academic_periods
  for each row execute function private.check_period_education();
