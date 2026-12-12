import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HOME_LAYOUT,
  canMoveWidget,
  canMoveWidgetToTop,
  moveWidget,
  normalizeHomeLayout,
  pinWidget,
  reorderWidget,
  setHomeView,
  toggleWidget,
  visibleKeys,
  visibleWidgets,
  widgetByKey,
} from './homeWidgets.js'

const keysOf = (layout) => visibleKeys(layout)

describe('the catalog', () => {
  it('offers the four first-run elements in the shipped order, Library fourth', () => {
    expect(visibleKeys(DEFAULT_HOME_LAYOUT)).toEqual([
      'repertoire',
      'setlists',
      'bandmates',
      'library',
    ])
  })

  it('keeps Gigs and Rehearsals available but out of the first-run dashboard', () => {
    const hidden = normalizeHomeLayout(DEFAULT_HOME_LAYOUT).hidden
    expect(hidden).toEqual(['gigs', 'rehearsals'])
    expect(widgetByKey('gigs')).toMatchObject({ to: '/gigs' })
    expect(widgetByKey('rehearsals')).toMatchObject({ to: '/rehearsals' })
  })

  it('resolves every widget to a real route and a cover', () => {
    for (const key of normalizeHomeLayout(DEFAULT_HOME_LAYOUT).order) {
      const widget = widgetByKey(key)
      expect(widget?.to.startsWith('/')).toBe(true)
      expect(widget?.image.startsWith('/images/home/')).toBe(true)
    }
  })

  it('has no duplicate destinations', () => {
    // A duplicated target is how Performance mode ended up as a second card
    // pointing at /setlists; the catalog must not reintroduce that.
    const targets = normalizeHomeLayout(DEFAULT_HOME_LAYOUT).order.map(
      (key) => widgetByKey(key)?.to,
    )
    expect(new Set(targets).size).toBe(targets.length)
  })
})

describe('normalizeHomeLayout', () => {
  it('returns the defaults for anything that is not a layout', () => {
    for (const raw of [undefined, null, 'nope', 42, []]) {
      expect(normalizeHomeLayout(raw)).toEqual(normalizeHomeLayout(DEFAULT_HOME_LAYOUT))
    }
  })

  it('drops unknown keys and appends the ones the stored layout never heard of', () => {
    const layout = normalizeHomeLayout({ order: ['library', 'telepathy', 'repertoire'] })
    expect(layout.order).toEqual([
      'library',
      'repertoire',
      'setlists',
      'bandmates',
      'gigs',
      'rehearsals',
    ])
  })

  it('collapses duplicates and ignores hidden/pinned keys that are not in the catalog', () => {
    const layout = normalizeHomeLayout({
      order: ['setlists', 'setlists'],
      hidden: ['gigs', 'gigs', 'ghost'],
      pinned: ['library', 'ghost'],
    })
    expect(layout.order.filter((key) => key === 'setlists')).toHaveLength(1)
    expect(layout.hidden).toEqual(['gigs'])
    expect(layout.pinned).toEqual(['library'])
  })

  it('falls back to the grid for an unknown view', () => {
    expect(normalizeHomeLayout({ view: 'carousel' }).view).toBe('grid')
    expect(normalizeHomeLayout({ view: 'list' }).view).toBe('list')
  })
})

describe('pinning', () => {
  it('hoists a pinned element without touching the stored order', () => {
    const layout = pinWidget(DEFAULT_HOME_LAYOUT, 'library')
    expect(keysOf(layout)).toEqual(['library', 'repertoire', 'setlists', 'bandmates'])
    expect(layout.order.slice(0, 2)).toEqual(['repertoire', 'setlists'])
  })

  it('keeps several pins in their relative order', () => {
    const layout = normalizeHomeLayout({
      ...DEFAULT_HOME_LAYOUT,
      pinned: ['bandmates', 'repertoire'],
    })
    expect(keysOf(layout)).toEqual(['repertoire', 'bandmates', 'setlists', 'library'])
  })

  it('unpins on a second toggle', () => {
    const pinned = pinWidget(DEFAULT_HOME_LAYOUT, 'bandmates')
    expect(keysOf(pinWidget(pinned, 'bandmates'))).toEqual(keysOf(DEFAULT_HOME_LAYOUT))
  })
})

