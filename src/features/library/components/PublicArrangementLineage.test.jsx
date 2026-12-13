import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect } from 'vitest'
import PublicArrangementLineage from './PublicArrangementLineage.jsx'

const render = (entry, entries = []) => renderToStaticMarkup(<PublicArrangementLineage entry={entry} entries={entries} />)
describe('public arrangement lineage', () => {
  it('identifies a derivative and its available catalog source', () => {
    expect(render({ lineage: 'source' }, [{ id: 'source', title: 'Community original' }])).toContain('Derivative of Community original')
  })
  it('keeps derivative visible without disclosing an unavailable source', () => {
    expect(render({ lineage: 'private-id' })).toContain('Derivative arrangement')
    expect(render({ lineage: 'private-id' })).not.toContain('private-id')
  })
  it('preserves standalone catalog cards', () => {
    expect(render({})).toBe('')
  })
})
