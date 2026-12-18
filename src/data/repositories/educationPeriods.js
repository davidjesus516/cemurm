// @ts-check
import { supabase } from '../supabase.js'

/** @typedef {'draft' | 'active' | 'closed'} PeriodStatus */
/** @typedef {{ orgId: string, name: string, startsOn: string, endsOn: string, status: PeriodStatus }} NewPeriod */
/** @typedef {{ orgId: string, periodId: string, name: string } & (Pick<NewPeriod, 'startsOn' | 'endsOn' | 'status'> | { startsOn?: never, endsOn?: never, status?: never })} PeriodUpdate */
/** @typedef {{ id: string, org_id: string, name: string, starts_on: string, ends_on: string, status: PeriodStatus }} PeriodRow */

const columns = 'id, org_id, name, starts_on, ends_on, status'

/** @param {PeriodRow} row */
function mapPeriod({ id, org_id, name, starts_on, ends_on, status }) {
  return { id, orgId: org_id, name, startsOn: starts_on, endsOn: ends_on, status }
}

/** @param {string} orgId */
export async function listPeriods(orgId) {
  const { data, error } = await supabase.from('academic_periods').select(columns).eq('org_id', orgId)
  if (error) throw error
  return (data ?? []).map(mapPeriod)
}

/** @param {NewPeriod} period */
export async function createPeriod({ orgId, name, startsOn, endsOn, status }) {
  const { data, error } = await supabase.from('academic_periods')
    .insert({ org_id: orgId, name, starts_on: startsOn, ends_on: endsOn, status })
    .select(columns).single()
  if (error) throw error
  return mapPeriod(data)
}

/** @param {PeriodUpdate} period */
export async function updatePeriod({ orgId, periodId, name, startsOn, endsOn, status }) {
  const patch = startsOn === undefined ? { name } : { name, starts_on: startsOn, ends_on: endsOn, status }
  const { data, error } = await supabase.from('academic_periods').update(patch)
    .eq('org_id', orgId).eq('id', periodId).select(columns).single()
  if (error) throw error
  if (!data) throw new Error('No academic period returned after update')
  return mapPeriod(data)
}
