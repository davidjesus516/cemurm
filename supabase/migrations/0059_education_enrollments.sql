-- H9: enrollment episodes and SELECT-only tenant roster access.
create table public.education_enrollments (
  id uuid primary key default gen_random_uuid(),
  -- Keep offering history; this does not grant any new offering delete path.
  offering_id uuid not null references public.education_course_offerings(id) on delete restrict,
  -- Account erasure removes the subject's rows but only clears authorship on others' rows.
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('student', 'instructor')),
  status text not null default 'active' check (status in ('active', 'withdrawn')),
  withdrawn_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'withdrawn') = (withdrawn_at is not null))
);
create unique index education_enrollments_active_key
  on public.education_enrollments (offering_id, user_id) where status = 'active';
create index education_enrollments_offering_idx on public.education_enrollments (offering_id);
create index education_enrollments_user_idx on public.education_enrollments (user_id);
create index education_enrollments_creator_idx on public.education_enrollments (created_by);

alter table public.education_enrollments enable row level security;
revoke all on table public.education_enrollments from public, anon, authenticated, service_role;

-- Definer avoids re-entering the enrollment policy when checking instructor assignment.
create function private.can_read_education_enrollment(p_enrollment_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.education_enrollments e
    join public.education_course_offerings o on o.id = e.offering_id
    join public.org_memberships m on m.org_id = o.org_id
      and m.user_id = (select auth.uid()) and m.status = 'active'
    where e.id = p_enrollment_id and (
      e.user_id = m.user_id
      or private.session_role_in(m.user_id, o.org_id, array['org_owner', 'org_admin'])
      or (m.role = 'branch_admin' and m.branch_id = o.branch_id)
      or (m.role = 'instructor' and m.id = o.instructor_membership_id)
      or exists (
        select 1 from public.education_enrollments instructor
        where instructor.offering_id = o.id and instructor.user_id = m.user_id
          and instructor.role = 'instructor' and instructor.status = 'active'
      )
    )
  );
$$;
revoke all on function private.can_read_education_enrollment(uuid) from public, anon, authenticated, service_role;
grant execute on function private.can_read_education_enrollment(uuid) to authenticated;
create policy education_enrollments_read on public.education_enrollments
  for select to authenticated using (private.can_read_education_enrollment(id));
grant select on table public.education_enrollments to authenticated;
