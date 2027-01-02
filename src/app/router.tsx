/* eslint-disable react-refresh/only-export-components -- route configuration intentionally owns lazy component bindings */
import {
  createRootRoute,
  createRoute,
  createRouter,
  ErrorComponent,
  type ErrorComponentProps,
  Outlet,
  redirect,
  useLocation,
} from '@tanstack/react-router'
import { isStaleChunkError, reloadForStaleChunk } from './staleChunkReload'
import { lazy, Suspense } from 'react'

const HrmEmbed = lazy(() => import('../modules/hrm/HrmEmbed'))
import {
  requireAuth,
  requireRole,
  requireRoleDashboard,
  redirectAuthenticatedUser,
} from './middleware/auth.middleware'
import { getSession } from './auth/session'
import { AdminLayout } from '../components/layout/AdminLayout'
import { PageLayout } from '../components/layout/PageLayout'
import { DepartmentManagementPage } from '../features/departments/pages/DepartmentManagementPage'
import { AdminOverviewPage } from '../features/departments/pages/AdminOverviewPage'
import { PaymentSuccessPage } from '../features/payment/pages/PaymentSuccessPage'
import { PaymentFailurePage } from '../features/payment/pages/PaymentFailurePage'
import { LoginPage } from '../features/auth/pages/LoginPage'
import { HeadConsoleLayout } from '../features/departments/head/pages/HeadConsoleLayout'
import {
  legacyToStandardPath,
  resolvePortalRoleFromPath,
} from '../features/departments/head/utils/routeUtils'
import { AvailableSoonPage } from '../features/departments/head/pages/AvailableSoonPage'