describe('showing and hiding', () => {
  it('hides an element and brings it back in its old place', () => {
    const hidden = toggleWidget(DEFAULT_HOME_LAYOUT, 'setlists')
    expect(keysOf(hidden)).toEqual(['repertoire', 'bandmates', 'library'])
    expect(keysOf(toggleWidget(hidden, 'setlists'))).toEqual(keysOf(DEFAULT_HOME_LAYOUT))
  })

  it('can reveal an element that starts hidden', () => {
    const layout = toggleWidget(DEFAULT_HOME_LAYOUT, 'gigs')
    expect(keysOf(layout)).toEqual(['repertoire', 'setlists', 'bandmates', 'library', 'gigs'])
  })

  it('allows an empty dashboard, and a hidden element keeps its pin', () => {
    let layout = DEFAULT_HOME_LAYOUT
    for (const key of ['repertoire', 'setlists', 'bandmates', 'library']) {
      layout = toggleWidget(layout, key)
    }
    expect(visibleWidgets(layout)).toEqual([])

    const pinnedThenHidden = toggleWidget(pinWidget(DEFAULT_HOME_LAYOUT, 'library'), 'library')
    expect(pinnedThenHidden.pinned).toEqual(['library'])
    expect(keysOf(toggleWidget(pinnedThenHidden, 'library'))[0]).toBe('library')
  })
})

describe('reordering', () => {
  it('moves an element within the unpinned block', () => {
    const layout = moveWidget(DEFAULT_HOME_LAYOUT, 'library', -1)
    expect(keysOf(layout)).toEqual(['repertoire', 'setlists', 'library', 'bandmates'])
  })

  it('moves a pinned element only among pinned ones', () => {
    const layout = normalizeHomeLayout({ ...DEFAULT_HOME_LAYOUT, pinned: ['library', 'gigs'] })
    // gigs is hidden, so the pinned block is library alone: nothing to swap.
    expect(canMoveWidget(layout, 'library', -1)).toBe(false)
  })

  it('refuses to cross the pin boundary, in either direction', () => {
    const layout = pinWidget(DEFAULT_HOME_LAYOUT, 'library')
    expect(canMoveWidget(layout, 'library', 1)).toBe(false)
    expect(canMoveWidget(layout, 'repertoire', -1)).toBe(false)
    expect(keysOf(moveWidget(layout, 'repertoire', -1))).toEqual(keysOf(layout))
  })

  it('is a no-op for hidden keys and at the ends of the list', () => {
    // Rehearsals starts hidden and stays that way: moving it changes nothing.
    expect(keysOf(moveWidget(DEFAULT_HOME_LAYOUT, 'rehearsals', -1))).toEqual(
      keysOf(DEFAULT_HOME_LAYOUT),
    )
    expect(keysOf(moveWidget(DEFAULT_HOME_LAYOUT, 'repertoire', -1))).toEqual(
      keysOf(DEFAULT_HOME_LAYOUT),
    )
    expect(keysOf(moveWidget(DEFAULT_HOME_LAYOUT, 'library', 1))).toEqual(
      keysOf(DEFAULT_HOME_LAYOUT),
    )
  })

  it('reports where a move is possible so the editor can disable the arrow', () => {
    expect(canMoveWidget(DEFAULT_HOME_LAYOUT, 'repertoire', 1)).toBe(true)
    expect(canMoveWidget(DEFAULT_HOME_LAYOUT, 'library', -1)).toBe(true)
    expect(canMoveWidget(DEFAULT_HOME_LAYOUT, 'library', 1)).toBe(false)
  })

  it('offers "move to top" only when the element is not already first in its block', () => {
    expect(canMoveWidgetToTop(DEFAULT_HOME_LAYOUT, 'library')).toBe(true)
    expect(canMoveWidgetToTop(DEFAULT_HOME_LAYOUT, 'repertoire')).toBe(false)
    // Gigs is hidden, so it has no place in either block to move to.
    expect(canMoveWidgetToTop(DEFAULT_HOME_LAYOUT, 'gigs')).toBe(false)
    // The pinned block is measured on its own: Library is first among the
    // pinned even though it is not first on the dashboard's stored order.
    const pinnedLayout = normalizeHomeLayout({ ...DEFAULT_HOME_LAYOUT, pinned: ['library'] })
    expect(canMoveWidgetToTop(pinnedLayout, 'library')).toBe(false)
  })
})

