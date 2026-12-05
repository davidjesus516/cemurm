import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../../app/providers/useAuth.jsx'
import { useSetlists } from '../../../hooks/shared/useSetlists.js'
import { useSongs } from '../../../hooks/shared/useSongs.js'
import { useBandmates } from '../../../hooks/shared/useBandmates.js'
import { useSharedSetlist } from '../hooks/useSharedSetlist.js'
import * as setlistStore from '../../../data/repositories/setlists.js'
import { syncNotices, clearSyncNotices } from '../../../offline/drainer.js'
import { describeActivity } from '../../../domain/setlist/collab.js'
import { getProfile } from '../../../data/repositories/profiles.js'
import { formatDuration } from '../../../domain/library/duration.js'
import { buildSetlistFile, EXPORT_FORMATS } from '../../../domain/setlist/exporters/setlistFile.js'
import { orderedSongs } from '../../../domain/setlist/exporters/shared.js'
import { saveFile } from '../../../domain/setlist/exporters/saveFile.js'
import { recordExport } from '../../../data/repositories/exportHistory.js'
import {
  emailUrl,
  setlistDeepLink,
  shareMessage,
  shareSummary,
  telegramUrl,
  whatsappUrl,
} from '../../../domain/setlist/shareTargets.js'
import { createAudienceView, listAudienceViews, revokeAudienceView } from '../../../data/repositories/audienceView.js'
import { usePlanningCenter } from '../../../hooks/shared/usePlanningCenter.js'

