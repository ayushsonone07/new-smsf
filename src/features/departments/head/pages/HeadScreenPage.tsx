import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { getSession } from '../../../../app/auth/session'
import { useHeadNav } from '../hooks/useHeadNav'
import { useHeadDepartmentId } from '../hooks/useHeadDepartmentId'
import { SCREEN_REGISTRY } from '../config/screenRegistry'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { ErrorState } from '../../../../components/ui/ErrorState'
import {
  buildDepartmentRoute,
  resolveDeptFromPath,
  resolvePortalRoleFromPath,
  resolveSlugFromPath,
} from '../utils/routeUtils'
import { normalizeDepartmentTypeName } from '../../../../api/dynamic-permission.api'
import { AutowebisionCustomersPage } from './AutowebisionCustomersPage'
import { DeliveredCustomersPage } from './DeliveredCustomersPage'
import { SALES_SCREENS } from '../../../sales/salesNav'
import { LeadsManagementPage } from '../../../sales/pages/LeadsManagementPage'
import {
  isFieldSalesDepartment,
  isSalesFamilyDepartment,
} from '../../../../utils/departmentFamilies'
import {
  buildFieldTrackingFeature,
  FIELD_TRACKING_SLUG,
} from '../../../field-sales/fieldTracking.constants'

interface HeadScreenPageProps {
  screenOverride?: string
}

/**
 * Resolves the slug from route params, screenOverride, or pathname,
 * and renders that screen's component.
 */
