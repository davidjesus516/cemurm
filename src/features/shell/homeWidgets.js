// The dashboard's element catalog, and the pure operations on a saved layout.
//
// A layout is plain JSON — `{ order, hidden, pinned, view }` — so it survives
// localStorage today and could be posted to `user_preferences.preferences.home`
// unchanged if the arrangement ever needs to follow the account. Keys, not
// indices: a stored index would point at a different element the day the
// catalog grows, and the dashboard tour targets elements by key for the same
// reason.
//
// Nothing here touches storage or React. homePreferences.js owns the write,
// Home.jsx owns the render, and the tests in homeWidgets.test.js pin the rules.

export const HOME_WIDGETS = Object.freeze([
  {
    key: 'repertoire',
    label: 'Repertoire',
    hint: 'Charts, lyrics and chords',
    to: '/songs',
    image: '/images/home/repertoire.webp',
  },
  {
    key: 'setlists',
    label: 'Setlists',
    hint: 'Build and share set lists',
    to: '/setlists',
    image: '/images/home/setlists.webp',
  },
  {
    key: 'bandmates',
    label: 'Bandmates',
    hint: 'Your band and collaborators',
    to: '/bandmates',
    image: '/images/home/bandmates.webp',
  },
  {
    key: 'library',
    label: 'Library',
    hint: 'Public catalog and discovery',
    to: '/library',
    image: '/images/home/library.webp',
  },
  {
    key: 'gigs',
    label: 'Gigs',
    hint: 'Upcoming shows and history',
    to: '/gigs',
    image: '/images/home/gigs.webp',
  },
  {
    key: 'rehearsals',
    label: 'Rehearsals',
    hint: 'Practice sessions and plans',
    to: '/rehearsals',
    image: '/images/home/rehearsals.webp',
  },
])

// Two ways to read the same four-or-more elements: the cover grid and the
// compact list. Stored with the layout so the choice survives a reload.
export const HOME_VIEWS = Object.freeze(['grid', 'list'])

const KEYS = HOME_WIDGETS.map((widget) => widget.key)

// The first-run arrangement: the four elements the dashboard shipped with,
// with Library in the fourth slot. Gigs and Rehearsals are offered in the
// editor but start hidden — a new account has one setlist at most, and an
// empty Gigs page is a worse first impression than no Gigs card.
export const DEFAULT_HOME_LAYOUT = Object.freeze({
  order: Object.freeze(['repertoire', 'setlists', 'bandmates', 'library', 'gigs', 'rehearsals']),
  hidden: Object.freeze(['gigs', 'rehearsals']),
  pinned: Object.freeze([]),
  view: 'grid',
})

/**
 * @param {string} key
 * @returns {{ key: string, label: string, hint: string, to: string, image: string } | null}
 */
export function widgetByKey(key) {
  return HOME_WIDGETS.find((widget) => widget.key === key) ?? null
}

/**
 * Turn whatever was stored into a layout this window can render: unknown keys
 * dropped, missing keys appended in catalog order, duplicates collapsed, and a
 * broken `view` reset to the grid. Storage is user-editable and survives
 * releases, so the reader is the place that cannot trust it.
 * @param {unknown} raw
 * @returns {{ order: string[], hidden: string[], pinned: string[], view: string }}
 */
export function normalizeHomeLayout(raw) {
  // A missing or malformed value is not "everything visible": it is the layout
  // a new account sees. Arrays, strings and numbers all land here.
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? /** @type {Record<string, unknown>} */ (raw)
      : DEFAULT_HOME_LAYOUT
  const seen = new Set()
  const order = []
  for (const key of Array.isArray(source.order) ? source.order : []) {
    if (typeof key === 'string' && KEYS.includes(key) && !seen.has(key)) {
      seen.add(key)
      order.push(key)
    }
  }
  for (const key of KEYS) if (!seen.has(key)) order.push(key)

  /** @param {unknown} list */
  const knownKeys = (list) =>
    Array.from(
      new Set(
        (Array.isArray(list) ? list : []).filter(
          (key) => typeof key === 'string' && KEYS.includes(key),
        ),
      ),
    )

  return {
    order,
    hidden: knownKeys(source.hidden),
    pinned: knownKeys(source.pinned),
    view: HOME_VIEWS.includes(/** @type {string} */ (source.view)) ? String(source.view) : 'grid',
  }
}

/**
 * The keys as they render: hidden ones gone, pinned ones hoisted to the front
 * while keeping their relative order. `order` stays the single source, so a pin
 * is a display rule, not a second list.
 * @param {unknown} layout
 * @returns {string[]}
 */
export function visibleKeys(layout) {
  const { order, hidden, pinned } = normalizeHomeLayout(layout)
  const shown = order.filter((key) => !hidden.includes(key))
  return [
    ...shown.filter((key) => pinned.includes(key)),
    ...shown.filter((key) => !pinned.includes(key)),
  ]
}

/**
 * @param {unknown} layout
 * @returns {Array<{ key: string, label: string, hint: string, to: string, image: string }>}
 */
