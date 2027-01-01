-- H9: organization-scoped courses with an optional branch.
-- The existing single-column primary key cannot back the org-scoped foreign key.
alter table public.branches add constraint branches_org_id_id_key unique (org_id, id);

create table public.education_courses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  branch_id uuid,
  name text not null,
  status text not null default 'active',
  unique (org_id, id),
  foreign key (org_id, branch_id) references public.branches(org_id, id) on delete set null (branch_id)
);

create index education_courses_branch_idx on public.education_courses (org_id, branch_id);

alter table public.education_courses enable row level security;
create policy education_courses_read on public.education_courses for select to authenticated
  using (private.is_org_member((select auth.uid()), org_id) is not null);
create policy education_courses_insert on public.education_courses for insert to authenticated
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));
create policy education_courses_update on public.education_courses for update to authenticated
  using (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']))
  with check (private.session_role_in((select auth.uid()), org_id, array['org_owner', 'org_admin']));

-- Authenticated clients cannot delete a course or change its tenant key.
revoke all on public.education_courses from public, anon, authenticated;
grant select, insert on public.education_courses to authenticated;
grant update (branch_id, name, status) on public.education_courses to authenticated;
