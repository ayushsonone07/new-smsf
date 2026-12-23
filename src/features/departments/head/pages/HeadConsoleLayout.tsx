import { useEffect, useState, type ReactNode } from 'react'
import { revokeServerSession } from '../../../../api/auth.api'
import { Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { HeadShell } from '../../../../components/head/layout/HeadShell'
import { normalizeDepartmentTypeName } from '../../../../api/dynamic-permission.api'
import { useHeadNav } from '../hooks/useHeadNav'
import { useHeadDepartmentId } from '../hooks/useHeadDepartmentId'
import { useAdminPortalSwitch } from '../hooks/useAdminPortalSwitch'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { ErrorState } from '../../../../components/ui/ErrorState'
import { SCREEN_REGISTRY } from '../config/screenRegistry'
import { getPageDescription } from '../../../../components/head/layout/headMenuIcons'
import {
  clearSession,
  getAdminBackup,
  getSession,
  homeForRole,
  restoreAdminSession,
} from '../../../../app/auth/session'
import { IconButton } from '../../../../components/head/shared/IconButton'
import { useNotifications } from '../../../../components/layout/useNotifications'
import type { HeadRole } from '../types/head.types'

import { buildDepartmentRoute, resolveDeptFromPath, resolveSlugFromPath } from '../utils/routeUtils'

interface HeadConsoleLayoutProps {
  portalRole: HeadRole
  children?: ReactNode
  /** Page title / description for shared pages that are not department features (e.g. Plans). */
  pageTitle?: string
  pageDescription?: string
}

/**
 * Frame for every /head/* and /onboarding* route. Sidebar items come
 * from the admin-managed feature permissions; the
 * topbar title follows the current slug.
 */
export function HeadConsoleLayout({ portalRole, children, pageTitle, pageDescription }: HeadConsoleLayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activeFetchCount = useIsFetching()
  const [isManualRefresh, setIsManualRefresh] = useState(false)
  const session = getSession()
  const adminSwitch = useAdminPortalSwitch(location.pathname)
  const departmentId = useHeadDepartmentId()
  const deptFromUrl = resolveDeptFromPath(location.pathname) || undefined

  const effectiveDepartmentType = session?.user.departmentType || deptFromUrl
  const nav = useHeadNav(departmentId, effectiveDepartmentType)

  // Design: top bar reads "<Department> head / <Page>"; the page header repeats the page name
  // with a one-line description.
  const departmentName = effectiveDepartmentType
    ? effectiveDepartmentType
        .replace(/_DEPARTMENT$/i, '')
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    : ''
  const portalLabel = departmentName
    ? `${departmentName} ${portalRole === 'USER' ? 'user' : 'head'}`
    : undefined

  const slug = resolveSlugFromPath(location.pathname, portalRole)
  const feature = nav.bySlug(slug)
  const registry = feature ? SCREEN_REGISTRY[feature.screen] : undefined

  // The sales pages are called the same in the menu and above the page.
  const menuName = effectiveDepartmentType && normalizeDepartmentTypeName(effectiveDepartmentType) === 'SALES_DEPARTMENT'
    ? nav.items.find((item) => item.key === slug)?.label
    : undefined

  useEffect(() => {
    // Only canonicalize dynamic department URLs such as /sales/head/dashboard.
    // Standalone authenticated pages (for example /profile-update) also use
    // this shell but must not be redirected back to the department dashboard.
    if (
      !deptFromUrl ||
      !session?.user.departmentType ||
      session.user.role === 'ADMIN'
    ) return

    const canonicalPath = buildDepartmentRoute(
      slug,
      session.user.departmentType,
      session.user.role,
    )
    if (canonicalPath !== location.pathname) {
      navigate({ to: canonicalPath as never, replace: true })
    }
  }, [deptFromUrl, location.pathname, navigate, session?.user.departmentType, session?.user.role, slug])

  const {
    items: notifications,
    unreadCount,
    loadLatest,
    markAllRead: markAllNotificationsRead,
  } = useNotifications()

  const isImpersonating = getAdminBackup() !== null

  function handleExitImpersonation() {
    if (restoreAdminSession()) {
      const restored = getSession()
      // Full page load: a client-side navigate raced with the department page's own redirect
      // (landing on /head/department-user), and the head's cached data must not stay in memory.
      window.location.assign(
        homeForRole(restored?.user.role ?? 'ADMIN', restored?.user.departmentType),
      )
    } else {
      handleLogout()
    }
  }

  function handleLogout() {
    revokeServerSession()
    clearSession()
    navigate({ to: '/login' })
  }

  async function handleRefresh() {
    if (isManualRefresh) return
    setIsManualRefresh(true)
    try {
      await queryClient.invalidateQueries({ refetchType: 'active' })
      await queryClient.refetchQueries({ type: 'active' })
      window.dispatchEvent(new CustomEvent('head:refresh'))
    } finally {
      setIsManualRefresh(false)
    }
  }

  if (adminSwitch.status === 'switching') {
    return <LoadingState message={`Opening ${adminSwitch.department} as its department head...`} />
  }
  if (adminSwitch.status === 'failed') {
    return (
      <ErrorState
        title="Could not open this department"
        message={adminSwitch.message}
        retryLabel="Back to admin"
        onRetry={() => navigate({ to: '/admin' as never })}
      />
    )
  }

  return (
    <HeadShell
      navItems={nav.items}
      navLoading={nav.isPending}
      navError={nav.isError ? nav.error?.message : undefined}
      onRetryNav={() => nav.refetch()}
      secondaryNavItems={[]}
      activeKey={feature?.slug ?? slug}
      onNavigate={(item) => {
        if (item.to) navigate({ to: item.to })
      }}
      account={{
        label: session?.user.email ?? 'onboarding@mbg.com',
        roleLabel: portalRole === 'USER' ? 'Department User' : 'Department Head',
        initial: session?.user.name ?? 'O',
      }}
      roleLabel={portalRole === 'USER' ? 'Department User' : 'Department Head'}
      onLogout={handleLogout}
      impersonating={
        isImpersonating
          ? {
              name: session?.user.email ?? 'department',
              onExit: handleExitImpersonation,
            }
          : null
      }
      portalLabel={portalLabel}
      title={pageTitle ?? menuName ?? feature?.name ?? registry?.title ?? 'Head Panel'}
      subtitle={
        pageDescription ??
        // Auto-generated backend descriptions ("Dynamic route (sales/manage-leads)") are
        // internal, so the design's line is shown instead.
        ((feature?.description &&
        feature.description !== feature.name &&
        !/^dynamic route/i.test(feature.description)
          ? feature.description
          : getPageDescription(feature?.name)) || departmentName)
      }
      topbarActions={
        <IconButton
          icon="refresh"
          label="Refresh data"
          onClick={() => void handleRefresh()}
          disabled={isManualRefresh}
          className={
            isManualRefresh || activeFetchCount > 0
              ? 'head-refresh-button is-refreshing'
              : 'head-refresh-button'
          }
          variant="outline"
          size={34}
          iconSize={16}
        />
      }
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      onNotificationsOpen={() => void loadLatest()}
      unreadNotificationCount={unreadCount}
      dashboardHeaderMode={feature?.screen === 'dashboard'}
    >
      {children ?? <Outlet />}
    </HeadShell>
  )
}
