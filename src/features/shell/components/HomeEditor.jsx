/* eslint-disable react/prop-types */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpToLine, GripVertical, Pin, X } from 'lucide-react'
import {
  projectMomentum,
  releaseVelocity,
  rubberBand,
  shouldDismissSheet,
  slotForPosition,
} from '../dragGesture.js'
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
// One line per element, so every control is narrow and the hit area comes from
// the row's height rather than from width the label cannot spare on a 320 px
// phone. 44px tall, the same target the rest of the sheet uses.
const ROW_BUTTON =
  'flex h-11 w-7 shrink-0 items-center justify-center rounded-cem-sm text-cem-secondary-elevated outline-none transition-colors duration-150 hover:bg-cem-elevated hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:scale-[0.97]'

// The same weight as ROW_BUTTON inside the segmented move control, but a
// disabled arrow greys out instead of disappearing: the control keeps its
// place, so the row's layout does not shift at the ends of the list.
const MOVE_BUTTON =
  'flex h-11 w-7 shrink-0 items-center justify-center rounded-cem-xs text-cem-secondary-elevated outline-none transition-colors duration-150 hover:bg-cem-elevated hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40'

// A critically damped spring, sampled into keyframes so the settle can start at
// the finger's release velocity. WAAPI has no velocity option, but a dense
// linear timeline of the spring's own curve does: damping 1 means it never
// overshoots, and x(t) = (x0 + (v0 + ω·x0)·t)·e^(−ω·t) starts at the release
// speed, so the card keeps the motion it already had instead of restarting.
const SPRING_RESPONSE = 0.34

// A finger landing on the handle almost always jitters a pixel or three, and
// starting the lift on that jitter made the row jump under the thumb before the
// user had decided to move it. The drag commits only after a deliberate
// vertical move; below this the pointer is treated as a tap on the handle.
const DRAG_SLOP = 10

// The sheet leaves the way it arrived, and faster than it entered: 200ms in,
// 170ms out, with the same ease-in Apple uses for a dismissal. On a phone it
// slides off the bottom edge; on a wider screen it is a dialog, so it fades and
// settles back a hair instead of dropping.
const EXIT_MS = 170
const EXIT_EASING = 'cubic-bezier(0.32, 0, 0.67, 0)'

// A conditionally rendered bar has no exit to animate, so its removal waits
// for this short fade and 4px drop before the state is cleared.
const UNDO_EXIT_MS = 180

// How far the sheet will follow a downward pull before the band tightens: past
// this much finger travel the panel has visibly moved, but it can never be
// dragged off the top of the screen the way a hard 1:1 mapping would allow.
const SHEET_BAND = 0.6

// How much of the page shows through the scrim while the sheet is pulled down.
// The dimming lifts as the sheet leaves, which is what makes the drag read as a
// dismissal and not as a sheet being nudged.
function scrimOpacity(offset, height) {
  if (!(height > 0)) return 1
  return Math.max(0.12, 1 - offset / (height * 1.1))
}

