import { Icon } from '../head/shared/Icon'
import { useNotificationCenter } from '../head/layout/NotificationCenter'
import { getCustomerSession } from '../../features/customers/hooks/useCustomerSession'

import type { ReactNode } from 'react'

interface CustomerDashboardTopbarProps {
  businessSwitcher?: ReactNode
  notificationCount?: number
  onToggleSidebar?: () => void
}

export function CustomerDashboardTopbar({
  // UI fix: defaulted to a fake "3" unread badge when the real count was not available.
  notificationCount = 0,
  onToggleSidebar,
  businessSwitcher,
}: CustomerDashboardTopbarProps) {
  const notificationCenter = useNotificationCenter()
  const isCustomerAuthenticated = Boolean(getCustomerSession())
  const count = notificationCenter?.unreadCount ?? notificationCount
  return (
    <header className="cdb-topbar">
      {onToggleSidebar ? (
        <button
          type="button"
          className="cdb-topbar-menu"
          aria-label="Toggle navigation"
          onClick={onToggleSidebar}
        >
          <Icon name="menu" size={18} />
        </button>
      ) : null}

      <div className="cdb-topbar-left">
        <h1 className="cdb-topbar-title">Customer Dashboard</h1>
        <p className="cdb-topbar-subtitle">
          {/* UI fix: this used to show internal staff copy ("What the customer sees…") to customers. */}
          Your services, billing and support — updated live
        </p>
      </div>

      <div className="cdb-topbar-right">
        {businessSwitcher}
        {isCustomerAuthenticated ? (
        <button
          type="button"
          className="cdb-topbar-notif"
          aria-label="Notifications"
          onClick={notificationCenter?.open}
        >
          <Icon name="bell" size={18} />
          {count > 0 ? (
            <span className="cdb-topbar-badge">{count}</span>
          ) : null}
        </button>
        ) : null}
      </div>
    </header>
  )
}
