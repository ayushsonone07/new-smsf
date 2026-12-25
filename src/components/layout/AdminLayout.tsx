import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Menu } from 'lucide-react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { SHELL_OVERLAY_MAX, maxWidthQuery } from '../../constants/breakpoints'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { AdminSidebar } from './AdminSidebar'
import { ADMIN_NAV_ITEMS, adminRouteTitle } from './adminNav'
import { JumpToPage, type JumpTarget } from './JumpToPage'
import { useSuperAdminNotifications } from './useSuperAdminNotifications'
import './AdminTheme.css'
import {
  NotificationCenter,
  NotificationsMenu,
} from '../head/layout'
import { AnnouncementBanner } from '../head/layout/AnnouncementBanner'

interface AdminLayoutProps {
  children: ReactNode
}

export function AdminLayout({
  children,
}: AdminLayoutProps) {
  // UI fix: the sidebar is an overlay drawer at <= 900px (index.css). Before, the open state was
  // read from window.innerWidth once and never updated, and the sidebar was never told to close
  // after a menu tap, so on phones the full-screen menu stayed on top of the new page.
  const isOverlay = useMediaQuery(maxWidthQuery(SHELL_OVERLAY_MAX.admin))
  const [sidebarOpen, setSidebarOpen] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.innerWidth > SHELL_OVERLAY_MAX.admin,
  )

  // Re-sync when crossing the breakpoint (rotate / resize): drawer closed on mobile, open on desktop.
  useEffect(() => {
    setSidebarOpen(!isOverlay)
  }, [isOverlay])

  const closeOnMobile = useCallback(() => {
    if (isOverlay) setSidebarOpen(false)
  }, [isOverlay])
  const { items, unreadCount, loadLatest, markAllRead } = useSuperAdminNotifications()
  const location = useLocation()
  const navigate = useNavigate()

  // Design: "Jump to a page" lists every sidebar page (and Help & Support sub-pages).
  const jumpTargets = useMemo<JumpTarget[]>(() => {
    const go = (to: string) => () => navigate({ to })
    const list: JumpTarget[] = []
    for (const item of ADMIN_NAV_ITEMS) {
      list.push({ key: item.to, label: item.label, icon: item.icon, group: item.group ?? 'Main menu', onSelect: go(item.to) })
      for (const child of item.children ?? []) {
        if (child.to === item.to) continue
        list.push({ key: child.to, label: child.label, icon: child.icon, group: item.label, onSelect: go(child.to) })
      }
    }
    return list
  }, [navigate])

  // Only close on Escape key or explicit user action (button click / backdrop)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setSidebarOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <NotificationCenter
      items={items}
      roleLabel="Super Admin"
      onMarkAllRead={markAllRead}
      onOpen={() => void loadLatest()}
      unreadCount={unreadCount}
    >
      <div
        className={`app-shell${
          sidebarOpen ? ' sidebar-open' : ''
        }`}
      >
        <AdminSidebar
          onClose={() => setSidebarOpen(false)}
          onNavigate={closeOnMobile}
        />

        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />

        <div className="main-content">
          <header className="shell-topbar">
            <button
              type="button"
              className="menu-button"
              aria-label="Open sidebar"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Design: portal name + current page instead of the logo (the logo is in the sidebar);
                the account card lives in the sidebar footer, so the profile chip is not repeated here. */}
            <div className="shell-title">
              <span className="shell-title__portal">Admin portal</span>
              <strong className="shell-title__page">{adminRouteTitle(location.pathname)}</strong>
            </div>

            <div className="shell-topbar__actions">
              <JumpToPage targets={jumpTargets} />
              <NotificationsMenu />
            </div>
          </header>

          <AnnouncementBanner />

          {children}
        </div>
      </div>
    </NotificationCenter>
  )
}