export function visibleWidgets(layout) {
  return visibleKeys(layout).map((key) => /** @type {NonNullable<ReturnType<typeof widgetByKey>>} */ (widgetByKey(key)))
}

/**
 * Show or hide one element. A hidden element keeps its pin, so turning it back
 * on restores the place the user had given it.
 * @param {unknown} layout
 * @param {string} key
 * @returns {ReturnType<typeof normalizeHomeLayout>}
 */
export function toggleWidget(layout, key) {
  const next = normalizeHomeLayout(layout)
  if (!KEYS.includes(key)) return next
  const hidden = next.hidden.includes(key)
    ? next.hidden.filter((entry) => entry !== key)
    : [...next.hidden, key]
  return { ...next, hidden }
}

/**
 * Pin or unpin one element. Pinning does not reorder `order`; it hoists the
 * element at render time, which is what keeps "pinned first" true after the
 * catalog changes.
 * @param {unknown} layout
 * @param {string} key
 * @returns {ReturnType<typeof normalizeHomeLayout>}
 */
export function pinWidget(layout, key) {
  const next = normalizeHomeLayout(layout)
  if (!KEYS.includes(key)) return next
  const pinned = next.pinned.includes(key)
    ? next.pinned.filter((entry) => entry !== key)
    : [...next.pinned, key]
  return { ...next, pinned }
}

/**
 * Move one visible element one place up (-1) or down (+1) inside its own block:
 * pinned elements move among pinned ones, the rest among the rest. Crossing the
 * pin boundary would either silently undo the move (pins render first) or
 * silently unpin, so the boundary is a no-op and the editor disables that arrow.
 * @param {unknown} layout
 * @param {string} key
 * @param {number} delta
 * @returns {ReturnType<typeof normalizeHomeLayout>}
 */
export function moveWidget(layout, key, delta) {
  const next = normalizeHomeLayout(layout)
  const block = movableBlock(next, key)
  const from = block.indexOf(key)
  const to = from + delta
  if (from < 0 || to < 0 || to >= block.length) return next

  const other = block[to]
  const order = [...next.order]
  const a = order.indexOf(key)
  const b = order.indexOf(other)
  order[a] = other
  order[b] = key
  return { ...next, order }
}

/**
 * Drop one visible element at a new place inside its own block. `index` is the
 * final position in the rendered block (pinned ones among pinned ones, the rest
 * among the rest), which is what a drag from the editor measures. Crossing the
 * pin boundary is a no-op for the same reason `moveWidget` stops there: a pin is
 * a separate group, not a place in the list.
 * @param {unknown} layout
 * @param {string} key
 * @param {number} index
 * @returns {ReturnType<typeof normalizeHomeLayout>}
 */
export function reorderWidget(layout, key, index) {
  const next = normalizeHomeLayout(layout)
  const block = movableBlock(next, key)
  const from = block.indexOf(key)
  if (from < 0 || !Number.isInteger(index)) return next

  const to = Math.max(0, Math.min(block.length - 1, index))
  if (to === from) return next

  const reordered = [...block]
  reordered.splice(from, 1)
  reordered.splice(to, 0, key)

  // Only the slots the block occupies are rewritten, so the other block keeps
  // its exact positions and the stored order stays a single source of truth.
  const order = [...next.order]
  let cursor = 0
  for (let i = 0; i < order.length; i += 1) {
    if (block.includes(order[i])) {
      order[i] = reordered[cursor]
      cursor += 1
    }
  }
  return { ...next, order }
}

/**
 * The visible elements that move together: the pinned block or the rest.
 * @param {ReturnType<typeof normalizeHomeLayout>} layout
 * @param {string} key
 * @returns {string[]}
 */
function movableBlock(layout, key) {
  const isPinned = layout.pinned.includes(key)
  return layout.order.filter(
    (entry) => !layout.hidden.includes(entry) && layout.pinned.includes(entry) === isPinned,
  )
}

/**
 * @param {unknown} layout
 * @param {string} view
 * @returns {ReturnType<typeof normalizeHomeLayout>}
 */
export function setHomeView(layout, view) {
  const next = normalizeHomeLayout(layout)
  if (!HOME_VIEWS.includes(view)) return next
  return { ...next, view }
}

/**
 * Whether the element is already at the top of its own block. "Move to top"
 * reuses `reorderWidget(layout, key, 0)`, which clamps to the block start, so
 * the editor only needs to know when that click would change nothing.
 * @param {unknown} layout
 * @param {string} key
 * @returns {boolean}
 */
export function canMoveWidgetToTop(layout, key) {
  const next = normalizeHomeLayout(layout)
  return movableBlock(next, key).indexOf(key) > 0
}

/**
 * Whether a move is possible in that direction, so the editor can disable the
 * arrow instead of offering a click that changes nothing.
 * @param {unknown} layout
 * @param {string} key
 * @param {number} delta
 * @returns {boolean}
 */
export function canMoveWidget(layout, key, delta) {
  const next = normalizeHomeLayout(layout)
  const block = movableBlock(next, key)
  const from = block.indexOf(key)
  const to = from + delta
  return from >= 0 && to >= 0 && to < block.length
}
