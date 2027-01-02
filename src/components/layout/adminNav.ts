// Admin sidebar pages (design "TaskCRM UI": Main menu + Management sections).
// Shared by the sidebar, the top-bar page title and "Jump to a page".
import type { UserRole } from '../../features/auth/types/auth.types'
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Workflow,
  UsersRound,
  Target,
  Bell,
  LifeBuoy,
  Mail,
  CircleDot,
  Flag,
  BarChart3,
  Megaphone,
  MapPinned,
  Ticket,
  BadgeCheck,
  TrendingUp,
  Banknote,
  PhoneCall,
  Settings,
  Sliders,
  Route,
  ClipboardList,
  type LucideIcon,
  Network,
} from 'lucide-react'

export type NavPath =
  | '/admin'
  | '/admin/overview'
  | '/admin/create-department'
  | '/admin/customers'
  | '/admin/department-import'
  | '/admin/services'
  | '/admin/services/new'
  | '/admin/plans'
  | '/admin/plans/new'
  | '/admin/timelines'
  | '/admin/service-flow'
  | '/admin/notification-history'
  | '/admin/announcements'
  | '/admin/bulk-email'
  | '/admin/voice-campaigns'
  | '/admin/voice-campaigns/cloud-settings'
  | '/admin/voice-campaigns/airtel-campaign'
  | '/admin/voice-campaigns/airtel-settings'
  | '/admin/feedback-calls'
  | '/admin/audit-logs'
  | '/admin/field-sales'
  | '/admin/help-support'
  | '/admin/help-support/calls'
  | '/admin/help-support/analytics'
  | '/admin/help-support/departments'
  | '/admin/help-support/status'
  | '/admin/help-support/priority'
  | '/admin/help-support/settings'
  | '/manage-leads'
  | '/manage-customers-payment'
  | '/admin/department-performance'
  | '/admin/daily-report'
  | '/admin/service-flows'
  | '/admin/approvals'
  | '/admin/sales-summary'
  | '/admin/sales-audit'
  | '/admin/team-performance'
  | '/admin/team-work'
  | '/admin/sales-dashboard'
  | '/admin/lead-agents'
  | '/admin/team-structure'
  | '/admin/salary-management'
  | '/admin/airtel-service'
  | '/admin/airtel-service/call-setting'
  | '/admin/config'
  | '/admin/fetch-rc'
  | '/admin/coupons'
  | '/head'
  | '/users'

export interface NavItem {
  to: NavPath
  label: string
  icon: LucideIcon
  roles: UserRole[]
  isActive: (pathname: string) => boolean
  badge?: number
  /** Sidebar section (design: "Main menu" / "Management"). */
  group?: 'Management'
  children?: NavChild[]
}

