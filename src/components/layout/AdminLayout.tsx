import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Menu } from 'lucide-react'
import { SHELL_OVERLAY_MAX, maxWidthQuery } from '../../constants/breakpoints'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { AdminSidebar } from './AdminSidebar'
import { ProfileChip } from '../common/ProfileChip'
import { useSuperAdminNotifications } from './useSuperAdminNotifications'
import './AdminTheme.css'
import {
  NotificationCenter,
  NotificationsMenu,
} from '../head/layout'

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

            <span className="shell-brand">
              <img src="/mbg-card-logo.svg" alt="MBG Card" />
              <span className="shell-brand__label">Admin Portal</span>
            </span>

            <div className="shell-topbar__actions">
              <NotificationsMenu />
              <ProfileChip />
            </div>
          </header>

          {children}
        </div>
      </div>
    </NotificationCenter>
  )
}
