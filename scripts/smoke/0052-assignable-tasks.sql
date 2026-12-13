-- 0052 assignable-tasks smoke (local dev only; fresh reset DB, single run, not idempotent).
--
-- Covers `0052_assignable_tasks.sql` plus `0055_task_assignment_authorization.sql`;
-- this one happens to match because it was written with the migration.
--
-- Scope under test — the four permissions this table has, each from both sides:
--   select  creator and assignee only; a third party sees nothing.
--   insert  the creator, an ACTIVE bandmate in either direction, never self.
--   update  the assignee only, and only status/completed_at (column grant).
--   delete  the creator only. An assignee or a third party leaves the row in place.
-- Plus the deliberate freeze: removing the bandmate edge leaves an existing task readable
-- and completable, while a NEW assignment between the same pair is refused.
--
-- Run: supabase db reset, then
--   docker exec -i supabase_db_cemurm psql -U postgres -d postgres -X \
--     -v ON_ERROR_STOP=1 -f - < scripts/smoke/0052-assignable-tasks.sql
-- Expects 34 PASS / 0 FAIL. Run only on the patched isolated DB.
\set ON_ERROR_STOP on
set client_min_messages to notice;

create temp table tmp_smoke_asserts (passed boolean not null);
create or replace function tmp_assert(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  insert into tmp_smoke_asserts values (coalesce(p_ok, false));
  if p_ok then raise notice '[PASS] %', p_name; else raise exception '[FAIL] %', p_name; end if;
end $$;

create or replace function tmp_expect_error(p_name text, p_sql text, p_like text) returns void language plpgsql as $$
declare err text := '';
begin
  begin
    execute p_sql;
  exception when others then
    err := sqlerrm;
  end;
  perform tmp_assert(p_name || ' (got: ' || err || ')', err <> '' and err like p_like);
end $$;

grant insert on tmp_smoke_asserts to authenticated, anon;

-- Metadata guard: stop before fixtures unless patched contracts are present.
select tmp_assert('16 no direct task DELETE privilege',
  not has_table_privilege('authenticated', 'public.tasks', 'DELETE'));
select tmp_assert('17 confirmation and identity are not client-writable',
  not has_column_privilege('authenticated', 'public.bandmate_links', 'invitee_confirmed_at', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.bandmate_links', 'user_id', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.bandmate_links', 'bandmate_id', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.bandmate_links', 'accepted_at', 'INSERT')
  and not has_column_privilege('authenticated', 'public.bandmate_links', 'status', 'INSERT')
  and not has_column_privilege('authenticated', 'public.bandmate_links', 'invitee_confirmed_at', 'INSERT'));
select tmp_assert('18 only authenticated can invoke withdrawal',
  has_function_privilege('authenticated', 'public.withdraw_task(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.withdraw_task(uuid)', 'EXECUTE'));

select tmp_assert('33 patched consent trigger requires an explicit status update',
  exists (select 1 from pg_trigger where tgrelid = 'public.bandmate_links'::regclass
    and tgname = 'bandmate_invitee_confirmation'
    and pg_get_triggerdef(oid) like '%BEFORE UPDATE OF status%'));

-- ══════════════ FIXTURES (postgres) ══════════════
-- 51 creator (Ana), 52 active bandmate (Lucia), 53 third party (Marco),
-- 54 pending invite only (Pedro).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, confirmation_token, recovery_token,
                        email_change_token_new, email_change_token_current, email_change,
                        phone, phone_change, phone_change_token, reauthentication_token,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('60000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 't50.ana@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34910000051', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Ana","lastName":"Task","displayName":"Ana"}', now(), now()),
  ('60000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 't50.lucia@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34910000052', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Lucia","lastName":"Task","displayName":"Lucia"}', now(), now()),
  ('60000000-0000-0000-0000-000000000053', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 't50.marco@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34910000053', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Marco","lastName":"Task","displayName":"Marco"}', now(), now()),
  ('60000000-0000-0000-0000-000000000054', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 't50.pedro@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34910000054', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Pedro","lastName":"Task","displayName":"Pedro"}', now(), now())
  on conflict do nothing;

update profiles set username = 't50ana',   display_name = 'Ana'   where id = '60000000-0000-0000-0000-000000000051';
update profiles set username = 't50lucia', display_name = 'Lucia' where id = '60000000-0000-0000-0000-000000000052';
update profiles set username = 't50marco', display_name = 'Marco' where id = '60000000-0000-0000-0000-000000000053';
update profiles set username = 't50pedro', display_name = 'Pedro' where id = '60000000-0000-0000-0000-000000000054';

-- Lucia invited Ana; the edge is directional and ACTIVE. Pedro's invite is still pending.
insert into public.bandmate_links (user_id, bandmate_id, status, accepted_at) values
  ('60000000-0000-0000-0000-000000000052', '60000000-0000-0000-0000-000000000051', 'active', timestamptz '2025-01-01 00:00:00+00')
  on conflict do nothing;

-- ══════════════ INSERT: the rule is "creator + ACTIVE bandmate, either direction" ══════════════
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000051","role":"authenticated"}', false);

insert into public.bandmate_links (user_id, bandmate_id) values
  ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000054');
select tmp_assert('28 client invite starts pending without stored acceptance or confirmation',
  (select status = 'pending' and accepted_at is null and invitee_confirmed_at is null
    from public.bandmate_links where bandmate_id = '60000000-0000-0000-0000-000000000054'));

select tmp_expect_error('19 historical active link requires fresh invitee acceptance',
  $$insert into public.tasks (created_by, assigned_to, title)
    values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052', 'Not yet')$$,
  '%row-level security%');
select tmp_assert('20 rejection leaves tasks empty and historical link unchanged',
  (select count(*) = 0 from public.tasks)
  and (select status = 'active' and accepted_at is not null and invitee_confirmed_at is null
    from public.bandmate_links where bandmate_id = '60000000-0000-0000-0000-000000000051'));

-- Existing tasks survive unconfirmed legacy links.
select set_config('role', 'postgres', false);
insert into public.tasks (id, created_by, assigned_to, title) values
  ('60000000-0000-0000-0000-000000000059', '60000000-0000-0000-0000-000000000052',
   '60000000-0000-0000-0000-000000000051', 'Existing work');
select set_config('role', 'authenticated', false);
update public.tasks set status = 'done', completed_at = now()
  where id = '60000000-0000-0000-0000-000000000059';
select tmp_assert('21 legacy task remains readable and completable',
  (select status = 'done' and completed_at is not null from public.tasks
    where id = '60000000-0000-0000-0000-000000000059'));

-- Patched-only: authorized metadata updates do not express consent.
update public.bandmate_links set accepted_at = timestamptz '2025-02-01 00:00:00+00'
  where bandmate_id = '60000000-0000-0000-0000-000000000051';
select tmp_assert('34 non-consent update preserves historical acceptance without confirming',
  (select status = 'active' and accepted_at = timestamptz '2025-01-01 00:00:00+00'
    and invitee_confirmed_at is null from public.bandmate_links
    where bandmate_id = '60000000-0000-0000-0000-000000000051'));
-- Ana is the original invitee: reconfirm in place, no deletion or backfill.
update public.bandmate_links set status = 'active'
  where user_id = '60000000-0000-0000-0000-000000000052'
    and bandmate_id = '60000000-0000-0000-0000-000000000051';
select tmp_assert('22 invitee reconfirms the active link without changing its acceptance date',
  (select status = 'active' and invitee_confirmed_at is not null
    and accepted_at = timestamptz '2025-01-01 00:00:00+00'
    from public.bandmate_links where user_id = '60000000-0000-0000-0000-000000000052'));
select tmp_expect_error('23 new tasks cannot arrive completed',
  $$insert into public.tasks (created_by, assigned_to, title, status, completed_at)
    values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052', 'Not done', 'done', now())$$,
  '%row-level security%');
select tmp_assert('24 refused insert preserves existing work and count',
  (select count(*) = 1 from public.tasks)
  and (select status = 'done' from public.tasks where id = '60000000-0000-0000-0000-000000000059'));

insert into public.tasks (created_by, assigned_to, title, due_at)
values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052',
        'Book the rehearsal room', '2026-11-30')
returning id \gset t1_

select set_config('role', 'postgres', false);
select tmp_assert('1 creator assigns to an ACTIVE bandmate (reverse-direction edge)',
  (select count(*) = 1 from public.tasks where id = :'t1_id'));

select set_config('role', 'authenticated', false);
select tmp_expect_error('2 refused: assignee is not a bandmate at all',
  $$insert into public.tasks (created_by, assigned_to, title)
    values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000053', 'Nope')$$,
  '%row-level security%');

select tmp_expect_error('3 refused: assignee invite is still pending',
  $$insert into public.tasks (created_by, assigned_to, title)
    values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000054', 'Nope')$$,
  '%row-level security%');

-- The insert policy also rejects self-assignment. Run this check as postgres
-- so the policy cannot mask the table constraint under test.
select set_config('role', 'postgres', false);
select tmp_expect_error('4 tasks_not_self rejects assigning to yourself',
  $$insert into public.tasks (created_by, assigned_to, title)
    values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000051', 'Nope')$$,
  '%tasks_not_self%');
select set_config('role', 'authenticated', false);

-- ══════════════ SELECT: the two parties only ══════════════
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000052","role":"authenticated"}', false);
select tmp_assert('5 assignee lists exactly the task assigned to her',
  (select count(*) = 1 from public.tasks where id = :'t1_id'));

select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000053","role":"authenticated"}', false);
select tmp_assert('6 third party sees nothing',
  (select count(*) = 0 from public.tasks where id = :'t1_id'));

-- ══════════════ UPDATE: assignee, status/completed_at only ══════════════
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000052","role":"authenticated"}', false);
update public.tasks set status = 'done', completed_at = now() where id = :'t1_id';

select set_config('role', 'postgres', false);
select tmp_assert('7 assignee completes: status done, completion recorded',
  (select status = 'done' and completed_at is not null from public.tasks where id = :'t1_id'));

-- A second, still-open task proves the creator cannot complete someone else's work and that
-- the column grant blocks a rewrite. Both are needed: RLS alone would allow status changes by
-- any party, and the column grant alone would allow the creator to complete it.
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000051","role":"authenticated"}', false);
insert into public.tasks (created_by, assigned_to, title)
values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052', 'Send the setlist PDF')
returning id \gset t2_

update public.tasks set status = 'done', completed_at = now() where id = :'t2_id';

select set_config('role', 'postgres', false);
select tmp_assert('8 creator cannot complete the assignee''s open task',
  (select status = 'open' and completed_at is null from public.tasks where id = :'t2_id'));

select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000052","role":"authenticated"}', false);
select tmp_expect_error('9 assignee cannot retitle a task',
  format('update public.tasks set title = %L where id = %L', 'Rewritten', :'t2_id'),
  '%permission denied%');

select tmp_expect_error('10 assignee cannot hand the task to a third person',
  format('update public.tasks set assigned_to = %L where id = %L',
         '60000000-0000-0000-0000-000000000053', :'t2_id'),
  '%permission denied%');

-- ══════════════ DELETE: creator only ══════════════
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000053","role":"authenticated"}', false);
select public.withdraw_task(:'t2_id');

select set_config('role', 'postgres', false);
select tmp_assert('11 third party cannot delete: row still present',
  (select count(*) = 1 from public.tasks where id = :'t2_id'));

-- Maintenance and invitee retries preserve both nonnull timestamps without supplying dates.
select accepted_at, invitee_confirmed_at from public.bandmate_links
  where bandmate_id = '60000000-0000-0000-0000-000000000051' \gset consent_
update public.bandmate_links set status = 'active'
  where bandmate_id = '60000000-0000-0000-0000-000000000051';
select tmp_assert('31 privileged maintenance preserves both timestamps',
  (select accepted_at = :'consent_accepted_at' and invitee_confirmed_at = :'consent_invitee_confirmed_at'
    from public.bandmate_links where bandmate_id = '60000000-0000-0000-0000-000000000051'));
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000051","role":"authenticated"}', false);
update public.bandmate_links set status = 'active'
  where bandmate_id = '60000000-0000-0000-0000-000000000051';
select tmp_assert('32 confirmed invitee retry preserves both timestamps',
  (select accepted_at = :'consent_accepted_at' and invitee_confirmed_at = :'consent_invitee_confirmed_at'
    from public.bandmate_links where bandmate_id = '60000000-0000-0000-0000-000000000051'));
-- Inviter refusal uses Ana's separate, genuinely pending invitation to Pedro.
update public.bandmate_links set status = 'active'
  where bandmate_id = '60000000-0000-0000-0000-000000000054';
select tmp_assert('25 inviter cannot supply fresh confirmation',
  (select status = 'pending' and accepted_at is null and invitee_confirmed_at is null from public.bandmate_links
    where bandmate_id = '60000000-0000-0000-0000-000000000054'));
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000052","role":"authenticated"}', false);
select public.withdraw_task(:'t2_id');
select tmp_assert('26 assignee cannot withdraw',
  (select count(*) = 1 from public.tasks where id = :'t2_id'));

-- Normal decline, removal and acceptance remain invitee-controlled.
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000054","role":"authenticated"}', false);
update public.bandmate_links set status = 'declined'
  where bandmate_id = '60000000-0000-0000-0000-000000000054';
select tmp_assert('29 invitee can decline without confirmation',
  (select status = 'declined' and invitee_confirmed_at is null from public.bandmate_links
    where bandmate_id = '60000000-0000-0000-0000-000000000054'));
delete from public.bandmate_links where bandmate_id = '60000000-0000-0000-0000-000000000054';
select tmp_assert('30 invitee can remove declined link',
  (select count(*) = 0 from public.bandmate_links
    where bandmate_id = '60000000-0000-0000-0000-000000000054'));
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000051","role":"authenticated"}', false);
insert into public.bandmate_links (user_id, bandmate_id) values
  ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000054');
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000054","role":"authenticated"}', false);
update public.bandmate_links set status = 'active', accepted_at = now()
  where bandmate_id = '60000000-0000-0000-0000-000000000054';
select tmp_assert('27 pending acceptance stores server confirmation',
  (select status = 'active' and accepted_at is not null and invitee_confirmed_at is not null
    from public.bandmate_links where bandmate_id = '60000000-0000-0000-0000-000000000054'));
select set_config('role', 'postgres', false);

-- ══════════════ FREEZE: removing the edge erases neither side of an existing task ══════════════
delete from public.bandmate_links
  where user_id in ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052')
    and bandmate_id in ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052');

select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000052","role":"authenticated"}', false);
select tmp_assert('12 removed bandmate still reads the task already assigned',
  (select count(*) = 1 from public.tasks where id = :'t2_id'));

select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000051","role":"authenticated"}', false);
select tmp_expect_error('13 removed bandmate cannot be assigned a NEW task',
  $$insert into public.tasks (created_by, assigned_to, title)
    values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000052', 'Nope')$$,
  '%row-level security%');

-- ══════════════ ANON: no client grant, so no row and no policy evaluation ══════════════
select set_config('role', 'anon', false);
select tmp_expect_error('14 anon cannot read tasks',
  format('select count(*) from public.tasks where id = %L', :'t2_id'),
  '%permission denied%');

-- ══════════════ WITHDRAW: creator deletes, both sides lose the row ══════════════
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims',
  '{"sub":"60000000-0000-0000-0000-000000000051","role":"authenticated"}', false);
select public.withdraw_task(:'t2_id');

select set_config('role', 'postgres', false);
select tmp_assert('15 creator withdraws: row gone for both sides',
  (select count(*) = 0 from public.tasks where id = :'t2_id'));

do $$ begin
  if (select count(*) <> 34 or not bool_and(passed) from tmp_smoke_asserts) then
    raise exception 'Expected exactly 34 PASS / 0 FAIL';
  end if;
end $$;