// Route screens are deliberately split from the startup bundle. Several of the
// head/customer screens include large tables, charts and modal workflows; eager
// imports made Chrome parse and evaluate all of them before the small admin
// landing page could respond to input.
const ServicesListPage = lazy(() =>
  import('../features/departments/pages/ServicesListPage').then((module) => ({ default: module.ServicesListPage })),
)
const NewServicePage = lazy(() =>
  import('../features/departments/pages/ServicesListPage').then((module) => ({ default: module.NewServicePage })),
)
const AdminTimelinesPage = lazy(() =>
  import('../features/departments/pages/AdminTimelinesPage').then((module) => ({ default: module.AdminTimelinesPage })),
)
const NotificationHistoryPage = lazy(() =>
  import('../features/notifications/pages/NotificationHistoryPage').then((module) => ({ default: module.NotificationHistoryPage })),
)
const AnnouncementsPage = lazy(() =>
  import('../features/announcements/pages/AnnouncementsPage').then((module) => ({ default: module.AnnouncementsPage })),
)
const AdminApprovalsPage = lazy(() =>
  import('../features/departments/pages/AdminApprovalsPage').then((module) => ({ default: module.AdminApprovalsPage })),
)
const AdminHelpSupportPage = lazy(() =>
  import('../features/departments/pages/AdminHelpSupportPage').then((module) => ({ default: module.AdminHelpSupportPage })),
)
const HelpSupportConfigPage = lazy(() =>
  import('../features/help-support/pages/HelpSupportConfigPage').then((module) => ({ default: module.HelpSupportConfigPage })),
)
const HelpSupportSettingsPage = lazy(() =>
  import('../features/help-support/pages/HelpSupportSettingsPage').then((module) => ({ default: module.HelpSupportSettingsPage })),
)
const AdminAirtelServicePage = lazy(() =>
  import('../features/departments/pages/AdminAirtelServicePage').then((module) => ({ default: module.AdminAirtelServicePage })),
)
const AdminDepartmentImportPage = lazy(() =>
  import('../features/departments/pages/AdminDepartmentImportPage').then((module) => ({ default: module.AdminDepartmentImportPage })),
)
const AdminVoiceCampaignPage = lazy(() =>
  import('../features/departments/pages/AdminVoiceCampaignPage').then((module) => ({ default: module.AdminVoiceCampaignPage })),
)
const AdminFeedbackCallsPage = lazy(() =>
  import('../features/departments/pages/AdminFeedbackCallsPage').then((module) => ({ default: module.AdminFeedbackCallsPage })),
)
const AdminFeedbackScheduleRulesPage = lazy(() =>
  import('../features/departments/pages/AdminFeedbackScheduleRulesPage').then((module) => ({ default: module.AdminFeedbackScheduleRulesPage })),
)
const AdminAuditLogsPage = lazy(() =>
  import('../features/departments/pages/AdminAuditLogsPage').then((module) => ({ default: module.AdminAuditLogsPage })),
)
const CreateDepartmentPage = lazy(() =>
  import('../features/departments/pages/CreateDepartmentPage').then((module) => ({ default: module.CreateDepartmentPage })),
)
const DepartmentDashboardPage = lazy(() =>
  import('../features/departments/pages/DepartmentDashboardPage').then((module) => ({ default: module.DepartmentDashboardPage })),
)
const DepartmentCustomersPage = lazy(() =>
  import('../features/departments/pages/DepartmentCustomersPage').then((module) => ({ default: module.DepartmentCustomersPage })),
)
const DepartmentHelpCenterPage = lazy(() =>
  import('../features/departments/pages/DepartmentHelpCenterPage').then((module) => ({ default: module.DepartmentHelpCenterPage })),
)
const SalaryManagementPage = lazy(() =>
  import('../features/departments/head/pages/SalaryManagementPage').then((module) => ({ default: module.SalaryManagementPage })),
)
const ConfigPage = lazy(() =>
  import('../features/config/ConfigPage').then((module) => ({ default: module.ConfigPage })),
)
const DepartmentServicesPage = lazy(() =>
  import('../features/departments/pages/DepartmentServicesPage').then((module) => ({ default: module.DepartmentServicesPage })),
)
const FeaturePermissionsPage = lazy(() =>
  import('../features/permissions/pages/FeaturePermissionsPage').then((module) => ({ default: module.FeaturePermissionsPage })),
)
const FinanceFeaturesPage = lazy(() =>
  import('../features/departments/pages/FinanceFeaturesPage').then((module) => ({ default: module.FinanceFeaturesPage })),
)
const FetchRoutesColumnsPage = lazy(() =>
  import('../features/permissions/pages/FetchRoutesColumnsPage').then((module) => ({ default: module.FetchRoutesColumnsPage })),
)
const ForbiddenPage = lazy(() =>
  import('../features/auth/pages/ForbiddenPage').then((module) => ({ default: module.ForbiddenPage })),
)
const HeadIndexPage = lazy(() =>
  import('../features/departments/head/pages/HeadIndexPage').then((module) => ({ default: module.HeadIndexPage })),
)
const HeadScreenPage = lazy(() =>
  import('../features/departments/head/pages/HeadScreenPage').then((module) => ({ default: module.HeadScreenPage })),
)
const CustomerLoginPage = lazy(() =>
  import('../features/customers/pages/CustomerLoginPage').then((module) => ({ default: module.CustomerLoginPage })),
)
const RegisterBusinessPage = lazy(() =>
  import('../features/customers/pages/RegisterBusinessPage').then((module) => ({ default: module.RegisterBusinessPage })),
)
const OfferPage = lazy(() =>
  import('../features/customers/pages/OfferPage').then((module) => ({ default: module.OfferPage })),
)
const NewRegisterPage = lazy(() =>
  import('../features/customers/pages/NewRegisterPage').then((module) => ({ default: module.NewRegisterPage })),
)
const SalesProposalPage = lazy(() =>
  import('../features/sales/pages/SalesProposalPage').then((module) => ({ default: module.SalesProposalPage })),
)
const LeadsManagementPage = lazy(() =>
  import('../features/sales/pages/LeadsManagementPage').then((module) => ({ default: module.LeadsManagementPage })),
)
const ScheduledBulkEmailPage = lazy(() =>
  import('../features/sales/pages/ScheduledBulkEmailPage').then((module) => ({ default: module.ScheduledBulkEmailPage })),
)
const CustomerDashboardPage = lazy(() =>
  import('../features/customers/pages/CustomerDashboardPage').then((module) => ({ default: module.CustomerDashboardPage })),
)
const CustomerDetailsPage = lazy(() =>
  import('../components/customers-dashboard/CustomerDetailsPage').then((module) => ({ default: module.CustomerDetailsPage })),
)
const CustomerServicesPage = lazy(() =>
  import('../features/customers/pages/CustomerServicesPage').then((module) => ({ default: module.CustomerServicesPage })),
)
const CustomerBillingPage = lazy(() =>
  import('../features/customers/pages/CustomerBillingPage').then((module) => ({ default: module.CustomerBillingPage })),
)
const CustomerAppsPage = lazy(() =>
  import('../features/customers/pages/CustomerAppsPage').then((module) => ({ default: module.CustomerAppsPage })),
)
const CustomerAiServicePage = lazy(() =>
  import('../features/customers/pages/CustomerAiServicePage').then((module) => ({ default: module.CustomerAiServicePage })),
)
const CustomerGenerateOfferPage = lazy(() =>
  import('../features/customers/pages/CustomerGenerateOfferPage').then((module) => ({ default: module.CustomerGenerateOfferPage })),
)
const CustomerMetaAdsScriptPage = lazy(() =>
  import('../features/customers/pages/CustomerMetaAdsScriptPage').then((module) => ({ default: module.CustomerMetaAdsScriptPage })),
)
const CustomerHelpSupportPage = lazy(() =>
  import('../features/customers/pages/CustomerHelpSupportPage').then((module) => ({ default: module.CustomerHelpSupportPage })),
)
const AdminCustomersPage = lazy(() =>
  import('../features/customers/pages/AdminCustomersPage').then((module) => ({ default: module.AdminCustomersPage })),
)
const AdminDailyReportPage = lazy(() =>
  import('../features/admin/pages/AdminDailyReportPage').then((module) => ({ default: module.AdminDailyReportPage })),
)
const AdminCustomerDetailsPage = lazy(() =>
  import('../features/customers/pages/AdminCustomerDetailsPage').then((module) => ({ default: module.AdminCustomerDetailsPage })),
)
const DepartmentPerformancePage = lazy(() =>
  import('../features/departments/pages/DepartmentPerformancePage').then((module) => ({ default: module.DepartmentPerformancePage })),
)
const ServiceFlowsDirectoryPage = lazy(() =>
  import('../features/departments/pages/ServiceFlowsDirectoryPage').then((module) => ({ default: module.ServiceFlowsDirectoryPage })),
)
const PlanManagementPage = lazy(() =>
  import('../features/plans/pages/PlanManagementPage').then((module) => ({ default: module.PlanManagementPage })),
)
const CouponsPage = lazy(() =>
  import('../features/coupons/pages/CouponsPage').then((module) => ({ default: module.CouponsPage })),
)
const CustomerPaymentPage = lazy(() =>
  import('../features/payment/pages/CustomerPaymentPage').then((module) => ({ default: module.CustomerPaymentPage })),
)
const SalesAuditPage = lazy(() =>
  import('../features/sales/pages/SalesAuditPage').then((module) => ({ default: module.SalesAuditPage })),
)
const SalesSummaryPage = lazy(() =>
  import('../features/sales/pages/SalesSummaryPage').then((module) => ({ default: module.SalesSummaryPage })),
)
const ProfileUpdatePage = lazy(() =>
  import('../features/profile/pages/ProfileUpdatePage').then((module) => ({ default: module.ProfileUpdatePage })),
)
const FieldTrackingPage = lazy(() =>
  import('../features/field-sales/pages/FieldTrackingPage').then((module) => ({ default: module.FieldTrackingPage })),
)
const ConfirmationPreviewPage = lazy(() =>
  import('../components/customers/confirmation').then((module) => ({ default: module.default || module.ConfirmationPreviewPage })),
)
const OnboardingConfirmationPage = lazy(() =>
  import('../features/customers/pages/OnboardingConfirmationPage').then((module) => ({ default: module.OnboardingConfirmationPage })),
)
const PaymentLinkPage = lazy(() =>
  import('../features/public-links/pages/PaymentLinkPage').then((module) => ({ default: module.PaymentLinkPage })),
)
const DeliveryConfirmationPage = lazy(() =>
  import('../features/public-links/pages/DeliveryConfirmationPage').then((module) => ({ default: module.DeliveryConfirmationPage })),
)
const FaceEnrollPage = lazy(() =>
  import('../features/public-links/pages/FaceEnrollPage').then((module) => ({ default: module.FaceEnrollPage })),
)

