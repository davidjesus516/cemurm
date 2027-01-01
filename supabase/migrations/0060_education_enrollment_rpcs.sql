-- H9: enrollment episodes and explicit educational consent (D1).
alter table public.guardian_consents
  add column educational_data_access boolean not null default false,
  add column expires_at timestamptz;
-- Existing consent ACLs are unchanged: authenticated can read its own ledger, not write it.

-- RPCs run as owner. Hold the qualifying row against role, status and branch changes.
create function private.require_education_roster_admin(p_org_id uuid, p_branch_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_org_admin boolean := private.session_role_in(v_actor, p_org_id, array['org_owner', 'org_admin']);
begin
  perform 1 from public.org_memberships m
  where m.user_id = v_actor and m.org_id = p_org_id and m.status = 'active'
    and ((v_org_admin and m.role in ('org_owner', 'org_admin'))
      or (m.role = 'branch_admin' and m.branch_id = p_branch_id))
  order by m.id limit 1 for share;
  if not found then
    raise insufficient_privilege using message = 'Enrollment administration not permitted';
  end if;
end $$;
revoke all on function private.require_education_roster_admin(uuid, uuid)
  from public, anon, authenticated, service_role;

create function public.enroll_student(p_offering_id uuid, p_user_id uuid, p_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_org_id uuid;
  v_branch_id uuid;
  v_dob date;
  v_expiry timestamptz;
  v_id uuid;
begin
  -- 0058's validated (org_id, course_id) FK guarantees the course belongs to this org.
  select o.org_id, o.branch_id into v_org_id, v_branch_id
  from public.education_course_offerings o where o.id = p_offering_id for share;
  perform private.require_education_roster_admin(v_org_id, v_branch_id);

  if p_role is null or p_role not in ('student', 'instructor') then
    raise invalid_parameter_value using message = 'Invalid enrollment role';
  end if;

  perform 1 from public.org_memberships m
  where m.user_id = p_user_id and m.org_id = v_org_id and m.status = 'active'
  order by m.id limit 1 for share;
  if not found then
    raise insufficient_privilege using message = 'Enrollment requires active organization membership';
  end if;

  select p.date_of_birth into v_dob from public.profiles p where p.id = p_user_id for share;
  if v_dob is null or not pg_catalog.isfinite(v_dob) or v_dob > current_date then
    raise insufficient_privilege using message = 'Enrollment requires verified age';
  end if;

  -- Same birthday cutoff as 0017; do not depend on the stored flag staying current.
  if v_dob > current_date - interval '18 years' then
    select g.expires_at into v_expiry from public.guardian_consents g
    where g.user_id = p_user_id and g.status = 'active' and g.educational_data_access
    for share;
    -- Check wall time after the lock, so waiting for a consent edit cannot extend it.
    if v_expiry is null or not pg_catalog.isfinite(v_expiry) or v_expiry <= pg_catalog.clock_timestamp() then
      raise insufficient_privilege using message = 'Current educational guardian consent required';
    end if;
  end if;

  -- The partial unique index handles concurrent active duplicates with SQLSTATE 23505.
  insert into public.education_enrollments (offering_id, user_id, role, created_by)
  values (p_offering_id, p_user_id, p_role, (select auth.uid())) returning id into v_id;
  -- The locked consent cannot change, but it can expire while INSERT runs.
  if v_expiry is not null and v_expiry <= pg_catalog.clock_timestamp() then
    raise insufficient_privilege using message = 'Current educational guardian consent required';
  end if;
  return v_id;
end $$;

create function public.withdraw_student(p_enrollment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_org_id uuid;
  v_branch_id uuid;
  v_now timestamptz;
begin
  select o.org_id, o.branch_id into v_org_id, v_branch_id
  from public.education_enrollments e
  join public.education_course_offerings o on o.id = e.offering_id
  where e.id = p_enrollment_id for no key update of e for share of o;
  perform private.require_education_roster_admin(v_org_id, v_branch_id);

  v_now := pg_catalog.clock_timestamp();
  update public.education_enrollments set status = 'withdrawn', withdrawn_at = v_now, updated_at = v_now
  where id = p_enrollment_id and status = 'active';
end $$;

revoke all on function public.enroll_student(uuid, uuid, text), public.withdraw_student(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.enroll_student(uuid, uuid, text), public.withdraw_student(uuid) to authenticated;
