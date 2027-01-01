-- 0056 academic periods smoke — local seeded DB after reset; fixtures roll back.
-- expects 35 PASS / 0 FAIL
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
create function pg_temp.tmp_expect_error(label text, stmt text, expected text default null, expected_message text default null)
returns void language plpgsql as $$
declare affected int;
begin
  execute stmt;
  get diagnostics affected = row_count;
  perform pg_temp.tmp_assert(label, expected is null and affected = 0);
exception when others then
  perform pg_temp.tmp_assert(label || ' (SQLSTATE ' || sqlstate || ')', sqlstate = coalesce(expected, '42501')
    and (expected_message is null or sqlerrm = expected_message));
end $$;

\set org_a '30000000-0000-0000-0000-000000000610'
\set org_b '30000000-0000-0000-0000-000000000620'
\set member_a '30000000-0000-0000-0000-000000000612'
\set admin_b '30000000-0000-0000-0000-000000000622'
\set period_a '30000000-0000-0000-0000-000000000613'
\set period_b '30000000-0000-0000-0000-000000000623'
\set rejected '30000000-0000-0000-0000-000000000619'

-- Reuse the seeded users; organizations and memberships are local fixtures.
insert into public.organizations (id, name, org_type) values (:'org_a', 'Academy A', 'Academy'), (:'org_b', 'Academy B', 'Academy');
insert into public.org_memberships (id, user_id, org_id, branch_id, role, status) values
  ('30000000-0000-0000-0000-000000000618', '10000000-0000-0000-0000-000000000001', :'org_a', null, 'org_owner', 'active'),
  (:'member_a', '10000000-0000-0000-0000-000000000003', :'org_a', null, 'org_member', 'active'),
  (:'admin_b', '10000000-0000-0000-0000-000000000002', :'org_b', null, 'org_admin', 'active');

-- S1/S2: owner and admin can write their own organizations' periods.
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
insert into public.academic_periods (id, org_id, name, starts_on, ends_on)
values (:'period_a', :'org_a', 'A term', '2030-01-01', '2030-01-31');
update public.academic_periods set ends_on = '2030-01-30' where id = :'period_a';
select pg_temp.tmp_assert('owner created and edited a draft period',
  (select status = 'draft' and ends_on = date '2030-01-30' from public.academic_periods where id = :'period_a'));
select pg_temp.tmp_expect_error('owner of A cannot insert a period in B', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31')$$,
  :'rejected', :'org_b'), '42501');
select pg_temp.tmp_expect_error('period dates must be ordered', format(
  'update public.academic_periods set starts_on = ends_on + 1 where id = %L', :'period_a'), '23514');
select pg_temp.tmp_expect_error('period status must be valid', format(
  $$update public.academic_periods set status = 'invalid' where id = %L$$, :'period_a'), '23514');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
insert into public.academic_periods (id, org_id, name, starts_on, ends_on, status)
values (:'period_b', :'org_b', 'B term', '2030-02-01', '2030-02-28', 'active');
select pg_temp.tmp_assert('admin sees only its own active period',
  (select count(*) = 1 and bool_and(id = :'period_b' and org_id = :'org_b' and status = 'active') from public.academic_periods));

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
select pg_temp.tmp_assert('member sees only the A period',
  (select count(*) = 1 and bool_and(id = :'period_a' and org_id = :'org_a') from public.academic_periods));
select pg_temp.tmp_expect_error('member cannot insert a period', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31')$$,
  :'rejected', :'org_a'), '42501', 'new row violates row-level security policy for table "academic_periods"');
select pg_temp.tmp_expect_error('member cannot update a period', format(
  $$update public.academic_periods set name = 'Denied' where id = %L$$, :'period_a'));
select pg_temp.tmp_assert('rejected writes leave the A period unchanged',
  (select name = 'A term' and status = 'draft' and starts_on = date '2030-01-01' and ends_on = date '2030-01-30'
   from public.academic_periods where id = :'period_a'));

-- S7: only an active date edit is audited; a closed period cannot change dates or reopen.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
update public.academic_periods set ends_on = '2030-02-27' where id = :'period_b';
update public.academic_periods set status = 'closed' where id = :'period_b';
select pg_temp.tmp_expect_error('closed period rejects a date edit', format(
  $$update public.academic_periods set ends_on = '2030-02-26' where id = %L$$, :'period_b'), '23514');
select pg_temp.tmp_expect_error('closed period rejects reopening', format(
  $$update public.academic_periods set status = 'active' where id = %L$$, :'period_b'), '23514');
select pg_temp.tmp_assert('rejected writes leave the closed period unchanged',
  (select status = 'closed' and starts_on = date '2030-02-01' and ends_on = date '2030-02-27'
   from public.academic_periods where id = :'period_b'));
reset role;
select pg_temp.tmp_assert('only the active date edit is audited, with author, timestamp and ranges',
  (select count(*) = 1 and bool_and((subject_id = :'period_b'
     and actor_id = '10000000-0000-0000-0000-000000000002'
     and actor_org_ids = array[:'org_b'::uuid] and created_at is not null
     and detail = '{"old_starts_on":"2030-02-01","old_ends_on":"2030-02-28","new_starts_on":"2030-02-01","new_ends_on":"2030-02-27"}'::jsonb) is true)
   from public.admin_audit_log where action = 'academic_period_dates_changed' and subject_table = 'academic_periods'
     and subject_id in (:'period_a', :'period_b')));
select pg_temp.tmp_assert('no rejected period was stored',
  not exists (select from public.academic_periods where id = :'rejected'));
