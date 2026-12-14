/* eslint-disable react/prop-types */
// Tier 2: provenance uses only catalog metadata already available to the reader.
export default function PublicArrangementLineage({ entry, entries = [] }) {
  if (!entry.lineage) return null
  const source = entries.find((candidate) => candidate.id === entry.lineage)
  return (
    <p className="mt-0.5 text-xs text-cem-secondary">
      {source ? `Derivative of ${source.title}` : 'Derivative arrangement'}
    </p>
  )
}