function NotFoundPage() {
  const session = getSession()

  if (session?.user.role === 'ADMIN') {
    return (
      <AdminLayout>
        <AvailableSoonPage />
      </AdminLayout>
    )
  }

  if (session?.user.role === 'HEAD' || session?.user.role === 'USER') {
    return (
      <HeadConsoleLayout portalRole={session.user.role}>
        <AvailableSoonPage />
      </HeadConsoleLayout>
    )
  }

  return (
    <PageLayout>
      <AvailableSoonPage />
    </PageLayout>
  )
}

function ProfileUpdateWithShell() {
  const session = getSession()

  if (session?.user.role === 'ADMIN') {
    return (
      <AdminLayout>
        <ProfileUpdatePage />
      </AdminLayout>
    )
  }

  if (session?.user.role === 'HEAD' || session?.user.role === 'USER') {
    return (
      <HeadConsoleLayout portalRole={session.user.role}>
        <ProfileUpdatePage />
      </HeadConsoleLayout>
    )
  }

  return <ProfileUpdatePage />
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: NotFoundPage,
})

const hrmRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/hrm/$',
  component: () => (
    <Suspense fallback={<div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-slate-500)' }}>Loading HRM...</div>}>
      <HrmEmbed />
    </Suspense>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: RegisterBusinessPage,
})

const registerBusinessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register-business',
  component: RegisterBusinessPage,
})

const newRegisterRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/new-register',
  component: NewRegisterPage,
})

/** Public: the plan of a proposal, the customer's details and the payment. */
const offerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/offer/$token',
  component: OfferPage,
})

const salesProposalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sales',
  component: SalesProposalPage,
})

/** Public: Razorpay payment-link callback (records payment_id). */
const paymentSuccessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/success',
  component: PaymentSuccessPage,
})

