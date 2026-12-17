-- 0058 academic core smoke — local seeded DB after reset; fixtures roll back.
-- expects 39 PASS / 0 FAIL
\set ON_ERROR_STOP on
set client_min_messages to notice;
begin;
create temp table tmp_smoke_asserts (name text, ok boolean);
grant insert on tmp_smoke_asserts to authenticated;

create function pg_temp.tmp_assert(label text, ok boolean) returns void language plpgsql as $$
begin
  insert into tmp_smoke_asserts values (label, ok);
  raise notice '[%] %', case when ok then 'PASS' else 'FAIL' end, label;
end $$;

-- A denied UPDATE may affect zero rows (RLS USING) or raise insufficient_privilege.
create function pg_temp.tmp_expect_error(label text, stmt text, expected text default null)
returns void language plpgsql as $$
declare affected int;
begin
  execute stmt;
  get diagnostics affected = row_count;
  perform pg_temp.tmp_assert(label, expected is null and affected = 0);
exception when others then
  perform pg_temp.tmp_assert(label || ' (SQLSTATE ' || sqlstate || ')', sqlstate = coalesce(expected, '42501'));
end $$;

\set org_a '30000000-0000-0000-0000-000000000610'
\set org_b '30000000-0000-0000-0000-000000000620'
\set branch_a '30000000-0000-0000-0000-000000000611'
\set branch_b '30000000-0000-0000-0000-000000000621'
\set member_a '30000000-0000-0000-0000-000000000612'
\set admin_b '30000000-0000-0000-0000-000000000622'
\set period_a '30000000-0000-0000-0000-000000000613'
\set period_b '30000000-0000-0000-0000-000000000623'
\set course_a '30000000-0000-0000-0000-000000000614'
\set course_b '30000000-0000-0000-0000-000000000624'
\set course_extra '30000000-0000-0000-0000-000000000615'
\set course_unused '30000000-0000-0000-0000-00000000061a'
\set offering_a '30000000-0000-0000-0000-000000000616'
\set offering_b '30000000-0000-0000-0000-000000000626'
\set offering_override '30000000-0000-0000-0000-000000000617'
\set rejected '30000000-0000-0000-0000-000000000619'

-- Reuse only the seeded user IDs; all academic and tenancy rows are local fixtures.
insert into public.organizations (id, name, org_type) values (:'org_a', 'Academy A', 'Academy'), (:'org_b', 'Academy B', 'Academy');
insert into public.branches (id, org_id, name) values (:'branch_a', :'org_a', 'A campus'), (:'branch_b', :'org_b', 'B campus');
insert into public.org_memberships (id, user_id, org_id, branch_id, role, status) values
  ('30000000-0000-0000-0000-000000000618', '10000000-0000-0000-0000-000000000001', :'org_a', null, 'org_owner', 'active'),
  (:'member_a', '10000000-0000-0000-0000-000000000003', :'org_a', :'branch_a', 'org_member', 'active'),
  (:'admin_b', '10000000-0000-0000-0000-000000000002', :'org_b', null, 'org_admin', 'active');

-- S1/S2: authenticated owner and admin each create data in their own org.
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status)
values (:'period_a', :'org_a', 'A term', '2030-01-01', '2030-01-31', 'draft');
insert into public.education_courses (id, org_id, branch_id, name, status)
values (:'course_a', :'org_a', :'branch_a', 'A course', 'active'),
  (:'course_extra', :'org_a', null, 'Branchless course', 'active'), (:'course_unused', :'org_a', null, 'Unscheduled course', 'active');
insert into public.education_course_offerings (id, org_id, course_id, period_id, branch_id, instructor_membership_id, starts_on_override, ends_on_override) values
  (:'offering_a', :'org_a', :'course_a', :'period_a', :'branch_a', :'member_a', null, null),
  (:'offering_override', :'org_a', :'course_extra', :'period_a', :'branch_a', null, '2030-01-05', '2030-01-26');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status)
values (:'period_b', :'org_b', 'B term', '2030-02-01', '2030-02-28', 'active');
insert into public.education_courses (id, org_id, branch_id, name, status)
values (:'course_b', :'org_b', :'branch_b', 'B course', 'active');
insert into public.education_course_offerings (id, org_id, course_id, period_id, branch_id)
values (:'offering_b', :'org_b', :'course_b', :'period_b', :'branch_b');
select pg_temp.tmp_assert('admin created B period, course and offering',
  exists (select from public.academic_periods where id = :'period_b')
  and exists (select from public.education_courses where id = :'course_b')
  and exists (select from public.education_course_offerings where id = :'offering_b'));
select pg_temp.tmp_expect_error('start-only branch insert cannot exceed period end', format(
  $$insert into public.academic_period_branch_dates (org_id, period_id, branch_id, starts_on) values (%L, %L, %L, '2030-03-01')$$,
  :'org_b', :'period_b', :'branch_b'), '23514');