export default function SetlistDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const { setlists, loading, refresh, refreshSilent, updateSetlist, addSong, removeSong, moveSong, setSongVersion, setMidiProgram } = useSetlists()
  const { songs: availableSongs, loading: songsLoading } = useSongs()
  const { active: bandmates } = useBandmates()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingName, setEditingName] = useState(false)
  const [name, setName] = useState('')
  const [showPicker, setShowPicker] = useState(false)
  const [busy, setBusy] = useState(false)
  const [exportFormat, setExportFormat] = useState('onsong')
  const [showShareMenu, setShowShareMenu] = useState(false)
  // T3 audience link: a token is a capability, so the page renders the links
  // that exist for this setlist — expiry, issuer, copy, revoke. State alone lost
  // the link on reload and left an editor-issued link invisible to the owner who
  // is accountable for it; the list is what makes revocation reachable.
  const [audienceLinks, setAudienceLinks] = useState([])
  // 2.2 collaboration surface (owner-only roster; RLS select_self caps
  // non-owners to their own row, which the UI never renders).
  const [collabs, setCollabs] = useState([])
  const [selected, setSelected] = useState([])
  const [transferTo, setTransferTo] = useState('')
  // 2.3 activity feed (R11): client-derived, newest first, broadcast-only.
  const [showActivity, setShowActivity] = useState(false)
  const [feed, setFeed] = useState([])
  const [myName, setMyName] = useState('Someone')

  useEffect(() => {
    if (!user) return
    getProfile(user.id)
      .then((profile) => setMyName(profile?.displayName || profile?.username || 'Someone'))
      .catch(() => {})
  }, [user])

  useEffect(() => {
    if (!showActivity || !id) return undefined
    return setlistStore.subscribeActivity(id, (payload) => {
      setFeed((prev) => [payload, ...prev])
    })
  }, [showActivity, id])

  // 2.6 (R7): drain-time notices ("removed before your sync") are persisted by
  // offlineSync.js — surface them on mount, on reconnect, and when a drain
  // finishes, then consume them so each is shown exactly once.
  useEffect(() => {
    if (!user) return undefined
    let stale = false
    const showNotices = async () => {
      const lines = await syncNotices(user.id)
      if (stale || lines.length === 0) return
      await clearSyncNotices(user.id)
      setNotice(lines.join(' '))
    }
    showNotices()
    window.addEventListener('online', showNotices)
    window.addEventListener('cemurm:sync-done', showNotices)
    return () => {
      stale = true
      window.removeEventListener('online', showNotices)
      window.removeEventListener('cemurm:sync-done', showNotices)
    }
  }, [user])

  const loadCollabs = useCallback(async () => {
    if (!user || !id) return
    try {
      setCollabs(await setlistStore.listCollaborators(user.id, id))
    } catch {
      // Non-owners fall back to their own RLS row; the manage UI is hidden.
    }
  }, [user, id])

  useEffect(() => {
    loadCollabs()
  }, [loadCollabs])

  // T3: the audience links the caller may see. RLS decides the scope (the owner
  // sees every link issued for the setlist, an editor sees the ones they minted),
  // so a failure here stays silent — it must not hide the setlist itself.
  const loadAudienceLinks = useCallback(async () => {
    if (!user || !id) return
    try {
      setAudienceLinks(await listAudienceViews(id))
    } catch {
      // The create and revoke controls report their own errors; a list failure
      // leaves the previous list on screen rather than blanking the page.
    }
  }, [user, id])

  useEffect(() => {
    loadAudienceLinks()
  }, [loadAudienceLinks])

  // 2.4 realtime (R2): live member edits land via postgres_changes → silent
  // refetch (<2s). The hook borrows THIS page's setlists refresh so remote
  // changes update the copy being rendered. 2.5 adds advisory locks + the
  // conflict toast (R3).
  const collab = useSharedSetlist(id, { actorName: myName, onRemoteChange: refreshSilent })

  // Derived: the hook already enriches each setlist with resolved songs + duration.
  const setlist = setlists.find((s) => s.id === id)

  // 4.7 deep-link target (Feed6): song-added / reorder rows land here as
  // `/setlists/:id?song=<songId>` — once the setlist + items are loaded,
  // scroll the row into view (centered) and flash a temporary highlight that
  // the timeout clears. The Activity panel is deliberately untouched
  // (two-surface decision). Guarded before the loading gates so this stays an
  // unconditional hook.
  const [searchParams] = useSearchParams()
  const deepLinkedSong = searchParams.get('song')
  const [highlightedSong, setHighlightedSong] = useState(null)
  const lastScrolledSong = useRef(null)
  // MIDI program input drafts (Hito 5 #56): the input is controlled per item
  // so typing isn't clobbered by realtime/shared refreshes; committed on blur.
  const [midiDrafts, setMidiDrafts] = useState({})
  // Hito 5 #78 (T8): Planning Center export surface — same hook Setlists.jsx
  // uses, so the connection row/plans stay in sync with Settings. The OnSong
  // export needs no hook (pure serializer + guarded download).
  const pco = usePlanningCenter()
  const [showPcoPicker, setShowPcoPicker] = useState(false)

  useEffect(() => {
    // Wait for BOTH gates to clear: until then the <ol> with the item rows is
    // not rendered, so the data-song-id selector would find nothing.
    if (loading || songsLoading || !setlist || !deepLinkedSong) return undefined
    if (!setlist.itemIds.includes(deepLinkedSong)) return undefined
    if (lastScrolledSong.current === deepLinkedSong) return undefined
    const el = document.querySelector(`[data-song-id="${deepLinkedSong}"]`)
    if (!el) return undefined
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedSong(deepLinkedSong)
    lastScrolledSong.current = deepLinkedSong
    const timer = setTimeout(() => setHighlightedSong(null), 2200)
    return () => clearTimeout(timer)
  }, [loading, songsLoading, setlist, deepLinkedSong])

  if (loading || songsLoading) return <p className="text-sm text-cem-secondary">Loading setlist…</p>

  if (!setlist) {
    return (
      <div>
        <p className="rounded-md bg-cem-rose/10 px-3 py-2 text-sm text-cem-rose">Setlist not found.</p>
        <Link to="/setlists" className="mt-4 inline-block text-sm font-medium text-cem-amber hover:underline">
          ← Back to setlists
        </Link>
      </div>
    )
  }

  const itemIds = setlist.itemIds
  const pickerSongs = availableSongs.filter((s) => !itemIds.includes(s.id))
  // Owner manage surface (2.2): bandmates not yet shared, and the accepted
  // subset eligible to take ownership (R9).
  const shareOptions = bandmates.filter((b) => !collabs.some((c) => c.userId === b.userId))
  const acceptedCollabs = collabs.filter((c) => !c.pending)

  // Emit a feed event and show it locally in the same step (Realtime never
  // echoes a broadcast back to its sender).
  function emitActivity(action) {
    setFeed((prev) => [setlistStore.broadcastActivity(setlist.id, action, myName), ...prev])
  }

  function handleMove(fromIndex, toIndex) {
    moveSong(setlist.id, fromIndex, toIndex)
      .then(() => emitActivity('reorder'))
      .catch((err) => setError(err.message))
  }

  function toggleTarget(bandmateId) {
    setSelected((prev) => (prev.includes(bandmateId)
      ? prev.filter((x) => x !== bandmateId)
      : [...prev, bandmateId]))
  }

  async function handleVisibility(visibility) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setlistStore.setVisibility(user.id, setlist.id, visibility)
      await refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleShare() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setlistStore.shareWithBandmates(user.id, setlist.id, selected)
      setSelected([])
      await refresh()
      await loadCollabs()
      emitActivity('share')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handlePermission(collab, canEdit) {
    setError('')
    setNotice('')
    try {
      await setlistStore.setCollaboratorPermission(user.id, setlist.id, collab.userId, canEdit)
      await loadCollabs()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRemoveCollaborator(collab) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const remaining = collabs.filter((c) => c.userId !== collab.userId).length
      await setlistStore.removeCollaborator(user.id, setlist.id, collab.userId)
      await loadCollabs()
      await refresh()
      setNotice(`${remaining} collaborator${remaining === 1 ? '' : 's'} remaining`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleTransfer() {
    const target = collabs.find((c) => c.userId === transferTo)
    if (!target) return
    const label = target.displayName || target.username
    if (!window.confirm(`Transfer ownership of "${setlist.name}" to ${label}?`)) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setlistStore.transferOwnership(user.id, setlist.id, target.userId)
      setTransferTo('')
      await refresh()
      await loadCollabs()
      emitActivity('transfer-ownership')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function saveName(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await updateSetlist(setlist.id, { name })
      setEditingName(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove(songId) {
    try {
      await removeSong(setlist.id, songId)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleAdd(songId) {
    setBusy(true)
    setError('')
    try {
      await addSong(setlist.id, songId)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Export: OnSong, ChordPro, ABC and the plain-text outline. The dispatcher
  // guards the DOM (node path returns { ok, filename, text }), so the browser
  // path just triggers the anchor download. PDF and MusicXML are absent on
  // purpose — no writer, and their charts are storage objects.
  //
  // T3: every export is recorded in the local history first, together with the
  // bytes the browser wrote. That is what makes "Download" work offline later
  // and what "Delete export" removes while keeping the row.
  async function handleExport() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      // Count what the file will actually contain, not how many items the
      // setlist has: a cross-org collaborator reads `setlist_items` but not
      // the org's `songs` (0016_org_repertoire_model.sql), so `orderedSongs`
      // skips every row and the file would be empty. Announcing
      // "Downloaded ... with 2 songs" over a 0-byte file was a lie.
      const written = orderedSongs(setlist, setlist.songs).length
      if (written === 0) {
        throw new Error(
          'None of this setlist’s songs are in your library, so there is nothing to export.',
        )
      }
      const file = buildSetlistFile(setlist, setlist.songs, exportFormat)
      saveFile({ filename: file.filename, mimeType: file.mimeType, body: file.text })
      if (user) {
        await recordExport(user.id, {
          setlistId: setlist.id,
          setlistName: setlist.name,
          format: exportFormat,
          file,
        })
      }
      setNotice(`Downloaded ${file.filename} with ${written} song${written === 1 ? '' : 's'} — saved to Export history`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Share targets — features/export-and-sharing.feature:55-131. The link is
  // the setlist route: who may open it is decided by `setlist_collaborators`,
  // not by the link. A self-granting link with an expiry is a later unit and
  // needs its own table (see odd/tasks/hito6-n3-product-slice.md).
  function shareOrigin() {
    return typeof window === 'undefined' ? '' : window.location.origin
  }

  async function handleCopyLink() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (!navigator.clipboard) throw new Error('This browser has no clipboard to write to.')
      await navigator.clipboard.writeText(setlistDeepLink(setlist, shareOrigin()))
      setNotice('Link copied to your clipboard.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // T3: issue an audience capability link. The URL is what a QR encodes; the
  // page it opens is /audience/:token, outside the auth guards.
  async function handleCreateAudienceLink() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await createAudienceView(setlist.id)
      await loadAudienceLinks()
      setNotice('Audience link created — anyone with it can read the setlist for 7 days.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleShareTarget(target) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const origin = shareOrigin()
      const link = setlistDeepLink(setlist, origin)
      const summary = shareSummary(setlist, setlist.songs)
      const message = shareMessage(setlist, setlist.songs, origin)

      if (target === 'native') {
        if (!navigator.share) throw new Error('This browser has no share sheet.')
        await navigator.share({ title: String(setlist.name || 'Setlist'), text: summary, url: link })
        setNotice('Shared.')
      } else if (target === 'whatsapp') {
        window.open(whatsappUrl(message), '_blank', 'noopener,noreferrer')
        setNotice('Opened WhatsApp with the setlist summary.')
      } else if (target === 'telegram') {
        window.open(telegramUrl(summary, link), '_blank', 'noopener,noreferrer')
        setNotice('Opened Telegram with the setlist summary.')
      } else if (target === 'email') {
        window.location.href = emailUrl({
          subject: `Rehearsal Setlist — ${setlist.name}`,
          body: message,
        })
        setNotice('Opened your email client with the setlist summary.')
      }
    } catch (err) {
      // A cancelled share sheet is not a failure: dismiss silently.
      if (err?.name === 'AbortError') return
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeAudienceLink(token) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await revokeAudienceView(token)
      // Re-read instead of splicing the row out locally: the DELETE policy is the
      // authority on what was actually removed, and a second device may have
      // issued or revoked another link in the meantime.
      await loadAudienceLinks()
      setNotice('Audience link revoked.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyAudienceLink(token) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/audience/${token}`)
      setNotice('Audience link copied.')
    } catch {
      setError('Could not copy the link — select it and copy manually.')
    }
  }

  function togglePcoPicker() {
    const next = !showPcoPicker
    setShowPcoPicker(next)
    // Lazy plan fetch on first open (never on mount — keep the page light).
    if (next && pco.plans.length === 0 && pco.state !== 'working') {
      pco.loadPlans()
    }
  }

  async function handleExportToPlan(planId) {
    const plan = pco.plans.find((pl) => pl.id === planId)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await pco.exportToPlan(planId, setlist.songs)
      if (res?.ok) {
        setNotice(`Pushed ${res.pushed} song${res.pushed === 1 ? '' : 's'} to ${plan?.name || 'plan'}`)
        setShowPcoPicker(false)
      } else if (pco.connection?.status === 'revoked') {
        // S13: the connection changed under us — surface the gate message.
        setError('integration revoked — reconnect in Settings')
      } else if (!pco.online) {
        setError('offline')
      } else {
        setError('Could not push the setlist to Planning Center.')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const pcoConnected = pco.connection?.status === 'connected'
  const pcoRevoked = pco.connection?.status === 'revoked'

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/setlists" className="text-sm font-medium text-cem-amber hover:underline">
        ← Back to setlists
      </Link>

      {error && (
        <p className="mt-3 rounded-md bg-cem-rose/10 px-3 py-2 text-sm text-cem-rose">{error}</p>
      )}

      {notice && (
        <p className="mt-3 rounded-md bg-cem-amber/10 px-3 py-2 text-sm text-cem-amber">{notice}</p>
      )}

      {/* T3 audience links: a token is the whole permission, so every live link
          is listed with its expiry and issuer, and each can be copied or
          revoked. Revoking is a row delete (0049) — there is no "disabled" state
          to drift out of sync. An editor-issued link is visible to the owner
          here because the select policy is scoped to the setlist. */}
      {(setlist.canEdit || audienceLinks.length > 0) && (
        <div className="mt-3 rounded-md border border-cem-elevated bg-cem-surface px-3 py-2">
          <p className="text-sm font-medium text-cem-text">Audience links</p>
          <p className="mt-1 text-xs text-cem-secondary">
            Anyone with a link reads the song titles and performance times. No chords, no notes,
            no editing controls.
          </p>
          {audienceLinks.length === 0 ? (
            <p className="mt-2 text-xs text-cem-secondary">No audience links yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-cem-elevated">
              {audienceLinks.map((link) => (
                <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="break-all font-mono text-xs text-cem-secondary">
                      {`${window.location.origin}/audience/${link.token}`}
                    </p>
                    <p className="mt-1 text-xs text-cem-secondary">
                      {link.expired
                        ? 'Expired'
                        : `Expires ${new Date(link.expiresAt).toLocaleDateString()}`}
                      {link.issuedBy ? ` · issued by ${link.issuedBy}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyAudienceLink(link.token)}
                      disabled={busy}
                      className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
                    >
                      Copy link
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevokeAudienceLink(link.token)}
                      disabled={busy}
                      className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-secondary-elevated hover:bg-cem-elevated disabled:opacity-60"
                    >
                      Revoke
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 2.5 conflict toast (R3): a write landed on the song I am editing. */}
      {collab.conflict && (
        <div className="mt-3 rounded-md border border-cem-rose bg-cem-rose/10 px-3 py-2 text-sm text-cem-text">
          <p className="font-medium text-cem-rose">This song changed on the server while you were editing it.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={collab.keepMyChanges}
              className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated"
            >
              Keep my changes
            </button>
            <button
              type="button"
              onClick={collab.acceptServerVersion}
              className="rounded-md bg-cem-rose px-3 py-1 text-xs font-medium text-cem-base hover:bg-cem-rose/90"
            >
              Accept server version
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-4">
        {editingName ? (
          <form onSubmit={saveName} className="flex items-start gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-cem-elevated bg-cem-surface px-3 py-1.5 text-lg font-bold text-cem-text focus:border-cem-amber focus:outline-hidden focus:ring-2 focus:ring-cem-amber focus:ring-offset-2 focus:ring-offset-transparent"
            />
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="rounded-md bg-cem-amber px-3 py-1.5 text-sm font-medium text-cem-base hover:bg-cem-amber/90 disabled:opacity-60"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditingName(false)}
              disabled={busy}
              className="rounded-md border border-cem-elevated px-3 py-1.5 text-sm font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
            >
              Cancel
            </button>
          </form>
        ) : (
          <h1 className="text-2xl font-bold text-cem-text">{setlist.name}</h1>
        )}
        {!editingName && setlist.isOwner && (
          <button
            type="button"
            onClick={() => { setName(setlist.name); setEditingName(true) }}
            className="rounded-md border border-cem-elevated px-3 py-1.5 text-sm font-medium text-cem-text hover:bg-cem-elevated"
          >
            Rename
          </button>
        )}
      </div>

      <p className="mt-2 text-sm text-cem-secondary">
        {setlist.durationLabel === '—'
          ? 'Unknown durations'
          : `Estimated duration: ${setlist.durationLabel}`}
        {' '}· {itemIds.length} song{itemIds.length === 1 ? '' : 's'}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        {setlist.visibility === 'shared' && (
          <span className="rounded bg-cem-elevated px-1.5 py-0.5 text-xs font-medium text-cem-amber">
            Shared
          </span>
        )}
        {!setlist.isOwner && !setlist.canEdit && (
          <span className="rounded bg-cem-elevated px-1.5 py-0.5 text-xs font-medium text-cem-amber">
            View only
          </span>
        )}
        {setlist.isOwner && (
          <label className="flex items-center gap-2 text-sm text-cem-secondary">
            <span>Visibility</span>
            <select
              value={setlist.visibility}
              onChange={(e) => handleVisibility(e.target.value)}
              disabled={busy}
              className="rounded-md border border-cem-elevated bg-cem-surface px-2 py-1 text-sm text-cem-text focus:border-cem-amber focus:outline-hidden disabled:opacity-60"
            >
              <option value="private">Private</option>
              <option value="shared">Shared with band</option>
              <option value="public">Public</option>
            </select>
          </label>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          to={`/setlists/${setlist.id}/stage`}
          className="rounded-md border border-cem-amber px-4 py-2 text-sm font-medium text-cem-amber hover:bg-cem-amber/10"
        >
          ▶ Stage Mode
        </Link>
        {/* T8 exports: the format menu covers OnSong, ChordPro, ABC and the
            plain-text outline with ≥1 song; Planning Center only when the
            integration is connected (S17 — the push serializes order + agreed
            keys, never projections/annotations). */}
        {itemIds.length > 0 && (
          <span className="flex items-center gap-2">
            <label htmlFor="setlist-export-format" className="text-sm text-cem-secondary">
              Export
            </label>
            <select
              id="setlist-export-format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              disabled={busy}
              className="rounded-md border border-cem-elevated bg-cem-surface px-2 py-1 text-sm text-cem-text focus:border-cem-amber focus:outline-hidden disabled:opacity-60"
            >
              {EXPORT_FORMATS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExport}
              disabled={busy}
              className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
            >
              Download
            </button>
          </span>
        )}
        {itemIds.length > 0 && (
          <button
            type="button"
            onClick={() => setShowShareMenu((v) => !v)}
            disabled={busy}
            className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
          >
            {showShareMenu ? 'Hide share' : 'Share'}
          </button>
        )}
        {showShareMenu && (
          <div className="mt-3 w-full rounded-lg border border-cem-elevated bg-cem-surface p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-cem-text">Share this setlist</h2>
            <p className="mt-2 text-xs text-cem-secondary">
              The link opens the setlist for the people you share it with — bandmates can read or
              edit according to the access you already gave them.
            </p>
            {acceptedCollabs.length === 0 && (
              <p className="mt-2 text-xs text-cem-amber">
                Nobody else can open this link yet: add your bandmates as collaborators before you
                share it, or they will land on &quot;Setlist not found&quot;.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={busy}
                className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
              >
                Copy link
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() => handleShareTarget('native')}
                  disabled={busy}
                  className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
                >
                  Share via device
                </button>
              )}
              <button
                type="button"
                onClick={() => handleShareTarget('whatsapp')}
                disabled={busy}
                className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
              >
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => handleShareTarget('telegram')}
                disabled={busy}
                className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
              >
                Telegram
              </button>
              <button
                type="button"
                onClick={() => handleShareTarget('email')}
                disabled={busy}
                className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
              >
                Email
              </button>
            </div>
          </div>
        )}
        {setlist.canEdit && (
          <button
            type="button"
            onClick={handleCreateAudienceLink}
            disabled={busy}
            className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
          >
            New audience link
          </button>
        )}
        {pcoConnected && itemIds.length > 0 && (
          <button
            type="button"
            onClick={togglePcoPicker}
            disabled={busy}
            className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
          >
            {showPcoPicker ? 'Hide plan picker' : 'Export to Planning Center'}
          </button>
        )}
        {setlist.canEdit && (
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            className="rounded-md bg-cem-amber px-4 py-2 text-sm font-medium text-cem-base hover:bg-cem-amber/90"
          >
            {showPicker ? 'Hide picker' : 'Add Song'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowActivity((v) => !v)}
          className="rounded-md border border-cem-elevated px-4 py-2 text-sm font-medium text-cem-text hover:bg-cem-elevated"
        >
          {showActivity ? 'Hide activity' : 'Activity'}
        </button>
      </div>

      {showPcoPicker && (
        <div className="mt-3 rounded-lg border border-cem-elevated bg-cem-surface p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-cem-text">Export to Planning Center</h2>
          {pcoRevoked ? (
            // S13: revoked — the push surface says why; reconnect lives in
            // Settings, exactly like the Setlists import surface.
            <p className="mt-2 text-sm text-cem-rose">
              integration revoked — reconnect in Settings
            </p>
          ) : pco.state === 'working' ? (
            <p className="mt-2 text-sm text-cem-secondary">Loading plans…</p>
          ) : pco.plans.length === 0 ? (
            <p className="mt-2 text-sm text-cem-secondary">No plans available.</p>
          ) : (
            <ul className="mt-2 divide-y divide-cem-elevated">
              {pco.plans.map((plan) => (
                <li key={plan.id} className="flex items-center justify-between py-2">
                  <span className="text-sm text-cem-text">{plan.name}</span>
                  <button
                    type="button"
                    onClick={() => handleExportToPlan(plan.id)}
                    disabled={busy || pco.state === 'working'}
                    className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
                  >
                    Push
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 border-t border-cem-elevated pt-2 text-xs text-cem-secondary">
            Pushes songs in setlist order with agreed keys only — no projections or annotations.
          </p>
        </div>
      )}

      {showActivity && (
        <div className="mt-4 rounded-lg border border-cem-elevated bg-cem-surface p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-cem-text">Activity</h2>
          {feed.length === 0 ? (
            <p className="mt-2 text-xs text-cem-secondary">No activity recorded yet.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {feed.map((event) => (
                <li
                  key={`${event.ts}-${event.action}-${event.actor}`}
                  className="flex items-baseline justify-between gap-3 text-sm text-cem-text"
                >
                  <span>{describeActivity(event)}</span>
                  <span className="shrink-0 text-xs text-cem-secondary">
                    {new Date(event.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {setlist.canEdit && showPicker && (
        <div className="mt-3 rounded-lg border border-cem-elevated bg-cem-surface p-4 shadow-xs">
          <h2 className="mb-2 text-sm font-semibold text-cem-text">Add from repertoire</h2>
          {pickerSongs.length === 0 ? (
            <p className="text-sm text-cem-secondary">No more songs in your repertoire.</p>
          ) : (
            <ul className="divide-y divide-cem-elevated">
              {pickerSongs.map((song) => (
                <li key={song.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="text-sm font-medium text-cem-text">{song.title}</span>
                    {song.key && <span className="ml-2 text-xs text-cem-secondary">{song.key}</span>}
                    {song.status === 'draft' && (
                      <span className="ml-2 text-xs text-cem-amber">(draft — chart incomplete)</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdd(song.id)}
                    disabled={busy}
                    className="rounded-md border border-cem-elevated px-3 py-1 text-xs font-medium text-cem-text hover:bg-cem-elevated disabled:opacity-60"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {setlist.isOwner && (
        <div className="mt-4 rounded-lg border border-cem-elevated bg-cem-surface p-4 shadow-xs">
          <h2 className="text-sm font-semibold text-cem-text">Collaboration</h2>

          <div className="mt-2">
            <h3 className="text-xs font-medium text-cem-secondary">Share with bandmates</h3>
            {shareOptions.length === 0 ? (
              <p className="mt-1 text-xs text-cem-secondary">All bandmates are already collaborators.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {shareOptions.map((bandmate) => (
                  <li key={bandmate.userId}>
                    <label className="flex items-center gap-2 text-sm text-cem-text">
                      <input
                        type="checkbox"
                        checked={selected.includes(bandmate.userId)}
                        onChange={() => toggleTarget(bandmate.userId)}
                        disabled={busy}
                      />
                      {bandmate.profile?.displayName || bandmate.profile?.username || 'Bandmate'}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={handleShare}
              disabled={busy || selected.length === 0}
              className="mt-2 rounded-md bg-cem-amber px-3 py-1 text-xs font-medium text-cem-base hover:bg-cem-amber/90 disabled:opacity-60"
            >
              Share selected
            </button>
          </div>

          <div className="mt-3 border-t border-cem-elevated pt-2">
            <h3 className="text-xs font-medium text-cem-secondary">Collaborators</h3>
            {collabs.length === 0 ? (
              <p className="mt-1 text-xs text-cem-secondary">No collaborators yet.</p>
            ) : (
              <ul className="mt-1 divide-y divide-cem-elevated">
                {collabs.map((collab) => (
                  <li key={collab.userId} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-sm text-cem-text">
                      {collab.displayName || collab.username || 'Collaborator'}
                    </span>
                    {collab.pending ? (
                      <span className="text-xs text-cem-secondary">Invited</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <select
                          value={collab.canEdit ? 'edit' : 'view'}
                          onChange={(e) => handlePermission(collab, e.target.value === 'edit')}
                          className="rounded border border-cem-elevated bg-cem-surface px-1.5 py-0.5 text-xs text-cem-text focus:border-cem-amber focus:outline-hidden"
                        >
                          <option value="edit">Can edit</option>
                          <option value="view">View only</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveCollaborator(collab)}
                          disabled={busy}
                          className="text-xs font-medium text-cem-rose hover:underline disabled:opacity-60"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3 border-t border-cem-elevated pt-2">
            <h3 className="text-xs font-medium text-cem-secondary">Transfer ownership</h3>
            {acceptedCollabs.length === 0 ? (
              <p className="mt-1 text-xs text-cem-secondary">No accepted collaborators to transfer to.</p>
            ) : (
              <div className="mt-1 flex items-center gap-2">
                <select
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  disabled={busy}
                  className="rounded border border-cem-elevated bg-cem-surface px-1.5 py-0.5 text-xs text-cem-text focus:border-cem-amber focus:outline-hidden disabled:opacity-60"
                >
                  <option value="">Choose…</option>
                  {acceptedCollabs.map((collab) => (
                    <option key={collab.userId} value={collab.userId}>
                      {collab.displayName || collab.username || 'Collaborator'}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleTransfer}
                  disabled={busy || !transferTo}
                  className="rounded-md border border-cem-rose px-3 py-1 text-xs font-medium text-cem-rose hover:bg-cem-rose/10 disabled:opacity-60"
                >
                  Transfer ownership
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {itemIds.length === 0 ? (
        <p className="mt-6 text-sm text-cem-secondary">No songs in this setlist yet. Add one above.</p>
      ) : (
        <ol className="mt-4 divide-y divide-cem-elevated rounded-lg border border-cem-elevated bg-cem-surface shadow-xs">
          {itemIds.map((songId, index) => {
            const song = setlist.songs.find((s) => s.id === songId)
            const lock = collab.locks[songId]
            const lockedByOther = lock && lock.userId !== user.id
            return (
              <li
                key={songId}
                data-song-id={songId}
                className={`flex items-center justify-between px-4 py-3 ${
                  highlightedSong === songId ? 'bg-cem-amber/20' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-5 text-right text-xs text-cem-secondary">{index + 1}.</span>
                  <div>
                    <span className="text-sm font-medium text-cem-text">{song?.title || '(missing song)'}</span>
                    {song && (
                      <span className="ml-2 text-xs text-cem-secondary">
                        {[song.key, song.durationSeconds && formatDuration(song.durationSeconds)]
                          .filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {/* S12 (Hito 5 #78): a song with NO chart at all surfaces its
                        risk inline — works for ANY empty song (Planning Center
                        plan imports and plain drafts alike), no import-specific
                        tracking needed: the flag is derived from the song state. */}
                    {song && !song.body && !song.isPdf && (
                      <span className="ml-2 text-xs font-medium text-cem-amber">
                        Missing chart — add or import
                      </span>
                    )}
                    {song && setlist.versionIds?.[songId] && (
                      <span className="ml-2 text-xs font-medium text-cem-amber">
                        {song.versions.find((v) => v.id === setlist.versionIds[songId])?.name || ''}
                      </span>
                    )}
                    {/* 3.5: record the chosen version on the setlist item ('' = picker default) */}
                    {song?.versions?.length > 1 && (
                      <select
                        value={setlist.versionIds?.[songId] || ''}
                        onChange={(e) => {
                          // 2.5: the change commits the edit — release the lock
                          // BEFORE the write so my own realtime event (which
                          // carries no actor) cannot fire a self-conflict toast.
                          collab.releaseLock(songId)
                          setSongVersion(setlist.id, songId, e.target.value || null)
                            .catch((err) => setError(err.message))
                        }}
                        onFocus={() => { if (setlist.canEdit) collab.acquireLock(songId) }}
                        onBlur={() => { if (setlist.canEdit) collab.releaseLock(songId) }}
                        disabled={lockedByOther}
                        title={lockedByOther ? `Being edited by ${lock.actor || 'another member'}` : 'Version (Default = the picker default)'}
                        className="mt-1 block rounded border border-cem-elevated bg-cem-surface px-1.5 py-0.5 text-xs text-cem-text focus:border-cem-amber focus:outline-hidden disabled:opacity-60"
                      >
                        <option value="">Default (latest)</option>
                        {song.versions.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name || `Version ${v.number || ''}`}
                          </option>
                        ))}
                      </select>
                    )}
                    {/* Hito 5 #56: optional Program Change (0-127) sent by Stage
                        Mode when this song becomes current; empty = No patch.
                        Committed on blur (or Enter), same collab lock as the
                        version picker. */}
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="127"
                        placeholder="No patch"
                        value={midiDrafts[songId] ?? setlist.midiPrograms?.[songId] ?? ''}
                        onChange={(e) => setMidiDrafts((d) => ({ ...d, [songId]: e.target.value }))}
                        onFocus={() => {
                          if (setlist.canEdit) collab.acquireLock(songId)
                        }}
                        onBlur={() => {
                          if (!setlist.canEdit) return
                          collab.releaseLock(songId)
                          const raw = midiDrafts[songId]
                          if (raw === undefined) return
                          setMidiProgram(setlist.id, songId, raw === '' ? null : raw)
                            .then(() => setMidiDrafts((d) => ({ ...d, [songId]: undefined })))
                            .catch((err) => setError(err.message))
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                        disabled={lockedByOther || !setlist.canEdit}
                        title={
                          lockedByOther
                            ? `Being edited by ${lock.actor || 'another member'}`
                            : 'MIDI Program Change (0-127); empty = No patch'
                        }
                        className="w-20 rounded border border-cem-elevated bg-cem-surface px-1.5 py-0.5 text-xs text-cem-text focus:border-cem-amber focus:outline-hidden disabled:opacity-60"
                      />
                      <span className="text-xs text-cem-secondary">MIDI</span>
                    </div>
                  </div>
                </div>
                {setlist.canEdit && !lockedByOther && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMove(index, 0)}
                      disabled={index === 0}
                      title="Move to top"
                      className="rounded border border-cem-elevated px-2 py-0.5 text-xs text-cem-secondary-elevated hover:bg-cem-elevated disabled:opacity-40"
                    >
                      ↑ top
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(index, index - 1)}
                      disabled={index === 0}
                      title="Move up"
                      className="rounded border border-cem-elevated px-2 py-0.5 text-xs text-cem-secondary-elevated hover:bg-cem-elevated disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(index, index + 1)}
                      disabled={index === itemIds.length - 1}
                      title="Move down"
                      className="rounded border border-cem-elevated px-2 py-0.5 text-xs text-cem-secondary-elevated hover:bg-cem-elevated disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(songId)}
                      className="ml-1 text-xs font-medium text-cem-rose hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {setlist.canEdit && lockedByOther && (
                  <p className="shrink-0 text-xs text-cem-amber">
                    {song?.title || 'This song'} is being edited by {lock.actor || 'a bandmate'}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
