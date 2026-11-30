/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpToLine, GripVertical, Pin, X } from 'lucide-react'
import {
  DEFAULT_HOME_LAYOUT,
  canMoveWidget,
  canMoveWidgetToTop,
  moveWidget,
  normalizeHomeLayout,
  pinWidget,
  reorderWidget,
  toggleWidget,
  visibleKeys,
  widgetByKey,
} from '../homeWidgets.js'

// Tier 1 surface: a sheet on a phone, a small dialog on a wider screen. It owns
// no state — every control hands Home a new layout, which Home persists — so
// the sheet cannot drift from what the dashboard shows behind it.

// `secondary-elevated`, not `secondary`: these buttons paint `hover:bg-cem-elevated`
// behind the icon, and secondary only reaches 4.04:1 on that fill.
const ROW_BUTTON =
  'flex size-11 shrink-0 items-center justify-center rounded-cem-sm text-cem-secondary-elevated outline-none transition-colors duration-150 hover:bg-cem-elevated hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:scale-[0.97]'

// The same weight and hit area as ROW_BUTTON, but a disabled move greys out
// instead of disappearing: the control keeps its place, so the row's layout
// does not shift as an element reaches the top or the bottom.
const MOVE_BUTTON =
  'flex size-11 shrink-0 items-center justify-center rounded-cem-sm text-cem-secondary-elevated outline-none transition-colors duration-150 hover:bg-cem-elevated hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40'