select pg_temp.tmp_assert('rejected branch insert leaves offering dates unchanged',
  (select starts_on = date '2030-02-01' and ends_on = date '2030-02-28' from public.education_offering_dates where id = :'offering_b'));

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select pg_temp.tmp_expect_error('owner of A cannot insert in B', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31', 'draft')$$, :'rejected', :'org_b'), '42501');
select pg_temp.tmp_expect_error('period dates ordered', format('update public.academic_periods set starts_on = ends_on + 1 where id = %L', :'period_a'), '23514');
select pg_temp.tmp_expect_error('override requires end', format('update public.education_course_offerings set ends_on_override = null where id = %L', :'offering_override'), '23514');
select pg_temp.tmp_expect_error('override requires start', format('update public.education_course_offerings set starts_on_override = null where id = %L', :'offering_override'), '23514');
select pg_temp.tmp_expect_error('override dates ordered', format('update public.education_course_offerings set starts_on_override = ends_on_override + 1 where id = %L', :'offering_override'), '23514');
select pg_temp.tmp_expect_error('course branch belongs to course org', format('update public.education_courses set branch_id = %L where id = %L', :'branch_b', :'course_a'), '23503');
select pg_temp.tmp_expect_error('offering course belongs to offering org', format('update public.education_course_offerings set course_id = %L where id = %L', :'course_b', :'offering_a'), '23503');
select pg_temp.tmp_expect_error('offering period belongs to offering org', format('update public.education_course_offerings set period_id = %L where id = %L', :'period_b', :'offering_a'), '23503');
select pg_temp.tmp_expect_error('offering branch belongs to offering org', format('update public.education_course_offerings set branch_id = %L where id = %L', :'branch_b', :'offering_a'), '23503');
select pg_temp.tmp_expect_error('offering instructor belongs to offering org', format('update public.education_course_offerings set instructor_membership_id = %L where id = %L', :'admin_b', :'offering_a'), '23503');

-- S2: the active member sees the owner's actual rows and no B rows, including in the view.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
select pg_temp.tmp_assert('member sees only A period', (select count(*) = 1 and bool_and(org_id = :'org_a' and id = :'period_a') from public.academic_periods));
select pg_temp.tmp_assert('member sees only A courses', (select count(*) = 3 and bool_and(org_id = :'org_a' and id in (:'course_a', :'course_extra', :'course_unused')) from public.education_courses));
select pg_temp.tmp_assert('member sees only A offerings', (select count(*) = 2 and bool_and(org_id = :'org_a' and id in (:'offering_a', :'offering_override')) from public.education_course_offerings));
select pg_temp.tmp_assert('member sees only A offering dates', (select count(*) = 2 and bool_and(org_id = :'org_a') from public.education_offering_dates));
select pg_temp.tmp_assert('offering inherits period dates', (select starts_on = date '2030-01-01' and ends_on = date '2030-01-31' from public.education_offering_dates where id = :'offering_a'));
select pg_temp.tmp_assert('offering uses paired override dates', (select starts_on = date '2030-01-05' and ends_on = date '2030-01-26' from public.education_offering_dates where id = :'offering_override'));

select pg_temp.tmp_expect_error('member cannot insert a period', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31', 'draft')$$, :'rejected', :'org_a'), '42501');
select pg_temp.tmp_expect_error('member cannot insert a course', format(
  $$insert into public.education_courses (id, org_id, name, status) values (%L, %L, 'Denied', 'active')$$, :'rejected', :'org_a'), '42501');
select pg_temp.tmp_expect_error('member cannot insert an offering', format(
  $$insert into public.education_course_offerings (id, org_id, course_id, period_id, branch_id) values (%L, %L, %L, %L, %L)$$, :'rejected', :'org_a', :'course_unused', :'period_a', :'branch_a'), '42501');
select pg_temp.tmp_expect_error('member cannot update a period', format($$update public.academic_periods set name = 'Denied' where id = %L$$, :'period_a'));
select pg_temp.tmp_expect_error('member cannot update a course', format($$update public.education_courses set name = 'Denied' where id = %L$$, :'course_a'));
select pg_temp.tmp_expect_error('member cannot update an offering', format('update public.education_course_offerings set instructor_membership_id = null where id = %L', :'offering_a'));

-- Education Sessions S7: an admin's active date edit is audited; closed dates stay frozen.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
update public.academic_periods set ends_on = '2030-02-27' where id = :'period_b';
update public.academic_periods set status = 'closed' where id = :'period_b' and ends_on = '2030-02-27';
do $$ begin
  update public.academic_periods set starts_on = '2030-02-02', ends_on = '2030-02-26'
    where id = '30000000-0000-0000-0000-000000000623';
exception when others then raise notice 'closed edit rejected (SQLSTATE %)', sqlstate;
end $$;
select pg_temp.tmp_assert('closed period retains its dates after the attempted edit',
  (select status = 'closed' and starts_on = date '2030-02-01' and ends_on = date '2030-02-27' from public.academic_periods where id = :'period_b'));
reset role;
select pg_temp.tmp_assert('active date edit added one audit row with author and timestamp',
  (select count(*) = 1 and bool_and(actor_id = '10000000-0000-0000-0000-000000000002' and created_at is not null)
   from public.admin_audit_log where action = 'academic_period_dates_changed' and subject_table = 'academic_periods' and subject_id = :'period_b'));

-- S7: one branch declaration moves both inheriting offerings, not the shared period.
\set second_branch '30000000-0000-0000-0000-00000000061b'
\set same_branch_offering '30000000-0000-0000-0000-00000000061c'
\set other_branch_offering '30000000-0000-0000-0000-00000000061d'
insert into public.branches (id, org_id, name) values (:'second_branch', :'org_a', 'A second campus');
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
insert into public.education_course_offerings (id, org_id, course_id, period_id, branch_id) values
  (:'same_branch_offering', :'org_a', :'course_unused', :'period_a', :'branch_a'),
  (:'other_branch_offering', :'org_a', :'course_extra', :'period_a', :'second_branch');
insert into public.academic_period_branch_dates (org_id, period_id, branch_id, starts_on)
values (:'org_a', :'period_a', :'branch_a', '2030-01-10');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
select pg_temp.tmp_assert('both branch offerings inherit declared start and period end',
  (select count(*) = 2 and bool_and(starts_on = date '2030-01-10' and ends_on = date '2030-01-31'
     and starts_on is not null and ends_on is not null)
   from public.education_offering_dates where id in (:'offering_a', :'same_branch_offering')));
select pg_temp.tmp_assert('other branch still inherits period dates',
  (select starts_on = date '2030-01-01' and ends_on = date '2030-01-31' from public.education_offering_dates where id = :'other_branch_offering'));
select pg_temp.tmp_assert('branch declaration leaves period dates untouched',
  (select starts_on = date '2030-01-01' and ends_on = date '2030-01-31' from public.academic_periods where id = :'period_a'));
select pg_temp.tmp_assert('offering override still takes precedence',
  (select starts_on = date '2030-01-05' and ends_on = date '2030-01-26' from public.education_offering_dates where id = :'offering_override'));

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
insert into public.academic_period_branch_dates (org_id, period_id, branch_id, ends_on)
values (:'org_a', :'period_a', :'second_branch', '2030-01-07');
select pg_temp.tmp_assert('end-only branch override inherits period start',
  (select starts_on = date '2030-01-01' and ends_on = date '2030-01-07' from public.education_offering_dates where id = :'other_branch_offering'));
select pg_temp.tmp_expect_error('period end cannot precede a declared branch start', format(
  $$update public.academic_periods set ends_on = '2030-01-09' where id = %L$$, :'period_a'), '23514');
select pg_temp.tmp_expect_error('period start cannot exceed a declared branch end', format(
  $$update public.academic_periods set starts_on = '2030-01-08' where id = %L$$, :'period_a'), '23514');
select pg_temp.tmp_assert('rejected period edits leave both effective branch ranges unchanged',
  (select starts_on = date '2030-01-10' and ends_on = date '2030-01-31' from public.education_offering_dates where id = :'offering_a')
  and (select starts_on = date '2030-01-01' and ends_on = date '2030-01-07' from public.education_offering_dates where id = :'other_branch_offering'));
select pg_temp.tmp_expect_error('end-only branch update cannot precede period start', format(
  $$update public.academic_period_branch_dates set ends_on = '2029-12-31' where org_id = %L and period_id = %L and branch_id = %L$$,
  :'org_a', :'period_a', :'second_branch'), '23514');
select pg_temp.tmp_assert('rejected branch update leaves offering dates unchanged',
  (select starts_on = date '2030-01-01' and ends_on = date '2030-01-07' from public.education_offering_dates where id = :'other_branch_offering'));
reset role;

-- S3: no grants to PUBLIC or effective anon access; no dangerous authenticated grants.
select pg_temp.tmp_assert('academic ACLs exclude PUBLIC, anon and dangerous authenticated privileges',
  not exists (select from information_schema.table_privileges where table_schema = 'public'
    and table_name in ('academic_periods', 'education_courses', 'education_course_offerings', 'education_offering_dates', 'academic_period_branch_dates') and grantee = 'PUBLIC')
  and not exists (select from unnest(array['public.academic_periods', 'public.education_courses', 'public.education_course_offerings', 'public.education_offering_dates', 'public.academic_period_branch_dates']) as r(rel)
    where has_table_privilege('anon', rel, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
       or has_table_privilege('authenticated', rel, 'TRUNCATE,REFERENCES,TRIGGER'))
  and not has_table_privilege('authenticated', 'public.academic_period_branch_dates', 'DELETE'));
select pg_temp.tmp_assert('offering dates view uses invoker security',
  (select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.education_offering_dates'::regclass));

-- S4: NULL is a failed assertion and a missing assertion is a failed run.
do $$
declare total int; failed int;
begin
  select count(*), count(*) filter (where ok is not true) into total, failed from tmp_smoke_asserts;
  if total <> 39 or failed <> 0 then
    raise exception 'smoke 0058: expected 39 PASS / 0 FAIL; got % PASS / % FAIL', total - failed, failed;
  end if;
  raise notice 'smoke 0058: % PASS / 0 FAIL', total;
end $$;
rollback;
