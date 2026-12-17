-- 0057 education courses smoke — local seeded DB after reset; fixtures roll back.
-- expects 11 PASS / 0 FAIL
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
\set course_a '30000000-0000-0000-0000-000000000614'
\set course_b '30000000-0000-0000-0000-000000000624'
\set course_extra '30000000-0000-0000-0000-000000000615'
\set rejected '30000000-0000-0000-0000-000000000619'

-- Reuse the seeded users; organizations and memberships are local fixtures.
insert into public.organizations (id, name, org_type) values (:'org_a', 'Academy A', 'Academy'), (:'org_b', 'Academy B', 'Academy');
insert into public.branches (id, org_id, name) values (:'branch_a', :'org_a', 'A campus'), (:'branch_b', :'org_b', 'B campus');
insert into public.org_memberships (id, user_id, org_id, branch_id, role, status) values
  ('30000000-0000-0000-0000-000000000618', '10000000-0000-0000-0000-000000000001', :'org_a', null, 'org_owner', 'active'),
  (:'member_a', '10000000-0000-0000-0000-000000000003', :'org_a', :'branch_a', 'org_member', 'active'),
  (:'admin_b', '10000000-0000-0000-0000-000000000002', :'org_b', null, 'org_admin', 'active');

-- S1/S2: a course can be org-wide or tied to a branch of that org.
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
insert into public.education_courses (id, org_id, branch_id, name)
values (:'course_a', :'org_a', :'branch_a', 'A course'),
  (:'course_extra', :'org_a', null, 'Branchless course');
select pg_temp.tmp_expect_error('course branch must belong to its org', format(
  'update public.education_courses set branch_id = %L where id = %L', :'branch_b', :'course_a'), '23503');
select pg_temp.tmp_expect_error('owner of A cannot insert a course in B', format(
  $$insert into public.education_courses (id, org_id, name) values (%L, %L, 'Denied')$$,
  :'rejected', :'org_b'), '42501');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
insert into public.education_courses (id, org_id, branch_id, name)
values (:'course_b', :'org_b', :'branch_b', 'B course');
update public.education_courses set name = 'B course revised' where id = :'course_b';
select pg_temp.tmp_assert('admin created and updated its own course and sees no A courses',
  (select count(*) = 1 and bool_and((id = :'course_b' and org_id = :'org_b'
     and branch_id = :'branch_b' and name = 'B course revised') is true) from public.education_courses));

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
select pg_temp.tmp_assert('member sees only the two A courses',
  (select count(*) = 2 and bool_and(org_id = :'org_a' and id in (:'course_a', :'course_extra')) from public.education_courses));
select pg_temp.tmp_expect_error('member cannot insert a course', format(
  $$insert into public.education_courses (id, org_id, name) values (%L, %L, 'Denied')$$,
  :'rejected', :'org_a'), '42501');
select pg_temp.tmp_expect_error('member cannot update a course', format(
  $$update public.education_courses set name = 'Denied' where id = %L$$, :'course_a'));
select pg_temp.tmp_assert('rejected writes leave the branch course unchanged and active by default',
  (select (name = 'A course' and branch_id = :'branch_a' and status = 'active') is true
   from public.education_courses where id = :'course_a'));
select pg_temp.tmp_assert('branchless course has no branch',
  (select branch_id is null from public.education_courses where id = :'course_extra'));
reset role;
select pg_temp.tmp_assert('no rejected course was stored',
  not exists (select from public.education_courses where id = :'rejected'));

-- The fixture branch deletion clears the branch, not the course or its tenant.
delete from public.branches where id = :'branch_b';
select pg_temp.tmp_assert('removing a course branch leaves an org-wide course',
  (select org_id = :'org_b' and branch_id is null and name = 'B course revised'
   from public.education_courses where id = :'course_b'));

-- S3: deny anonymous access, unsafe operations and changes to tenant keys.
select pg_temp.tmp_assert('education_courses ACLs exclude PUBLIC, anon and unsafe authenticated privileges',
  not exists (select from information_schema.table_privileges where table_schema = 'public'
    and table_name = 'education_courses' and grantee = 'PUBLIC')
  and not has_table_privilege('anon', 'public.education_courses', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
  and not has_table_privilege('authenticated', 'public.education_courses', 'DELETE,TRUNCATE,REFERENCES,TRIGGER')
  and not has_column_privilege('authenticated', 'public.education_courses', 'org_id', 'UPDATE'));

-- S4: NULL is a failed assertion and a missing assertion is a failed run.
do $$
declare total int; failed int;
begin
  select count(*), count(*) filter (where ok is not true) into total, failed from tmp_smoke_asserts;
  if total <> 11 or failed <> 0 then
    raise exception 'smoke 0057: expected 11 PASS / 0 FAIL; got % PASS / % FAIL', total - failed, failed;
  end if;
  raise notice 'smoke 0057: % PASS / 0 FAIL', total;
end $$;
rollback;
