import { Link } from 'react-router-dom'
import { CalendarPlus, ListMusic, Music2, UserPlus } from 'lucide-react'

// Tier 1 shortcuts. Four equal columns, 44 px icons and a 64 px tap area:
// labels stay visible because an icon-only row is a guessing game on a phone.
// The `?new=1` parameter is consumed by each page to open its create form, so
// the shortcut really does the action instead of dropping the user on a list.
const ACTIONS = [
  { label: 'Setlist', to: '/setlists?new=1', Icon: ListMusic },
  { label: 'Song', to: '/songs?new=1', Icon: Music2 },
  { label: 'Gig', to: '/gigs?new=1', Icon: CalendarPlus },
  { label: 'Invite', to: '/bandmates', Icon: UserPlus },
]

function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="mt-3 grid grid-cols-4 gap-1">
      {ACTIONS.map(({ label, to, Icon }) => (
        <Link
          key={label}
          to={to}
          className="group flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-cem-md px-1 py-2 outline-none transition-colors duration-150 hover:bg-cem-elevated/60 focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:bg-cem-elevated"
        >
          <span className="grid size-9 place-items-center rounded-full bg-cem-elevated text-cem-text ring-1 ring-inset ring-cem-hover/60 transition-colors duration-150 group-hover:text-cem-amber">
            <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="text-[11px] font-medium leading-none text-cem-secondary">
            {label}
          </span>
        </Link>
      ))}
    </nav>
  )
}

export default QuickActions
