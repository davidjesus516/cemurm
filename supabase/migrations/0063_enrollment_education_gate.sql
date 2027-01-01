-- Both enrollment RPCs call this private authorization check before writing.
-- Keep the original membership lock and deny unauthorized callers before revealing module state.
create or replace function private.require_education_roster_admin(p_org_id uuid, p_branch_id uuid) returns void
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
  perform private.assert_module_enabled(p_org_id, 'education');
end $$;
revoke all on function private.require_education_roster_admin(uuid, uuid)
  from public, anon, authenticated, service_role;
