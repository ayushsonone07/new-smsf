import { useNavigate } from '@tanstack/react-router'
import { Icon } from '../head/shared/Icon'
import type { IconName } from '../head/shared/iconPaths'
import { useCustomerSession } from '../../features/customers/hooks/useCustomerSession'

interface NavItem {
  key: string
  label: string
  icon: IconName
  to: string
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'grid', to: '/customers' },
  { key: 'my-details', label: 'My Details', icon: 'userIn', to: '/customers/details' },
  // Bug list: My Services, Billing & Bills and Apps are hidden from customers for now
  // (their pages stay in the code; the routes send customers back to the dashboard).
  { key: 'ai-service', label: 'AI Service', icon: 'bot', to: '/customers/ai-service' },
  { key: 'help-support', label: 'Help & Support', icon: 'help', to: '/customers/help-support' },
]

interface CustomerDashboardSidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  activeKey?: string
}

export function CustomerDashboardSidebar({
  collapsed,
  onToggleCollapse,
  activeKey = 'dashboard',
}: CustomerDashboardSidebarProps) {
  const navigate = useNavigate()
  const { session, logout } = useCustomerSession()

  // Dynamic customer values with fallback
  const customerName = session?.name ?? 'Customer'
  const customerEmail = session?.email ?? 'Not signed in'
  const customerId = session?.customerId ?? '—'
  const initial = customerName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase() || 'HD'

  function handleNavigate(to: string) {
    navigate({ to })
  }

  function renderNavItem(item: NavItem) {
    const isActive = item.key === activeKey

    return (
      <button
        key={item.key}
        type="button"
        className={`cdb-nav-item ${isActive ? 'is-active' : ''}`}
        title={item.label}
        onClick={() => handleNavigate(item.to)}
      >
        {isActive ? <span className="cdb-nav-accent-bar" /> : null}
        <span className="cdb-nav-icon">
          <Icon name={item.icon} size={18} strokeWidth={2} />
        </span>
        <span className="cdb-nav-label">{item.label}</span>
      </button>
    )
  }

  return (
    <>
      {!collapsed ? (
        <div
          className="cdb-sidebar-backdrop"
          onClick={onToggleCollapse}
          role="presentation"
        />
      ) : null}

      <aside className={`cdb-sidebar ${collapsed ? 'is-collapsed' : ''}`}>
        {/* Brand Header */}
        <div className="cdb-brand">
          <div className="cdb-brand-left">
            <img className="cdb-brand-logo" src="/mbg-card-logo.svg" alt="MBG Card" />
            <div className="cdb-brand-text">
              <span className="cdb-brand-title">MBG Card</span>
              <span className="cdb-brand-subtitle">CUSTOMER PORTAL</span>
            </div>
          </div>

          <button
            type="button"
            className="cdb-brand-toggle"
            aria-label="Toggle navigation"
            onClick={onToggleCollapse}
          >
            <Icon name="menu" size={18} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="cdb-nav">
          {NAV_ITEMS.map(renderNavItem)}
        </nav>

        {/* Account Footer with Customer ID & Logout */}
        <div className="cdb-account">
          <div className="cdb-account-user">
            <div
              className="cdb-account-avatar"
              style={{ background: '#1d4ed8', color: '#ffffff', borderRadius: '6px' }}
            >
              {initial}
            </div>
            <div className="cdb-account-info">
              <span className="cdb-account-email" title={customerEmail}>
                {customerName}
              </span>
              <span className="cdb-account-role">ID: {customerId}</span>
            </div>
          </div>

          {/* Logout button */}
          <button
            type="button"
            className="cdb-logout-btn"
            onClick={logout}
            title="Log out of customer account"
          >
            <Icon name="logout" size={16} />
            <span>Log out</span>
          </button>
        </div>
      </aside>
    </>
  )
}
