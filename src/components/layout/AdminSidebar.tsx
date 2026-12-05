
import { useState, useRef, useEffect } from 'react'
import { revokeServerSession } from '../../api/auth.api'
import { useLocation, useNavigate } from '@tanstack/react-router'

import {
  clearSession,
  getSession,
} from '../../app/auth/session'

import { ProfileMenu } from '../common/ProfileMenu'
import { Icon } from '../head/shared/Icon'


import { ChevronDown, CalendarCheck } from 'lucide-react'
import { NAV_ITEMS, type NavItem, type NavPath } from './adminNav'

import './AdminSidebar.css'

interface AdminSidebarProps {
  onNavigate?: () => void
  onClose?: () => void
}

export function AdminSidebar({
  onNavigate,
  onClose,
}: AdminSidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()

  const [panelOpen, setPanelOpen] = useState(false)
  const [helpSupportOpen, setHelpSupportOpen] = useState(
    location.pathname.startsWith('/admin/help-support'),
  )
  const footerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!panelOpen) return

    function handleClickOutside(event: MouseEvent) {
      if (
        footerRef.current &&
        !footerRef.current.contains(event.target as Node)
      ) {
        setPanelOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPanelOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [panelOpen])

  const session = getSession()
  const role = session?.user.role

  const visibleItems = NAV_ITEMS.filter(
    (item) => role ? item.roles.includes(role) : false
  )
  const mainItems = visibleItems.filter((item) => !item.group)
  const managementItems = visibleItems.filter((item) => item.group === 'Management')

  function handleLogout() {
    revokeServerSession()
    clearSession()
    onNavigate?.()
    navigate({ to: '/login' })
  }

  function handleNavigation(to: NavPath) {
    setPanelOpen(false)
    onNavigate?.()
    navigate({ to })
  }

  function renderItem(item: NavItem) {
    const NavIcon = item.icon
    const active = item.isActive(location.pathname)

    if (item.children) {
      const expanded = helpSupportOpen || active
      return (
        <div className="nav-group" key={item.label}>
          <button
            type="button"
            className={`nav-item nav-item--parent ${active ? 'active' : ''}`}
            aria-expanded={expanded}
            onClick={() => setHelpSupportOpen((value) => !value)}
          >
            <span className="nav-item-tile"><NavIcon className="nav-item-icon" size={15} strokeWidth={1.9} aria-hidden="true" /></span>
            <span className="nav-item-label">{item.label}</span>
            <ChevronDown className={`nav-item-chevron ${expanded ? 'is-open' : ''}`} size={14} aria-hidden="true" />
          </button>
          {expanded && (
            <div className="nav-submenu">
              {item.children.map((child) => {
                const ChildIcon = child.icon
                const childActive = location.pathname === child.to
                return (
                  <a
                    key={child.to}
                    href={child.to}
                    className={`nav-subitem ${childActive ? 'active' : ''}`}
                    aria-current={childActive ? 'page' : undefined}
                    onClick={(event) => {
                      event.preventDefault()
                      handleNavigation(child.to)
                    }}
                  >
                    <ChildIcon size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{child.label}</span>
                  </a>
                )
              })}
            </div>
          )}
        </div>
      )
    }

    return (
      <a
        key={item.to}
        href={item.to}
        aria-current={active ? 'page' : undefined}
        className={`nav-item ${active ? 'active' : ''}`}
        onClick={(event) => {
          event.preventDefault()
          handleNavigation(item.to)
        }}
      >
        <span className="nav-item-tile">
          <NavIcon
            className="nav-item-icon"
            size={15}
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </span>

        <span className="nav-item-label">
          {item.label}
        </span>

        {item.badge !== undefined &&
          item.badge > 0 && (
            <span className="nav-item-badge">
              {item.badge}
            </span>
          )}
      </a>
    )
  }

  return (
    <aside className="sidebar admin-sidebar-v2">

      {/* Brand Header */}
      <div className="brand">
        <img
          className="brand-mark"
          src="/mbg-card-logo.svg"
          alt="MBG Card"
        />

        <div>
          <strong>MBG Card</strong>
          <span>Admin Portal</span>
        </div>

        <button
          type="button"
          className="sidebar-close"
          aria-label="Close sidebar"
          title="Close sidebar"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      {/* Navigation Menu */}
      <nav
        className="navigation"
        aria-label="Admin navigation"
      >
        <p className="nav-label">MAIN MENU</p>

        {mainItems.map(renderItem)}

        {/* HRM System uses cross-router navigation */}
        {role === 'ADMIN' && (
          <a
            href="/hrm/dashboard"
            className={`nav-item ${
              location.pathname.startsWith('/hrm')
                ? 'active'
                : ''
            }`}
            aria-current={
              location.pathname.startsWith('/hrm')
                ? 'page'
                : undefined
            }
            onClick={(event) => {
              event.preventDefault()
              setPanelOpen(false)
              onNavigate?.()
              window.location.href = '/hrm/dashboard'
            }}
          >
            <span className="nav-item-tile">
              <CalendarCheck
                className="nav-item-icon"
                size={15}
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </span>

            <span className="nav-item-label">
              HRM System
            </span>
          </a>
        )}

        {managementItems.length > 0 && (
          <>
            <p className="nav-label nav-label--group">MANAGEMENT</p>
            {managementItems.map(renderItem)}
          </>
        )}
      </nav>

      {/* Profile Footer */}
      <div
        ref={footerRef}
        className="sidebar-footer-container"
        style={{
          position: 'relative',
          marginTop: 'auto',
        }}
      >
        {panelOpen && (
          <div
            className="sidebar-profile-menu-popover"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 4px)',
              left: '2px',
              right: '2px',
              zIndex: 100,
              maxHeight: 'calc(100vh - 140px)',
              overflowY: 'auto',
            }}
          >
            <ProfileMenu
              variant="light"
              onNavigate={() => {
                setPanelOpen(false)
                onNavigate?.()
              }}
            />
          </div>
        )}

        <div
          className="sidebar-footer sidebar-footer--clickable"
          role="button"
          tabIndex={0}
          title="Open profile settings"
          aria-label="Open profile settings"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((value) => !value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' ||
              event.key === ' '
            ) {
              event.preventDefault()
              setPanelOpen((value) => !value)
            }
          }}
        >
          <div className="admin-avatar">
            {role === 'HEAD'
              ? 'H'
              : role === 'USER'
                ? 'U'
                : 'A'}
          </div>

          <div className="admin-info">
            <strong>
              {session?.user.name ?? 'Signed out'}
            </strong>
            <span>{role ?? '—'}</span>
          </div>

          <span
            className={`sidebar-footer__chevron${
              panelOpen ? ' is-open' : ''
            }`}
            aria-hidden="true"
          >
            ›
          </span>

          <button
            type="button"
            className="logout-button"
            aria-label="Logout"
            title="Logout"
            onClick={(event) => {
              event.stopPropagation()
              handleLogout()
            }}
          >
            <Icon name="logout" size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}
