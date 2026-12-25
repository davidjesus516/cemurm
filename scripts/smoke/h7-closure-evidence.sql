-- H7 closure SQL evidence (0055 + existing seed). TEST-ONLY institutional boundary below;
-- no shipped institutional RPC calls private.assert_module_enabled at this baseline.
-- Run ONLY against a migrated, seeded, DISPOSABLE database; never reset or run on a shared DB.
-- One transaction, including temporary fixture/functions and all RPC changes; ROLLBACK on success.
-- psql -X -v ON_ERROR_STOP=1 -f scripts/smoke/h7-closure-evidence.sql
\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

-- Session-local accounting, not a production schema or permissions change.
create temp table h7_checks (name text primary key, ok boolean not null) on commit drop;
create function pg_temp.h7_check(p_name text, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into pg_temp.h7_checks values (p_name, coalesce(p_ok, false));
  if p_ok is not true then raise exception 'H7 FAIL: %', p_name; end if;
  raise notice 'H7 PASS: %', p_name;
end $$;
grant execute on function pg_temp.h7_check(text, boolean) to authenticated;

-- Execute as the authenticated caller, and match BOTH SQLSTATE and entire message.
create function pg_temp.h7_rejected(p_name text, p_sql text, p_state text, p_message text)
returns void language plpgsql as $$
declare v_state text; v_message text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_message = message_text;
  end;
  perform pg_temp.h7_check(p_name,
    v_state is not distinct from p_state and v_message is not distinct from p_message);
end $$;
grant execute on function pg_temp.h7_rejected(text, text, text, text) to authenticated;

-- TEST-ONLY boundary: session-local institutional record and narrowly scoped writer.
-- Authenticated clients cannot access private.assert_module_enabled directly. This temporary
-- SECURITY DEFINER fixture models a future server-side institutional RPC: first reuse the
-- existing owner authorization helper, then the actual 0055 guard, then one append-only write.
-- It does NOT prove an institutional product workflow has shipped.
create temp table h7_institutional_history (
  id uuid primary key, org_id uuid not null, payload text not null
) on commit drop;
create temp table h7_write_counter (writes integer not null) on commit drop;
insert into pg_temp.h7_write_counter values (0);
create function pg_temp.h7_institutional_write(p_org uuid, p_id uuid, p_payload text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.session_role_in((select auth.uid()), p_org, array['org_owner']) then
    raise exception 'not authorized';
  end if;
  perform private.assert_module_enabled(p_org, 'education');
  insert into pg_temp.h7_institutional_history (id, org_id, payload)
  values (p_id, p_org, p_payload);
  update pg_temp.h7_write_counter set writes = writes + 1;
end $$;
revoke all on function pg_temp.h7_institutional_write(uuid, uuid, text) from public, anon;
grant execute on function pg_temp.h7_institutional_write(uuid, uuid, text) to authenticated;

-- A is the seeded demo organization and its owner. B is made by the supported
-- onboarding RPC under the other seed identity, so each has a DIFFERENT owner.
set role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', false);
select public.create_organization('H7 disposable B', 'Academy', 'H7 branch', 'Madrid')->>'org_id' as b_org \gset
select pg_temp.h7_check('B has its own seeded five enabled rows',
  (select count(*) = 5 and count(*) filter (where enabled) = 5
   from public.organization_modules where org_id = :'b_org'::uuid));
select pg_temp.h7_rejected('B owner cannot toggle A',
  $$select public.toggle_org_module('10000000-0000-0000-0000-0000000000a1','education',false)$$,
  'P0001', 'not authorized');
select pg_temp.h7_check('B owner cannot read A module rows through RLS',
  (select count(*) = 0 from public.organization_modules
   where org_id = '10000000-0000-0000-0000-0000000000a1'));
select public.toggle_org_module(:'b_org'::uuid, 'inventory', false);
select pg_temp.h7_check('B persisted inventory off, other four on',
  (select count(*) = 5 and count(*) filter (where enabled is false and module_key = 'inventory') = 1
          and count(*) filter (where enabled) = 4
   from public.organization_modules where org_id = :'b_org'::uuid));

select set_config('request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select pg_temp.h7_rejected('A owner cannot toggle B',
  format('select public.toggle_org_module(%L::uuid, %L, false)', :'b_org', 'education'),
  'P0001', 'not authorized');
select pg_temp.h7_rejected('A owner cannot read B module state through RPC',
  format('select public.get_org_modules(%L::uuid)', :'b_org'),
  'P0001', 'not authorized');
-- Establish the enabled fixture transactionally; browser acceptance may have left A off.
select public.toggle_org_module('10000000-0000-0000-0000-0000000000a1', k, true)
from unnest(array['education','sessions','materials','observations','inventory']) k;
select pg_temp.h7_check('A fixture has five enabled rows before disable',
  (select count(*) = 5 and count(*) filter (where enabled) = 5
   from public.organization_modules where org_id = '10000000-0000-0000-0000-0000000000a1'));

-- The historical institutional row exists BEFORE the module is switched off.
select pg_temp.h7_institutional_write('10000000-0000-0000-0000-0000000000a1',
  '30000888-0000-4000-8000-000000000001', 'H7 historical payload');
reset role;
create temp table h7_before as
select id, org_id, payload from pg_temp.h7_institutional_history;
select pg_temp.h7_check('historical row exists before disable',
  (select count(*) = 1 from pg_temp.h7_before)
  and (select count(*) = 1 from pg_temp.h7_institutional_history)
  and (select writes = 1 from pg_temp.h7_write_counter));

set role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select public.toggle_org_module('10000000-0000-0000-0000-0000000000a1', k, false)
from unnest(array['education','sessions','materials','observations','inventory']) k;
select pg_temp.h7_check('A five persisted off through supported read RPC',
  (select jsonb_array_length(m) = 5
     and (select count(*) = 5 from jsonb_array_elements(m) x
          where x->>'enabled' = 'false' and x->>'disabled_at' is not null)
   from (select public.get_org_modules('10000000-0000-0000-0000-0000000000a1') m) s));
select pg_temp.h7_rejected('disabled education rejects a NEW institutional fixture write',
  $$select pg_temp.h7_institutional_write('10000000-0000-0000-0000-0000000000a1',
       '30000888-0000-4000-8000-000000000002','H7 new payload')$$,
  'P0001', 'module disabled');
reset role;
select pg_temp.h7_check('off: exact historical row unchanged and rejected write absent',
  (select count(*) = 1 from pg_temp.h7_institutional_history)
  and not exists ((select * from pg_temp.h7_before except all
                   select * from pg_temp.h7_institutional_history)
                  union all
                  (select * from pg_temp.h7_institutional_history except all
                   select * from pg_temp.h7_before))
  and not exists (select 1 from pg_temp.h7_institutional_history
                  where id = '30000888-0000-4000-8000-000000000002')
  and (select writes = 1 from pg_temp.h7_write_counter));

-- Check before re-enabling A: a second cross-org update could mask the first.
select pg_temp.h7_check('B still has only inventory off while A is fully disabled',
  (select count(*) = 5 and count(*) filter (where enabled) = 4
          and count(*) filter (where module_key = 'inventory' and enabled is false) = 1
   from public.organization_modules where org_id = :'b_org'::uuid));

set role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select public.toggle_org_module('10000000-0000-0000-0000-0000000000a1', 'education', true);
select pg_temp.h7_check('A education reenabled; other four remain off',
  (select count(*) = 5 and count(*) filter (where enabled and module_key = 'education') = 1
          and count(*) filter (where enabled is false) = 4
   from public.organization_modules where org_id = '10000000-0000-0000-0000-0000000000a1'));
reset role;
select pg_temp.h7_check('reenabled: identical historical row remains',
  (select count(*) = 1 from pg_temp.h7_institutional_history)
  and not exists ((select * from pg_temp.h7_before except all
                   select * from pg_temp.h7_institutional_history)
                  union all
                  (select * from pg_temp.h7_institutional_history except all
                   select * from pg_temp.h7_before)));
set role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select pg_temp.h7_institutional_write('10000000-0000-0000-0000-0000000000a1',
  '30000888-0000-4000-8000-000000000002', 'H7 new payload');
reset role;
select pg_temp.h7_check('reenabled: exactly one new row, old row identical',
  (select count(*) = 2 from pg_temp.h7_institutional_history)
  and (select count(*) = 1 from pg_temp.h7_institutional_history h
       join pg_temp.h7_before b using (id, org_id, payload))
  and (select count(*) = 1 from pg_temp.h7_institutional_history
       where id = '30000888-0000-4000-8000-000000000002'
         and org_id = '10000000-0000-0000-0000-0000000000a1'
         and payload = 'H7 new payload')
  and (select writes = 2 from pg_temp.h7_write_counter));
select pg_temp.h7_check('B remains independently inventory-off',
  (select count(*) = 5 and count(*) filter (where enabled) = 4
          and count(*) filter (where module_key = 'inventory' and enabled is false) = 1
   from public.organization_modules where org_id = :'b_org'::uuid));

do $$
declare n integer; failed integer;
begin
  select count(*), count(*) filter (where ok is not true) into n, failed from pg_temp.h7_checks;
  if n <> 16 or failed <> 0 then
    raise exception 'H7 smoke: expected 16 PASS / 0 FAIL; got % checks / % failures', n, failed;
  end if;
  raise notice 'H7 smoke: 16 PASS / 0 FAIL; rolling back all changes';
end $$;
rollback;
