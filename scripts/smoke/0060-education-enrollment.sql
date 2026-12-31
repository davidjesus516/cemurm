-- H9 enrollment smoke for a migrated local DB; all fixtures roll back.
-- expects 50 PASS / 0 FAIL
\set ON_ERROR_STOP on
set client_min_messages to notice;
begin;
create temp table tmp_smoke_asserts (label text, ok boolean);
create function pg_temp.tmp_assert(label text, ok boolean) returns void language plpgsql as $$
begin
  insert into tmp_smoke_asserts values (label, ok);
  raise notice '[%] %', case when ok then 'PASS' else 'FAIL' end, label;
end $$;

create function pg_temp.fixture(n int) returns uuid language sql immutable as $$
  select ('30000000-0000-0000-0000-000000000' || n)::uuid;
$$;
create function pg_temp.tmp_actor(actor uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', actor, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

-- Compare every enrollment row, including the exact count, outside RLS.
create function pg_temp.tmp_deny(label text, actor uuid, stmt text, expected text default '42501', expected_message text default null)
returns void language plpgsql as $$
declare before_rows jsonb; actual text := 'no error'; actual_message text;
begin
  select jsonb_agg(e order by id) into before_rows from public.education_enrollments e;
  begin
    if actor is not null then perform pg_temp.tmp_actor(actor); end if;
    execute stmt;
  exception when others then actual := sqlstate; actual_message := sqlerrm;
  end;
  reset role;
  perform pg_temp.tmp_assert(format('%s (expected %s, got %s; rows unchanged)', label, expected, actual),
    actual = expected and (expected_message is null or actual_message = expected_message)
    and before_rows is not distinct from (select jsonb_agg(e order by id) from public.education_enrollments e));
end $$;

create function pg_temp.tmp_enroll(label text, actor uuid, offering uuid, target uuid, offering_role text)
returns uuid language plpgsql as $$
declare enrolled uuid;
begin
  perform pg_temp.tmp_actor(actor);
  enrolled := public.enroll_student(p_offering_id => offering, p_user_id => target, p_role => offering_role);
  reset role;
  perform pg_temp.tmp_assert(label, (select count(*) = 1 and bool_and(id = enrolled and role = offering_role
      and withdrawn_at is null and created_by = actor and created_at is not null and updated_at is not null)
    from public.education_enrollments where offering_id = offering and user_id = target and status = 'active'));
  return enrolled;
end $$;

-- The sequence records that INSERT reached the delay even when tmp_deny rolls it back.
create temp sequence tmp_enrollment_delay;
create function pg_temp.tmp_wait_for_consent_expiry() returns trigger language plpgsql as $$
begin
  perform pg_sleep_until((select expires_at from public.guardian_consents where user_id = new.user_id));
  perform nextval('pg_temp.tmp_enrollment_delay');
  return null;
end $$;
create trigger tmp_wait_for_consent_expiry after insert on public.education_enrollments
  for each row when (new.user_id = pg_temp.fixture(708) and new.offering_id = pg_temp.fixture(720))
  execute function pg_temp.tmp_wait_for_consent_expiry();

do $$
declare
  owner_a uuid := pg_temp.fixture(701); admin_b uuid := pg_temp.fixture(702); site_admin uuid := pg_temp.fixture(703);
  teacher uuid := pg_temp.fixture(704); student uuid := pg_temp.fixture(705); outsider uuid := pg_temp.fixture(706);
  former uuid := pg_temp.fixture(707); minor uuid := pg_temp.fixture(708);
  org_a uuid := pg_temp.fixture(710); org_b uuid := pg_temp.fixture(711);
  site_a1 uuid := pg_temp.fixture(712); site_a2 uuid := pg_temp.fixture(713); site_b uuid := pg_temp.fixture(714);
  term_a uuid := pg_temp.fixture(715); term_b uuid := pg_temp.fixture(716);
  course_a uuid := pg_temp.fixture(717); course_b uuid := pg_temp.fixture(718);
  offer_a1 uuid := pg_temp.fixture(719); offer_a2 uuid := pg_temp.fixture(720); offer_b uuid := pg_temp.fixture(721);
  assigned uuid := pg_temp.fixture(724);
  enroll_sql constant text := 'select public.enroll_student(%L, %L, %L)';
  first_id uuid; next_id uuid; original jsonb; withdrawn jsonb; tenant_read boolean;
  history jsonb; active_episode jsonb; reader uuid; visible_history jsonb; expected_history jsonb;
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at)
    select pg_temp.fixture(n), 'authenticated', 'authenticated', 'enrollment-' || n || '@example.test', now()
    from generate_series(701, 708) as g(n);
  update public.profiles set date_of_birth = current_date - case when id = minor then interval '15 years' else interval '30 years' end
    where id between pg_temp.fixture(701) and pg_temp.fixture(708);
  insert into public.organizations (id, name, org_type) values (org_a, 'Enrollment A', 'Academy'), (org_b, 'Enrollment B', 'Academy');
  insert into public.branches (id, org_id, name) values (site_a1, org_a, 'A1'), (site_a2, org_a, 'A2'), (site_b, org_b, 'B');
  insert into public.org_memberships (id, user_id, org_id, branch_id, role, status, left_at) values
    (pg_temp.fixture(722), owner_a, org_a, null, 'org_owner', 'active', null),
    (pg_temp.fixture(723), admin_b, org_b, null, 'org_admin', 'active', null),
    (assigned, teacher, org_a, site_a1, 'instructor', 'active', null),
    (pg_temp.fixture(725), site_admin, org_a, site_a1, 'branch_admin', 'active', null),
    (pg_temp.fixture(726), student, org_a, site_a1, 'org_member', 'active', null),
    (pg_temp.fixture(732), student, org_a, site_a2, 'org_member', 'active', null),
    (pg_temp.fixture(727), outsider, org_b, site_b, 'org_member', 'active', null),
    (pg_temp.fixture(728), former, org_a, site_a1, 'org_member', 'former', now()),
    (pg_temp.fixture(729), minor, org_a, site_a1, 'org_member', 'active', null);
  insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values
    (term_a, org_a, 'Term A', current_date, current_date + 30), (term_b, org_b, 'Term B', current_date, current_date + 30);
  insert into public.education_courses (id, org_id, name) values (course_a, org_a, 'Course A'), (course_b, org_b, 'Course B');
  insert into public.education_course_offerings (id, org_id, course_id, period_id, branch_id, instructor_membership_id) values
    (offer_a1, org_a, course_a, term_a, site_a1, assigned), (offer_a2, org_a, course_a, term_a, site_a2, null),
    (offer_b, org_b, course_b, term_b, site_b, null);

  perform pg_temp.tmp_enroll('org admin enrolls a member of their tenant', admin_b, offer_b, outsider, 'student');
  perform pg_temp.tmp_deny('student cannot self-enroll at their site', student, format(enroll_sql, offer_a1, student, 'student'));
  first_id := pg_temp.tmp_enroll('org owner enrolls an adult student', owner_a, offer_a1, student, 'student');
  perform pg_temp.tmp_enroll('branch admin enrolls an instructor at their site', site_admin, offer_a1, teacher, 'instructor');
  perform pg_temp.tmp_deny('assigned instructor cannot enroll at their own offering', teacher, format(enroll_sql, offer_a1, site_admin, 'student'));
  perform pg_temp.tmp_deny('assigned instructor cannot withdraw', teacher, format('select public.withdraw_student(%L)', first_id));
  perform pg_temp.tmp_deny('branch admin cannot enroll at the other site', site_admin, format(enroll_sql, offer_a2, student, 'student'));
  insert into public.org_memberships (id, user_id, org_id, branch_id, role) values
    (pg_temp.fixture(730), site_admin, org_a, site_a2, 'instructor');
  perform pg_temp.tmp_deny('wrong-site admin cannot combine roles with instructor at target site', site_admin, format(enroll_sql, offer_a2, student, 'student'));
  perform pg_temp.tmp_deny('member of B is not eligible for A', owner_a, format(enroll_sql, offer_a1, outsider, 'student'));
  perform pg_temp.tmp_deny('former member is not eligible', owner_a, format(enroll_sql, offer_a1, former, 'student'));
  perform pg_temp.tmp_deny('active duplicate', owner_a, format(enroll_sql, offer_a1, student, 'student'), '23505');
  perform pg_temp.tmp_deny('active duplicate with different role', owner_a, format(enroll_sql, offer_a1, student, 'instructor'), '23505');
  perform pg_temp.tmp_deny('offering cannot reference another tenant course', null,
    format('update public.education_course_offerings set course_id = %L where id = %L', course_b, offer_a2), '23503');

  perform pg_temp.tmp_deny('minor without consent', owner_a, format(enroll_sql, offer_a1, minor, 'student'));
  insert into public.guardian_consents (id, user_id, guardian_name, guardian_email, consent_text, status, consented_at, educational_data_access, expires_at)
    values (pg_temp.fixture(731), minor, 'Fixture guardian', 'guardian@example.test', 'Fixture', 'active', now(), false, now() + interval '1 day');
  perform pg_temp.tmp_deny('active account consent lacks educational approval', owner_a, format(enroll_sql, offer_a1, minor, 'student'));
  update public.guardian_consents set status = 'revoked', revoked_at = now(), educational_data_access = true where user_id = minor;
  perform pg_temp.tmp_deny('revoked educational consent', owner_a, format(enroll_sql, offer_a1, minor, 'student'));
  update public.guardian_consents set status = 'active', revoked_at = null, expires_at = now() - interval '1 second' where user_id = minor;
  perform pg_temp.tmp_deny('expired educational consent', owner_a, format(enroll_sql, offer_a1, minor, 'student'));
  update public.guardian_consents set expires_at = now() + interval '1 day' where user_id = minor;
  perform pg_temp.tmp_enroll('minor with current educational consent', owner_a, offer_a1, minor, 'student');

  perform pg_temp.tmp_actor(owner_a);
  select count(*) = 3 and bool_and(offering_id = offer_a1) into tenant_read from public.education_enrollments;
  reset role;
  perform pg_temp.tmp_assert('A owner reads A rows but not the enrolled B member', tenant_read);
  perform pg_temp.tmp_deny('direct INSERT denied to authenticated owner', owner_a,
    format('insert into public.education_enrollments (offering_id, user_id, role, status, created_by) values (%L, %L, %L, %L, %L)',
      offer_a2, student, 'student', 'active', owner_a));
  perform pg_temp.tmp_deny('direct UPDATE denied to authenticated owner', owner_a,
    format('update public.education_enrollments set role = %L where id = %L', 'instructor', first_id));
  perform pg_temp.tmp_deny('direct DELETE denied to authenticated owner', owner_a,
    format('delete from public.education_enrollments where id = %L', first_id));

  select to_jsonb(e) into original from public.education_enrollments e where id = first_id;
  perform pg_temp.tmp_actor(site_admin);
  perform public.withdraw_student(p_enrollment_id => first_id);
  reset role;
  select to_jsonb(e) into withdrawn from public.education_enrollments e where id = first_id;
  perform pg_temp.tmp_assert('in-site withdrawal keeps the row and records its time',
    withdrawn->>'status' = 'withdrawn' and (withdrawn->>'withdrawn_at')::timestamptz between now() and clock_timestamp()
    and withdrawn - array['status', 'withdrawn_at', 'updated_at'] = original - array['status', 'withdrawn_at', 'updated_at']);
  next_id := pg_temp.tmp_enroll('re-entry creates an active episode', owner_a, offer_a1, student, 'student');
  perform pg_temp.tmp_assert('new episode leaves the entire withdrawn row intact', first_id <> next_id
    and withdrawn = (select to_jsonb(e) from public.education_enrollments e where id = first_id)
    and (select count(*) = 2 from public.education_enrollments where offering_id = offer_a1 and user_id = student));
  -- Functional deactivation gates writes, never historical SELECT authorization.
  select jsonb_agg(e order by id) into history from public.education_enrollments e;
  select to_jsonb(e) into active_episode from public.education_enrollments e where id = next_id;
  perform pg_temp.tmp_actor(owner_a);
  perform public.toggle_org_module(org_a, 'education', false);
  reset role;
  perform pg_temp.tmp_assert('deactivation preserves every complete enrollment record',
    history = (select jsonb_agg(e order by id) from public.education_enrollments e));
  perform pg_temp.tmp_deny('disabled education denies owner enrollment', owner_a,
    format(enroll_sql, offer_a1, site_admin, 'student'), 'P0001', 'module disabled');
  perform pg_temp.tmp_deny('disabled education denies branch admin enrollment', site_admin,
    format(enroll_sql, offer_a1, site_admin, 'student'), 'P0001', 'module disabled');
  perform pg_temp.tmp_deny('disabled education denies owner withdrawal', owner_a,
    format('select public.withdraw_student(%L)', next_id), 'P0001', 'module disabled');
  perform pg_temp.tmp_deny('disabled education denies branch admin withdrawal', site_admin,
    format('select public.withdraw_student(%L)', next_id), 'P0001', 'module disabled');
  perform pg_temp.tmp_deny('disabled enrollment still authorizes before module check: instructor', teacher,
    format(enroll_sql, offer_a1, site_admin, 'student'), '42501', 'Enrollment administration not permitted');
  perform pg_temp.tmp_deny('disabled enrollment still authorizes before module check: other tenant', admin_b,
    format(enroll_sql, offer_a1, site_admin, 'student'), '42501', 'Enrollment administration not permitted');
  perform pg_temp.tmp_deny('disabled withdrawal still authorizes before module check: instructor', teacher,
    format('select public.withdraw_student(%L)', next_id), '42501', 'Enrollment administration not permitted');
  perform pg_temp.tmp_deny('disabled withdrawal still authorizes before module check: other tenant', admin_b,
    format('select public.withdraw_student(%L)', next_id), '42501', 'Enrollment administration not permitted');

  foreach reader in array array[owner_a, site_admin, teacher, student, admin_b, outsider, former] loop
    -- Compare whole historical episodes against explicit authorized fixture rows, not a count alone.
    select jsonb_agg(e order by id) into expected_history from public.education_enrollments e
    where (reader in (owner_a, site_admin, teacher) and offering_id = offer_a1)
      or (reader = student and user_id = student)
      or (reader in (admin_b, outsider) and offering_id = offer_b);
    perform pg_temp.tmp_actor(reader);
    select jsonb_agg(e order by id) into visible_history from public.education_enrollments e;
    reset role;
    perform pg_temp.tmp_assert(format('disabled history keeps exact authorized rows for %s', reader),
      visible_history is not distinct from expected_history);
  end loop;

  perform pg_temp.tmp_actor(owner_a);
  perform public.toggle_org_module(org_a, 'education', true);
  reset role;
  perform pg_temp.tmp_assert('reactivation preserves original history without a rewrite',
    history = (select jsonb_agg(e order by id) from public.education_enrollments e));
  perform pg_temp.tmp_actor(site_admin);
  perform public.withdraw_student(next_id);
  reset role;
  perform pg_temp.tmp_assert('reactivation restores authorized withdrawal of the same episode',
    (select status = 'withdrawn' and withdrawn_at between now() and clock_timestamp()
      and updated_at = withdrawn_at
      and to_jsonb(e) - array['status', 'withdrawn_at', 'updated_at']
        = active_episode - array['status', 'withdrawn_at', 'updated_at']
    from public.education_enrollments e where id = next_id));
  perform pg_temp.tmp_enroll('reactivation restores authorized enrollment', owner_a, offer_a1, student, 'student');
  perform pg_temp.tmp_assert('recovered writes leave the original withdrawn historical record identical',
    withdrawn = (select to_jsonb(e) from public.education_enrollments e where id = first_id));

  perform pg_temp.tmp_assert('table has no anon access, dangerous grants or client write policies',
    not has_table_privilege('anon', 'public.education_enrollments', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
    and not has_table_privilege('authenticated', 'public.education_enrollments', 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    and not exists (select from pg_policies where schemaname = 'public' and tablename = 'education_enrollments'
      and cmd <> 'SELECT' and roles && array['public', 'authenticated']::name[]));
  perform pg_temp.tmp_assert('RPCs have expected return types and locked definer search paths',
    (select count(*) = 2 and bool_and(prosecdef and coalesce('search_path=""' = any(proconfig), false)
      and prorettype = (case proname when 'enroll_student' then 'uuid' else 'void' end)::regtype)
    from pg_proc where oid in ('public.enroll_student(uuid,uuid,text)'::regprocedure, 'public.withdraw_student(uuid)'::regprocedure)));

  update public.guardian_consents set expires_at = clock_timestamp() - interval '1 second' where user_id = minor;
  perform pg_temp.tmp_deny('reactivation does not restore expired guardian consent', owner_a,
    format(enroll_sql, offer_a2, minor, 'student'), '42501', 'Current educational guardian consent required');

  -- Leave the initial check time to run; the trigger waits for this exact deadline.
  update public.guardian_consents set expires_at = clock_timestamp() + interval '3 seconds' where user_id = minor;
  perform pg_temp.tmp_deny('educational consent expires during enrollment insert', owner_a,
    format(enroll_sql, offer_a2, minor, 'student'), '42501');
  perform pg_temp.tmp_assert('minor enrollment reached the insert delay before rejection',
    (select is_called from pg_temp.tmp_enrollment_delay));
end $$;

do $$
declare passed int; failed int;
begin
  select count(*) filter (where ok is true), count(*) filter (where ok is not true) into passed, failed from tmp_smoke_asserts;
  if passed <> 50 or failed <> 0 then
    raise exception 'smoke 0060: expected 50 PASS / 0 FAIL; got % PASS / % FAIL', passed, failed;
  end if;
  raise notice 'smoke 0060: % PASS / % FAIL', passed, failed;
end $$;
rollback;
