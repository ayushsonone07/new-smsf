import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Building2, Mail, Phone, User, X } from 'lucide-react'
import { Icon } from '../head/shared/Icon'
import type { IconName } from '../head/shared/iconPaths'
import { apiRequest } from '../../api/client'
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
  { key: 'services', label: 'My Services', icon: 'layers', to: '/customers/services' },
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
  const [profileOpen, setProfileOpen] = useState(false)
  const [liveProfile, setLiveProfile] = useState<{
    name?: string
    business?: string
    email?: string
    contact?: string
  } | null>(null)

  useEffect(() => {
    if (!profileOpen || !session?.customerId || !session?.email || !session?.username) return
    let active = true
    apiRequest<{
      data?: {
        ownerName?: string | null
        businessName?: string | null
        email?: string | null
        phone?: string | null
      }
    }>(
      `/api/common/customerDetails?customerId=${encodeURIComponent(session.customerId)}&contact=${encodeURIComponent(session.email)}`,
      {
        headers: {
          username: session.username,
          ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        },
      },
    )
      .then((res) => {
        if (!active || !res?.data) return
        setLiveProfile({
          name: res.data.ownerName || undefined,
          business: res.data.businessName || undefined,
          email: res.data.email || undefined,
          contact: res.data.phone || undefined,
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [profileOpen, session?.customerId, session?.email, session?.username, session?.accessToken])

  // Dynamic customer values with fallback
  const customerName = session?.name ?? 'Customer'
  const customerEmail = session?.email ?? 'Not signed in'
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
        {!collapsed ? (
          <span className="cdb-nav-label">{item.label}</span>
        ) : null}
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
            {!collapsed ? (
              <div className="cdb-brand-text">
                <span className="cdb-brand-title">MBG Card</span>
                <span className="cdb-brand-subtitle">CUSTOMER PORTAL</span>
              </div>
            ) : null}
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
        {!collapsed ? (
          <div className="cdb-account">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="cdb-account-user w-full rounded-lg p-1.5 text-left transition hover:bg-slate-100"
              title="View profile details"
            >
              <div
                className="cdb-account-avatar"
                style={{ background: '#4f46e5', color: '#ffffff', borderRadius: '6px' }}
              >
                {initial}
              </div>
              <div
                className="cdb-account-info"
                style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}
              >
                <span
                  className="cdb-account-email"
                  title={customerName}
                  style={{
                    display: 'block',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {customerName}
                </span>
                <span
                  className="cdb-account-role"
                  style={{
                    display: 'block',
                    fontSize: '11px',
                    color: 'var(--color-slate-500)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={customerEmail}
                >
                  {customerEmail}
                </span>
              </div>
            </button>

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
        ) : null}
      </aside>

      {/* Customer Profile Modal */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          style={{ animation: 'cdbProfileFade 180ms ease-out both' }}
          onClick={() => setProfileOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-[#e3e8f0] bg-white shadow-2xl"
            style={{ animation: 'cdbProfilePop 220ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
          >
            <style>{`
              @keyframes cdbProfileFade {
                from { opacity: 0; }
                to { opacity: 1; }
              }
              @keyframes cdbProfilePop {
                from { transform: scale(0.96) translateY(8px); opacity: 0; }
                to { transform: scale(1) translateY(0); opacity: 1; }
              }
            `}</style>

            <div className="flex items-center justify-between border-b border-[#e3e8f0] px-5 py-4">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[14px] font-bold text-white"
                  style={{ background: '#4f46e5' }}
                >
                  {initial}
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-[#111c33]">My Profile</h3>
                  <p className="text-[12px] text-[#56627a]">Customer account details</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e3e8f0] bg-[#f8fafc] text-[#56627a] transition hover:bg-[#eef2f7]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3 bg-[#f6f8fb] p-5">
              <div className="flex items-center gap-3 rounded-xl border border-[#e3e8f0] bg-white px-4 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-blue-700">
                  <User size={15} />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">Name</div>
                  <div className="truncate text-[14px] font-semibold text-[#111c33]">
                    {liveProfile?.name || customerName}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#e3e8f0] bg-white px-4 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ecfdf3] text-green-700">
                  <Building2 size={15} />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">Business</div>
                  <div className="truncate text-[14px] font-semibold text-[#111c33]">
                    {liveProfile?.business || session?.company || 'Not specified'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#e3e8f0] bg-white px-4 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-blue-700">
                  <Mail size={15} />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">Email</div>
                  <div className="truncate text-[14px] font-semibold text-[#111c33]">
                    {liveProfile?.email || customerEmail}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#e3e8f0] bg-white px-4 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fff3d6] text-[#7a4b00]">
                  <Phone size={15} />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">Contact</div>
                  <div className="truncate text-[14px] font-semibold text-[#111c33]">
                    {liveProfile?.contact || session?.phone || 'Not available'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#e3e8f0] bg-white px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false)
                  handleNavigate('/customers/details')
                }}
                className="text-[13px] font-semibold text-blue-700 hover:underline"
              >
                Open My Details
              </button>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded-xl bg-blue-700 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-blue-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