/** @param {number} fromY @param {number} velocity @returns {[Keyframe[], KeyframeAnimationOptions]} */
function settleAnimation(fromY, velocity) {
  const omega = (2 * Math.PI) / SPRING_RESPONSE
  const launch = Math.max(-4000, Math.min(4000, velocity))
  const values = [fromY]
  for (let step = 1; step < 120; step += 1) {
    const t = step / 60
    values.push((fromY + (launch + omega * fromY) * t) * Math.exp(-omega * t))
    if (t > 0.3 && Math.abs(values[values.length - 1]) < 0.4) break
  }
  values.push(0)
  return [
    values.map((y, index) => ({
      transform: `translateY(${y}px)`,
      offset: index / (values.length - 1),
    })),
    { duration: ((values.length - 1) / 60) * 1000, easing: 'linear' },
  ]
}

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
  shift,
  settling,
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
      // The shift is the gap opening: while a card is lifted, the rows between
      // its old slot and the drop slot slide by exactly one row height. The
      // motion itself is played by the sheet (see FLIP below), so the value
      // here is just the final position.
      style={shift ? { transform: `translateY(${shift}px)` } : undefined}
      className={`relative rounded-cem-md bg-cem-base px-1 py-0.5 transition-opacity duration-200 motion-reduce:transition-none ${
        // The gap slides open with a CSS transition, but only while a drag is
        // live: on the drop the row is reordered instead, and a transition on
        // the transform would fight the new slot and jump by a row height.
        settling
          ? 'transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none'
          : ''
      } ${dragging ? 'opacity-0' : ''}`}
    >
      {/* One line, in the order the list reads: name, move, pin, show, drag.
          The handle trails the row, where iOS edit lists put it; the row is its
          own darker block, so the group holds together above the sheet. */}
      <div className="flex items-center gap-0.5">
        <span
          className={`min-w-0 flex-1 truncate pl-1 text-[14px] leading-5 ${
            hidden ? 'text-cem-secondary' : 'font-medium text-cem-text'
          }`}
        >
          {widget.label}
        </span>

        {/* A drag is precise with a mouse and fiddly with a thumb, so the same
            moves are buttons as well: up, down, and straight to the top of the
            element's own block. The handle stays the pointer shortcut. */}
        {!hidden && (
          <div
            role="group"
            aria-label={`Move ${widget.label}`}
            className="flex shrink-0 items-center rounded-cem-sm bg-cem-surface p-0.5"
          >
            <button
              type="button"
              aria-label={`Move ${widget.label} up`}
              disabled={!canMoveWidget(layout, keyName, -1)}
              onClick={() => onChange(moveWidget(layout, keyName, -1))}
              className={MOVE_BUTTON}
            >
              <ArrowUp size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Move ${widget.label} down`}
              disabled={!canMoveWidget(layout, keyName, 1)}
              onClick={() => onChange(moveWidget(layout, keyName, 1))}
              className={MOVE_BUTTON}
            >
              <ArrowDown size={15} aria-hidden="true" />
            </button>
            {/* The same operation as a drag dropped at the block's first slot,
                so there is one reorder path and one set of rules for pins. */}
            <button
              type="button"
              aria-label={`Move ${widget.label} to the top`}
              disabled={!canMoveWidgetToTop(layout, keyName)}
              onClick={() => onChange(reorderWidget(layout, keyName, 0))}
              className={MOVE_BUTTON}
            >
              <ArrowUpToLine size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        <button
          type="button"
          aria-label={pinned ? `Unpin ${widget.label}` : `Pin ${widget.label}`}
          aria-pressed={pinned}
          onClick={() => onChange(pinWidget(layout, keyName))}
          className={`${ROW_BUTTON} ${pinned ? 'text-cem-amber hover:text-cem-amber' : ''}`}
        >
          <Pin size={15} aria-hidden="true" />
        </button>
        {/* A switch, not a checkbox: the row reads as one element being on or off,
            and aria-checked carries that to a screen reader. It is separated
            from the pin by 12px on top of the 2px the other controls get: the
            two are different kinds of action, and side by side they read as
            one wide hit area. */}
        <button
          type="button"
          role="switch"
          aria-checked={!hidden}
          aria-label={`Show ${widget.label}`}
          data-editor-switch={keyName}
          onClick={() => {
            // Turning an element off is the destructive half, the row leaves
            // this section, so it goes through the sheet, which can offer it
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
          className="ml-3 flex h-11 w-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-cem-amber/60"
        >
          <span
            aria-hidden="true"
            className={`relative h-5 w-9 rounded-full transition-colors duration-200 motion-reduce:transition-none ${
              hidden ? 'bg-cem-elevated' : 'bg-cem-amber'
            }`}
          >
            {/* `left-0.5` and a 16px travel: the track is 36px and the knob 16,
                so 2 + 16 + 16 = 34 leaves the same 2px inset it started with.
                The knob overshoots the last pixel and settles back, which is
                the only motion an iOS switch has; 300ms because a spring needs
                room to land, against the 200ms the colour takes. */}
            <span
              className={`absolute left-0.5 top-0.5 size-4 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.36,0.64,1)] motion-reduce:transition-none ${
                hidden ? 'translate-x-0 bg-cem-secondary-elevated' : 'translate-x-4 bg-cem-base'
              }`}
            />
          </span>
        </button>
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
            className={`${ROW_BUTTON} w-6 cursor-grab touch-none active:cursor-grabbing ${
              dragging ? 'text-cem-amber' : ''
            }`}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  )
}

function HomeEditor({ layout, onChange, onClose }) {
  const panelRef = useRef(null)
  const scrimRef = useRef(null)
  const listRef = useRef(null)
  const dragRef = useRef(null)
  // A drag that has been pressed but has not yet travelled far enough to lift.
  const pendingRef = useRef(null)
  // The sheet's own dismissal drag from its handle: pointer state in the ref,
  // the offset to paint in React state.
  const sheetDragRef = useRef(null)
  const [sheetDrag, setSheetDrag] = useState(null)
  // Guards against a second close while the exit animation is still playing.
  const closingRef = useRef(false)
  const [closing, setClosing] = useState(false)
  // Set by the drop, read by the settle pass: the row that was thrown and the
  // speed it was thrown at.
  const settleRef = useRef(null)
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
  const undoBarRef = useRef(null)
  const undoExitingRef = useRef(false)

  const dismissUndo = useCallback(() => {
    if (undoExitingRef.current) return
    undoExitingRef.current = true
    const finish = () => {
      undoExitingRef.current = false
      setUndo(null)
    }
    const bar = undoBarRef.current
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!bar?.animate || still) return finish()
    bar
      .animate(
        [
          { opacity: 1, transform: 'translateY(0)' },
          { opacity: 0, transform: 'translateY(4px)' },
        ],
        { duration: UNDO_EXIT_MS, easing: 'ease-out' },
      )
      .finished.then(finish, finish)
  }, [])

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => dismissUndo(), 8000)
    return () => clearTimeout(timer)
  }, [undo, dismissUndo])

  function showUndo(next) {
    undoExitingRef.current = false
    setUndo(next)
  }

  function hideWidget(key) {
    const widget = widgetByKey(key)
    showUndo({ message: `${widget?.label ?? 'Element'} hidden`, layout })
    onChange(toggleWidget(layout, key))
  }

  function resetLayout() {
    showUndo({ message: 'Home reset to default', layout })
    onChange(normalizeHomeLayout(DEFAULT_HOME_LAYOUT))
  }

  function applyUndo() {
    if (!undo) return
    onChange(undo.layout)
    dismissUndo()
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
    event.currentTarget.setPointerCapture(event.pointerId)
    // Nothing lifts yet — only the press is recorded. moveDrag commits the
    // gesture once the finger has travelled DRAG_SLOP px, so a tap or a shaky
    // landing on the handle leaves the row exactly where it was.
    pendingRef.current = { key, startY: event.clientY }
  }

  function beginDrag(key, pointerY) {
    const rows = blockRows(key)
    const row = rows.find((entry) => entry.dataset.editorKey === key)
    if (!row) return false
    // The row that stays behind only fades; the lifted copy keeps the row's
    // width but drops the controls, so it reads as the element being carried
    // rather than as a second sheet row. It is held by its centre, 24px below
    // the finger.
    const rect = row.getBoundingClientRect()
    dragRef.current = {
      key,
      insertAt: rows.indexOf(row),
      pointerY,
      x: rect.left,
      width: rect.width,
      // The distance between two row tops, not the row's own height: the rows
      // are separated by a gap now, and sliding by the height alone would leave
      // that gap doubled where the card lands. Adjacent tops include it.
      stride:
        rows.length > 1
          ? Math.abs(rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top)
          : rect.height + 6,
      height: rect.height,
      // The release velocity is read from the last 100ms of this history, so a
      // pause before letting go counts as no flick at all.
      samples: [],
    }
    setDrag({ ...dragRef.current })
    return true
  }

  function moveDrag(event) {
    const pending = pendingRef.current
    if (pending) {
      if (Math.abs(event.clientY - pending.startY) < DRAG_SLOP) return
      pendingRef.current = null
      if (!beginDrag(pending.key, event.clientY)) return
    }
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
    state.insertAt = insertAt
    state.pointerY = event.clientY
    state.samples.push({ y: event.clientY, t: performance.now() })
    // A dozen samples is more than the 100ms window can need at 60Hz; the
    // release reads only the ones inside the window anyway.
    if (state.samples.length > 12) state.samples.shift()
    setDrag({ ...state })
  }

  function endDrag() {
    const state = dragRef.current
    pendingRef.current = null
    dragRef.current = null
    setDrag(null)
    if (!state) return
    const rows = blockRows(state.key)
    const from = rows.findIndex((row) => row.dataset.editorKey === state.key)
    if (from < 0) return

    // Where the gesture is going, not where the finger stopped. A flick that
    // ends a few pixels short of a boundary should still reach the slot it was
    // aimed at, and a slow release should land exactly under the pointer: with
    // no velocity the projection is zero and this is the measured position.
    const velocity = releaseVelocity(state.samples)
    const centers = rows.map((row) => {
      const rect = row.getBoundingClientRect()
      return rect.top + rect.height / 2
    })
    const insertAt = slotForPosition(
      centers,
      state.pointerY + projectMomentum(velocity),
    )
    const to = insertAt > from ? insertAt - 1 : insertAt
    if (to === from) return
    // Hand the release velocity to the settle so there is no seam between the
    // card following the finger and the card arriving in its slot.
    settleRef.current = { key: state.key, velocity }
    onChange(reorderWidget(layout, state.key, to))
  }

  // Dragging the sheet by its handle is the gesture iOS users expect from a
  // bottom sheet, and it is the same direct manipulation the rows use: the
  // panel follows the finger, resisted, while the scrim lifts to show the page
  // it is leaving. It exists only on a phone-sized window, where the sheet has
  // a bottom edge to drag it off; on a wider screen it is a centred dialog.
  function startSheetDrag(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (closingRef.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    sheetDragRef.current = {
      startY: event.clientY,
      height: panelRef.current?.getBoundingClientRect().height ?? 0,
      samples: [{ y: event.clientY, t: performance.now() }],
    }
  }

  function moveSheetDrag(event) {
    const state = sheetDragRef.current
    if (!state) return
    // Upward travel would lift the sheet's top edge off the page and expose
    // whatever is behind it; the dismissal gesture only goes down.
    const distance = Math.max(0, event.clientY - state.startY)
    state.samples.push({ y: event.clientY, t: performance.now() })
    // The same dozen-sample window the rows keep: the release reads only the
    // last 100ms, so a pause before letting go counts as no flick.
    if (state.samples.length > 12) state.samples.shift()
    setSheetDrag({
      distance,
      height: state.height,
      offset: rubberBand(distance, state.height * SHEET_BAND),
    })
  }

  function endSheetDrag() {
    const state = sheetDragRef.current
    sheetDragRef.current = null
    setSheetDrag(null)
    if (!state) return
    // Read from the pointer history rather than from the painted state: the
    // last move and the release can land in the same frame, and the ref is the
    // record of what the finger actually did.
    const last = state.samples[state.samples.length - 1]
    const distance = Math.max(0, (last?.y ?? state.startY) - state.startY)
    const offset = rubberBand(distance, state.height * SHEET_BAND)
    if (offset === 0) return
    const velocity = releaseVelocity(state.samples)
    // A pull past a third of the panel closes, and so does a short flick that
    // was thrown hard enough to project past it.
    if (shouldDismissSheet(distance, velocity, state.height)) {
      requestClose(offset, velocity)
      return
    }
    const panel = panelRef.current
    const scrim = scrimRef.current
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    if (reduce || typeof panel?.animate !== 'function') return
    // Not far enough: the sheet springs back from where the hand left it, at the
    // speed the hand left it, so the return reads as the same motion continuing
    // rather than as a second, unrelated animation.
    const [frames, timing] = settleAnimation(offset, velocity)
    panel.animate(frames, timing)
    // The scrim follows the sheet home over the same span, from the dimming the
    // pull had left it at.
    scrim?.animate?.(
      [{ opacity: scrimOpacity(offset, state.height) }, { opacity: 1 }],
      { duration: timing.duration, easing: 'linear' },
    )
  }

  /**
   * How far this row travels to open the space the lifted card will drop into.
   * Rows between the old slot and the new one move by one row height in the
   * direction the card is going; everything else stays put. Pinned elements
   * and the rest are separate blocks, exactly as they are for the buttons.
   */
  function dragShiftFor(key) {
    if (!drag) return 0
    const pinned = layout.pinned.includes(drag.key)
    const block = shown.filter((entry) => layout.pinned.includes(entry) === pinned)
    const from = block.indexOf(drag.key)
    const to = drag.insertAt > from ? drag.insertAt - 1 : drag.insertAt
    const index = block.indexOf(key)
    if (from < 0 || index < 0 || key === drag.key || from === to) return 0
    if (from < index && index <= to) return -drag.stride
    if (to <= index && index < from) return drag.stride
    return 0
  }

  // Rows are laid out by the browser, so swapping their DOM order is instant and
  // invisible. Recording each row's top and replaying the difference as a
  // transform gives both a drag (the gap opening row by row) and a reorder (a
  // row travelling to its new slot, or the dropped row settling in) a visible
  // path, and it is the only place that animates position: the rows carry no
  // transform transition of their own, which would fight this one on a drop.
  const rowTopsRef = useRef(new Map())
  const rowAnimationsRef = useRef(new Map())
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    const settle = settleRef.current
    settleRef.current = null
    const tops = new Map()
    for (const row of list.querySelectorAll('[data-editor-key]')) {
      const key = row.dataset.editorKey
      const top = row.getBoundingClientRect().top
      tops.set(key, top)
      const previous = rowTopsRef.current.get(key)
      // A live drag opens the gap with the CSS transition on the rows; this
      // effect only plays the settle that follows a reorder, so it records the
      // positions during the drag and animates the frame after the drop.
      if (drag || reduced || previous === undefined || Math.abs(previous - top) < 0.5) continue
      if (typeof row.animate !== 'function') continue
      // A new frame replaces the animation still running from the last one, so
      // a quick drag does not stack half-finished travels on one row.
      rowAnimationsRef.current.get(key)?.cancel()
      // The thrown row continues at the finger's speed; the rows that merely
      // made room keep the standard state-change curve.
      const [frames, timing] =
        settle?.key === key
          ? settleAnimation(previous - top, settle.velocity)
          : [
              [{ transform: `translateY(${previous - top}px)` }, { transform: 'translateY(0)' }],
              { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
            ]
      rowAnimationsRef.current.set(key, row.animate(frames, timing))
    }
    rowTopsRef.current = tops
  })

  // A sheet is modal for real: focus starts inside it, Tab cycles inside it,
  // the page behind cannot scroll, and closing returns focus to the button that
  // opened it. Without the trap, `aria-modal="true"` is a promise the DOM does
  // not keep — the next Tab landed in the page behind the scrim.
  // Closing is a transition, not an unmount: the sheet plays its exit on the
  // element that is already on screen and only then tells Home to drop it, so
  // there is no frame where a whole dialog disappears at once. It is a
  // useCallback because the keydown effect below calls it, and a new identity
  // every render would re-run that effect — and refocus the dialog — mid-exit.
  // `fromY` and `velocity` are the handle drag's handoff: a dismissed sheet
  // leaves from where the finger left it, at the speed the finger left it, so
  // there is no seam between the drag and the exit. Both are zero for every
  // other close (Escape, the scrim, Done), which is the full exit from rest.
  const requestClose = useCallback((fromY = 0, velocity = 0) => {
    if (closingRef.current) return
    closingRef.current = true
    const panel = panelRef.current
    const scrim = scrimRef.current
    const startY = Number.isFinite(fromY) && fromY > 0 ? fromY : 0
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    // No WAAPI, or the user asked for less motion: close now rather than hold
    // the screen for an animation we cannot play.
    if (reduce || typeof panel?.animate !== 'function') {
      onClose()
      return
    }
    setClosing(true)
    const height = panel.getBoundingClientRect().height || 0
    // A flick that has already travelled most of the way home should not be
    // given the full exit to play; the remaining distance over the release
    // speed is how long it would still take. A button close (no velocity) keeps
    // the plain EXIT_MS.
    const remaining = Math.max(0, height - startY)
    const duration =
      Math.abs(velocity) > 0
        ? Math.round(Math.max(90, Math.min(EXIT_MS, (remaining / Math.abs(velocity)) * 1000)))
        : EXIT_MS
    const timing = { duration, easing: EXIT_EASING, fill: 'forwards' }
    const wide = window.matchMedia?.('(min-width: 640px)').matches === true
    const leaving = [
      panel.animate(
        wide
          ? [
              { opacity: 1, transform: 'scale(1)' },
              { opacity: 0, transform: 'scale(0.98)' },
            ]
          : [
              { opacity: 1, transform: `translateY(${startY}px)` },
              { opacity: 0, transform: `translateY(${height + startY}px)` },
            ],
        timing,
      ),
    ]
    if (typeof scrim?.animate === 'function') {
      const from = startY > 0 ? scrimOpacity(startY, height) : 1
      leaving.push(scrim.animate([{ opacity: from }, { opacity: 0 }], timing))
    }
    // `finished` rejects if the animation is cancelled (a fast remount, for
    // one), and the sheet must still close in that case.
    Promise.all(leaving.map((animation) => animation.finished.catch(() => {}))).then(onClose)
  }, [onClose])

  useEffect(() => {
    const opener = document.activeElement
    const panel = panelRef.current
    panel?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKey(event) {
      if (closingRef.current) return
      if (event.key === 'Escape') {
        // Escape cancels a drag in progress instead of closing the sheet, so a
        // dropped-in-the-wrong-place drag does not also throw the editor away.
        if (dragRef.current || pendingRef.current) {
          pendingRef.current = null
          dragRef.current = null
          setDrag(null)
          return
        }
        // The same courtesy for the sheet's own handle: Escape puts a pulled
        // sheet back instead of confirming the dismissal the hand started.
        if (sheetDragRef.current) {
          sheetDragRef.current = null
          setSheetDrag(null)
          return
        }
        requestClose()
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
  }, [requestClose])

  return (
    <div className={`fixed inset-0 z-50 ${closing ? 'pointer-events-none' : ''}`}>
      {/* While the sheet is being pulled down the scrim's dimming is driven frame
          by frame from the drag, so its entry animation has to step aside: a CSS
          animation outranks an inline style, and the scrim would otherwise sit
          at full opacity all the way through the gesture. */}
      <button
        ref={scrimRef}
        type="button"
        tabIndex={-1}
        aria-label="Close editor"
        onClick={() => requestClose()}
        style={
          sheetDrag ? { opacity: scrimOpacity(sheetDrag.offset, sheetDrag.height) } : undefined
        }
        className={`absolute inset-0 bg-cem-base/80 ${
          sheetDrag ? '' : 'motion-safe:animate-in motion-safe:fade-in duration-200'
        }`}
      />
      {/* The drag offset is painted on the panel rather than carried by a
          transitioned class: the sheet must track the finger exactly, and a
          transition would lag one frame behind it for the whole gesture.

          The panel is also a Tier 1 material: a translucent surface that blurs
          the page behind it, with the fill and the blur both withdrawn under
          reduced transparency and increased contrast by `.cem-sheet-material`.
          The scrim beside it stays a plain fill, as the visual system requires. */}
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-editor-title"
        style={sheetDrag ? { transform: `translateY(${sheetDrag.offset}px)` } : undefined}
        className="cem-sheet-material absolute inset-x-0 bottom-0 flex max-h-[85dvh] select-none flex-col rounded-t-cem-xl border-t border-cem-elevated bg-cem-surface/85 backdrop-blur-2xl backdrop-saturate-150 pb-[max(0.5rem,var(--cem-safe-bottom))] outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 duration-200 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[26rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-cem-xl sm:border"
      >
        {/* The grab handle: a pointer shortcut for closing, the way a row's
            handle is a pointer shortcut for reordering. Thumbs only, hidden on a
            wider screen where the sheet is a centred dialog. aria-hidden because
            Escape, the scrim, Close and Done already close it from the keyboard;
            duplicating that in the tab order would only add a dead stop. */}
        <div
          aria-hidden="true"
          onPointerDown={startSheetDrag}
          onPointerMove={moveSheetDrag}
          onPointerUp={endSheetDrag}
          onPointerCancel={endSheetDrag}
          className="flex h-9 shrink-0 touch-none items-center justify-center sm:hidden"
        >
          <span
            className={`h-1 w-9 rounded-full transition-colors duration-150 motion-reduce:transition-none ${
              sheetDrag ? 'bg-cem-amber' : 'bg-cem-secondary/40'
            }`}
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <div className="min-w-0">
            <h2 id="home-editor-title" className="text-[17px] font-semibold text-cem-text">
              Edit home
            </h2>
            {/* The arrows act inside their own block, so the up arrow is
                legitimately disabled at the top of the unpinned list even with
                pinned rows above it; saying so stops it reading as broken. */}
            <p className="mt-0.5 text-[13px] text-cem-secondary">
              Pinned elements come first and move in their own group. Saved on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestClose()}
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
          <ul className="mt-1.5 space-y-1.5">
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
                shift={dragShiftFor(key)}
                settling={Boolean(drag)}
              />
            ))}
          </ul>

          {hidden.length > 0 && (
            <>
              <p className="pt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-cem-secondary">
                Hidden
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {hidden.map((key) => (
                  <EditorRow key={key} layout={layout} keyName={key} onChange={onChange} />
                ))}
              </ul>
            </>
          )}
        </div>

        {undo && (
          <div
            ref={undoBarRef}
            className="mt-2 flex items-center justify-between gap-3 border-t border-cem-elevated px-4 pt-1.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
          >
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
            onClick={() => requestClose()}
            className="flex h-11 items-center rounded-cem-md bg-cem-amber px-5 text-[13px] font-semibold text-cem-base outline-none transition-[transform,background-color] duration-150 hover:bg-cem-amber/90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-surface active:scale-[0.98]"
          >
            Done
          </button>
        </div>
      </div>

      {/* The lifted row. It is a sibling of the panel, not a child, because the
          panel is transformed on wide screens and a fixed child of a
          transformed ancestor would be positioned against the panel instead of
          the viewport. It follows the finger, the row it came from fades in
          place, and the amber line between rows keeps the drop target honest. */}
      {drag && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[60] flex h-12 items-center gap-1 rounded-cem-md border border-cem-amber/50 bg-cem-elevated px-2 shadow-lg shadow-cem-base/60 will-change-transform"
          style={{
            width: drag.width,
            transform: `translate3d(${drag.x}px, ${drag.pointerY - 24}px, 0) scale(1.02)`,
          }}
        >
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-cem-text">
            {widgetByKey(drag.key)?.label}
          </span>
          <GripVertical size={16} className="shrink-0 text-cem-amber" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}

export default HomeEditor
