import type { Role } from '@church-cards/server/actions'
import {
  Bell,
  CalendarDays,
  CalendarPlus,
  CircleCheckBig,
  Compass,
  LayoutGrid,
  Map,
  MapPin,
  Route,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react-native'
import { useAction } from './api'
import { keysOf } from './format'
import { useSession } from './session'

export const roleNames: Record<Role, string> = {
  pastor: 'Pastor',
  admin: 'Admin',
  visitation: 'Visitation',
  attendance: 'Attendance',
  outreach: 'Outreach',
}

export const roleSees: Record<Role, string> = {
  pastor: 'Every card, every field and private notes',
  admin: "Every card, except pastor-only fields and the pastor's notes",
  visitation: 'Only the people assigned to them, until the visit is done',
  attendance: 'Names, to take attendance. Nothing else',
  outreach: 'House numbers on their outing, only while it runs',
}

export const pages = {
  people: {
    path: '/',
    title: 'People',
    about: 'Every card in one place',
    icon: Users,
    for: ['pastor', 'admin', 'visitation'],
  },
  attendance: {
    path: '/attendance',
    title: 'Attendance',
    about: 'Tap a name when they arrive',
    icon: CircleCheckBig,
    for: ['pastor', 'admin', 'attendance'],
  },
  followup: {
    path: '/followup',
    title: 'Follow up',
    about: 'Regulars who have been away',
    icon: Bell,
    for: ['pastor', 'admin'],
  },
  visits: {
    path: '/visits',
    title: 'Visits',
    about: 'Who is visiting whom, and when',
    icon: CalendarDays,
    for: ['pastor', 'admin', 'visitation'],
  },
  map: { path: '/map', title: 'Map', about: 'Where everyone lives', icon: Map, for: ['pastor', 'admin', 'visitation'] },
  route: {
    path: '/route',
    title: 'Visit route',
    about: 'The shortest way to see everyone',
    icon: Route,
    for: ['pastor', 'admin', 'visitation'],
  },
  meet: {
    path: '/meet',
    title: 'Meeting place',
    about: 'What is closest to the whole group',
    icon: MapPin,
    for: ['pastor', 'admin'],
  },
  outings: {
    path: '/outings',
    title: 'Outings',
    about: 'Houses mark themselves as you walk',
    icon: Compass,
    for: ['pastor', 'admin', 'outreach'],
  },
  plan: {
    path: '/plan',
    title: 'Plan an outing',
    about: 'Streets, volunteers and survey',
    icon: CalendarPlus,
    for: ['pastor', 'admin'],
  },
  suggestions: {
    path: '/suggestions',
    title: 'Suggestions',
    about: 'Ideas from your assistant',
    icon: Sparkles,
    for: ['pastor', 'admin'],
  },
  fields: {
    path: '/fields',
    title: 'Card fields',
    about: 'What each card asks, and who sees it',
    icon: SlidersHorizontal,
    for: ['pastor', 'admin'],
  },
  access: {
    path: '/access',
    title: 'Roles and access',
    about: 'Who can see what',
    icon: Shield,
    for: ['pastor', 'admin'],
  },
  settings: {
    path: '/settings',
    title: 'Settings',
    about: 'Your church, calendar and assistant',
    icon: Settings,
    for: ['pastor', 'admin', 'visitation', 'attendance', 'outreach'],
  },
} as const satisfies Record<string, { path: string; title: string; about: string; icon: unknown; for: Role[] }>

export type PageName = keyof typeof pages
export const more = { path: '/more', title: 'More', icon: LayoutGrid } as const

type Staff = { roles: Role[] }
/** Who can be asked to visit someone. */
export const canVisit = ({ roles }: Staff) => roles.some((role) => role !== 'attendance' && role !== 'outreach')
/** Who can join an outing. */
export const canWalk = ({ roles }: Staff) => roles.some((role) => role !== 'attendance' && role !== 'visitation')

/** The church in use, and what this person may open there. */
export function useMe() {
  const { church: chosen, viewAs } = useSession()
  const { data: churches, errorUpdateCount, failureCount } = useAction('churches')
  const church = churches?.find(({ id }) => id === chosen) ?? null
  const actual = church?.roles ?? []
  const roles = viewAs && actual.includes('pastor') ? [viewAs] : actual
  const has = (...any: Role[]) => any.some((role) => roles.includes(role))
  const allowed = keysOf(pages).filter((page) => has(...pages[page].for))
  return {
    churches,
    hasFailed: errorUpdateCount + failureCount > 0,
    church,
    roles,
    has,
    lead: has('pastor', 'admin'),
    pastor: has('pastor'),
    isPastor: actual.includes('pastor'),
    allowed,
  }
}

/** Pages on the phone's bottom bar. The rest sit under More. */
export function tabsFor(allowed: PageName[]) {
  if (allowed.length <= 5) return { tabs: allowed, rest: [] }
  const tabs = (['people', 'attendance', 'outings', 'visits', 'map'] as const)
    .filter((page) => allowed.includes(page))
    .slice(0, 4)
  return { tabs, rest: allowed.filter((page) => !tabs.some((tab) => tab === page)) }
}
