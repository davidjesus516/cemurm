import { beforeEach, expect, it, vi } from 'vitest'
import { createPeriod, listPeriods, updatePeriod } from './educationPeriods.js'

const { from, select, eq, insert, update, updateEq, single } = vi.hoisted(() => ({
  from: vi.fn(), select: vi.fn(), eq: vi.fn(), insert: vi.fn(),
  update: vi.fn(), updateEq: vi.fn(), single: vi.fn(),
}))
vi.mock('../supabase.js', () => ({ supabase: { from } }))

const raw = { id: 'period', org_id: 'org', name: 'Taller', starts_on: '2027-01-01', ends_on: '2027-01-01', status: 'draft' }
const input = { orgId: 'org', name: 'Taller', startsOn: '2027-01-01', endsOn: '2027-01-01', status: 'draft' }

beforeEach(() => {
  vi.resetAllMocks()
  from.mockReturnValue({ select, insert, update })
  select.mockReturnValue({ eq, single })
  insert.mockReturnValue({ select })
  update.mockReturnValue({ eq: updateEq })
  updateEq.mockReturnValue({ eq: updateEq, select })
})

it('lists and maps periods scoped to the requested organization, including an empty collection', async () => {
  eq.mockResolvedValueOnce({ data: [raw], error: null }).mockResolvedValueOnce({ data: [], error: null })
  await expect(listPeriods('org')).resolves.toEqual([{ id: 'period', ...input }])
  await expect(listPeriods('another-org')).resolves.toEqual([])
  expect(from.mock.calls).toEqual([['academic_periods'], ['academic_periods']])
  expect(eq.mock.calls).toEqual([['org_id', 'org'], ['org_id', 'another-org']])
  expect(insert).not.toHaveBeenCalled()
})

it('creates a single period with the supplied organization, dates and status', async () => {
  single.mockResolvedValue({ data: { ...raw, status: 'closed' }, error: null })
  await expect(createPeriod({ ...input, status: 'closed' })).resolves.toEqual({ id: 'period', ...input, status: 'closed' })
  expect(from).toHaveBeenCalledExactlyOnceWith('academic_periods')
  expect(insert).toHaveBeenCalledExactlyOnceWith({
    org_id: 'org', name: 'Taller', starts_on: '2027-01-01', ends_on: '2027-01-01', status: 'closed',
  })
})

it.each([
  ['42501', 'new row violates row-level security policy for table "academic_periods"'],
  ['23514', 'new row for relation "academic_periods" violates check constraint "academic_periods_ordered_dates"'],
])('rethrows database error %s verbatim for both operations', async (code, message) => {
  const error = { code, message }
  eq.mockResolvedValue({ data: null, error })
  single.mockResolvedValue({ data: null, error })
  await expect(listPeriods('org')).rejects.toBe(error)
  expect(insert).not.toHaveBeenCalled()
  await expect(createPeriod(input)).rejects.toBe(error)
  expect(insert).toHaveBeenCalledTimes(1)
})

it.each([
  [{ name: 'Taller cerrado' }, { name: 'Taller cerrado' }, 'closed'],
  [{ name: 'Taller nuevo', startsOn: '2027-02-01', endsOn: '2027-02-28', status: 'active' },
    { name: 'Taller nuevo', starts_on: '2027-02-01', ends_on: '2027-02-28', status: 'active' }, 'draft'],
])('updates only the supplied fields of the period in its organization and maps the returned row', async (values, patch, status) => {
  single.mockResolvedValue({ data: { ...raw, status, ...patch }, error: null })
  await expect(updatePeriod({ orgId: 'org', periodId: 'period', ...values })).resolves.toEqual({
    id: 'period', ...input, status, ...values,
  })
  expect(from).toHaveBeenCalledExactlyOnceWith('academic_periods')
  expect(update).toHaveBeenCalledExactlyOnceWith(patch)
  expect(updateEq.mock.calls).toEqual([['org_id', 'org'], ['id', 'period']])
  expect(select).toHaveBeenCalledExactlyOnceWith('id, org_id, name, starts_on, ends_on, status')
  expect(single).toHaveBeenCalledTimes(1)
  expect(insert).not.toHaveBeenCalled()
})

it.each([
  { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object', details: 'The result contains 0 rows', hint: null },
  { code: '23505', message: 'duplicate key value violates unique constraint "academic_periods_unique_org_name"', details: 'Fixture conflict', hint: null },
])('rejects with the original PostgREST error ($code)', async (error) => {
  single.mockResolvedValue({ data: null, error })
  await expect(updatePeriod({ orgId: 'org', periodId: 'period', name: 'Otro' })).rejects.toBe(error)
})

it('does not report success when the update returns no row and no error', async () => {
  single.mockResolvedValue({ data: null, error: null })
  await expect(updatePeriod({ orgId: 'org', periodId: 'period', name: 'Otro' })).rejects.toThrow('No academic period returned after update')
})