describe('dragging to an index', () => {
  it('drops an element at the index the pointer measured', () => {
    // Moving Library to the front is the drag equivalent of three arrow taps.
    expect(keysOf(reorderWidget(DEFAULT_HOME_LAYOUT, 'library', 0))).toEqual([
      'library',
      'repertoire',
      'setlists',
      'bandmates',
    ])
    expect(keysOf(reorderWidget(DEFAULT_HOME_LAYOUT, 'repertoire', 3))).toEqual([
      'setlists',
      'bandmates',
      'library',
      'repertoire',
    ])
  })

  it('reorders pinned elements only among pinned ones', () => {
    const layout = normalizeHomeLayout({
      ...DEFAULT_HOME_LAYOUT,
      pinned: ['bandmates', 'repertoire'],
    })
    expect(keysOf(layout)).toEqual(['repertoire', 'bandmates', 'setlists', 'library'])
    expect(keysOf(reorderWidget(layout, 'bandmates', 0))).toEqual([
      'bandmates',
      'repertoire',
      'setlists',
      'library',
    ])
    // Index 3 is past the pinned block, so it clamps to the block's last place:
    // a drag cannot smuggle an element out of (or into) the pinned group.
    expect(keysOf(reorderWidget(layout, 'bandmates', 3))).toEqual([
      'repertoire',
      'bandmates',
      'setlists',
      'library',
    ])
  })

  it('clamps to the ends and leaves the non-block slots untouched', () => {
    const layout = reorderWidget(DEFAULT_HOME_LAYOUT, 'setlists', 99)
    expect(keysOf(layout)).toEqual(['repertoire', 'bandmates', 'library', 'setlists'])
    // gigs/rehearsals are hidden but must keep their stored positions.
    expect(layout.order.slice(4)).toEqual(['gigs', 'rehearsals'])
  })

  it('is a no-op for the same index, hidden keys, unknown keys and bad input', () => {
    for (const [layout, key, index] of [
      [DEFAULT_HOME_LAYOUT, 'repertoire', 0],
      [DEFAULT_HOME_LAYOUT, 'gigs', 0],
      [DEFAULT_HOME_LAYOUT, 'ghost', 0],
      [DEFAULT_HOME_LAYOUT, 'library', 1.5],
    ]) {
      expect(keysOf(reorderWidget(layout, key, index))).toEqual(keysOf(DEFAULT_HOME_LAYOUT))
    }
  })
})

describe('the view', () => {
  it('stores grid or list and rejects anything else', () => {
    expect(setHomeView(DEFAULT_HOME_LAYOUT, 'list').view).toBe('list')
    expect(setHomeView(DEFAULT_HOME_LAYOUT, 'masonry').view).toBe('grid')
  })

  it('does not change which elements are visible', () => {
    expect(keysOf(setHomeView(DEFAULT_HOME_LAYOUT, 'list'))).toEqual(keysOf(DEFAULT_HOME_LAYOUT))
  })
})
