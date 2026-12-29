-- H9: organization-scoped academic periods.

create table public.academic_periods (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  name text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'closed')),
  constraint academic_periods_ordered_dates check (starts_on <= ends_on),
  unique (org_id, id)
);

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

-- S7: closed periods cannot reopen or change dates. Audit only changes to an active period.
create function private.guard_academic_period_dates() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare dates_changed boolean := (old.starts_on, old.ends_on) is distinct from (new.starts_on, new.ends_on);
begin
  if old.status = 'closed' and (dates_changed or new.status is distinct from old.status) then
    raise check_violation using message = 'Closed academic periods cannot reopen or change dates';
  end if;
  if old.status = 'active' and dates_changed then
    insert into public.admin_audit_log (actor_id, actor_org_ids, action, subject_table, subject_id, detail)
    values (auth.uid(), array[old.org_id], 'academic_period_dates_changed', 'academic_periods', old.id,
      jsonb_build_object('old_starts_on', old.starts_on, 'old_ends_on', old.ends_on,
                         'new_starts_on', new.starts_on, 'new_ends_on', new.ends_on));
  end if;
  return new;
end $$;
revoke execute on function private.guard_academic_period_dates() from public, anon, authenticated, service_role;
create trigger guard_academic_period_dates
  before update of starts_on, ends_on, status on public.academic_periods
  for each row execute function private.guard_academic_period_dates();

alter table public.academic_periods enable row level security;
create policy academic_periods_read on public.academic_periods for select to authenticated
  using (private.is_org_member((select auth.uid()), org_id) is not null);
create policy academic_periods_insert on public.academic_periods for insert to authenticated
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));
create policy academic_periods_update on public.academic_periods for update to authenticated
  using (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']))
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));

-- Authenticated clients cannot delete a period or change its tenant key.
revoke all on public.academic_periods from public, anon, authenticated;
grant select, insert on public.academic_periods to authenticated;
grant update (name, starts_on, ends_on, status) on public.academic_periods to authenticated;