/** Public: CashFree / PayU failure redirect from SMSB (payment already marked FAILED). */
const paymentFailureRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/failure',
  component: PaymentFailurePage,
})

/** Public: links the old site sent to customers and staff. */
const paymentLinkRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment-link',
  component: PaymentLinkPage,
})

const paymentPayuRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/payu',
  component: PaymentLinkPage,
})

const paymentRazorpayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/razorpay',
  component: PaymentLinkPage,
})

const paymentEasebuzzRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/easebuzz',
  component: PaymentLinkPage,
})

const paymentCashfreeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/cashfree',
  component: PaymentLinkPage,
})

const customerDeliveryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/customer/delivery/$customerId',
  component: DeliveryConfirmationPage,
})

const faceEnrollRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/face/enroll',
  component: FaceEnrollPage,
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
  beforeLoad: redirectAuthenticatedUser,
})

const onboardingConfirmationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmation/onboarding',
  component: OnboardingConfirmationPage,
})

const departmentConfirmationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmation/department',
  component: OnboardingConfirmationPage,
})

const confirmationPreviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmation',
  component: ConfirmationPreviewPage,
})

const websiteConfirmationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confirmation/website',
  component: OnboardingConfirmationPage,
})

/**
 * Shared config pages a department head opens from the profile menu. For a head they render in
 * the head's own layout (their department menu), not the admin portal; the page data is already
 * limited to their department (app/auth/departmentScope.ts).
 */
const HEAD_SHARED_PAGES: Record<string, { title: string; description: string }> = {
  '/admin/plans': {
    title: 'Plan Management',
    description: 'Plans and pricing that include your department',
  },
  '/admin/service-flows': {
    title: 'Service Flows',
    description: "Your department's workflows and step sequences",
  },
  '/admin/department-performance': {
    title: 'Department Performance',
    description: 'Service completion metrics for your department',
  },
}

/** Short URLs of the shared pages; a head is sent to the /admin/... URL (head layout). */
function headSharedPageAlias(adminPath: string) {
  return () => {
    requireRole('ADMIN', 'HEAD')()
    if (getSession()?.user.role === 'HEAD') {
      throw redirect({ to: adminPath as never, replace: true })
    }
  }
}

function AuthedShell() {
  const { pathname } = useLocation()
  const session = getSession()
  const headPage =
    session?.user.role === 'HEAD' ? HEAD_SHARED_PAGES[pathname.replace(/\/+$/, '')] : undefined

  if (headPage) {
    return (
      <HeadConsoleLayout
        portalRole="HEAD"
        pageTitle={headPage.title}
        pageDescription={headPage.description}
      >
        <Outlet />
      </HeadConsoleLayout>
    )
  }

  return (
    <AdminLayout>
      <Outlet />
    </AdminLayout>
  )
}

const authedLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_authed',
  beforeLoad: requireAuth,
  component: AuthedShell,
})

const adminRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin',
  component: DepartmentManagementPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminOverviewRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/overview',
  component: AdminOverviewPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCreateDepartmentRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/create-department',
  component: CreateDepartmentPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCreateDepartmentNestedRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/departments/create',
  component: CreateDepartmentPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminServicesRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/services',
  component: ServicesListPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCreateServiceRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/services/new',
  component: NewServicePage,
  beforeLoad: requireRole('ADMIN'),
})

const adminTimelinesRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/timelines',
  component: AdminTimelinesPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminServiceFlowRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/service-flow',
  component: AdminTimelinesPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminAirtelServiceRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/airtel-service',
  component: AdminAirtelServicePage,
  beforeLoad: requireRole('ADMIN'),
})

const adminAirtelCallSettingRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/airtel-service/call-setting',
  component: AdminAirtelServicePage,
  beforeLoad: requireRole('ADMIN'),
})

const airtelServiceAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/airtel-service',
  component: AdminAirtelServicePage,
  beforeLoad: requireRole('ADMIN'),
})

const adminVoiceCampaignRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/voice-campaigns',
  component: AdminVoiceCampaignPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCloudObdSettingsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/voice-campaigns/cloud-settings',
  component: AdminVoiceCampaignPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminAirtelCampaignRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/voice-campaigns/airtel-campaign',
  component: AdminVoiceCampaignPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminAirtelObdSettingsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/voice-campaigns/airtel-settings',
  component: AdminVoiceCampaignPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminFeedbackCallsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/feedback-calls',
  component: AdminFeedbackCallsPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminFeedbackScheduleRulesRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/feedback-calls/schedule-rules',
  component: AdminFeedbackScheduleRulesPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminAuditLogsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/audit-logs',
  component: AdminAuditLogsPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCampaignsAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/campaigns',
  component: AdminVoiceCampaignPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminSalaryManagementRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/salary-management',
  component: SalaryManagementPage,
  beforeLoad: requireRole('ADMIN'),
})

const salaryManagementAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/salary-management',
  component: SalaryManagementPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminConfigRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/config',
  component: ConfigPage,
  beforeLoad: requireRole('ADMIN'),
})

const configAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/config',
  component: ConfigPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminApprovalsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/approvals',
  component: AdminApprovalsPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support',
  component: () => <AdminHelpSupportPage initialTab="tickets" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportCallsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support/calls',
  component: () => <AdminHelpSupportPage initialTab="calls" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportAnalyticsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support/analytics',
  component: () => <AdminHelpSupportPage initialTab="departments" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportDepartmentsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support/departments',
  component: () => <AdminHelpSupportPage initialTab="departments" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportStatusRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support/status',
  component: () => <HelpSupportConfigPage type="status" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportPriorityRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support/priority',
  component: () => <HelpSupportConfigPage type="priority" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminHelpSupportSettingsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/help-support/settings',
  component: HelpSupportSettingsPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCustomersRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/customers',
  component: AdminCustomersPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminCustomerDetailsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/customer-details',
  component: AdminCustomerDetailsPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminDepartmentImportRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/department-import',
  component: AdminDepartmentImportPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminDailyReportRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/daily-report',
  component: AdminDailyReportPage,
  beforeLoad: requireRole('ADMIN'),
})

/** Field Sales: Lystloc field-tracking dashboard (admin view of all Field Sales employees). */
const adminFieldSalesRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/field-sales',
  component: () => <FieldTrackingPage variant="admin" />,
  beforeLoad: requireRole('ADMIN'),
})

const adminNotificationHistoryRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/notification-history',
  component: NotificationHistoryPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminAnnouncementsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/announcements',
  component: AnnouncementsPage,
  beforeLoad: requireRole('ADMIN'),
})

const manageLeadsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/manage-leads',
  component: LeadsManagementPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminLeadsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/leads',
  component: LeadsManagementPage,
  beforeLoad: requireRole('ADMIN'),
})

const servicesAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/services',
  component: ServicesListPage,
  beforeLoad: requireRole('ADMIN'),
})

const departmentFeaturesRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/departments/$departmentId',
  component: FeaturePermissionsPage,
  beforeLoad: requireRole('ADMIN'),
})

const departmentFinanceRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/departments/$departmentId/finance',
  component: FinanceFeaturesPage,
  beforeLoad: requireRole('ADMIN'),
})

const adminDepartmentPerformanceRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/department-performance',
  component: DepartmentPerformancePage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const departmentPerformanceAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/department-performance',
  component: DepartmentPerformancePage,
  beforeLoad: headSharedPageAlias('/admin/department-performance'),
})

const adminServiceFlowsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/service-flows',
  component: ServiceFlowsDirectoryPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const serviceFlowsAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/service-flows',
  component: ServiceFlowsDirectoryPage,
  beforeLoad: headSharedPageAlias('/admin/service-flows'),
})

const adminPaymentsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/payments',
  component: CustomerPaymentPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const manageCustomerPaymentsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/manage-customers-payment',
  component: CustomerPaymentPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const adminPlansRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/plans',
  component: PlanManagementPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const adminCreatePlanRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/plans/new',
  component: PlanManagementPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const adminCouponsRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/coupons',
  component: CouponsPage,
  beforeLoad: requireRole('ADMIN'),
})

const plansAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/plans',
  component: PlanManagementPage,
  beforeLoad: headSharedPageAlias('/admin/plans'),
})

const adminSalesSummaryRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/sales-summary',
  component: SalesSummaryPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const adminSalesAuditRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/sales-audit',
  component: SalesAuditPage,
  beforeLoad: requireRole('ADMIN'),
})

const salesPage = <P extends string>(path: P, name: 'TeamPerformancePage' | 'FollowUpLoadPage' | 'SalesNumbersPage' | 'LeadAgentsPage') => ({
  getParentRoute: () => authedLayoutRoute,
  path,
  component: lazy(async () => ({ default: (await import('../features/sales/pipeline'))[name] })),
  beforeLoad: requireRole('ADMIN'),
})
const adminTeamPerformanceRoute = createRoute(salesPage('/admin/team-performance', 'TeamPerformancePage'))
const adminFollowUpLoadRoute = createRoute(salesPage('/admin/follow-up-load', 'FollowUpLoadPage'))
const adminSalesDashboardRoute = createRoute(salesPage('/admin/sales-dashboard', 'SalesNumbersPage'))
const adminLeadAgentsRoute = createRoute(salesPage('/admin/lead-agents', 'LeadAgentsPage'))

const adminTeamStructureRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/team-structure',
  component: lazy(async () => ({ default: (await import('../features/config/TeamStructurePage')).TeamStructurePage })),
  beforeLoad: requireRole('ADMIN'),
})

const adminTeamWorkRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/team-work',
  component: lazy(async () => ({ default: (await import('../features/team-work/TeamWorkPage')).TeamWorkPage })),
  beforeLoad: requireRole('ADMIN'),
})

const adminBulkEmailRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/bulk-email',
  component: ScheduledBulkEmailPage,
  beforeLoad: requireRole('ADMIN'),
})

const salesSummaryAliasRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/sales-summary',
  component: SalesSummaryPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const fetchRcRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/admin/fetch-rc',
  component: FetchRoutesColumnsPage,
  beforeLoad: requireRole('ADMIN', 'HEAD'),
})

const headLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_head',
  component: () => <HeadConsoleLayout portalRole="HEAD" />,
  beforeLoad: requireRoleDashboard('ADMIN', 'HEAD'),
})

const headIndexRoute = createRoute({
  getParentRoute: () => headLayoutRoute,
  path: '/head',
  component: HeadIndexPage,
})

/** Dynamic: slug comes from admin-managed feature permissions. */
const headScreenRoute = createRoute({
  getParentRoute: () => headLayoutRoute,
  path: '/head/$screen',
  component: HeadScreenPage,
})

const userLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_user',
  component: () => <HeadConsoleLayout portalRole="USER" />,
  beforeLoad: requireRoleDashboard('USER'),
})

const usersRoute = createRoute({
  getParentRoute: () => userLayoutRoute,
  path: '/users',
  component: () => <HeadIndexPage portalRole="USER" />,
})

const userScreenRoute = createRoute({
  getParentRoute: () => userLayoutRoute,
  path: '/users/$screen',
  component: HeadScreenPage,
})

const customerLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_customers',
  component: () => (
    <div className="cust-layout">
      <Outlet />
    </div>
  ),
})

const customerLoginRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/login',
  component: CustomerLoginPage,
})

const customerDashboardRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers',
  component: CustomerDashboardPage,
})

const customerDetailsRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/details',
  component: CustomerDetailsPage,
})

const customerServicesRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/services',
  component: CustomerServicesPage,
})

const customerBillingRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/billing',
  component: CustomerBillingPage,
  // Bug list: hidden from customers for now.
  beforeLoad: () => {
    throw redirect({ to: '/customers', replace: true })
  },
})

const customerAppsRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/apps',
  component: CustomerAppsPage,
  // Bug list: hidden from customers for now.
  beforeLoad: () => {
    throw redirect({ to: '/customers', replace: true })
  },
})

const customerAiServiceRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/ai-service',
  component: CustomerAiServicePage,
})

const customerGenerateOfferRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/ai-service/generate-offer',
  component: CustomerGenerateOfferPage,
})

const customerMetaAdsScriptRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/ai-service/meta-ads-script',
  component: CustomerMetaAdsScriptPage,
})

const customerHelpSupportRoute = createRoute({
  getParentRoute: () => customerLayoutRoute,
  path: '/customers/help-support',
  component: CustomerHelpSupportPage,
})

const directCustomerDetailsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/customer-details',
  component: CustomerDetailsPage,
})

const directCustomerServicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/customer-services',
  component: CustomerServicesPage,
})

const directCustomerBillingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/customer-billing',
  component: CustomerBillingPage,
})

const directCustomerAppsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/customer-apps',
  component: CustomerAppsPage,
})

const directAiServiceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ai-service',
  component: CustomerAiServicePage,
})

const directGenerateOfferRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ai-service/generate-offer',
  component: CustomerGenerateOfferPage,
})

const directMetaAdsScriptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ai-service/meta-ads-script',
  component: CustomerMetaAdsScriptPage,
})

const directHelpSupportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/help-support',
  component: CustomerHelpSupportPage,
})

const profileUpdateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile-update',
  component: ProfileUpdateWithShell,
  beforeLoad: requireAuth,
})

const forbiddenRoute = createRoute({
  getParentRoute: () => authedLayoutRoute,
  path: '/forbidden',
  component: ForbiddenPage,
})

const departmentDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/departments/$departmentId/dashboard',
  component: DepartmentDashboardPage,
})

const departmentCustomersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/departments/$departmentId/customers',
  component: DepartmentCustomersPage,
})

const departmentHelpCenterRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/departments/$departmentId/help-center',
  component: DepartmentHelpCenterPage,
})

const departmentServicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/departments/$departmentId/services',
  component: DepartmentServicesPage,
})

/**
 * Department portals — one URL standard for every department
 * (see routeUtils.buildDepartmentRoute):
 *   /{dept}-head[/{screen}]   e.g. /onboarding-head/meeting, /google-head/users
 *   /{dept}-user[/{screen}]   e.g. /onboarding-user/customers, /google-user/history
 * Screens are resolved dynamically from the admin-managed routes, so new
 * routes need no change here. Old URLs (/onboarding-dashboard-head-meeting,
 * /sales/head/leads, ...) redirect to the standard form.
 */