select pg_temp.tmp_assert('period guard is not executable by API roles',
  not has_function_privilege('anon', 'private.guard_academic_period_dates()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'private.guard_academic_period_dates()', 'EXECUTE')
  and not has_function_privilege('service_role', 'private.guard_academic_period_dates()', 'EXECUTE'));

-- S3: deny anonymous access, unsafe operations and changes to tenant keys.
select pg_temp.tmp_assert('academic_periods ACLs exclude PUBLIC, anon and unsafe authenticated privileges',
  not exists (select from information_schema.table_privileges where table_schema = 'public'
    and table_name = 'academic_periods' and grantee = 'PUBLIC')
  and not has_table_privilege('anon', 'public.academic_periods', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
  and not has_table_privilege('authenticated', 'public.academic_periods', 'DELETE,TRUNCATE,REFERENCES,TRIGGER')
  and not has_column_privilege('authenticated', 'public.academic_periods', 'org_id', 'UPDATE'));

-- H7 S1/S4: functional deactivation rejects real writes but preserves authorized history.
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
update public.academic_periods set status = 'active' where id = :'period_a';
select to_jsonb(p) as period_before from public.academic_periods p where id = :'period_a' \gset
select public.toggle_org_module(:'org_a', 'education', false);
select pg_temp.tmp_assert('disabled education preserves the identical authorized period',
  (select to_jsonb(p) = :'period_before'::jsonb from public.academic_periods p where id = :'period_a'));
select pg_temp.tmp_expect_error('disabled education rejects creation', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Disabled', '2030-03-01', '2030-03-31')$$,
  :'rejected', :'org_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled education precedes insert date validation', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Disabled', '2030-04-01', '2030-03-31')$$,
  :'rejected', :'org_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled education rejects name editing', format(
  $$update public.academic_periods set name = 'Disabled' where id = %L$$, :'period_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled education rejects start date editing', format(
  $$update public.academic_periods set starts_on = '2030-01-02' where id = %L$$, :'period_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled education rejects end date editing', format(
  $$update public.academic_periods set ends_on = '2030-01-29' where id = %L$$, :'period_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled education rejects status editing', format(
  $$update public.academic_periods set status = 'closed' where id = %L$$, :'period_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled education precedes update date validation', format(
  'update public.academic_periods set starts_on = ends_on + 1 where id = %L', :'period_a'), 'P0001', 'module disabled');
select pg_temp.tmp_expect_error('disabled tenant does not reveal its module to another tenant', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31')$$,
  :'rejected', :'org_b'), '42501');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
select pg_temp.tmp_assert('member retains identical history while disabled',
  (select count(*) = 1 and bool_and(to_jsonb(p) = :'period_before'::jsonb) from public.academic_periods p));
select pg_temp.tmp_expect_error('disabled education does not replace member insert authorization', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31')$$,
  :'rejected', :'org_a'), '42501', 'new row violates row-level security policy for table "academic_periods"');
select pg_temp.tmp_expect_error('member still cannot edit disabled history', format(
  $$update public.academic_periods set name = 'Denied' where id = %L$$, :'period_a'));

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
select pg_temp.tmp_assert('other tenant still cannot read disabled history',
  not exists (select from public.academic_periods where id = :'period_a'));
select pg_temp.tmp_expect_error('outsider receives authorization error rather than disabled state', format(
  $$insert into public.academic_periods (id, org_id, name, starts_on, ends_on) values (%L, %L, 'Denied', '2030-03-01', '2030-03-31')$$,
  :'rejected', :'org_a'), '42501');
update public.academic_periods set name = 'B unaffected' where id = :'period_b';
select pg_temp.tmp_assert('other tenant remains writable while A education is disabled',
  (select name = 'B unaffected' and status = 'closed' from public.academic_periods where id = :'period_b'));
reset role;
select pg_temp.tmp_assert('disabled writes preserve the full record, row count and audit count',
  (select to_jsonb(p) = :'period_before'::jsonb from public.academic_periods p where id = :'period_a')
  and (select count(*) = 2 from public.academic_periods where org_id in (:'org_a', :'org_b'))
  and (select count(*) = 1 from public.admin_audit_log where action = 'academic_period_dates_changed'
    and subject_table = 'academic_periods' and subject_id in (:'period_a', :'period_b')));

select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select public.toggle_org_module(:'org_a', 'education', true);
select pg_temp.tmp_assert('reactivation preserves the same historical record before new writes',
  (select to_jsonb(p) = :'period_before'::jsonb from public.academic_periods p where id = :'period_a'));
update public.academic_periods set name = 'A resumed', ends_on = '2030-01-29' where id = :'period_a';
insert into public.academic_periods (id, org_id, name, starts_on, ends_on)
values (:'rejected', :'org_a', 'Resumed creation', '2030-03-01', '2030-03-31');
select pg_temp.tmp_assert('reactivation restores creation and editing on the original identity',
  (select id = :'period_a'::uuid and org_id = :'org_a'::uuid and name = 'A resumed'
    and status = 'active' and starts_on = date '2030-01-01' and ends_on = date '2030-01-29'
    from public.academic_periods where id = :'period_a')
  and (select name = 'Resumed creation' from public.academic_periods where id = :'rejected'));
reset role;
select pg_temp.tmp_assert('resumed active date edit restores auditing',
  (select count(*) = 2 from public.admin_audit_log where action = 'academic_period_dates_changed'
    and subject_table = 'academic_periods' and subject_id in (:'period_a', :'period_b')));

-- S4: NULL is a failed assertion and a missing assertion is a failed run.
do $$
declare total int; failed int;
begin
  select count(*), count(*) filter (where ok is not true) into total, failed from tmp_smoke_asserts;
  if total <> 35 or failed <> 0 then
    raise exception 'smoke 0056: expected 35 PASS / 0 FAIL; got % PASS / % FAIL', total - failed, failed;
  end if;
  raise notice 'smoke 0056: % PASS / 0 FAIL', total;
end $$;
rollback;
