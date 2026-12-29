-- 0055 organization modules smoke — default state / toggle / who may toggle / guard /
-- isolation / musical-core independence / ACL
-- (local dev only; fresh reset DB, single run.)
--
-- expects 18 PASS / 0 FAIL (minimum assertions listed)
--
-- Contract under test: features/module-activation.feature (PR #591) + odd/tasks/h7-module-activation-bdd.md
--
-- This file sets ON_ERROR_STOP itself and raises at the end if any assertion failed or if any of
-- the 18 went missing, so a failing run exits non-zero whether or not the caller passed the flag.
\set ON_ERROR_STOP on
set client_min_messages to notice;

-- Failure accounting. A NOTICE is not an exit code: an assertion that never ran reads as green
-- in a log, in a CI step and in `psql`'s exit status. The DO block at the end turns this record
-- into that exit code.
create temp table tmp_smoke_asserts (name text, ok boolean);
grant insert on tmp_smoke_asserts to authenticated;

create or replace function tmp_assert(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  insert into tmp_smoke_asserts (name, ok) values (p_name, p_ok);
  if p_ok then raise notice '[PASS] %', p_name;
  else raise notice '[FAIL] %', p_name; end if;
end $$;

create or replace function tmp_expect_error(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise notice '[FAIL] % (no error raised)', p_name;
exception when others then
  raise notice '[PASS] %', p_name;
end $$;

-- The inverse of tmp_expect_error: the call must SUCCEED. Used for the guard on an enabled
-- module, where "no exception" is the assertion.
create or replace function tmp_expect_ok(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  insert into tmp_smoke_asserts (name, ok) values (p_name, true);
  raise notice '[PASS] %', p_name;
exception when others then
  insert into tmp_smoke_asserts (name, ok) values (p_name, false);
  raise notice '[FAIL] % (raised "%")', p_name, sqlerrm;
end $$;

-- The contract distinguishes 'not authorized' from 'module disabled' from 'unknown module', so
-- the message itself has to be part of the assertion. A helper that only checks "some error
-- happened" would let a permission error masquerade as a module guard.
create or replace function tmp_expect_error_msg(p_name text, p_sql text, p_expected text)
returns void language plpgsql as $$
declare v_msg text;
begin
  begin
    execute p_sql;
    raise notice '[FAIL] % (no error raised)', p_name;
    return;
  exception when others then
    v_msg := sqlerrm;
  end;
  if v_msg like '%' || p_expected || '%' then
    insert into tmp_smoke_asserts (name, ok) values (p_name, true);
    raise notice '[PASS] %', p_name;
  else
    insert into tmp_smoke_asserts (name, ok) values (p_name, false);
    raise notice '[FAIL] % (expected "%", got "%")', p_name, p_expected, v_msg;
  end if;
end $$;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- FIXTURES
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('role', 'postgres', false);

-- Two organizations: S3 (per-org isolation) needs one where the toggle does NOT reach.
insert into organizations (id, name, org_type, status) values
  ('60000000-0000-0000-0000-000000000011', 'Academia Módulos', 'Academy', 'active'),
  ('60000000-0000-0000-0000-000000000012', 'Orquesta Módulos', 'Orchestra', 'active')
  on conflict do nothing;

insert into branches (id, org_id, name, city, status) values
  ('60000000-0000-0000-0000-000000000021', '60000000-0000-0000-0000-000000000011',
   'Sede', 'Caracas', 'active')
  on conflict do nothing;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, confirmation_token, recovery_token,
                        email_change_token_new, email_change_token_current, email_change,
                        phone, phone_change, phone_change_token, reauthentication_token,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'modules-owner@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34915000011', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Modulos","lastName":"Owner","displayName":"ModulosOwner"}', now(), now()),
  ('60000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'modules-admin@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34915000012', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Modulos","lastName":"Admin","displayName":"ModulosAdmin"}', now(), now()),
  ('60000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'modules-member@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34915000013', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Modulos","lastName":"Member","displayName":"ModulosMember"}', now(), now()),
  ('60000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'modules-outsider@cemurm.app',
   crypt('password1234', gen_salt('bf')), now(),
   '', '', '', '', '', '+34915000014', '', '', '',
   '{"provider":"email","providers":["email"]}',
   '{"firstName":"Modulos","lastName":"Outsider","displayName":"ModulosOutsider"}', now(), now());

update profiles set display_name = v.display_name
from (values
  ('60000000-0000-0000-0000-000000000001'::uuid, 'ModulosOwner'),
  ('60000000-0000-0000-0000-000000000002'::uuid, 'ModulosAdmin'),
  ('60000000-0000-0000-0000-000000000003'::uuid, 'ModulosMember'),
  ('60000000-0000-0000-0000-000000000004'::uuid, 'ModulosOutsider')
) as v(id, display_name)
where profiles.id = v.id;

-- Memberships in the Academia: one owner, one admin, one plain member.
insert into org_memberships (user_id, org_id, branch_id, role, status) values
  ('60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000011',
   '60000000-0000-0000-0000-000000000021', 'org_owner', 'active'),
  ('60000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000011',
   '60000000-0000-0000-0000-000000000021', 'org_admin', 'active'),
  ('60000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000011',
   '60000000-0000-0000-0000-000000000021', 'org_member', 'active')
  on conflict do nothing;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 1. S1 — default state: a newly created organization has every module enabled
-- ═══════════════════════════════════════════════════════════════════════════════════════
select tmp_assert('01 a newly created organization has 5 module rows, all enabled',
  (select count(*) = 5 from public.organization_modules where org_id = '60000000-0000-0000-0000-000000000011')
  and (select count(*) = 5 from public.organization_modules
       where org_id = '60000000-0000-0000-0000-000000000011' and enabled));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 2. S1 — the state the product gate consumes lists the 5 canonical keys, all enabled
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000001","role":"authenticated"}', false);

select tmp_assert('02 get_org_modules returns the 5 canonical keys, all enabled',
  (select jsonb_array_length(public.get_org_modules('60000000-0000-0000-0000-000000000011')) = 5)
  and (select coalesce(bool_and((m->>'enabled')::boolean), false)
       from jsonb_array_elements(public.get_org_modules('60000000-0000-0000-0000-000000000011')) m)
  and (select array_agg(m->>'module_key' order by m->>'module_key') =
       array['education','inventory','materials','observations','sessions']
       from jsonb_array_elements(public.get_org_modules('60000000-0000-0000-0000-000000000011')) m));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 3. S2 — org_owner can toggle a module
-- ═══════════════════════════════════════════════════════════════════════════════════════
with t as (select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'education', false) as m)
select tmp_assert('03 org_owner can disable a module; disabled_at and disabled_by are recorded',
  (select (m->>'enabled')::boolean = false
   and (m->>'disabled_at') is not null
   and (m->>'disabled_by') = '60000000-0000-0000-0000-000000000001'
   from t));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 4-5. S2 — org_admin and org_member cannot toggle
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
select tmp_expect_error_msg('04 org_admin cannot toggle a module',
  $$select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'sessions', false)$$,
  'not authorized');

select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
select tmp_expect_error_msg('05 org_member cannot toggle a module',
  $$select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'sessions', false)$$,
  'not authorized');

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 6. S3 — an outsider cannot even read the module state of an organization
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000004","role":"authenticated"}', false);
select tmp_expect_error_msg('06 an outsider cannot read the module state',
  $$select public.get_org_modules('60000000-0000-0000-0000-000000000011')$$,
  'not authorized');

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 7. S7 — an unknown module key is rejected
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select tmp_expect_error_msg('07 an unknown module key is rejected with unknown module',
  $$select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'gradebook', false)$$,
  'unknown module');

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 8-10. S4 — the guard: module disabled / unknown module / enabled passes
-- The guard lives in `private`: clients do not invoke it, server-side RPCs do. It is exercised
-- here as the owner, which is how a security-definer RPC would call it.
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('role', 'postgres', false);