const redirectLegacyPortalPath = ({ location }: { location: { pathname: string } }) => {
  const target = legacyToStandardPath(location.pathname)
  if (target && target !== location.pathname) {
    throw redirect({ to: target as never, replace: true })
  }
}

function portalLayoutRoute(id: string, portalRole: 'HEAD' | 'USER') {
  return createRoute({
    getParentRoute: () => rootRoute,
    id,
    component: () => <HeadConsoleLayout portalRole={portalRole} />,
    beforeLoad: requireRoleDashboard('ADMIN', 'HEAD', 'USER'),
  })
}

const onboardingHeadLayoutRoute = portalLayoutRoute('_onboarding_head', 'HEAD')

const onboardingHeadIndexRoute = createRoute({
  getParentRoute: () => onboardingHeadLayoutRoute,
  path: '/onboarding-head',
  component: () => <HeadScreenPage screenOverride="dashboard" />,
})

const onboardingHeadScreenRoute = createRoute({
  getParentRoute: () => onboardingHeadLayoutRoute,
  path: '/onboarding-head/$screen',
  component: HeadScreenPage,
})

const onboardingUserLayoutRoute = portalLayoutRoute('_onboarding_user', 'USER')

const onboardingUserIndexRoute = createRoute({
  getParentRoute: () => onboardingUserLayoutRoute,
  path: '/onboarding-user',
  component: () => <HeadScreenPage screenOverride="dashboard" />,
})

const onboardingUserScreenRoute = createRoute({
  getParentRoute: () => onboardingUserLayoutRoute,
  path: '/onboarding-user/$screen',
  component: HeadScreenPage,
})

/** Old onboarding URLs: /onboarding and /onboarding/{screen} -> /onboarding-head[/{screen}]. */
const onboardingLegacyIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/onboarding',
  beforeLoad: redirectLegacyPortalPath,
})

const onboardingLegacyScreenRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/onboarding/$screen',
  beforeLoad: redirectLegacyPortalPath,
})

const googleLayoutRoute = portalLayoutRoute('_google', 'HEAD')

const googleHeadIndexRoute = createRoute({
  getParentRoute: () => googleLayoutRoute,
  path: '/google-head',
  component: () => <HeadScreenPage screenOverride="dashboard" />,
})

const googleHeadDynamicScreenRoute = createRoute({
  getParentRoute: () => googleLayoutRoute,
  path: '/google-head/$screen',
  component: HeadScreenPage,
})

const googleUserLayoutRoute = portalLayoutRoute('_google_user', 'USER')

const googleUserIndexRoute = createRoute({
  getParentRoute: () => googleUserLayoutRoute,
  path: '/google-user',
  component: () => <HeadScreenPage screenOverride="dashboard" />,
})

const googleUserDynamicScreenRoute = createRoute({
  getParentRoute: () => googleUserLayoutRoute,
  path: '/google-user/$screen',
  component: HeadScreenPage,
})

/**
 * Dynamic Department Portal Routes:
 * Matches URLs like http://localhost:5173/{department_name}/{routes}
 * e.g., /seo/dashboard, /seo/customers, /seo/users, /sales/dashboard, etc.
 */
const dynamicDepartmentLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_dynamic_dept',
  component: () => {
    const session = getSession()
    const portalRole =
      resolvePortalRoleFromPath(window.location.pathname) ??
      (session?.user.role === 'USER' ? 'USER' : 'HEAD')
    return <HeadConsoleLayout portalRole={portalRole} />
  },
  beforeLoad: (ctx) => {
    requireRoleDashboard('ADMIN', 'HEAD', 'USER')()
    redirectLegacyPortalPath(ctx)
  },
})

const dynamicDepartmentRoleScreenRoute = createRoute({
  getParentRoute: () => dynamicDepartmentLayoutRoute,
  path: '/$departmentName/$role/$screen',
  component: HeadScreenPage,
})

const dynamicDepartmentIndexRoute = createRoute({
  getParentRoute: () => dynamicDepartmentLayoutRoute,
  path: '/$departmentName',
  component: () => <HeadScreenPage screenOverride="dashboard" />,
})

