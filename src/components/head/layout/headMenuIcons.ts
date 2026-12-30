import {
  LayoutDashboard,
  UsersRound,
  History,
  Workflow,
  ChartNoAxesColumnIncreasing,
  Clock3,
  CalendarClock,
  ChartColumnIncreasing,
  CircleHelp,
  ClipboardList,
  PhoneCall,
  LifeBuoy,
  Banknote,
  Target,
  CalendarDays,
  MapPinned,
  Receipt,
  ContactRound,
  Trophy,
  Timer,
  Sparkles,
  FileText,
  MessagesSquare,
  UserCog,
  Building2,
  CreditCard,
  type LucideIcon,
  SlidersHorizontal,
} from 'lucide-react'
import type { HeadNavItem } from '../../../features/departments/head/types/head.types'

/*
 * Map dynamic menu labels to Lucide icons.
 * Existing HeadNavItem data and navigation keys
 * remain unchanged.
 */
const MENU_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  'department user': UsersRound,
  'customer list': ContactRound,
  'billing list': Receipt,
  history: History,
  'service flow': Workflow,
  'member performance': ChartNoAxesColumnIncreasing,
  attendance: Clock3,
  "today's follow-ups": CalendarClock,
  analytics: ChartColumnIncreasing,
  // Design icons for the remaining menu entries (they showed the "?" fallback before)
  'department users': UsersRound,
  'customers list': ContactRound,
  'help center': LifeBuoy,
  'help & support': LifeBuoy,
  'help and support': LifeBuoy,
  'salary management': Banknote,
  'my airtel calls': PhoneCall,
  'airtel calls': PhoneCall,
  'manage leads': Target,
  'leads': Target,
  '15 days meeting': CalendarDays,
  'field tracking': MapPinned,
  billing: Receipt,
  // Sales pages
  'all leads': Target,
  'team performance': Trophy,
  'work in time': Timer,
  'ai audit': Sparkles,
  reports: FileText,
  calls: PhoneCall,
  'my calls': PhoneCall,
  meetings: MessagesSquare,
  'sales team': UserCog,
  'my team': UserCog,
  'offices and targets': Building2,
  'my audit': Sparkles,
  'sales dashboard': ChartColumnIncreasing,
  'sales summary': ChartNoAxesColumnIncreasing,
  'customer payments': CreditCard,
  'lead agents': UsersRound,
  target: Target,
  'field sales': MapPinned,
  'team work': ClipboardList,
  'my work': ClipboardList,
  'sales settings': SlidersHorizontal,
  '': CircleHelp,
}

export function getMenuIcon(item: Pick<HeadNavItem, 'label'>): LucideIcon {
  const normalizedLabel = item.label.toLowerCase().trim()

  return MENU_ICONS[normalizedLabel] ?? CircleHelp
}

/* One-line page descriptions from the design, used when the backend menu has none. */
const PAGE_DESCRIPTIONS: Record<string, string> = {
  'department user': 'Team members, targets and attendance.',
  'department users': 'Team members, targets and attendance.',
  'customer list': 'Every customer in your department, phase and owner.',
  'customers list': 'Every customer in your department, phase and owner.',
  'billing list': 'Billing for your department’s customers.',
  history: 'Every task and status change by your team.',
  'service flow': 'Service steps and timelines for your department.',
  'member performance': 'Workload and progress of each team member.',
  attendance: 'Check in, check out and your monthly calendar.',
  analytics: 'Team results for the selected dates.',
  'help center': 'Tickets raised by customers and other departments.',
  'help & support': 'Tickets raised by customers and other departments.',
  'help and support': 'Tickets raised by customers and other departments.',
  'salary management': 'Targets and achievement-based pay for your team.',
  'my airtel calls': 'Direct and department calls (non-ticket).',
  'airtel calls': 'Direct and department calls (non-ticket).',
  'manage leads': 'Assign leads and follow them up.',
  leads: 'Assign leads and follow them up.',
  '15 days meeting': 'Follow-up meeting 15 days after onboarding.',
  'field tracking': 'Attendance, visits, distance and live location.',
  'team work': 'Open services and tickets of your team.',
  'my work': 'Your open services and tickets.',
}

export function getPageDescription(label: string | undefined): string {
  return PAGE_DESCRIPTIONS[(label ?? '').toLowerCase().trim()] ?? ''
}
