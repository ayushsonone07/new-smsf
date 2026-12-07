import { createElement, useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { SHELL_OVERLAY_MAX, maxWidthQuery } from '../../../constants/breakpoints'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { HeadSidebar } from './HeadSidebar'
import { HeadTopbar } from './HeadTopbar'
import { NotificationCenter } from './NotificationCenter'
import { HeadShellContext } from './HeadShellContext'
import { getMenuIcon } from './headMenuIcons'
import type { JumpTarget } from '../../layout/JumpToPage'
import type {
  HeadAccount,
  HeadNavItem,
  HeadNotification,
  HeadRole,
} from '../../../features/departments/head/types/head.types'

interface HeadShellProps {
  /* sidebar */
  navItems: HeadNavItem[]
  navLoading?: boolean
  navError?: string
  onRetryNav?: () => void
  secondaryNavItems?: HeadNavItem[]
  activeKey: string
  onNavigate: (item: HeadNavItem) => void
  account: HeadAccount
  roleLabel?: string
  role?: HeadRole
  onRoleChange?: (role: HeadRole) => void
  onLogout: () => void
  /* topbar */
  /** Small label above the page title in the top bar, e.g. "Onboarding head". */
  portalLabel?: string
  title?: ReactNode
  subtitle?: ReactNode
  topbarContent?: ReactNode
  topbarActions?: ReactNode
  notifications?: HeadNotification[]
  onMarkAllRead?: () => void
  onNotificationsOpen?: () => void
  unreadNotificationCount?: number
  /* impersonation */
  impersonating?: { name: string; onExit: () => void } | null
  /* page */
  children: ReactNode
  defaultSidebarOpen?: boolean
  dashboardHeaderMode?: boolean
}

/**
 * Head/User console frame — sidebar + sticky topbar +
 * optional impersonation strip + page body. Every
 * page in the console renders inside this.
 */
export function HeadShell({
  navItems,
  navLoading = false,
  navError,
  onRetryNav,
  secondaryNavItems,
  activeKey,
  onNavigate,
  account,
  roleLabel = 'Department Head',
  role,
  onRoleChange,
  onLogout,
  title,
  subtitle,
  topbarContent,
  topbarActions,
  notifications,
  onMarkAllRead,
  onNotificationsOpen,
  unreadNotificationCount,
  impersonating,
  children,
  defaultSidebarOpen = true,
  dashboardHeaderMode = false,
  portalLabel,
}: HeadShellProps) {
  // UI fix: head.css turns the sidebar into an overlay drawer at <= 1024px and HeadSidebar.css
  // makes it full-screen at <= 768px, but the JS only auto-closed it at <= 760px. On iPad
  // portrait (768px) and 769–1024px tablets the menu stayed open over the page after a tap.
  // One breakpoint (constants/breakpoints.ts) is now used for both, and it re-syncs on resize.
  const isOverlay = useMediaQuery(maxWidthQuery(SHELL_OVERLAY_MAX.head))
  const [sidebarOpen, setSidebarOpen] = useState(
    () =>
      defaultSidebarOpen &&
      (typeof window === 'undefined' || window.innerWidth > SHELL_OVERLAY_MAX.head),
  )

  useEffect(() => {
    setSidebarOpen(defaultSidebarOpen && !isOverlay)
  }, [isOverlay, defaultSidebarOpen])

  // UI fix: lock page scroll while the overlay drawer is open (the admin shell already did this).
  useEffect(() => {
    if (!(isOverlay && sidebarOpen)) return
    document.body.classList.add('ui-scroll-locked')
    return () => document.body.classList.remove('ui-scroll-locked')
  }, [isOverlay, sidebarOpen])

  const toggleSidebar = useCallback(
    () => setSidebarOpen((value) => !value),
    [],
  )

  const jumpTargets = useMemo<JumpTarget[]>(
    () =>
      [...navItems, ...(secondaryNavItems ?? [])].map((item) => ({
        key: item.key,
        label: item.label,
        group: secondaryNavItems?.includes(item) ? 'Customer-facing' : 'Main menu',
        onSelect: () => onNavigate(item),
      })),
    [navItems, secondaryNavItems, onNavigate],
  )

  const activeItem = [...navItems, ...(secondaryNavItems ?? [])].find((item) => item.key === activeKey)
  const pageIcon = createElement(getMenuIcon({ label: activeItem?.label ?? '' }), {
    size: 20,
    strokeWidth: 1.9,
  })

  const shellContext = useMemo(
    () => ({ toggleSidebar }),
    [toggleSidebar],
  )

  return (
    <NotificationCenter
      items={notifications ?? []}
      roleLabel={roleLabel}
      onMarkAllRead={onMarkAllRead}
      onOpen={onNotificationsOpen}
      unreadCount={unreadNotificationCount}
    >
    <HeadShellContext.Provider value={shellContext}>
    <div className="hshell">
      {/* Mobile backdrop — closes sidebar on tap */}
      <div
        className={`hside-backdrop${sidebarOpen ? ' is-visible' : ''}`}
        onClick={() => setSidebarOpen(false)}
        role="presentation"
      />

      <HeadSidebar
        open={sidebarOpen}
        onToggle={toggleSidebar}
        roleLabel={roleLabel}
        items={navItems}
        isLoading={navLoading}
        loadError={navError}
        onRetry={onRetryNav}
        secondaryItems={secondaryNavItems}
        activeKey={activeKey}
        onSelect={(item) => {
          onNavigate(item)
          /* Auto-close the sidebar after navigation whenever it is an overlay drawer */
          if (isOverlay) setSidebarOpen(false)
        }}
        account={account}
        role={role}
        onRoleChange={onRoleChange}
        onLogout={onLogout}
      />

      <main className="hmain">
        {/* Design (TaskCRM UI): the top bar (title, jump search, bell) shows on every page,
            the dashboard included; the dashboard banner keeps only its own refresh. */}
        <HeadTopbar
          title={title}
          subtitle={subtitle}
          portalLabel={portalLabel}
          actions={dashboardHeaderMode ? null : topbarActions}
          onToggleSidebar={toggleSidebar}
          jumpTargets={jumpTargets}
        >
          {topbarContent}
        </HeadTopbar>

        {/* UI fix (bug): `impersonating` was passed by HeadConsoleLayout but never rendered, so an
            admin viewing a department as its head had no way back from inside the shell. */}
        {impersonating ? (
          <div className="himp" role="status">
            <span>
              Viewing as <strong>{impersonating.name}</strong>
            </span>
            <button type="button" className="himp__btn" onClick={impersonating.onExit}>
              Exit to admin
            </button>
          </div>
        ) : null}

        <div className={`hbody${dashboardHeaderMode ? ' hbody--dashboard' : ''}`}>
          {/* Design: every page opens with an icon tile, title and one-line description. */}
          {!dashboardHeaderMode && title ? (
            <div className="hpage-head">
              <span className="hpage-head__icon" aria-hidden="true">
                {pageIcon}
              </span>
              <div className="hpage-head__text">
                <h2>{title}</h2>
                {subtitle ? <p>{subtitle}</p> : null}
              </div>
            </div>
          ) : null}
          {children}
        </div>
      </main>
    </div>
    </HeadShellContext.Provider>
    </NotificationCenter>
  )
}
