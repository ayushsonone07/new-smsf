import type { IconName } from '../../components/head/shared/iconPaths'
import type { FeaturePermission, HeadScreenKey } from '../permissions/types/permission.types'
import type { HeadNavItem } from '../departments/head/types/head.types'

interface SalesScreen {
  slug: string
  label: string
  icon: IconName
  group: string
}

const TEAM = 'Team and reports'
const WORK = 'Daily work'
const MANAGE = 'Manage'
const ACCOUNT = 'My account'

/** Pages every sales department has. The admin can still turn one off with a route of the same name. */
const HEAD_SCREENS: SalesScreen[] = [
  { slug: 'team-performance', label: 'Team performance', icon: 'perf', group: TEAM },
  { slug: 'work-in-time', label: 'Work in time', icon: 'clock', group: TEAM },
  { slug: 'ai-audit', label: 'AI audit', icon: 'bot', group: TEAM },
  { slug: 'sales-reports', label: 'Reports', icon: 'book', group: TEAM },
  { slug: 'sales-dashboard', label: 'Sales Dashboard', icon: 'bar', group: TEAM },
  { slug: 'sales-summary', label: 'Sales Summary', icon: 'trend', group: TEAM },
  { slug: 'follow-ups', label: "Today's follow-ups", icon: 'clock', group: WORK },
  { slug: 'airtel-calls', label: 'Calls', icon: 'phone', group: WORK },
  { slug: 'sales-meetings', label: 'Meetings', icon: 'calendar', group: WORK },
  { slug: 'customer-payments', label: 'Customer Payments', icon: 'creditCard', group: WORK },
  { slug: 'users', label: 'Sales team', icon: 'users', group: MANAGE },
  { slug: 'sales-setup', label: 'Offices and targets', icon: 'settings', group: MANAGE },
  { slug: 'sales-settings', label: 'Sales settings', icon: 'layers', group: MANAGE },
  { slug: 'salary-management', label: 'Salary Management', icon: 'trend', group: MANAGE },
]

const AGENT_SCREENS: SalesScreen[] = [
  { slug: 'follow-ups', label: "Today's follow-ups", icon: 'clock', group: WORK },
  { slug: 'airtel-calls', label: 'My calls', icon: 'phone', group: WORK },
  { slug: 'sales-meetings', label: 'Meetings', icon: 'calendar', group: WORK },
  { slug: 'customer-payments', label: 'Customer Payments', icon: 'creditCard', group: WORK },
  { slug: 'sales-summary', label: 'Sales Summary', icon: 'trend', group: ACCOUNT },
  { slug: 'ai-audit', label: 'My audit', icon: 'bot', group: ACCOUNT },
  { slug: 'work-in-time', label: 'Work in time', icon: 'clock', group: ACCOUNT },
  { slug: 'my-target', label: 'Target', icon: 'trend', group: ACCOUNT },
]

/** City head, manager and team leader: the pages of the head with their own team in them, and their own target. */
const LEADER_SCREENS: SalesScreen[] = [
  ...HEAD_SCREENS.filter(({ slug, group }) => group !== MANAGE && slug !== 'sales-dashboard'),
  ...AGENT_SCREENS.filter(({ slug }) => slug === 'my-target'),
]

/** A leader whose level adds people. */
const MY_TEAM: SalesScreen = { slug: 'team-structure', label: 'My team', icon: 'users', group: MANAGE }

const screensOf = (isUser: boolean, leads: boolean, addsPeople = false) =>
  !isUser ? HEAD_SCREENS : !leads ? AGENT_SCREENS : addsPeople ? [...LEADER_SCREENS, MY_TEAM] : LEADER_SCREENS

export const SALES_SCREENS = ['team-performance', 'work-in-time', 'ai-audit', 'sales-reports', 'follow-ups', 'sales-meetings', 'sales-setup', 'sales-settings', 'my-target', 'sales-dashboard', 'sales-summary', 'customer-payments', 'lead-agents']

/** The Sales team page under the names the admin can give it. */
const TEAM_PAGES = ['users', 'department-user', 'department-users']

/** Older pages whose numbers are now on the sales pages. Their address still works. */
const REPLACED = ['analytics', 'sales-analytics', 'member-performance']

const LEADS = ['manage-leads', 'leads', 'sales-leads']

/** Adds the sales pages to what the admin has turned on for the department. */
export function withSalesScreens(features: FeaturePermission[], departmentId: string, isUser: boolean, isOff: (slug: string) => boolean, leads = false, addsPeople = false): FeaturePermission[] {
  const added = screensOf(isUser, leads, addsPeople)
    .filter(({ slug }) => !isOff(slug) && !features.some((feature) => feature.slug === slug || (slug === 'users' && TEAM_PAGES.includes(feature.slug))))
    .map(({ slug, label, icon }, index): FeaturePermission => ({
      id: `sales-feat-${slug}`,
      departmentId,
      name: label,
      description: label,
      enabled: true,
      userVisible: true,
      roleAPermission: 'CAN_EDIT',
      roleBPermission: 'CAN_READ',
      screen: slug as HeadScreenKey,
      slug,
      icon,
      order: features.length + index,
      category: 'screens',
      kind: 'screen',
    }))
  return [...features, ...added]
}

const LABELS: Record<string, string> = { ...Object.fromEntries(TEAM_PAGES.map((slug) => [slug, 'Sales team'])), attendance: 'Attendance', 'field-tracking': 'Field Sales' }

function place(slug: string, isUser: boolean, leads: boolean): { group?: string; order: number } {
  if (slug === 'dashboard') return { order: 0 }
  if (LEADS.includes(slug)) return { order: 1 }
  if (TEAM_PAGES.includes(slug)) return { group: isUser ? ACCOUNT : MANAGE, order: 0 }
  const screens = screensOf(isUser, leads, true)
  const index = screens.findIndex((screen) => screen.slug === slug)
  if (index >= 0) return { group: screens[index].group, order: index }
  if (slug === 'attendance') return { group: isUser ? ACCOUNT : MANAGE, order: 1 }
  return { group: WORK, order: 50 }
}

/** The sales menu in the order and groups of the design. */
export function salesMenu(items: HeadNavItem[], isUser: boolean, leads = false): HeadNavItem[] {
  const groups = [undefined, TEAM, WORK, MANAGE, ACCOUNT]
  return items
    .filter((item) => !REPLACED.includes(item.key))
    .map((item, index) => ({
      item: { ...item, label: LEADS.includes(item.key) ? (isUser ? 'Manage Leads' : 'All leads') : (!isUser && LABELS[item.key]) || item.label },
      ...place(item.key, isUser, leads),
      index,
    }))
    .sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.order - b.order || a.index - b.index)
    .map(({ item, group }) => ({ ...item, group }))
}
