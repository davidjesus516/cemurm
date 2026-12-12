import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../app/providers/useAuth.jsx'
import { useSongs } from '../../../hooks/shared/useSongs.js'
import { useSongImports } from '../hooks/useSongImports.js'
import { applySuggestions, suggestEnrichment } from '../../../data/repositories/enrichments.js'
import { computeReadiness } from '../../../domain/chart/readiness.js'
import { formatDuration } from '../../../domain/library/duration.js'
import { filterSongs, matchedChords, parseTempoRange, songMatchesKey } from '../../../domain/library/search.js'
import SongForm from '../components/SongForm.jsx'
import ImportQueue from '../components/ImportQueue.jsx'
import ImportUrlDialog from '../components/ImportUrlDialog.jsx'
import { StatusBadge } from '@/components/ui/status-badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'

export default function Songs() {
  const { user } = useAuth()
  const [retiredView, setRetiredView] = useState(false)
  const { songs, loading, addSong, updateSong, deleteSong, retireSong, reactivateSong, refresh } = useSongs({ retired: retiredView })
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirmKind, setConfirmKind] = useState(null)
  const [confirmSong, setConfirmSong] = useState(null)
  const [search, setSearch] = useState('')
  const [keyFilter, setKeyFilter] = useState('')
  const [tempo, setTempo] = useState('')
  const [tempoRange, setTempoRange] = useState(null)
  const [error, setError] = useState('')

  // Hito 5 #78: import review queue + URL import handoff (S14/S15 — the
  // dialog hands title/artist to the New Song form, never downloads content).
  const importRef = useRef(null)
  const [showImport, setShowImport] = useState(false)
  const [showUrlImport, setShowUrlImport] = useState(false)
  const [urlPrefill, setUrlPrefill] = useState(null)
  const imports = useSongImports({ onImported: refresh })

  // ponytail: filter the full active list client-side with the pure helpers;
  // songs.searchSongs stays as the future Supabase surface. Fine under the
  // 500-song cap — server-side composition is chunk C8+ territory.
  const filtersActive = Boolean(search.trim() || keyFilter || tempoRange)
  const visible = filterSongs(songs, { query: search, key: keyFilter, tempo: tempoRange })
  const keys = [...new Set(songs.map((s) => s.key).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const keyCount = songs.filter((s) => songMatchesKey(s, keyFilter)).length

  function handleSearch(e) {
    setSearch(e.target.value)
  }

  function handleTempo(e) {
    const val = e.target.value
    setTempo(val)
    // Invalid input is ignored — keep the previous valid range (or none).
    const range = parseTempoRange(val)
    if (val.trim() === '' || range) setTempoRange(range)
  }

  async function handleAdd(payload) {
    // #78 (S1): declared metadata rides addSong's meta (songs columns); the
    // song is created FIRST so accepted genre/year provenance rows (source
    // 'musicbrainz') can reference its id — best-effort, never blocking.
    const created = await addSong({
      ...payload,
      meta: {
        artist: payload.artist || null,
        genre: payload.genre || null,
        year: payload.year ?? null,
      },
    })
    const mb = payload.musicBrainzAccepted
    if (mb && (mb.genre || mb.year != null) && user?.id) {
      try {
        const rows = await suggestEnrichment(
          user.id,
          created.id,
          { genre: mb.genre || '', year: mb.year ?? null },
          'musicbrainz',
        )
        if (rows.length) await applySuggestions(user.id, created.id, rows)
      } catch {
        // Provenance rows are best-effort — the song itself already exists.
      }
    }
    setShowForm(false)
    setUrlPrefill(null)
  }

  // S14/S15 handoff: the URL dialog prefills the NEW song form and closes
  // itself; the form's initial values come from the URL slug (metadata only).
  function handleUrlPrefill(initial) {
    setEditing(null)
    setUrlPrefill(initial)
    setShowForm(true)
    setShowUrlImport(false)
    setError('')
  }

  function startEdit(song) {
    setEditing(song)
    setShowForm(false)
  }

  async function handleUpdate(payload) {
    await updateSong(editing.id, payload)
    setEditing(null)
  }

  async function handleDelete(song) {
    setConfirmKind('delete')
    setConfirmSong(song)
  }

  async function handleRetire(song) {
    setConfirmKind('retire')
    setConfirmSong(song)
  }

  async function handleConfirm() {
    if (!confirmSong) return
    if (confirmKind === 'delete') {
      await deleteSong(confirmSong.id)
    } else if (confirmKind === 'retire') {
      await retireSong(confirmSong.id)
    }
    setConfirmKind(null)
    setConfirmSong(null)
  }

  async function handleReactivate(song) {
    await reactivateSong(song.id)
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-cem-text">Repertoire</h1>
        <div className="flex items-center gap-2">
          {!showForm && !editing && (
            <button
              type="button"
              onClick={() => { setShowForm(true); setError(''); setUrlPrefill(null) }}
              className="rounded-md bg-cem-amber px-4 py-2 text-sm font-medium text-cem-base hover:bg-cem-amber/90"
            >
              Add Song
            </button>
          )}
          <input
            ref={importRef}
            type="file"
            multiple
            accept=".chordpro,.cho,.onsong,.txt,.crd"
            className="hidden"
            onChange={(e) => {
              imports.addFiles(e.target.files)
              setShowImport(true)
              setError('')
              e.target.value = ''
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="rounded-md bg-cem-surface px-4 py-2 text-sm font-medium text-cem-text ring-1 ring-cem-elevated hover:bg-cem-elevated"
          >
            Import files…
          </button>
          <button
            type="button"
            onClick={() => { setShowUrlImport(true); setError('') }}
            className="rounded-md bg-cem-surface px-4 py-2 text-sm font-medium text-cem-text ring-1 ring-cem-elevated hover:bg-cem-elevated"
          >
            Import from URL
          </button>
        </div>
      </div>

      {imports.error && (
        <p className="mt-3 rounded-md bg-cem-rose/10 px-3 py-2 text-sm text-cem-rose">{imports.error}</p>
      )}

      {showImport && (
        <ImportQueue
          entries={imports.entries}
          onApprove={imports.approve}
          onDiscard={imports.discard}
          onDecision={imports.setDecision}
          onConflictChange={imports.setConflict}
          onLicenseChange={imports.setLicense}
          onConfirmLicense={imports.confirmLicense}
          onAddFiles={imports.addFiles}
        />
      )}

      {/* T7: URL metadata dialog — chord-site refusal (exact S15 message) and
          metadata-only prefill; NEVER fetches the pasted page. */}
      {showUrlImport && (
        <ImportUrlDialog
          onClose={() => setShowUrlImport(false)}
          onPrefill={handleUrlPrefill}
        />
      )}

      {/* Active / Retired toggle */}
      <div className="mt-4 flex gap-1 rounded-md border border-cem-elevated p-0.5" style={{ width: 'fit-content' }}>
        <button
          type="button"
          onClick={() => setRetiredView(false)}
          className={`rounded px-3 py-1 text-sm font-medium ${!retiredView ? 'bg-cem-amber text-cem-base' : 'text-cem-secondary-elevated hover:bg-cem-elevated'}`}
        >
          Active
        </button>
        <button
          type="button"
          onClick={() => setRetiredView(true)}
          className={`rounded px-3 py-1 text-sm font-medium ${retiredView ? 'bg-cem-amber text-cem-base' : 'text-cem-secondary-elevated hover:bg-cem-elevated'}`}
        >
          Retired
        </button>
      </div>

      {!retiredView && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={handleSearch}
            placeholder="Search by title or chord…"
            className="w-full max-w-md rounded-md border border-cem-elevated bg-cem-surface px-3 py-2 text-sm text-cem-text placeholder:text-cem-secondary focus:border-cem-amber focus:outline-hidden focus:ring-2 focus:ring-cem-amber focus:ring-offset-2 focus:ring-offset-transparent"
          />
          <select
            value={keyFilter}
            onChange={(e) => setKeyFilter(e.target.value)}
            className="rounded-md border border-cem-elevated bg-cem-surface px-3 py-2 text-sm text-cem-text focus:border-cem-amber focus:outline-hidden focus:ring-2 focus:ring-cem-amber focus:ring-offset-2 focus:ring-offset-transparent"
          >
            <option value="">All keys</option>
            {keys.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <input
            type="text"
            value={tempo}
            onChange={handleTempo}
            placeholder="Tempo range, e.g. 70-100"
            className="w-44 rounded-md border border-cem-elevated bg-cem-surface px-3 py-2 text-sm text-cem-text placeholder:text-cem-secondary focus:border-cem-amber focus:outline-hidden focus:ring-2 focus:ring-cem-amber focus:ring-offset-2 focus:ring-offset-transparent"
          />
          {keyFilter && (
            <span className="rounded-md bg-cem-amber/10 px-2 py-1 text-xs font-medium text-cem-amber">
              {keyCount} songs in {keyFilter}
            </span>
          )}
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-md bg-cem-rose/10 px-3 py-2 text-sm text-cem-rose">{error}</p>
      )}

      {showForm && (
        <div className="mt-4">
          <h2 className="mb-2 text-lg font-semibold text-cem-text">New Song</h2>
          <SongForm
            initial={urlPrefill || undefined}
            onSubmit={handleAdd}
            onCancel={() => { setShowForm(false); setUrlPrefill(null) }}
            submitLabel="Add Song"
          />
        </div>
      )}

      {editing && (
        <div className="mt-4">
          <h2 className="mb-2 text-lg font-semibold text-cem-text">Edit Song</h2>
          <SongForm initial={editing} onSubmit={handleUpdate} onCancel={() => setEditing(null)} submitLabel="Save Changes" />
        </div>
      )}

      {loading ? (
        <div className="mt-6 flex flex-col gap-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          title={retiredView ? 'No retired songs.' : filtersActive ? 'No results — try adjusting your filters.' : 'No songs yet.'}
          description={
            retiredView || filtersActive
              ? undefined
              : 'Create your first song above and add it to your repertoire.'
          }
          action={
            <Button onClick={() => { setShowForm(true); setError(''); setUrlPrefill(null) }}>
              Add Song
            </Button>
          }
        />
      ) : (
        <ul className="mt-4 divide-y divide-cem-elevated rounded-lg border border-cem-elevated bg-cem-surface shadow-xs">
          {visible.map((song) => {
            const matched = matchedChords(song, search)
            return (
              <li key={song.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <Link
                    to={`/songs/${song.id}`}
                    className="text-sm font-medium text-cem-text hover:text-cem-amber"
                  >
                    {song.title}
                  </Link>
                  <StatusBadge status={song.status} className="ml-2" />
                  {matched.length > 0 && (
                    <span className="ml-2 inline-block rounded-full bg-cem-amber/10 px-2 py-0.5 text-xs font-medium text-cem-amber">
                      matched chord: {matched.join(', ')}
                    </span>
                  )}
                  {song.key && <span className="ml-2 text-xs text-cem-secondary">{song.key}</span>}
                  {song.bpm && <span className="ml-2 text-xs text-cem-secondary">{song.bpm} BPM</span>}
                  {song.durationSeconds && <span className="ml-2 text-xs text-cem-secondary">{formatDuration(song.durationSeconds)}</span>}
                  {song.hasChordChart && <span className="ml-2 text-xs text-cem-amber">♫</span>}
                  {song.status === 'draft' && !retiredView && (
                    <p className="mt-0.5 text-xs text-cem-amber">{computeReadiness(song).reason}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  {retiredView ? (
                    <button
                      type="button"
                      onClick={() => handleReactivate(song)}
                      className="text-xs font-medium text-cem-emerald hover:underline"
                    >
                      Reactivate
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(song)}
                        className="text-xs font-medium text-cem-amber hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRetire(song)}
                        className="text-xs font-medium text-cem-secondary hover:underline"
                      >
                        Retire
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(song)}
                    className="text-xs font-medium text-cem-rose hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {confirmSong && (
        <ConfirmDialog
          open
          onOpenChange={() => {
            setConfirmKind(null)
            setConfirmSong(null)
          }}
          title={confirmKind === 'delete' ? 'Delete song' : 'Retire song'}
          description={
            confirmKind === 'delete'
              ? `Delete "${confirmSong.title}"? This cannot be undone.`
              : `Retire "${confirmSong.title}"? It won't appear in the active list.`
          }
          action={confirmKind === 'delete' ? 'Delete' : 'Retire'}
          cancelLabel="Cancel"
          onAction={handleConfirm}
        />
      )}
    </div>
  )
}
