import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSetlists } from '../../../hooks/shared/useSetlists.js'
import { usePlanningCenter } from '../../../hooks/shared/usePlanningCenter.js'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'

export default function Setlists() {
  const { setlists, loading, createSetlist, deleteSetlist, duplicateSetlist } = useSetlists()
  const navigate = useNavigate()
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deletingSetlist, setDeletingSetlist] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  // Hito 5 #78: Planning Center plan import. onImported navigates straight to
  // the new `<name> (from Planning Center)` setlist; the detail page's fresh
  // read shows the order + the missing-chart flags (S12).
  const pco = usePlanningCenter({
    onImported: (res) => navigate(`/setlists/${res.setlistId}`),
  })
  const [showPcoPicker, setShowPcoPicker] = useState(false)
  const [pcoImportError, setPcoImportError] = useState('')
  const [importingPlanId, setImportingPlanId] = useState('')

  const pcoConnected = pco.connection?.status === 'connected'
  const pcoRevoked = pco.connection?.status === 'revoked'

  function togglePcoPicker() {
    const next = !showPcoPicker
    setShowPcoPicker(next)
    setPcoImportError('')
    // Lazy plan fetch on first open (never on mount — keep the page light).
    if (next && pco.plans.length === 0 && pco.state !== 'working') {
      pco.loadPlans()
    }
  }

  async function handleImportPlan(plan) {
    setImportingPlanId(plan.id)
    setPcoImportError('')
    try {
      const res = await pco.importPlan(plan)
      if (!res?.ok) setPcoImportError(res?.error || 'Could not import the plan.')
      // Success navigates via onImported (above).
    } catch (err) {
      setPcoImportError(err.message)
    } finally {
      setImportingPlanId('')
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await createSetlist(name)
      setName('')
      setShowForm(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDuplicate(setlist) {
    const target = window.prompt('Duplicate as:', `${setlist.name} - Copy`)
    if (target === null) return
    try {
      await duplicateSetlist(setlist.id, target)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleDelete(setlist) {
    setDeleteTarget(setlist)
    setDeletingSetlist(true)
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await deleteSetlist(deleteTarget.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      setDeletingSetlist(false)
      setDeleteTarget(null)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-cem-text">Setlists</h1>
        <div className="flex items-center gap-2">
          <Link to="/exports" className="text-sm font-medium text-cem-amber hover:underline">
            Export history
          </Link>
          {pcoConnected && !showForm && (
            <button
              type="button"
              onClick={togglePcoPicker}
              className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated"
            >
              Import from Planning Center
            </button>
          )}
          {!showForm && (
            <button
              type="button"
              onClick={() => { setShowForm(true); setError('') }}
              className="rounded-md bg-cem-amber px-4 py-2 text-sm font-medium text-cem-base hover:bg-cem-amber/90"
            >
              New Setlist
            </button>
          )}
        </div>
      </div>

      {/* S13: a revoked integration hides the import surface and says why —
          the reconnect path lives in Settings. */}
      {pcoRevoked && (
        <p className="mt-3 rounded-md bg-cem-rose/10 px-3 py-2 text-sm text-cem-rose">
          integration revoked — reconnect in Settings
        </p>
      )}

      {showPcoPicker && (
        <div className="mt-4 rounded-lg border border-cem-elevated bg-cem-surface p-4 shadow-xs">
          <h2 className="mb-2 text-sm font-semibold text-cem-text">Import from Planning Center</h2>
          {pco.state === 'working' ? (
            <p className="text-sm text-cem-secondary">Loading plans…</p>
          ) : pco.plans.length === 0 ? (
            <p className="text-sm text-cem-secondary">No plans to import.</p>
          ) : (
            <ul className="divide-y divide-cem-elevated">
              {pco.plans.map((plan) => (
                <li key={plan.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <span className="text-sm font-medium text-cem-text">{plan.name}</span>
                    <span className="ml-2 text-xs text-cem-secondary">
                      {plan.songs.length} song{plan.songs.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleImportPlan(plan)}
                    disabled={importingPlanId === plan.id}
                    className="rounded-md bg-cem-amber px-3 py-1 text-xs font-medium text-cem-base hover:bg-cem-amber/90 disabled:opacity-60"
                  >
                    {importingPlanId === plan.id ? 'Importing…' : 'Import'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {pcoImportError && (
            <p className="mt-2 text-xs text-cem-rose" role="alert">{pcoImportError}</p>
          )}
          <button
            type="button"
            onClick={() => setShowPcoPicker(false)}
            className="mt-3 text-xs font-medium text-cem-secondary hover:underline"
          >
            Close
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="mt-4 flex items-start gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Setlist name (e.g. Friday Gig)"
            className="w-full max-w-sm rounded-md border border-cem-elevated bg-cem-surface px-3 py-2 text-sm text-cem-text placeholder:text-cem-secondary focus:border-cem-amber focus:outline-hidden focus:ring-2 focus:ring-cem-amber focus:ring-offset-2 focus:ring-offset-transparent"
          />
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="rounded-md bg-cem-amber px-4 py-2 text-sm font-medium text-cem-base hover:bg-cem-amber/90 disabled:opacity-60"
          >
            {busy ? 'Creating…' : 'Create'}
          </button>
          <button
            type="button"
            onClick={() => setShowForm(false)}
            disabled={busy}
            className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
          >
            Cancel
          </button>
        </form>
      )}

      {error && (
        <p className="mt-3 rounded-md bg-cem-rose/10 px-3 py-2 text-sm text-cem-rose">{error}</p>
      )}

      {loading ? (
        <div className="mt-6 flex flex-col gap-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ) : setlists.length === 0 ? (
        <EmptyState
          title="No setlists yet"
          description="Create your first setlist above and add songs to it."
          action={
            <Button onClick={() => setShowForm(true)}>New Setlist</Button>
          }
        />
      ) : (
        <ul className="mt-4 divide-y divide-cem-elevated rounded-lg border border-cem-elevated bg-cem-surface shadow-xs">
          {setlists.map((setlist) => (
            <li key={setlist.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/setlists/${setlist.id}`}
                    className="text-sm font-medium text-cem-text hover:text-cem-amber"
                  >
                    {setlist.name}
                  </Link>
                  <span className="text-xs text-cem-secondary">
                    {setlist.itemIds.length} song{setlist.itemIds.length === 1 ? '' : 's'} · {setlist.durationLabel}
                  </span>
                  {setlist.visibility === 'shared' && (
                    <span className="rounded bg-cem-elevated px-1.5 py-0.5 text-xs font-medium text-cem-amber">
                      Shared
                    </span>
                  )}
                </div>
                {setlist.songs.length > 0 && (
                  <p className="mt-0.5 truncate text-xs text-cem-secondary">
                    {setlist.songs.map((s) => s.title).join(' · ')}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-3">
                <button
                  type="button"
                  onClick={() => handleDuplicate(setlist)}
                  className="text-xs font-medium text-cem-amber hover:underline"
                >
                  Duplicate
                </button>
                {setlist.isOwner && (
                  <button
                    type="button"
                    onClick={() => handleDelete(setlist)}
                    className="text-xs font-medium text-cem-rose hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={deletingSetlist !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete setlist"
        description={`Delete "${deleteTarget?.name}"? This cannot be undone.`}
        action="Delete"
        onAction={handleConfirmDelete}
        cancelLabel="Cancel"
      />
    </div>
  )
}