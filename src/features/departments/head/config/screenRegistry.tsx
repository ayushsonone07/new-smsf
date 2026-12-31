import { lazy, type ComponentType } from 'react'
import type {
  FeaturePermission,
  HeadScreenKey,
} from '../../../permissions/types/permission.types'

function lazyScreen<T extends Record<string, ComponentType<{ feature: FeaturePermission }>>>(
  loader: () => Promise<T>,
  exportName: keyof T,
) {
  return lazy(async () => {
    const module = await loader()
    return { default: module[exportName] }
  })
}

const DashboardPage = lazyScreen(() => import('../pages/DashboardPage'), 'DashboardPage')
const DepartmentUsersPage = lazyScreen(() => import('../pages/DepartmentUsersPage'), 'DepartmentUsersPage')
const CustomerListPage = lazyScreen(() => import('../pages/CustomerListPage'), 'CustomerListPage')
const AttendancePage = lazyScreen(() => import('../pages/AttendancePage'), 'AttendancePage')
const MeetingPage = lazyScreen(() => import('../pages/MeetingPage'), 'MeetingPage')
const SopPage = lazyScreen(() => import('../pages/SopPage'), 'SopPage')
const HelpCenterPage = lazyScreen(() => import('../pages/HelpCenterPage'), 'HelpCenterPage')
const HistoryPage = lazyScreen(() => import('../pages/HistoryPage'), 'HistoryPage')
const AnalyticsPage = lazyScreen(() => import('../pages/AnalyticsPage'), 'AnalyticsPage')
const ServiceFlowPage = lazyScreen(() => import('../pages/ServiceFlowPage'), 'ServiceFlowPage')
const MemberFlowPage = lazyScreen(() => import('../pages/MemberFlowPage'), 'MemberFlowPage')
const CustomFeaturePage = lazyScreen(() => import('../pages/CustomFeaturePage'), 'CustomFeaturePage')
const MyAirtelCallsPage = lazyScreen(() => import('../pages/MyAirtelCallsPage'), 'MyAirtelCallsPage')
const ManageServicesPage = lazyScreen(() => import('../pages/ManageServicesPage'), 'ManageServicesPage')
const SalaryManagementPage = lazyScreen(() => import('../pages/SalaryManagementPage'), 'SalaryManagementPage')
const AutowebisionCustomersPage = lazyScreen(() => import('../pages/AutowebisionCustomersPage'), 'AutowebisionCustomersPage')
const DeliveredCustomersPage = lazyScreen(() => import('../pages/DeliveredCustomersPage'), 'DeliveredCustomersPage')
const RecurringDashboardPage = lazyScreen(() => import('../pages/RecurringDashboardPage'), 'RecurringDashboardPage')
const LeadsManagementPage = lazyScreen(() => import('../../../sales/pages/LeadsManagementPage'), 'LeadsManagementPage')
const salesScreen = (name: keyof typeof import('../../../sales/pipeline')) =>
  lazy(async () => ({ default: (await import('../../../sales/pipeline'))[name] as ComponentType<{ feature: FeaturePermission }> }))
const TeamWorkPage = lazyScreen(() => import('../../../team-work/TeamWorkPage'), 'TeamWorkPage')
const TeamStructurePage = lazyScreen(() => import('../../../config/TeamStructurePage'), 'TeamStructurePage')
const FieldTrackingPage = lazyScreen(() => import('../../../field-sales/pages/FieldTrackingPage'), 'FieldTrackingPage')
const PlanManagementPage = lazyScreen(() => import('../../../plans/pages/PlanManagementPage'), 'PlanManagementPage')
const ConfirmationPreviewPage = lazy(() =>
  import('../../../../components/customers/confirmation').then((module) => ({
    default: (module.ConfirmationPreviewPage || module.default) as ComponentType<{ feature: FeaturePermission }>,
  })),
)

interface ScreenEntry {
  component: ComponentType<{ feature: FeaturePermission }>
  /** Title shown in the topbar; falls back to feature name. */
  title?: string
}

/**
 * screen key → page component. Admin picks the key
 * when creating a feature; the sidebar label, slug
 * and icon come from the feature itself.
 */
