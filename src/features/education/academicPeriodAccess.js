import { createContext } from 'react'
import { useResource } from '../../components/ui/use-resource'
import { getMyOrganizations } from '../../data/repositories/orgRepertoire.js'

export const academicDashboardPath = '/education'
export const academicPeriodsPath = `${academicDashboardPath}/periods`
export const AcademicPeriodAccess = createContext(null)

export function eligiblePeriodOrganizations(memberships) {
  return memberships.filter(({ role, status }) =>
    status === 'active' && (role === 'org_owner' || role === 'org_admin'))
}

export function useAcademicPeriodAccess(userId) {
  return useResource(async () =>
    userId ? eligiblePeriodOrganizations(await getMyOrganizations()) : [], [userId])
}
