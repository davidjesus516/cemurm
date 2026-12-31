import { expect, it, vi } from 'vitest'
import { eligiblePeriodOrganizations } from './academicPeriodAccess.js'

// The policy test needs neither a Supabase client nor local environment values.
vi.mock('../../data/repositories/orgRepertoire.js', () => ({ getMyOrganizations: vi.fn() }))

it('includes only active organization owners and admins, preserving the selectable organizations', () => {
  const memberships = [
    { orgId: 'a', role: 'org_owner', status: 'active' },
    { orgId: 'b', role: 'org_admin', status: 'active' },
    { orgId: 'c', role: 'org_owner', status: 'former' },
    { orgId: 'd', role: 'org_admin', status: 'pending' },
    { orgId: 'e', role: 'branch_admin', status: 'active' },
    { orgId: 'f', role: 'org_member', status: 'active' },
  ]
  expect(eligiblePeriodOrganizations(memberships)).toEqual(memberships.slice(0, 2))
  expect(eligiblePeriodOrganizations(memberships.slice(2))).toEqual([])
})