export function HeadScreenPage({ screenOverride }: HeadScreenPageProps = {}) {
  const { screen } = useParams({ strict: false }) as {
    screen?: string
  }
  const location = useLocation()
  const departmentId = useHeadDepartmentId()
  // `/{dept}-head/...` -> dept; the route params are not the department name any more.
  const deptFromUrl = resolveDeptFromPath(location.pathname) || undefined
  const role = resolvePortalRoleFromPath(location.pathname) ?? undefined
  const session = getSession()
  const effectiveDepartmentType = session?.user.departmentType || deptFromUrl
  const nav = useHeadNav(departmentId, effectiveDepartmentType)
  const navigate = useNavigate()
  const didRedirect = useRef(false)

  const ready = !nav.isPending && !nav.isError
  const targetSlug = screenOverride || screen || resolveSlugFromPath(location.pathname)
  const feature = ready && targetSlug ? nav.bySlug(targetSlug) : undefined
  const Screen = feature ? SCREEN_REGISTRY[feature.screen]?.component : undefined

  // Field Sales: the Field Tracking screen renders when navigated to directly,
  // even before the admin registers a DB route for it — unless the admin has
  // explicitly disabled that route.
  const isFieldTrackingScreen = Boolean(
    targetSlug === FIELD_TRACKING_SLUG &&
      isFieldSalesDepartment(effectiveDepartmentType) &&
      !nav.routesQuery.isMasterDisabled(FIELD_TRACKING_SLUG),
  )

  // The follow-ups of the team are part of Team performance: whoever has that page may open them.
  const followUpsOf = ready && targetSlug === 'follow-up-load' ? nav.bySlug('team-performance') : undefined

  // Fall back to the first enabled feature when the requested slug is unknown.
  // Redirect imperatively, once, instead of <Navigate> (see HeadIndexPage).
  let target: string | null = null
  if (ready && !feature && !isFieldTrackingScreen && !followUpsOf) {
    const firstEnabledFeature = nav.features[0]
    if (firstEnabledFeature) {
      const isUser = (role?.toUpperCase() === 'USER') || (session?.user.role === 'USER')
      const deptType = session?.user.departmentType || deptFromUrl
      const candidate = buildDepartmentRoute(
        firstEnabledFeature.slug,
        deptType,
        isUser ? 'USER' : 'HEAD',
      )
      if (candidate !== location.pathname) target = candidate
    }
  }

  useEffect(() => {
    if (!target || didRedirect.current) return
    didRedirect.current = true
    navigate({ to: target as never, replace: true })
  }, [navigate, target])

  if (nav.isPending) {
    return <LoadingState message="Loading..." />
  }

  if (nav.isError) {
    return (
      <ErrorState
        title="Unable to load menu"
        message={nav.error?.message}
        onRetry={() => nav.refetch()}
      />
    )
  }

  if (isFieldTrackingScreen) {
    const FieldTrackingScreen = SCREEN_REGISTRY['field-tracking'].component
    return <FieldTrackingScreen feature={feature ?? buildFieldTrackingFeature(departmentId)} />
  }

  if (followUpsOf) {
    const FollowUpLoad = SCREEN_REGISTRY['follow-up-load' as never] as (typeof SCREEN_REGISTRY)['custom']
    return <FollowUpLoad.component feature={followUpsOf} />
  }

  if (!feature) {
    if (target) return <LoadingState message="Redirecting..." />
    return (
      <ErrorState
        title="No pages enabled"
        message="The admin has not enabled any route for your department yet."
      />
    )
  }

  // The support "delivered" route may already exist as a generic `custom`
  // feature created by the admin, so resolve it by slug as well as by screen.
  const isSupportDepartment = Boolean(
    effectiveDepartmentType &&
      normalizeDepartmentTypeName(effectiveDepartmentType) === 'SUPPORT_DEPARTMENT',
  )
  if (isSupportDepartment && targetSlug === 'delivered') {
    return <DeliveredCustomersPage feature={feature} />
  }

  // --- SALES, TELESALES & FIELD SALES: LEADS MANAGEMENT, SALES SUMMARY, CUSTOMER PAYMENTS ---
  const isSalesDepartment = Boolean(
    effectiveDepartmentType && (
      isSalesFamilyDepartment(effectiveDepartmentType) ||
      effectiveDepartmentType.toUpperCase().includes('SALES')
    ),
  )

  if (isSalesDepartment && Screen && SALES_SCREENS.includes(targetSlug)) return <Screen feature={feature} />
  if (isSalesDepartment && targetSlug === 'airtel-calls') {
    const SalesCalls = SCREEN_REGISTRY['sales-calls'].component
    return <SalesCalls feature={feature} />
  }

  const isSalesScreen =
    feature.screen === 'leads' ||
    feature.screen === ('manage-leads' as any) ||
    feature.screen === ('sales-summary' as any) ||
    feature.screen === ('customer-payments' as any) ||
    targetSlug === 'manage-leads' ||
    targetSlug === 'leads' ||
    targetSlug === 'sales-leads' ||
    targetSlug === 'sales-summary' ||
    targetSlug === 'customer-payments' ||
    targetSlug === 'customer-payment' ||
    targetSlug === 'payments' ||
    (isSalesDepartment && (
      targetSlug.includes('lead') ||
      targetSlug.includes('sales') ||
      targetSlug.includes('payment') ||
      feature.name?.toLowerCase().includes('lead') ||
      feature.name?.toLowerCase().includes('summary') ||
      feature.name?.toLowerCase().includes('payment')
    ))

  if (isSalesScreen) {
    const name = feature.name?.toLowerCase() ?? ''
    const slug =
      targetSlug === 'sales-summary' || (feature.screen as string) === 'sales-summary' || name.includes('summary')
        ? 'sales-summary'
        : ['customer-payments', 'customer-payment', 'payments'].includes(targetSlug) ||
            (feature.screen as string) === 'customer-payments' || name.includes('payment')
          ? 'customer-payments'
          : 'manage-leads'
    const SalesScreen = SCREEN_REGISTRY[slug].component
    return <SalesScreen feature={feature} />
  }

  if (!Screen) {
    return (
      <ErrorState
        title="Page not available"
        message="This page is not available yet."
      />
    )
  }

  const isAutowebsion = Boolean(
    effectiveDepartmentType && (
      normalizeDepartmentTypeName(effectiveDepartmentType) === 'AUTOWEBSION_DEPARTMENT' ||
      normalizeDepartmentTypeName(effectiveDepartmentType) === 'WEBSITE_DEPARTMENT' ||
      normalizeDepartmentTypeName(effectiveDepartmentType) === 'AUTOMATION_DEPARTMENT' ||
      effectiveDepartmentType.toUpperCase().includes('AUTOWEB') ||
      effectiveDepartmentType.toUpperCase().includes('WEBSITE') ||
      effectiveDepartmentType.toUpperCase().includes('AUTOMATION')
    ),
  )

  const isAutowebsionCustomerScreen =
    isAutowebsion &&
    (feature.screen === 'customers' ||
      (feature.screen as string) === 'customer-list' ||
      (feature.screen as string) === 'autowebision-customers' ||
      (feature.screen as string) === 'website-customers' ||
      (feature.screen as string) === 'automation-customers' ||
      targetSlug === 'customers' ||
      targetSlug === 'customer-list' ||
      targetSlug === 'all-customers' ||
      targetSlug === 'autowebision-customers' ||
      targetSlug === 'website-customers' ||
      targetSlug === 'automation-customers' ||
      targetSlug === 'website' ||
      targetSlug === 'automation')

  if (isAutowebsionCustomerScreen) {
    const isWebsiteDept =
      normalizeDepartmentTypeName(effectiveDepartmentType || '') === 'WEBSITE_DEPARTMENT' ||
      effectiveDepartmentType?.toUpperCase().includes('WEBSITE') ||
      targetSlug === 'website-customers' ||
      targetSlug === 'website' ||
      (feature.screen as string) === 'website-customers'

    const isAutomationDept =
      normalizeDepartmentTypeName(effectiveDepartmentType || '') === 'AUTOMATION_DEPARTMENT' ||
      effectiveDepartmentType?.toUpperCase().includes('AUTOMATION') ||
      targetSlug === 'automation-customers' ||
      targetSlug === 'automation' ||
      (feature.screen as string) === 'automation-customers'

    const defaultSubTab = isWebsiteDept
      ? 'WEBSITE'
      : isAutomationDept
        ? 'AUTOMATION'
        : 'ALL'

    return <AutowebisionCustomersPage feature={feature} defaultSubTab={defaultSubTab} />
  }

  return <Screen feature={feature} />
}