export const SCREEN_REGISTRY: Record<HeadScreenKey, ScreenEntry> = {
  dashboard: { component: DashboardPage, title: 'Dashboard' },
  users: { component: DepartmentUsersPage, title: 'Department Management' },
  'department-user': { component: DepartmentUsersPage, title: 'Department Users' },
  'department-users': { component: DepartmentUsersPage, title: 'Department Users' },
  customers: { component: CustomerListPage, title: 'Customer List' },
  'customer-list': { component: CustomerListPage, title: 'Customer List' },
  attendance: { component: AttendancePage, title: 'Attendance' },
  meeting: { component: MeetingPage, title: '15 Days Meeting' },
  sop: { component: SopPage, title: 'SOP' },
  'help-center': { component: HelpCenterPage, title: 'Help Center' },
  history: { component: HistoryPage as ComponentType<{ feature: FeaturePermission }>, title: 'Task History' },
  analytics: { component: AnalyticsPage as ComponentType<{ feature: FeaturePermission }>, title: 'Analytics' },
  'service-flow': { component: ServiceFlowPage as ComponentType<{ feature: FeaturePermission }>, title: 'Service Flow' },
  'member-flow': { component: MemberFlowPage as ComponentType<{ feature: FeaturePermission }>, title: 'Member Flow' },
  'member-performance': { component: MemberFlowPage as ComponentType<{ feature: FeaturePermission }>, title: 'Member Performance' },
  'help-support': { component: HelpCenterPage, title: 'Help & Support' },
  'airtel-calls': { component: MyAirtelCallsPage as ComponentType<{ feature: FeaturePermission }>, title: 'My Airtel Calls' },
  'manage-services': { component: ManageServicesPage as ComponentType<{ feature: FeaturePermission }>, title: 'Manage Services' },
  'salary-management': { component: SalaryManagementPage as ComponentType<{ feature: FeaturePermission }>, title: 'Salary Management' },
  'autowebision-customers': { component: AutowebisionCustomersPage, title: 'Autowebsion Customers' },
  'website-customers': { component: AutowebisionCustomersPage, title: 'Website Customers' },
  'automation-customers': { component: AutowebisionCustomersPage, title: 'Automation Customers' },
  delivered: { component: DeliveredCustomersPage, title: 'Delivered Customers' },
  'recurring-dashboard': { component: RecurringDashboardPage, title: 'Recurring Dashboard' },
  billing: { component: CustomFeaturePage, title: 'Billing List' },
  'billing-list': { component: CustomFeaturePage, title: 'Billing List' },
  leads: { component: LeadsManagementPage as any, title: 'Manage Leads' },
  'manage-leads': { component: LeadsManagementPage as any, title: 'Manage Leads' },
  'sales-leads': { component: LeadsManagementPage as any, title: 'Manage Leads' },
  'sales-summary': { component: salesScreen('SalesSummaryPage'), title: 'Sales Summary' },
  'customer-payments': { component: salesScreen('CustomerPaymentsPage'), title: 'Customer Payments' },
  'customer-payment': { component: salesScreen('CustomerPaymentsPage'), title: 'Customer Payments' },
  'sales-dashboard': { component: salesScreen('SalesNumbersPage'), title: 'Sales Dashboard' },
  // The page before it became part of the Sales team page.
  'lead-agents': { component: DepartmentUsersPage, title: 'Sales team' },
  'team-performance': { component: salesScreen('TeamPerformancePage'), title: 'Team performance' },
  'ai-audit': { component: salesScreen('SalesAuditPage'), title: 'AI audit' },
  'sales-reports': { component: salesScreen('SalesReportsPage'), title: 'Reports' },
  'sales-calls': { component: salesScreen('SalesCallsPage'), title: 'Calls' },
  'follow-ups': { component: salesScreen('FollowUpsPage'), title: "Today's follow-ups" },
  'follow-up-load': { component: salesScreen('FollowUpLoadPage'), title: 'Follow-ups' },
  'work-in-time': { component: salesScreen('WorkInTimePage'), title: 'Work in time' },
  'sales-meetings': { component: salesScreen('SalesMeetingsPage'), title: 'Meetings' },
  'sales-setup': { component: salesScreen('SalesSetupPage'), title: 'Offices and targets' },
  'sales-settings': { component: salesScreen('SalesSettingsPage'), title: 'Sales settings' },
  'my-target': { component: salesScreen('SalesTargetPage'), title: 'Target' },
  'team-work': { component: TeamWorkPage },
  'team-structure': { component: TeamStructurePage, title: 'My team' },
  'field-tracking': { component: FieldTrackingPage, title: 'Field Tracking' },
  plans: { component: PlanManagementPage as any, title: 'Plan Management' },
  'manage-plans': { component: PlanManagementPage as any, title: 'Plan Management' },
  confirmation: { component: ConfirmationPreviewPage as any, title: 'Confirmation Link' },
  confirm: { component: ConfirmationPreviewPage as any, title: 'Confirmation Link' },
  'confirmation-link': { component: ConfirmationPreviewPage as any, title: 'Confirmation Link' },
  custom: { component: CustomFeaturePage },
} as Record<string, ScreenEntry>