export interface NavChild {
  to: NavPath
  label: string
  icon: LucideIcon
  children?: NavChild[]
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/admin/overview',
    label: 'Overview',
    icon: LayoutDashboard,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/overview'),
  },
  {
    to: '/admin',
    label: 'Department',
    icon: Building2,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname === '/admin' ||
      pathname.startsWith('/admin/departments') ||
      pathname === '/admin/create-department' ||
      pathname === '/admin/team-work',
    children: [
      { to: '/admin', label: 'All Department', icon: Building2 },
      { to: '/admin/create-department', label: 'Create Department', icon: Building2 },
      { to: '/admin/team-work', label: 'Team work', icon: ClipboardList },
      { to: '/admin/department-performance', label: 'Department Performance', icon: BarChart3 },
    ],
  },
  {
    to: '/admin/plans',
    label: 'Plans',
    icon: CreditCard,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/plans') ||
      pathname === '/plans' || pathname.startsWith('/admin/coupons'),
    children: [
      { to: '/admin/plans', label: 'All Plans', icon: CreditCard },
      { to: '/admin/plans/new', label: 'Add New Plan', icon: CreditCard },
      { to: '/admin/coupons', label: 'Coupons', icon: Ticket },
    ],
  },
  {
    to: '/admin/services',
    label: 'Services & SOP',
    icon: Workflow,
    roles: ['ADMIN'],
    // '/admin/service-flow' is matched exactly: a prefix match also lit this item on
    // '/admin/service-flows' (Service Flows).
    isActive: (pathname) =>
      pathname.startsWith('/admin/timelines') ||
      pathname.startsWith('/admin/services') ||
      pathname === '/services' ||
      pathname === '/admin/service-flow' ||
      pathname.startsWith('/admin/service-flow/'),
    children: [
      { to: '/admin/services', label: 'Service List', icon: Workflow },
      { to: '/admin/timelines', label: 'SOP & timeline', icon: Route },
      { to: '/admin/approvals', label: 'SOP Approvals', icon: BadgeCheck },
      { to: '/admin/services/new', label: 'New Service', icon: Building2 },
    ],
  },
  {
    to: '/admin/customers',
    label: 'Customers',
    icon: UsersRound,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/customers'),
  },
  {
    to: '/manage-leads',
    label: 'Leads',
    icon: Target,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/manage-leads') ||
      pathname.startsWith('/leads') ||
      ['/manage-customers-payment', '/admin/team-performance', '/admin/follow-up-load', '/admin/sales-', '/admin/lead-agents', '/admin/team-structure'].some((path) => pathname.startsWith(path)) ||
      pathname.startsWith('/admin/payments'),
    children: [
      { to: '/manage-leads', label: 'All leads', icon: Target },
      { to: '/admin/team-performance', label: 'Team performance', icon: BarChart3 },
      { to: '/admin/sales-dashboard', label: 'Sales Dashboard', icon: LayoutDashboard },
      { to: '/admin/sales-summary', label: 'Sales Summary', icon: TrendingUp },
      { to: '/admin/sales-audit', label: 'Sales Audit', icon: ClipboardList },
      { to: '/manage-customers-payment', label: 'Customer Payments', icon: Banknote },
      { to: '/admin/lead-agents', label: 'Sales team', icon: UsersRound },
      { to: '/admin/team-structure', label: 'Team structure', icon: Network },
    ],
  },
  {
    to: '/admin/field-sales',
    label: 'Field Sales',
    icon: MapPinned,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/field-sales'),
  },
  {
    to: '/admin/airtel-service',
    label: 'Airtel Service',
    icon: PhoneCall,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/airtel-service'),
    children: [
      { to: '/admin/airtel-service', label: 'Airtel Calls', icon: PhoneCall },
      { to: '/admin/airtel-service/call-setting', label: 'Call Setting', icon: Sliders },
    ],
  },
  {
    to: '/admin/audit-logs',
    label: 'Audit Logs',
    icon: BadgeCheck,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/audit-logs'),
  },
  {
    to: '/admin/help-support',
    label: 'Help & Support',
    icon: LifeBuoy,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/help-support'),
    children: [
      { to: '/admin/help-support/departments', label: 'All Department', icon: Building2 },
      { to: '/admin/help-support', label: 'All Tickets', icon: Ticket },
      { to: '/admin/help-support/calls', label: 'Tickets Calls', icon: PhoneCall },
      { to: '/admin/help-support/status', label: 'Status', icon: CircleDot },
      { to: '/admin/help-support/priority', label: 'Priority', icon: Flag },
      { to: '/admin/help-support/settings', label: 'Settings', icon: Settings },
    ],
  },
  {
    to: '/admin/notification-history',
    label: 'Notification History',
    icon: Bell,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/notification-history'),
  },
  {
    to: '/admin/voice-campaigns',
    label: 'Voice Campaigns',
    icon: Megaphone,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/voice-campaigns') || pathname.startsWith('/admin/campaigns') || pathname.startsWith('/admin/feedback-calls'),
    children: [
      { to: '/admin/voice-campaigns', label: 'Cloud Shop OBD', icon: Megaphone },
      { to: '/admin/voice-campaigns/airtel-campaign', label: 'Airtel Campaign', icon: PhoneCall },
      { to: '/admin/feedback-calls', label: 'Feedback Calls', icon: PhoneCall },
      {
        to: '/admin/voice-campaigns', label: 'Setting', icon: Settings,
        children: [
          { to: '/admin/voice-campaigns/cloud-settings', label: 'Cloud OBD Setting', icon: Settings },
          { to: '/admin/voice-campaigns/airtel-settings', label: 'Airtel OBD Setting', icon: Settings },
        ],
      },
    ],
  },
  // Design: the management pages (before only reachable from the profile menu) get their own
  // sidebar section. The profile menu still links to them.
  ...([
    ['/admin/salary-management', 'Salary Management', Banknote, ['/admin/salary-management', '/salary-management']],
  ] as const).map(([to, label, icon, prefixes]): NavItem => ({
    to,
    label,
    icon,
    roles: ['ADMIN'],
    group: 'Management',
    isActive: (pathname) => prefixes.some((prefix) => pathname.startsWith(prefix)),
  })),
  {
    to: '/admin/config',
    label: 'Other',
    icon: Settings,
    roles: ['ADMIN'],
    group: 'Management',
    isActive: (pathname) =>
      pathname.startsWith('/admin/config') ||
      pathname.startsWith('/admin/announcements'),
    children: [
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/admin/bulk-email', label: 'Bulk Email', icon: Mail },
      { to: '/admin/department-import', label: 'Department Excel Export', icon: Building2 },
    ],
  },
  {
    to: '/admin/daily-report',
    label: 'Daily Report',
    icon: ClipboardList,
    roles: ['ADMIN'],
    group: 'Management',
    isActive: (pathname) => pathname.startsWith('/admin/daily-report'),
  },
]

/** Page title for the top bar and the entries for "Jump to a page" (design). */
export const ADMIN_NAV_ITEMS = NAV_ITEMS

export function adminRouteTitle(pathname: string): string {
  const titlePath =
    pathname === '/services' ? '/admin/services' :
    pathname === '/admin/service-flow' ? '/admin/timelines' :
    pathname

  function findChildLabel(children: NavChild[]): string | undefined {
    for (const child of children) {
      if (child.to === titlePath) return child.label
      const nestedLabel = child.children ? findChildLabel(child.children) : undefined
      if (nestedLabel) return nestedLabel
    }
    return undefined
  }

  for (const item of NAV_ITEMS) {
    const childLabel = item.children ? findChildLabel(item.children) : undefined
    if (childLabel) return childLabel
  }
  if (pathname.startsWith('/hrm')) return 'HRM System'
  return NAV_ITEMS.find((item) => item.isActive(pathname))?.label ?? 'Admin portal'
}
