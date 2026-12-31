-- H9 academic period integrity; run on a migrated disposable database. All fixtures roll back.
-- expects 24 PASS / 0 FAIL
\set ON_ERROR_STOP on
set client_min_messages to notice;
begin;

create temp table tmp_smoke_asserts (label text, ok boolean not null);
create function pg_temp.tmp_assert(label text, ok boolean) returns void language plpgsql as $$
begin
  insert into tmp_smoke_asserts values (label, coalesce(ok, false));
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

-- Compare the full period rows and fixture audit count outside RLS. Isolate unexpected successes
-- so they fail their own assertion without poisoning the remaining cases on an older schema.
create function pg_temp.tmp_expect_error(label text, actor uuid, stmt text, expected_state text,
  expected_constraint text default '', expected_message text default null)
returns void language plpgsql as $$
declare
  before_rows jsonb; before_audits bigint; actual_state text; actual_constraint text; actual_message text;
  snapshot_sql constant text := 'select jsonb_agg(p order by id) from public.academic_periods p';
  audit_sql constant text := 'select count(*) from public.admin_audit_log where subject_table = ''academic_periods''';
  after_rows jsonb; after_audits bigint;
begin
  execute snapshot_sql into before_rows;
  execute audit_sql into before_audits;
  begin
    if actor is null then set local role anon; else perform pg_temp.tmp_actor(actor); end if;
    execute stmt;
    raise sqlstate 'ZX001' using message = 'no error';
  exception when others then
    get stacked diagnostics actual_state = returned_sqlstate, actual_constraint = constraint_name,
      actual_message = message_text;
  end;
  execute snapshot_sql into after_rows;
  execute audit_sql into after_audits;
  perform pg_temp.tmp_assert(format('%s (got %s %s; expected %s %s; rows/audits unchanged)',
    label, actual_state, actual_constraint, expected_state, expected_constraint),
    actual_state = expected_state and actual_constraint = expected_constraint
      and (expected_message is null or actual_message = expected_message)
      and after_rows is not distinct from before_rows and after_audits = before_audits);
end $$;

