-- 0055: upgrade applied 0052 without replacing existing links or tasks.
alter table public.bandmate_links add column invitee_confirmed_at timestamptz default null;
revoke insert, update on public.bandmate_links from public, anon, authenticated;
grant insert (user_id, bandmate_id, invite_code_id) on public.bandmate_links to authenticated;
grant update (status, accepted_at) on public.bandmate_links to authenticated;
alter policy bandmate_links_insert_pair on public.bandmate_links
  with check (user_id = (select auth.uid()) and bandmate_id <> (select auth.uid())
    and status = 'pending' and accepted_at is null and invitee_confirmed_at is null);
alter policy bandmate_links_update_pair on public.bandmate_links
  using (bandmate_id = (select auth.uid()))
  with check (bandmate_id = (select auth.uid()));

create function public.confirm_bandmate_invitee() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_argv[0] = 'preserve' then
    new.accepted_at := old.accepted_at;
    new.invitee_confirmed_at := old.invitee_confirmed_at;
    return new;
  end if;
  if current_user = 'authenticated' and (new.status not in ('active', 'declined')
     or old.status not in ('pending', 'active')) then
    raise exception 'This invitation is no longer valid.';
  end if;
  new.accepted_at := old.accepted_at;
  new.invitee_confirmed_at := old.invitee_confirmed_at;
  if new.status = 'declined' then
    new.accepted_at := null;
    new.invitee_confirmed_at := null;
  elsif current_user = 'authenticated'
    and new.bandmate_id = (select auth.uid()) and new.status = 'active'
    and (old.status = 'pending' or old.invitee_confirmed_at is null) then
    new.accepted_at := case when old.status = 'pending' then pg_catalog.now() else old.accepted_at end;
    new.invitee_confirmed_at := pg_catalog.now();
  end if;
  return new;
end $$;
revoke all on function public.confirm_bandmate_invitee() from public, anon, authenticated;
create trigger bandmate_invitee_0_preserve before update on public.bandmate_links
  for each row execute function public.confirm_bandmate_invitee('preserve');
create trigger bandmate_invitee_confirmation before update of status on public.bandmate_links
  for each row execute function public.confirm_bandmate_invitee('consent');

alter policy tasks_insert_creator on public.tasks
  with check (created_by = (select auth.uid())
    and status = 'open' and completed_at is null
    and assigned_to <> (select auth.uid())
    and exists (select 1 from public.bandmate_links bl
      where bl.status = 'active' and bl.invitee_confirmed_at is not null
        and ((bl.user_id = created_by and bl.bandmate_id = assigned_to)
          or (bl.user_id = assigned_to and bl.bandmate_id = created_by))));
revoke delete on public.tasks from authenticated;
alter policy tasks_delete_creator on public.tasks using (false);

create function public.withdraw_task(p_task_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.tasks
  where id = p_task_id and created_by = (select auth.uid());
$$;
revoke all on function public.withdraw_task(uuid) from public, anon;
grant execute on function public.withdraw_task(uuid) to authenticated;
