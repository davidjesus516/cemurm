import { expect, it, vi } from 'vitest'

const { query } = vi.hoisted(() => {
  const query = {}
  for (const key of ['from', 'update', 'eq', 'select']) query[key] = vi.fn(() => query)
  query.maybeSingle = vi.fn(async () => ({ data: {
    user_id: 'inviter', bandmate_id: 'invitee', status: 'active', created_at: 'created',
    accepted_at: 'accepted', invitee_confirmed_at: 'confirmed',
  }, error: null }))
  return { query }
})
vi.mock('../supabase.js', () => ({ supabase: query }))
import { acceptInvite, confirmBandmateForTasks, declineInvite, normalizeLink } from './bandmates.js'

it('keeps historical active links active but without task confirmation', () => {
  const link = normalizeLink({ user_id: 'inviter', bandmate_id: 'invitee', status: 'active', created_at: 't', accepted_at: 'old' }, 'invitee')
  expect(link).toMatchObject({ direction: 'incoming', status: 'active', acceptedAt: 'old', inviteeConfirmedAt: null })
})

it('keeps ordinary invitation acceptance pending-only', async () => {
  const link = await acceptInvite('invitee', 'inviter')
  expect(query.eq).toHaveBeenLastCalledWith('status', 'pending')
  expect(query.update).toHaveBeenLastCalledWith({ status: 'active' })
  expect(link.inviteeConfirmedAt).toBe('confirmed')
})

it('reconfirms an incoming active link through explicit task confirmation', async () => {
  const link = await confirmBandmateForTasks('invitee', 'inviter')
  expect(query.eq).toHaveBeenLastCalledWith('status', 'active')
  expect(query.update).toHaveBeenLastCalledWith({ status: 'active' })
  expect(link.inviteeConfirmedAt).toBe('confirmed')
})

it('preserves pending-only decline and both participant filters', async () => {
  await declineInvite('invitee', 'inviter')
  expect(query.eq).toHaveBeenLastCalledWith('status', 'pending')
  expect(query.eq).toHaveBeenCalledWith('user_id', 'inviter')
  expect(query.eq).toHaveBeenCalledWith('bandmate_id', 'invitee')
  expect(query.update).toHaveBeenLastCalledWith({ status: 'declined' })
})