// Everything inside the panel that can hold focus. The scrim is deliberately
// outside it and tabIndex -1, so Tab never lands on "close" twice.
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function EditorRow({
  layout,
  keyName,
  onChange,
  onHide,
  onDragStart,
  onDragMove,
  onDragEnd,
  dragging,
  dropLine,
}) {
  const widget = widgetByKey(keyName)
  if (!widget) return null
  const hidden = layout.hidden.includes(keyName)
  const pinned = layout.pinned.includes(keyName)

  return (
    <li
      data-editor-key={keyName}
      data-editor-pinned={pinned}
      data-editor-hidden={hidden}
      className={`relative border-b border-cem-elevated py-1 last:border-0 ${
        dragging ? 'opacity-50' : ''
      }`}
    >
      {dropLine === 'before' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 -top-px z-10 h-0.5 rounded-full bg-cem-amber"
        />
      )}
      {dropLine === 'after' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 -bottom-px z-10 h-0.5 rounded-full bg-cem-amber"
        />
      )}
      <div className="flex items-center gap-0.5">
        {!hidden && (
          <button
            type="button"
            aria-label={`Reorder ${widget.label}. Drag it, or use the arrow keys.`}
            onPointerDown={(event) => onDragStart(event, keyName)}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
              event.preventDefault()
              onChange(moveWidget(layout, keyName, event.key === 'ArrowUp' ? -1 : 1))
            }}
            className={`${ROW_BUTTON} cursor-grab touch-none active:cursor-grabbing ${
              dragging ? 'text-cem-amber' : ''
            }`}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
        )}
        <span className="min-w-0 flex-1 pl-1">
          <span
            className={`block truncate text-[15px] leading-6 ${
              hidden ? 'text-cem-secondary' : 'font-medium text-cem-text'
            }`}
          >
            {widget.label}
          </span>
          <span className="mt-0.5 flex h-4 items-center gap-1 text-[11px] font-medium uppercase tracking-[0.06em] text-cem-amber">
            {pinned && (
              <>
                <Pin size={10} aria-hidden="true" />
                Pinned
              </>
            )}
          </span>
        </span>

        <button
          type="button"
          aria-label={pinned ? `Unpin ${widget.label}` : `Pin ${widget.label}`}
          aria-pressed={pinned}
          onClick={() => onChange(pinWidget(layout, keyName))}
          className={`${ROW_BUTTON} ${pinned ? 'text-cem-amber hover:text-cem-amber' : ''}`}
        >
          <Pin size={16} aria-hidden="true" />
        </button>
        {/* A switch, not a checkbox: the row reads as one element being on or off,
            and aria-checked carries that to a screen reader. */}
        <button
          type="button"
          role="switch"
          aria-checked={!hidden}
          aria-label={`Show ${widget.label}`}
          data-editor-switch={keyName}
          onClick={() => {
            // Turning an element off is the destructive half — the row leaves
            // this section — so it goes through the sheet, which can offer it
            // back. Turning one on is its own undo.
            if (hidden) onChange(toggleWidget(layout, keyName))
            else onHide(keyName)
            // Hiding moves the row into the other section, which unmounts the
            // switch that was just used. Put focus back on its new instance so a
            // keyboard user does not fall out to <body> and lose their place.
            requestAnimationFrame(() => {
              document.querySelector(`[data-editor-switch="${keyName}"]`)?.focus()
            })
          }}
          className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-cem-amber/60"
        >
          <span
            aria-hidden="true"
            className={`relative h-6 w-10 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
              hidden ? 'bg-cem-elevated' : 'bg-cem-amber'
            }`}
          >
            {/* `left-0.5` and a 16px travel, not an 18px one: the track is 40px
                and the knob 20, so 2 + 16 + 20 = 38 leaves the same 2px inset it
                started with. Relying on the static position put the knob off the
                end of the track. */}
            <span
              className={`absolute left-0.5 top-0.5 size-5 rounded-full transition-transform duration-200 motion-reduce:transition-none ${
                hidden ? 'translate-x-0 bg-cem-secondary-elevated' : 'translate-x-4 bg-cem-base'
              }`}
            />
          </span>
        </button>
      </div>

      {/* A drag is precise with a mouse and fiddly with a thumb, so the same
          moves are buttons as well: up, down, and straight to the top of the
          element's own block. The handle above stays the pointer shortcut. */}
      {!hidden && (
        <div
          role="group"
          aria-label={`Move ${widget.label}`}
          className="flex items-center gap-1 pb-0.5 pl-11"
        >
          <button
            type="button"
            aria-label={`Move ${widget.label} up`}
            disabled={!canMoveWidget(layout, keyName, -1)}
            onClick={() => onChange(moveWidget(layout, keyName, -1))}
            className={MOVE_BUTTON}
          >
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move ${widget.label} down`}
            disabled={!canMoveWidget(layout, keyName, 1)}
            onClick={() => onChange(moveWidget(layout, keyName, 1))}
            className={MOVE_BUTTON}
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          {/* The same operation as a drag dropped at the block's first slot, so
              there is one reorder path and one set of rules for pins. */}
          <button
            type="button"
            aria-label={`Move ${widget.label} to the top`}
            disabled={!canMoveWidgetToTop(layout, keyName)}
            onClick={() => onChange(reorderWidget(layout, keyName, 0))}
            className={MOVE_BUTTON}
          >
            <ArrowUpToLine size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}

function HomeEditor({ layout, onChange, onClose }) {
  const panelRef = useRef(null)
  const listRef = useRef(null)
  const dragRef = useRef(null)
  // `insertAt` is a position between rows (0..block length), which is what the
  // pointer measures; it is converted to a final index only when dropped.
  const [drag, setDrag] = useState(null)
  const shown = visibleKeys(layout)
  const hidden = layout.order.filter((key) => layout.hidden.includes(key))

  // Undo for the two changes that replace the arrangement in one tap: hiding
  // an element and resetting the dashboard. Both leave no control pointing
  // back, and both are easy to hit by accident with a thumb, so the previous
  // layout is kept for a few seconds behind a status bar.
  const [undo, setUndo] = useState(null)

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(timer)
  }, [undo])

  function hideWidget(key) {
    const widget = widgetByKey(key)
    setUndo({ message: `${widget?.label ?? 'Element'} hidden`, layout })
    onChange(toggleWidget(layout, key))
  }

  function resetLayout() {
    setUndo({ message: 'Home reset to default', layout })
    onChange(normalizeHomeLayout(DEFAULT_HOME_LAYOUT))
  }

  function applyUndo() {
    if (!undo) return
    onChange(undo.layout)
    setUndo(null)
  }

  // The visible rows of the dragged element's own block, in render order. The
  // DOM is the measurement source because the rows can be scrolled.
  function blockRows(key) {
    const pinned = layout.pinned.includes(key)
    return Array.from(listRef.current?.querySelectorAll('[data-editor-key]') ?? []).filter(
      (row) =>
        row.dataset.editorHidden !== 'true' && row.dataset.editorPinned === String(pinned),
    )
  }

  function startDrag(event, key) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const from = blockRows(key).findIndex((row) => row.dataset.editorKey === key)
    if (from < 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { key, insertAt: from }
    setDrag({ key, insertAt: from })
  }

  function moveDrag(event) {
    const state = dragRef.current
    if (!state) return
    const rows = blockRows(state.key)
    if (rows.length === 0) return
    const centers = rows.map((row) => {
      const rect = row.getBoundingClientRect()
      return rect.top + rect.height / 2
    })
    let insertAt = centers.findIndex((center) => event.clientY < center)
    if (insertAt === -1) insertAt = rows.length
    if (insertAt !== state.insertAt) {
      state.insertAt = insertAt
      setDrag({ key: state.key, insertAt })
    }
  }

  function endDrag() {
    const state = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!state) return
    const rows = blockRows(state.key)
    const from = rows.findIndex((row) => row.dataset.editorKey === state.key)
    if (from < 0) return
    const to = from < state.insertAt ? state.insertAt - 1 : state.insertAt
    if (to !== from) onChange(reorderWidget(layout, state.key, to))
  }

  /** Whether the drop line sits above or below this row, or nowhere. */
  function dropLineFor(key) {
    if (!drag) return null
    const pinned = layout.pinned.includes(drag.key)
    const block = shown.filter((entry) => layout.pinned.includes(entry) === pinned)
    if (block[drag.insertAt] === key) return 'before'
    if (drag.insertAt === block.length && block[block.length - 1] === key) return 'after'
    return null
  }

  // A sheet is modal for real: focus starts inside it, Tab cycles inside it,
  // the page behind cannot scroll, and closing returns focus to the button that
  // opened it. Without the trap, `aria-modal="true"` is a promise the DOM does
  // not keep — the next Tab landed in the page behind the scrim.
  useEffect(() => {
    const opener = document.activeElement
    const panel = panelRef.current
    panel?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKey(event) {
      if (event.key === 'Escape') {
        // Escape cancels a drag in progress instead of closing the sheet, so a
        // dropped-in-the-wrong-place drag does not also throw the editor away.
        if (dragRef.current) {
          dragRef.current = null
          setDrag(null)
          return
        }
        onClose()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll(FOCUSABLE))
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close editor"
        onClick={onClose}
        className="absolute inset-0 bg-cem-base/80 motion-safe:animate-in motion-safe:fade-in duration-200"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-editor-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] select-none flex-col rounded-t-cem-xl border-t border-cem-elevated bg-cem-surface pb-[max(0.5rem,var(--cem-safe-bottom))] outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 duration-200 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[26rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-cem-xl sm:border"
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <div className="min-w-0">
            <h2 id="home-editor-title" className="text-[17px] font-semibold text-cem-text">
              Edit home
            </h2>
            <p className="mt-0.5 text-[13px] text-cem-secondary">
              Pinned elements come first. Saved on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-cem-secondary-elevated outline-none transition-colors duration-150 hover:bg-cem-elevated hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div ref={listRef} className="mt-2 min-h-0 flex-1 overflow-y-auto px-4">
          <p className="pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-cem-secondary">
            On your dashboard
          </p>
          <ul className="mt-1">
            {shown.map((key) => (
              <EditorRow
                key={key}
                layout={layout}
                keyName={key}
                onChange={onChange}
                onHide={hideWidget}
                onDragStart={startDrag}
                onDragMove={moveDrag}
                onDragEnd={endDrag}
                dragging={drag?.key === key}
                dropLine={dropLineFor(key)}
              />
            ))}
          </ul>

          {hidden.length > 0 && (
            <>
              <p className="pt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-cem-secondary">
                Hidden
              </p>
              <ul className="mt-1">
                {hidden.map((key) => (
                  <EditorRow key={key} layout={layout} keyName={key} onChange={onChange} />
                ))}
              </ul>
            </>
          )}
        </div>

        {undo && (
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-cem-elevated px-4 pt-1.5">
            <p role="status" className="min-w-0 truncate text-[13px] text-cem-secondary">
              {undo.message}
            </p>
            <button
              type="button"
              onClick={applyUndo}
              className="flex h-11 shrink-0 items-center rounded-cem-sm px-3 text-[13px] font-semibold text-cem-amber outline-none transition-colors duration-150 hover:text-cem-amber/80 focus-visible:ring-2 focus-visible:ring-cem-amber/60"
            >
              Undo
            </button>
          </div>
        )}

        <div className="mt-2 flex items-center justify-between gap-3 border-t border-cem-elevated px-4 pt-2">
          <button
            type="button"
            onClick={resetLayout}
            className="flex h-11 items-center rounded-cem-sm px-2 text-[13px] font-medium text-cem-secondary outline-none transition-colors duration-150 hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60"
          >
            Reset to default
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 items-center rounded-cem-md bg-cem-amber px-5 text-[13px] font-semibold text-cem-base outline-none transition-[transform,background-color] duration-150 hover:bg-cem-amber/90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-surface active:scale-[0.98]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

export default HomeEditor