select tmp_expect_error_msg('08 the guard raises module disabled when the module is off',
  $$select private.assert_module_enabled('60000000-0000-0000-0000-000000000011', 'education')$$,
  'module disabled');

select tmp_expect_error_msg('09 the guard raises unknown module for an unknown key',
  $$select private.assert_module_enabled('60000000-0000-0000-0000-000000000011', 'gradebook')$$,
  'unknown module');

select tmp_expect_ok('10 the guard passes for an enabled module',
  $$select private.assert_module_enabled('60000000-0000-0000-0000-000000000011', 'sessions')$$);

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 11. S5 — re-enabling restores access without recreating data
-- ═══════════════════════════════════════════════════════════════════════════════════════
with t as (select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'education', true) as m)
select tmp_assert('11 re-enabling restores access without recreating the row',
  (select (m->>'enabled')::boolean = true and (m->>'disabled_at') is null
   from t)
  and (select count(*) = 5 from public.organization_modules
       where org_id = '60000000-0000-0000-0000-000000000011'));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 12. S3 — the state is per organization: toggling one does not touch another
-- ═══════════════════════════════════════════════════════════════════════════════════════
select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'inventory', false);

select tmp_assert('12 disabling a module in one organization does not touch another',
  (select enabled = false from public.organization_modules
   where org_id = '60000000-0000-0000-0000-000000000011' and module_key = 'inventory')
  and (select enabled = true from public.organization_modules
       where org_id = '60000000-0000-0000-0000-000000000012' and module_key = 'inventory'));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 13. S6 — the musical core is independent: with every module disabled, songs, setlists and
