-- H9: offerings link periods, courses, branches and optional instructors in the same org.
-- The existing single-column primary key cannot back the org-scoped foreign key.
alter table public.org_memberships add constraint org_memberships_org_id_id_key unique (org_id, id);

create table public.academic_period_branch_dates (
  org_id uuid not null,
  period_id uuid not null,
  branch_id uuid not null,
  starts_on date,
  ends_on date,
  primary key (org_id, period_id, branch_id),
  foreign key (org_id, period_id) references public.academic_periods(org_id, id),
  foreign key (org_id, branch_id) references public.branches(org_id, id),
  check (starts_on is not null or ends_on is not null),
  check (starts_on <= ends_on)
);

create table public.education_course_offerings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  course_id uuid not null,
  period_id uuid not null,
  branch_id uuid not null,
  instructor_membership_id uuid,
  starts_on_override date,
  ends_on_override date,
  foreign key (org_id, course_id) references public.education_courses(org_id, id),
  foreign key (org_id, period_id) references public.academic_periods(org_id, id),
  foreign key (org_id, branch_id) references public.branches(org_id, id),
  -- This is an assignment, not a permission. Membership cleanup leaves the offering unassigned.
  foreign key (org_id, instructor_membership_id) references public.org_memberships(org_id, id)
    on delete set null (instructor_membership_id),
  constraint education_offerings_paired_ordered_dates check (
    (starts_on_override is null and ends_on_override is null)
    or (starts_on_override is not null and ends_on_override is not null and starts_on_override <= ends_on_override)
  )
);

create index education_offerings_course_idx on public.education_course_offerings (org_id, course_id);
create index education_offerings_period_idx on public.education_course_offerings (org_id, period_id);
create index education_offerings_branch_idx on public.education_course_offerings (org_id, branch_id);
create index education_offerings_instructor_idx on public.education_course_offerings (org_id, instructor_membership_id);

-- Resolve each date independently; the invoker sees only rows permitted by RLS.
create view public.education_offering_dates with (security_invoker = true) as
select o.id, o.org_id,
       coalesce(o.starts_on_override, b.starts_on, p.starts_on) as starts_on,
       coalesce(o.ends_on_override, b.ends_on, p.ends_on) as ends_on
from public.education_course_offerings o
join public.academic_periods p on p.org_id = o.org_id and p.id = o.period_id
left join public.academic_period_branch_dates b
  on b.org_id = o.org_id and b.period_id = o.period_id and b.branch_id = o.branch_id;

-- Keep the period trigger and its ACL from 0056; now also validate inherited branch dates.
-- S7: closed periods cannot reopen or change dates. Audit only changes to an active period.
create or replace function private.guard_academic_period_dates() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare dates_changed boolean := (old.starts_on, old.ends_on) is distinct from (new.starts_on, new.ends_on);
begin
  if old.status = 'closed' and (dates_changed or new.status is distinct from old.status) then
    raise check_violation using message = 'Closed academic periods cannot reopen or change dates';
  end if;
  if dates_changed and exists (
    select from public.academic_period_branch_dates b
    where b.org_id = old.org_id and b.period_id = old.id
      and coalesce(b.starts_on, new.starts_on) > coalesce(b.ends_on, new.ends_on)
  ) then
    raise check_violation using message = 'Effective academic branch dates must be ordered';
  end if;
  if old.status = 'active' and dates_changed then
    insert into public.admin_audit_log (actor_id, actor_org_ids, action, subject_table, subject_id, detail)
    values (auth.uid(), array[old.org_id], 'academic_period_dates_changed', 'academic_periods', old.id,
      jsonb_build_object('old_starts_on', old.starts_on, 'old_ends_on', old.ends_on,
                         'new_starts_on', new.starts_on, 'new_ends_on', new.ends_on));
  end if;
  return new;
end $$;

create function private.guard_academic_period_branch_dates() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare period_start date; period_end date;
begin
  -- Write a parent revision to serialize concurrent date edits, even at repeatable read.
  -- Updating only id leaves dates untouched and does not invoke the period date guard.
  update public.academic_periods p set id = p.id
    where p.org_id = new.org_id and p.id = new.period_id
    returning p.starts_on, p.ends_on into period_start, period_end;
  if coalesce(new.starts_on, period_start) > coalesce(new.ends_on, period_end) then
    raise check_violation using message = 'Effective academic branch dates must be ordered';
  end if;
  return null;
end $$;
revoke execute on function private.guard_academic_period_branch_dates() from public, anon, authenticated, service_role;
-- Validate only after the declaration passes RLS.
create trigger guard_academic_period_branch_dates
  after insert or update on public.academic_period_branch_dates
  for each row execute function private.guard_academic_period_branch_dates();

alter table public.education_course_offerings enable row level security;
create policy education_course_offerings_read on public.education_course_offerings for select to authenticated
  using (private.is_org_member((select auth.uid()), org_id) is not null);
create policy education_course_offerings_insert on public.education_course_offerings for insert to authenticated
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));
create policy education_course_offerings_update on public.education_course_offerings for update to authenticated
  using (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']))
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));

alter table public.academic_period_branch_dates enable row level security;
create policy academic_period_branch_dates_read on public.academic_period_branch_dates for select to authenticated
  using (private.is_org_member((select auth.uid()), org_id) is not null);
create policy academic_period_branch_dates_insert on public.academic_period_branch_dates for insert to authenticated
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));
create policy academic_period_branch_dates_update on public.academic_period_branch_dates for update to authenticated
  using (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']))
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));

-- Authenticated clients cannot delete a row or change its tenant key.
revoke all on public.education_course_offerings, public.education_offering_dates,
  public.academic_period_branch_dates from public, anon, authenticated;
grant select, insert on public.education_course_offerings to authenticated;
grant select, insert on public.academic_period_branch_dates to authenticated;
grant update (starts_on, ends_on) on public.academic_period_branch_dates to authenticated;
grant update (course_id, period_id, branch_id, instructor_membership_id, starts_on_override, ends_on_override)
  on public.education_course_offerings to authenticated;
grant select on public.education_offering_dates to authenticated;