do $$
declare
  owner_a uuid := pg_temp.fixture(801); admin_b uuid := pg_temp.fixture(802); member_a uuid := pg_temp.fixture(803);
  org_a uuid := pg_temp.fixture(810); org_b uuid := pg_temp.fixture(811);
  active_a uuid := pg_temp.fixture(820); draft_a uuid := pg_temp.fixture(821);
  closed_a uuid := pg_temp.fixture(822); active_b uuid := pg_temp.fixture(823);
  branch_a uuid := pg_temp.fixture(830); course_a uuid := pg_temp.fixture(831); offer_a uuid := pg_temp.fixture(832);
  insert_sql constant text := 'insert into public.academic_periods (org_id,name,starts_on,ends_on,status) values (%L,%L,%L,%L,%L)';
  overlap_name constant text := 'academic_periods_no_confirmed_overlap';
  unique_name constant text := 'academic_periods_unique_org_name';
  finite_name constant text := 'academic_periods_finite_dates';
  affected int; actor_rows uuid[]; term_name text;
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at)
    select pg_temp.fixture(n), 'authenticated', 'authenticated', 'period-' || n || '@example.test', now()
    from generate_series(801, 803) as g(n);
  insert into public.organizations (id, name, org_type) values (org_a, 'Calendar A', 'Academy'), (org_b, 'Calendar B', 'Academy');
  insert into public.org_memberships (id, user_id, org_id, role) values
    (pg_temp.fixture(812), owner_a, org_a, 'org_owner'), (pg_temp.fixture(813), admin_b, org_b, 'org_admin'),
    (pg_temp.fixture(814), member_a, org_a, 'org_member');

  perform pg_temp.tmp_actor(owner_a);
  insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status) values
    (active_a, org_a, 'Semestre I 2027', '2027-01-01', '2027-06-30', 'active'),
    (draft_a, org_a, 'Draft A', '2027-06-01', '2027-07-31', 'draft'),
    (closed_a, org_a, 'Semestre II 2027', '2027-07-01', '2027-12-31', 'closed');
  execute format(insert_sql, org_a, 'Draft B', '2027-06-01', '2027-07-31', 'draft');
  reset role;
  perform pg_temp.tmp_assert('overlapping drafts persist alongside confirmed periods',
    (select count(*) = 2 from public.academic_periods where org_id = org_a and status = 'draft'
      and starts_on = '2027-06-01' and ends_on = '2027-07-31'));
  perform pg_temp.tmp_assert('adjacent confirmed periods persist without sharing a date',
    (select count(*) = 2 from public.academic_periods where (id = active_a and ends_on = '2027-06-30' and status = 'active')
      or (id = closed_a and starts_on = '2027-07-01' and status = 'closed')));

  perform pg_temp.tmp_actor(admin_b);
  insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status)
    values (active_b, org_b, 'Semestre I 2027', '2027-01-01', '2027-06-30', 'active');
  select array_agg(id order by id) into actor_rows from public.academic_periods;
  reset role;
  perform pg_temp.tmp_assert('same name/dates accepted across tenants; admin only reads own tenant',
    actor_rows = array[active_b] and exists (select from public.academic_periods where id = active_b and org_id = org_b
      and name = 'Semestre I 2027' and starts_on = '2027-01-01' and ends_on = '2027-06-30' and status = 'active'));

  perform pg_temp.tmp_expect_error('activation of overlapping draft', owner_a,
    format('update public.academic_periods set status = ''active'' where id = %L', draft_a), '23P01', overlap_name);
  perform pg_temp.tmp_expect_error('direct active insert overlapping active', owner_a,
    format(insert_sql, org_a, 'Overlap active', '2027-02-01', '2027-03-01', 'active'), '23P01', overlap_name);
  perform pg_temp.tmp_expect_error('active insert overlapping closed', owner_a,
    format(insert_sql, org_a, 'Overlap closed', '2027-08-01', '2027-09-01', 'active'), '23P01', overlap_name);
  perform pg_temp.tmp_expect_error('direct closed insert overlapping closed', owner_a,
    format(insert_sql, org_a, 'Closed conflict', '2027-08-01', '2027-09-01', 'closed'), '23P01', overlap_name);
  perform pg_temp.tmp_expect_error('single-day insert sharing inclusive boundary', owner_a,
    format(insert_sql, org_a, 'Boundary', '2027-06-30', '2027-06-30', 'active'), '23P01', overlap_name);
  perform pg_temp.tmp_expect_error('date edit sharing boundary (including audit rollback)', owner_a,
    format('update public.academic_periods set ends_on = ''2027-07-01'' where id = %L', active_a), '23P01', overlap_name);
  perform pg_temp.tmp_expect_error('normalized duplicate of active name', owner_a,
    format(insert_sql, org_a, E'\t  semestre\t i \n2027 \r', '2028-01-01', '2028-01-31', 'draft'), '23505', unique_name);
  perform pg_temp.tmp_expect_error('normalized duplicate of closed name', owner_a,
    format(insert_sql, org_a, E'   SEMESTRE \t II 2027\n', '2028-01-01', '2028-01-31', 'draft'), '23505', unique_name);
  perform pg_temp.tmp_expect_error('rename to existing draft name', owner_a,
    format('update public.academic_periods set name = '' draft   b '' where id = %L', draft_a), '23505', unique_name);
  perform pg_temp.tmp_expect_error('whitespace-only name', owner_a,
    format(insert_sql, org_a, E' \n\t\r ', '2028-01-01', '2028-01-31', 'draft'), '23514', 'academic_periods_nonblank_name');
  perform pg_temp.tmp_expect_error('infinite start rejected even for draft', owner_a,
    format(insert_sql, org_a, 'Infinite start', '-infinity', '2028-01-31', 'draft'), '23514', finite_name);
  perform pg_temp.tmp_expect_error('infinite end rejected for confirmed period', owner_a,
    format(insert_sql, org_a, 'Infinite end', '2028-01-01', 'infinity', 'active'), '23514', finite_name);
  perform pg_temp.tmp_expect_error('existing date order check', owner_a,
    format(insert_sql, org_a, 'Reversed', '2028-02-01', '2028-01-31', 'active'), '23514', 'academic_periods_ordered_dates');
  perform pg_temp.tmp_expect_error('existing closed period cannot reopen', owner_a,
    format('update public.academic_periods set status = ''draft'' where id = %L', closed_a), '23514', '',
    'Closed academic periods cannot reopen or change dates');

  perform pg_temp.tmp_expect_error('anonymous direct read denied', null, 'select * from public.academic_periods', '42501');
  perform pg_temp.tmp_expect_error('other tenant administrator cannot insert', admin_b,
    format(insert_sql, org_a, 'Foreign A', '2028-01-01', '2028-01-31', 'draft'), '42501');
  perform pg_temp.tmp_expect_error('org owner cannot change tenant key', owner_a,
    format('update public.academic_periods set org_id = %L where id = %L', org_b, draft_a), '42501');
  perform pg_temp.tmp_expect_error('org owner cannot delete', owner_a,
    format('delete from public.academic_periods where id = %L', draft_a), '42501');
  perform pg_temp.tmp_actor(member_a);
  update public.academic_periods set name = 'Forbidden' where id = draft_a;
  get diagnostics affected = row_count;
  select name into term_name from public.academic_periods where id = draft_a;
  reset role;
  perform pg_temp.tmp_assert('member sees own period but update affects no rows', affected = 0 and term_name = 'Draft A');

  insert into public.branches (id, org_id, name) values (branch_a, org_a, 'Branch A');
  insert into public.education_courses (id, org_id, name) values (course_a, org_a, 'Course A');
  insert into public.education_course_offerings (id, org_id, course_id, period_id, branch_id)
    values (offer_a, org_a, course_a, active_a, branch_a);
  perform pg_temp.tmp_actor(owner_a);
  update public.academic_periods set starts_on = '2027-01-02' where id = active_a;
  reset role;
  perform pg_temp.tmp_assert('valid active edit still audits and propagates to the linked offering',
    (select count(*) = 1 and bool_and(actor_id = owner_a and detail->>'new_starts_on' = '2027-01-02')
      from public.admin_audit_log where subject_id = active_a and action = 'academic_period_dates_changed')
    and exists (select from public.education_offering_dates where id = offer_a and starts_on = '2027-01-02' and ends_on = '2027-06-30'));

  perform pg_temp.tmp_actor(owner_a);
  execute format(insert_sql, org_a, 'Latest finite date', '5874897-12-31', '5874897-12-31', 'active');
  reset role;
  perform pg_temp.tmp_assert('maximum finite date accepted as a single-day period',
    exists (select from public.academic_periods where org_id = org_a and status = 'active'
      and starts_on = '5874897-12-31' and ends_on = '5874897-12-31'));
end $$;

do $$
declare passed int; failed int;
begin
  select count(*) filter (where ok), count(*) filter (where not ok) into passed, failed from tmp_smoke_asserts;
  raise notice 'Academic period integrity: % PASS / % FAIL', passed, failed;
  if passed <> 24 or failed <> 0 then
    raise exception 'Academic period integrity: expected 24 PASS / 0 FAIL';
  end if;
end $$;
rollback;
