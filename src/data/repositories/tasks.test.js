import { readFileSync } from 'node:fs'
import { beforeEach, expect, it, vi } from 'vitest'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../supabase.js', () => ({ supabase: { rpc } }))
import { deleteTask } from './tasks.js'

beforeEach(() => rpc.mockResolvedValue({ error: null }))

it('withdraws through the creator-scoped RPC without changing the repository contract', async () => {
  await expect(deleteTask('task-id')).resolves.toBeUndefined()
  expect(rpc).toHaveBeenCalledWith('withdraw_task', { p_task_id: 'task-id' })
})

it('retains mapped withdrawal errors', async () => {
  rpc.mockResolvedValue({ error: new Error('transport') })
  await expect(deleteTask('task-id')).rejects.toThrow('Something went wrong. Please try again.')
})

it('declares separate insert state, invitee provenance and bounded withdrawal contracts', () => {
  const sql = readFileSync('supabase/migrations/0055_task_assignment_authorization.sql', 'utf8')
  expect(sql).toContain("and status = 'open' and completed_at is null")
  expect(sql).toContain('and bl.invitee_confirmed_at is not null')
  expect(sql).toContain('add column invitee_confirmed_at timestamptz default null')
  expect(sql).toContain('revoke delete on public.tasks from authenticated')
  expect(sql).toContain('alter policy tasks_delete_creator on public.tasks using (false)')
  expect(sql).toContain("if tg_argv[0] = 'preserve' then")
  expect(sql).toMatch(/create trigger bandmate_invitee_0_preserve before update on public\.bandmate_links\s+for each row execute function public\.confirm_bandmate_invitee\('preserve'\)/)
  expect(sql).toMatch(/create trigger bandmate_invitee_confirmation before update of status on public\.bandmate_links\s+for each row execute function public\.confirm_bandmate_invitee\('consent'\)/)
  expect(sql).toContain('old.invitee_confirmed_at is null')
  expect(sql).toContain('new.accepted_at := old.accepted_at;')
  expect(sql).toContain('new.invitee_confirmed_at := old.invitee_confirmed_at;')
  expect(sql).toContain('where id = p_task_id and created_by = (select auth.uid())')
  expect(sql).toContain("language sql security definer set search_path = ''")
  expect(sql).toContain('revoke all on function public.withdraw_task(uuid) from public, anon')
  expect(sql).toContain('grant insert (user_id, bandmate_id, invite_code_id)')
  expect(sql).toContain("and status = 'pending' and accepted_at is null and invitee_confirmed_at is null")
  expect(sql).toContain('using (bandmate_id = (select auth.uid()))')
  expect(sql).toContain("new.bandmate_id = (select auth.uid()) and new.status = 'active'")
})

it('keeps patched-only smoke probes counted and SQL strings correctly delimited', () => {
  const smoke = readFileSync('scripts/smoke/0052-assignable-tasks.sql', 'utf8')
  expect(smoke.match(/select tmp_(?:assert|expect_error)\('/g)).toHaveLength(34)
  expect(smoke).toContain('count(*) <> 34 or not bool_and(passed)')
  expect(smoke).not.toMatch(/(?<!\$)\$insert/)
})