const dynamicDepartmentScreenRoute = createRoute({
  getParentRoute: () => dynamicDepartmentLayoutRoute,
  path: '/$departmentName/$screen',
  component: HeadScreenPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  registerBusinessRoute,
  newRegisterRoute,
  offerRoute,
  salesProposalRoute,
  paymentSuccessRoute,
  paymentFailureRoute,
  paymentLinkRoute,
  paymentPayuRoute,
  paymentRazorpayRoute,
  paymentEasebuzzRoute,
  paymentCashfreeRoute,
  customerDeliveryRoute,
  faceEnrollRoute,
  loginRoute,
  googleLayoutRoute.addChildren([
    googleHeadIndexRoute,
    googleHeadDynamicScreenRoute,
  ]),
  googleUserLayoutRoute.addChildren([
    googleUserIndexRoute,
    googleUserDynamicScreenRoute,
  ]),
  onboardingHeadLayoutRoute.addChildren([
    onboardingHeadIndexRoute,
    onboardingHeadScreenRoute,
  ]),
  onboardingUserLayoutRoute.addChildren([
    onboardingUserIndexRoute,
    onboardingUserScreenRoute,
  ]),
  onboardingLegacyIndexRoute,
  onboardingLegacyScreenRoute,
  headLayoutRoute.addChildren([
    headIndexRoute,
    headScreenRoute,
  ]),
  userLayoutRoute.addChildren([
    usersRoute,
    userScreenRoute,
  ]),
  authedLayoutRoute.addChildren([
    adminRoute,
    adminOverviewRoute,
    adminCreateDepartmentRoute,
    adminCreateDepartmentNestedRoute,
    adminCustomersRoute,
    adminCustomerDetailsRoute,
    adminDepartmentImportRoute,
    adminDailyReportRoute,
    adminNotificationHistoryRoute,
    adminAnnouncementsRoute,
    adminFieldSalesRoute,
    manageLeadsRoute,
    adminLeadsRoute,
    adminServicesRoute,
    adminCreateServiceRoute,
    adminTimelinesRoute,
    adminServiceFlowRoute,
    adminApprovalsRoute,
    adminHelpSupportRoute,
    adminHelpSupportCallsRoute,
    adminHelpSupportAnalyticsRoute,
    adminHelpSupportDepartmentsRoute,
    adminHelpSupportStatusRoute,
    adminHelpSupportPriorityRoute,
    adminHelpSupportSettingsRoute,
    adminAirtelServiceRoute,
    adminAirtelCallSettingRoute,
    airtelServiceAliasRoute,
    adminVoiceCampaignRoute,
    adminCloudObdSettingsRoute,
    adminAirtelCampaignRoute,
    adminAirtelObdSettingsRoute,
  adminFeedbackCallsRoute,
  adminFeedbackScheduleRulesRoute,
  adminAuditLogsRoute,
    adminCampaignsAliasRoute,
    adminSalaryManagementRoute,
    salaryManagementAliasRoute,
    adminConfigRoute,
    configAliasRoute,
    servicesAliasRoute,
    departmentFeaturesRoute,
    departmentFinanceRoute,
    fetchRcRoute,
    adminDepartmentPerformanceRoute,
    departmentPerformanceAliasRoute,
    adminServiceFlowsRoute,
    serviceFlowsAliasRoute,
    adminPaymentsRoute,
    manageCustomerPaymentsRoute,
    adminSalesSummaryRoute,
  adminSalesAuditRoute,
  adminTeamPerformanceRoute,
  adminFollowUpLoadRoute,
  adminSalesDashboardRoute,
  adminLeadAgentsRoute,
  adminTeamStructureRoute,
    adminTeamWorkRoute,
    adminBulkEmailRoute,
    salesSummaryAliasRoute,
    adminPlansRoute,
    adminCreatePlanRoute,
    adminCouponsRoute,
    plansAliasRoute,
    forbiddenRoute,
  ]),
  customerLayoutRoute.addChildren([
    customerLoginRoute,
    customerDashboardRoute,
    customerDetailsRoute,
    customerServicesRoute,
    customerBillingRoute,
    customerAppsRoute,
    customerAiServiceRoute,
    customerGenerateOfferRoute,
    customerMetaAdsScriptRoute,
    customerHelpSupportRoute,
  ]),
  directCustomerDetailsRoute,
  directCustomerServicesRoute,
  directCustomerBillingRoute,
  directCustomerAppsRoute,
  directAiServiceRoute,
  directGenerateOfferRoute,
  directMetaAdsScriptRoute,
  directHelpSupportRoute,
  onboardingConfirmationRoute,
  departmentConfirmationRoute,
  websiteConfirmationRoute,
  confirmationPreviewRoute,
  profileUpdateRoute,
  departmentDashboardRoute,
  departmentCustomersRoute,
  departmentHelpCenterRoute,
  departmentServicesRoute,
  hrmRoute,
  dynamicDepartmentLayoutRoute.addChildren([
    dynamicDepartmentRoleScreenRoute,
    dynamicDepartmentIndexRoute,
    dynamicDepartmentScreenRoute,
  ]),
])

/** Route errors: a page file from an older build reloads the app once; anything else shows the error. */
function RouteErrorFallback({ error }: ErrorComponentProps) {
  if (isStaleChunkError(error) && reloadForStaleChunk()) {
    return <p style={{ padding: 24, color: '#5b6b82' }}>Loading the latest version…</p>
  }
  return <ErrorComponent error={error} />
}

export const router = createRouter({
  routeTree,
  defaultErrorComponent: RouteErrorFallback,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}





