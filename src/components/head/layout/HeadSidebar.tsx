
import { Fragment, useCallback, useState, useRef, useEffect, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

import {
  ChevronDown,
  Menu,
  X,
  LogOut,
  Ticket,
  ListChecks,
  BarChart3,
  Users,
  PhoneCall,
  type LucideIcon,
} from 'lucide-react'

import { Avatar } from '../shared/Avatar'
import { SegmentedControl } from '../shared/SegmentedControl'
import { ProfileMenu } from '../../common/ProfileMenu'

import type {
  HeadAccount,
  HeadNavItem,
  HeadRole,
} from '../../../features/departments/head/types/head.types'

import {
  HELP_CENTER_TABS,
  canSeeHelpCenterMembers,
  isHelpSupportNavItem,
  setHelpCenterTab,
  useHelpCenterTab,
  type HelpCenterTab,
} from '../../../features/departments/head/utils/helpCenterTab'

import { getMenuIcon } from './headMenuIcons'
import './HeadSidebar.css'

const HELP_TAB_ICONS: Record<HelpCenterTab, LucideIcon> = {
  'assigned-tickets': Ticket,
  'all-tickets': ListChecks,
  analytics: BarChart3,
  'department-members': Users,
  calls: PhoneCall,
}

interface HeadSidebarProps {
  open: boolean
  onToggle: () => void
  roleLabel: string
  items: HeadNavItem[]
  isLoading?: boolean
  loadError?: string
  onRetry?: () => void
  secondaryItems?: HeadNavItem[]
  activeKey: string
  onSelect: (item: HeadNavItem) => void
  account: HeadAccount
  role?: HeadRole
  onRoleChange?: (role: HeadRole) => void
  onLogout: () => void
}

export function HeadSidebar({
  open,
  onToggle,
  roleLabel,
  items,
  isLoading = false,
  loadError,
  onRetry,
  secondaryItems = [],
  activeKey,
  onSelect,
  account,
  role,
  onRoleChange,
  onLogout,
}: HeadSidebarProps) {
  const [panelOpen, setPanelOpen] = useState(false)
  const [helpSubtabsOpen, setHelpSubtabsOpen] = useState(true)
  const helpTab = useHelpCenterTab()
  const helpTabs = HELP_CENTER_TABS.filter((t) => !t.headOnly || canSeeHelpCenterMembers())
  const accountRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties | null>(null)

  // The sidebar is only ~195px wide and clips its content, so the profile menu is drawn in a
  // portal: wider than the sidebar, anchored above the account row, and centred on phones.
  const placePopover = useCallback(() => {
    const row = accountRef.current?.getBoundingClientRect()
    if (!row) return
    const viewportWidth = window.innerWidth
    const isMobile = viewportWidth < 769
    const width = isMobile
      ? Math.min(300, viewportWidth - 24)
      : Math.max(180, Math.min(row.width, viewportWidth - 24))
    const left = isMobile
      ? (viewportWidth - width) / 2
      : Math.min(Math.max(8, row.left), viewportWidth - width - 8)
    setPopoverStyle({
      position: 'fixed',
      left,
      width,
      bottom: Math.max(12, window.innerHeight - row.top + 8),
      maxHeight: Math.max(220, row.top - 20),
      overflowY: 'auto',
      zIndex: 1200,
    })
  }, [])

  // Positioned when it opens (click handler below) and again whenever the window is resized.
  useEffect(() => {
    if (!panelOpen) return
    window.addEventListener('resize', placePopover)
    return () => window.removeEventListener('resize', placePopover)
  }, [panelOpen, placePopover])

  useEffect(() => {
    if (!panelOpen) return

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (
        accountRef.current &&
        !accountRef.current.contains(target) &&
        !popoverRef.current?.contains(target)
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

  function handleSelect(item: HeadNavItem, isSubItemClick = false) {
    if (isHelpSupportNavItem(item)) {
      if (!isSubItemClick) {
        if (item.key === activeKey) {
          setHelpSubtabsOpen((prev) => !prev)
          return
        }
        setHelpSubtabsOpen(true)
      }
    }
    setPanelOpen(false)
    onSelect(item)
  }

  function renderItem(item: HeadNavItem) {
    const active = item.key === activeKey
    const NavIcon = getMenuIcon(item)
    const isHelp = isHelpSupportNavItem(item)

    const button = (
      <button
        key={item.key}
        type="button"
        className={`hnav__item${active ? ' is-on' : ''}`}
        aria-current={active ? 'page' : undefined}
        title={item.label}
        onClick={() => handleSelect(item)}
      >
        <span className="hnav__tile">
          <NavIcon
            className="hnav__icon"
            size={15}
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </span>

        <span className="hnav__label" aria-hidden={!open}>
          {item.label}
        </span>
        {Boolean(item.badge) && <span className="hnav__badge" aria-label={`${item.badge} to do today`}>{item.badge! > 99 ? '99+' : item.badge}</span>}

        {isHelp && open && (
          <ChevronDown
            size={13}
            className={`hnav__chevron${active && helpSubtabsOpen ? ' is-expanded' : ''}`}
            aria-hidden="true"
          />
        )}
      </button>
    )

    // Sub-tabs appear only while Help & Support is the open screen and not collapsed.
    if (!active || !isHelp || !helpSubtabsOpen) return button

    return (
      <Fragment key={item.key}>
        {button}
        <div className="hnav__sub" role="group" aria-label={`${item.label} sections`}>
          {helpTabs.map((tab) => {
            const SubIcon = HELP_TAB_ICONS[tab.key]
            const subActive = active && helpTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                className={`hnav__subitem${subActive ? ' is-on' : ''}`}
                aria-current={subActive ? 'page' : undefined}
                title={tab.label}
                onClick={() => {
                  setHelpCenterTab(tab.key)
                  handleSelect(item, true)
                }}
              >
                <SubIcon className="hnav__subicon" size={14} strokeWidth={1.9} aria-hidden="true" />
                <span className="hnav__label" aria-hidden={!open}>
                  {tab.label}
                </span>
              </button>
            )
          })}
        </div>
      </Fragment>
    )
  }

  return (
    <aside
      className={`hside head-sidebar-v2${
        open ? '' : ' is-collapsed'
      }`}
      aria-label="Department navigation"
    >
      {/* Brand Header */}
      <div className="hbrand">
        <img
          className="hbrand__mark"
          src="/mbg-card-logo.svg"
          alt="MBG Card"
          aria-hidden={!open}
        />

        <div className="hbrand__text" aria-hidden={!open}>
          <strong>MBG Card</strong>
          <span>{roleLabel}</span>
        </div>

        <button
          type="button"
          className="hbrand__toggle"
          aria-label={open ? 'Close sidebar' : 'Open sidebar'}
          title={open ? 'Close sidebar' : 'Open sidebar'}
          aria-expanded={open}
          onClick={() => {
            setPanelOpen(false)
            onToggle()
          }}
        >
          {open ? <X size={16} /> : <Menu size={16} />}
        </button>
      </div>

      {/* Main Navigation */}
      <nav
        className="hnav"
        aria-label="Main navigation"
        aria-busy={isLoading}
      >
        {!items.some((item) => item.group) && (
          <p className="hnav__heading" aria-hidden={!open}>
            MAIN MENU
          </p>
        )}

        {isLoading ? (
          <div
            className="hnav__skeletons"
            role="status"
            aria-label="Loading navigation"
          >
            {Array.from({ length: 9 }, (_, index) => (
              <div
                className="hnav__skeleton"
                key={index}
              >
                <span className="hnav__skeleton-icon" />
                <span className="hnav__skeleton-label" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="hnav__error" role="alert">
            <span>Unable to load menu</span>

            {onRetry && (
              <button type="button" onClick={onRetry}>
                Try again
              </button>
            )}
          </div>
        ) : (
          <>
            {items.map((item, index) => {
              if (!item.group || item.group === items[index - 1]?.group) return renderItem(item)
              return (
                <Fragment key={`group-${item.key}`}>
                  <div className="hnav__group" aria-hidden={!open}>{item.group}</div>
                  {renderItem(item)}
                </Fragment>
              )
            })}

            {secondaryItems.length > 0 && (
              <>
                <div className="hnav__group" aria-hidden={!open}>
                  Customer-facing
                </div>

                {secondaryItems.map(renderItem)}
              </>
            )}
          </>
        )}
      </nav>

      {/* Profile Footer */}
      <div
        ref={accountRef}
        className="haccount"
        aria-hidden={!open}
        inert={!open}
        style={{ position: 'relative' }}
      >
          <button
            type="button"
            className="haccount__row haccount__row--clickable"
            title="Open profile settings"
            aria-label="Open profile settings"
            aria-expanded={panelOpen}
            onClick={() => {
              if (!panelOpen) placePopover()
              setPanelOpen(!panelOpen)
            }}
          >
            <Avatar
              name={account.initial ?? account.label}
              size={24}
              tone="brand"
            />

            <span className="haccount__text">
              <span className="haccount__name">
                {account.label}
              </span>

              <span className="haccount__role">
                {account.roleLabel}
              </span>
            </span>

            <span
              className={`haccount__chevron${
                panelOpen ? ' is-open' : ''
              }`}
              aria-hidden="true"
            >
              ›
            </span>
          </button>

          {open && panelOpen && popoverStyle &&
            createPortal(
              <div
                ref={popoverRef}
                className="sidebar-profile-menu-popover sidebar-profile-menu-popover--floating"
                style={popoverStyle}
              >
                <ProfileMenu
                  inSideMenu={items.map((item) => item.key)}
                  onNavigate={() => setPanelOpen(false)}
                />
              </div>,
              document.body,
            )}

          {role && onRoleChange && (
            <SegmentedControl
              fill
              size="sm"
              ariaLabel="Preview role"
              className="haccount__switch"
              value={role}
              onChange={onRoleChange}
              options={[
                { value: 'HEAD', label: 'Head' },
                { value: 'USER', label: 'User' },
              ]}
            />
          )}

          <button
            type="button"
            className="haccount__logout"
            onClick={onLogout}
          >
            <LogOut size={14} strokeWidth={1.9} />
            <span>Log out</span>
          </button>
      </div>
    </aside>
  )
}
