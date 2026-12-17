import { filterByModule } from '../domain/modules/moduleState.js'

// The existing destinations are grouped into the three
// cards the component draws. `href` stays the route: CardNav's own anchor is
// replaced by `renderNavLink` below, and it reads this field.
//
// Preserve the original 13 destinations and the existing Feedback Triage link.
//
// ALL THREE SHARE `surface`. A three-step ramp (surface / elevated / hover)
// gave each card its own weight, but the step from the bar's `base` up to
// `surface` is small enough that the first card read as bare bar with text on
// it. One fill for all three, plus the 1px `elevated` edge the card CSS now
// carries, makes each of them unambiguously a card. Separation between them
// comes from the 12px gap, which is what the gap is for.
export const NAV_CARDS = [
  {
    label: 'Play',
    bgColor: 'surface',
    textColor: 'text',
    links: [
      { label: 'Home', href: '/', ariaLabel: 'Go to Home' },
      { label: 'Repertoire', href: '/songs', ariaLabel: 'Go to Repertoire' },
      { label: 'Library', href: '/library', ariaLabel: 'Go to Library' },
      { label: 'Setlists', href: '/setlists', ariaLabel: 'Go to Setlists' },
      { label: 'Gigs', href: '/gigs', ariaLabel: 'Go to Gigs' },
    ],
  },
  {
    label: 'Band',
    bgColor: 'surface',
    textColor: 'text',
    links: [
      { label: 'Rehearsals', href: '/rehearsals', ariaLabel: 'Go to Rehearsals' },
      { label: 'Bandmates', href: '/bandmates', ariaLabel: 'Go to Bandmates' },
      { label: 'Organizations', href: '/organizations', ariaLabel: 'Go to Organizations' },
      { label: 'Services', href: '/services', ariaLabel: 'Go to Services' },
    ],
  },
  {
    label: 'System',
    bgColor: 'surface',
    textColor: 'text',
    links: [
      { label: 'Moderation', href: '/moderation', ariaLabel: 'Go to Moderation' },
      { label: 'Feedback Triage', href: '/feedback-triage', ariaLabel: 'Go to Feedback Triage' },
      { label: 'Notifications', href: '/notifications', ariaLabel: 'Go to Notifications' },
      { label: 'Settings', href: '/settings', ariaLabel: 'Go to Settings' },
      { label: 'Storage', href: '/settings/storage', ariaLabel: 'Go to Storage' },
    ],
  },
]

export function filterModuleNav(cards, state) {
  let changed = false
  const visible = cards.flatMap((card) => {
    const links = state ? filterByModule(card.links, state) : card.links.filter((link) => link.moduleKey === undefined)
    if (links.length === card.links.length) return [card]
    changed = true
    return links.length ? [{ ...card, links }] : []
  })
  // CardNav rebuilds its timeline when the items reference changes.
  return changed ? visible : cards
}
