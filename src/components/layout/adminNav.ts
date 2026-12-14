// Admin sidebar pages (design "TaskCRM UI": Main menu + Management sections).
// Shared by the sidebar, the top-bar page title and "Jump to a page".
import type { UserRole } from '../../features/auth/types/auth.types'
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Workflow,
  UsersRound,
  FileSpreadsheet,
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
  GitBranch,
  BadgeCheck,
  TrendingUp,
  Banknote,
  PhoneCall,
  Settings,
  Route,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react'

export type NavPath =
  | '/admin'
  | '/admin/overview'
  | '/admin/create-department'
  | '/admin/customers'
  | '/admin/customer-details'
  | '/admin/department-import'
  | '/admin/services'
  | '/admin/plans'
  | '/admin/timelines'
  | '/admin/service-flow'
  | '/admin/notification-history'
  | '/admin/bulk-email'
  | '/admin/voice-campaigns'
  | '/admin/feedback-calls'
  | '/admin/field-sales'
  | '/admin/help-support'
  | '/admin/help-support/analytics'
  | '/admin/help-support/departments'
  | '/admin/help-support/status'
  | '/admin/help-support/priority'
  | '/admin/help-support/settings'
  | '/manage-leads'
  | '/manage-customers-payment'
  | '/admin/department-performance'
  | '/admin/service-flows'
  | '/admin/approvals'
  | '/admin/sales-summary'
  | '/admin/salary-management'
  | '/admin/airtel-service'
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
  children?: Array<{ to: NavPath; label: string; icon: LucideIcon }>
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
    label: 'Departments',
    icon: Building2,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname === '/admin' ||
      pathname.startsWith('/admin/departments') ||
      pathname === '/admin/create-department',
  },
  {
    to: '/admin/plans',
    label: 'Plans',
    icon: CreditCard,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/plans') ||
      pathname === '/plans',
  },
  {
    to: '/admin/timelines',
    label: 'Services & SOP',
    icon: Workflow,
    roles: ['ADMIN'],
    // Service List is the first tab of this page, so it has no menu item of its own.
    // '/admin/service-flow' is matched exactly: a prefix match also lit this item on
    // '/admin/service-flows' (Service Flows).
    isActive: (pathname) =>
      pathname.startsWith('/admin/timelines') ||
      pathname.startsWith('/admin/services') ||
      pathname === '/services' ||
      pathname === '/admin/service-flow' ||
      pathname.startsWith('/admin/service-flow/'),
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
    to: '/admin/customer-details',
    label: 'Customer Details',
    icon: ClipboardList,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/customer-details'),
  },
  {
    to: '/admin/department-import',
    label: 'Department Excel Import',
    icon: FileSpreadsheet,
    roles: ['ADMIN'],
    group: 'Management',
    isActive: (pathname) => pathname.startsWith('/admin/department-import'),
  },
  {
    to: '/manage-leads',
    label: 'Leads',
    icon: Target,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/manage-leads') ||
      pathname.startsWith('/leads') ||
      // Payments are the Leads page's "Customer Payments" tab (same screen).
      pathname.startsWith('/manage-customers-payment') ||
      pathname.startsWith('/admin/payments'),
  },
  {
    to: '/admin/field-sales',
    label: 'Field Sales',
    icon: MapPinned,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/field-sales'),
  },
  {
    to: '/admin/help-support/departments',
    label: 'Help & Support',
    icon: LifeBuoy,
    roles: ['ADMIN'],
    isActive: (pathname) =>
      pathname.startsWith('/admin/help-support'),
    children: [
      { to: '/admin/help-support/departments', label: 'All Departments', icon: Building2 },
      { to: '/admin/help-support', label: 'All Tickets', icon: Ticket },
      { to: '/admin/help-support/analytics', label: 'Analytics', icon: BarChart3 },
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
    to: '/admin/bulk-email',
    label: 'Bulk Email',
    icon: Mail,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/bulk-email'),
  },
  {
    to: '/admin/voice-campaigns',
    label: 'Voice Campaigns',
    icon: Megaphone,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/voice-campaigns') || pathname.startsWith('/admin/campaigns'),
  },
  {
    to: '/admin/feedback-calls',
    label: 'Feedback Calls',
    icon: PhoneCall,
    roles: ['ADMIN'],
    isActive: (pathname) => pathname.startsWith('/admin/feedback-calls'),
  },
  // Design: the management pages (before only reachable from the profile menu) get their own
  // sidebar section. The profile menu still links to them.
  ...([
    ['/admin/department-performance', 'Department Performance', BarChart3, ['/admin/department-performance', '/department-performance']],
    ['/admin/service-flows', 'Service Flows', GitBranch, ['/admin/service-flows', '/service-flows']],
    ['/admin/approvals', 'Approvals', BadgeCheck, ['/admin/approvals']],
    ['/admin/sales-summary', 'Sales Summary', TrendingUp, ['/admin/sales-summary', '/sales-summary']],
    ['/admin/salary-management', 'Salary Management', Banknote, ['/admin/salary-management', '/salary-management']],
    ['/admin/airtel-service', 'Airtel Service', PhoneCall, ['/admin/airtel-service', '/airtel-service']],
    ['/admin/config', 'Configuration', Settings, ['/admin/config', '/config']],
    ['/admin/fetch-rc', 'Routes & Columns', Route, ['/admin/fetch-rc']],
    ['/admin/coupons', 'Coupons', Ticket, ['/admin/coupons']],
  ] as const).map(([to, label, icon, prefixes]): NavItem => ({
    to,
    label,
    icon,
    roles: ['ADMIN'],
    group: 'Management',
    isActive: (pathname) => prefixes.some((prefix) => pathname.startsWith(prefix)),
  })),
]

/** Page title for the top bar and the entries for "Jump to a page" (design). */
export const ADMIN_NAV_ITEMS = NAV_ITEMS

export function adminRouteTitle(pathname: string): string {
  for (const item of NAV_ITEMS) {
    const child = item.children?.find((c) => c.to === pathname)
    if (child) return child.label
  }
  if (pathname.startsWith('/hrm')) return 'HRM System'
  return NAV_ITEMS.find((item) => item.isActive(pathname))?.label ?? 'Admin portal'
}