-- setlist items still work
-- ═══════════════════════════════════════════════════════════════════════════════════════
select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'education', false);
select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'sessions', false);
select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'materials', false);
select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'observations', false);
select public.toggle_org_module('60000000-0000-0000-0000-000000000011', 'inventory', false);

select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000001","role":"authenticated"}', false);

insert into public.songs (id, org_id, branch_id, title, artist, created_by)
values ('60000000-0000-0000-0000-000000000031', '60000000-0000-0000-0000-000000000011',
        '60000000-0000-0000-0000-000000000021', 'Canción del núcleo', 'Núcleo',
        '60000000-0000-0000-0000-000000000001')
  on conflict do nothing;

insert into public.setlists (id, org_id, branch_id, owner_id, name, visibility)
values ('60000000-0000-0000-0000-000000000041', '60000000-0000-0000-0000-000000000011',
        '60000000-0000-0000-0000-000000000021', '60000000-0000-0000-0000-000000000001',
        'Setlist del núcleo', 'private')
  on conflict do nothing;

insert into public.setlist_items (id, setlist_id, song_id, position)
values ('60000000-0000-0000-0000-000000000051', '60000000-0000-0000-0000-000000000041',
        '60000000-0000-0000-0000-000000000031', 1)
  on conflict do nothing;

select tmp_assert('13 with every module disabled the musical core still works',
  (select count(*) = 1 from public.songs where id = '60000000-0000-0000-0000-000000000031')
  and (select count(*) = 1 from public.setlists where id = '60000000-0000-0000-0000-000000000041')
  and (select count(*) = 1 from public.setlist_items where id = '60000000-0000-0000-0000-000000000051'));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 14. S3 — RLS: a member sees the rows of their own organization only
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000003","role":"authenticated"}', false);

select tmp_assert('14 a member sees the module rows of their own organization only',
  (select count(*) = 5 from public.organization_modules)
  and (select count(*) = 0 from public.organization_modules
       where org_id = '60000000-0000-0000-0000-000000000012'));

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 15. ACL — the table holds only SELECT for authenticated and nothing for anon
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('role', 'postgres', false);

select tmp_assert('15 authenticated holds only select on organization_modules; anon holds none',
  (select count(*) = 1 and bool_and(privilege_type = 'SELECT')
   from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'organization_modules' and grantee = 'authenticated')
  and (select count(*) = 0
   from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'organization_modules' and grantee = 'anon'));

reset role;

-- ═══════════════════════════════════════════════════════════════════════════════════════
-- 16-18. ACL — direct writes are denied even for the org owner. authenticated holds SELECT
-- only on organization_modules (assert 15 shows the grant; these three show it bites): the
-- toggle RPC is the only door, and a client cannot flip a module with a raw INSERT/UPDATE/DELETE.
-- ═══════════════════════════════════════════════════════════════════════════════════════
select set_config('role', 'authenticated', false);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-0000-0000-000000000001","role":"authenticated"}', false);

select tmp_expect_error_msg('16 a direct INSERT is denied even for the org owner',
  $$insert into public.organization_modules (org_id, module_key, enabled) values ('60000000-0000-0000-0000-000000000011', 'education', false)$$,
  'permission denied');

select tmp_expect_error_msg('17 a direct UPDATE is denied even for the org owner',
  $$update public.organization_modules set enabled = false where org_id = '60000000-0000-0000-0000-000000000011' and module_key = 'sessions'$$,
  'permission denied');

select tmp_expect_error_msg('18 a direct DELETE is denied even for the org owner',
  $$delete from public.organization_modules where org_id = '60000000-0000-0000-0000-000000000011' and module_key = 'sessions'$$,
  'permission denied');

select set_config('role', 'postgres', false);

-- Accounting: the header declares 18 assertions. A run that passed 8 and skipped 7 prints
-- "8 PASS / 7 FAIL" but is really a run that lost seven checks, so a missing assertion fails too.
do $$
declare v_total int; v_failed int;
begin
  -- `where not ok` drops a NULL result from the failure count, so an assertion that evaluated to
  -- NULL printed [FAIL] and still let the run exit 0. `ok is not true` counts it as a failure.
  select count(*), count(*) filter (where ok is not true) into v_total, v_failed from tmp_smoke_asserts;
  if v_total <> 18 then
    raise exception 'smoke 0055: expected 18 assertions, % ran', v_total;
  end if;
  if v_failed > 0 then
    raise exception 'smoke 0055: % of % assertions failed', v_failed, v_total;
  end if;
  raise notice 'smoke 0055: % of % assertions passed', v_total, v_total;
end $$;
