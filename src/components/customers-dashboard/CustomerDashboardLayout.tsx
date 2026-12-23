import { useMemo, useState, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CustomerDashboardSidebar } from './CustomerDashboardSidebar'
import { CustomerDashboardTopbar } from './CustomerDashboardTopbar'
import { NotificationCenter } from '../head/layout/NotificationCenter'
import { AnnouncementBanner } from '../head/layout/AnnouncementBanner'
import { getCustomerAccountSession, getCustomerSession, selectCustomerBusiness } from '../../features/customers/hooks/useCustomerSession'
import { apiRequest } from '../../api/client'
import type { HeadNotification } from '../../features/departments/head/types/head.types'
import './CustomerDashboard.css'

interface CustomerDashboardLayoutProps {
  activeKey?: string
  children?: ReactNode
  standalone?: boolean
}

interface CustomerNotificationPayload {
  id?: string | number
  title?: string
  message?: string
  createdAt?: unknown
  timestamp?: unknown
  read?: boolean
  link?: string
}

interface CustomerNotificationPage {
  data?: CustomerNotificationPayload[]
}

interface UnreadCountResponse {
  data?: number
}

export function CustomerDashboardLayout({
  activeKey = 'dashboard',
  children,
  standalone = false,
}: CustomerDashboardLayoutProps) {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 768,
  )
  const [businessMenuOpen, setBusinessMenuOpen] = useState(false)

  const customerSession = getCustomerAccountSession()
  const activeBusinessId = getCustomerSession()?.customerId
  const isCustomerAuthenticated = Boolean(customerSession)
  const queryClient = useQueryClient()
  const customerNotificationKey = ['customer-notifications', customerSession?.customerId] as const

  const notificationHeaders = useMemo(() => ({
    username: customerSession?.username || customerSession?.email || '',
    ...(customerSession?.accessToken ? { Authorization: `Bearer ${customerSession.accessToken}` } : {}),
  }), [customerSession?.accessToken, customerSession?.email, customerSession?.username])

  const businessesQuery = useQuery({
    queryKey: ['customer-businesses', customerSession?.customerId],
    queryFn: () => apiRequest<{ data: { customerId: number; businessName: string; main: boolean }[] }>(
      '/api/auth/customer/businesses', { headers: notificationHeaders },
    ),
    enabled: !standalone && Boolean(customerSession?.accessToken),
  })
  const businesses = businessesQuery.data?.data ?? []
  const activeBusiness = businesses.find((business) => String(business.customerId) === activeBusinessId)

  const latestQuery = useQuery({
    queryKey: [...customerNotificationKey, 'latest'],
    queryFn: () => apiRequest<CustomerNotificationPage>('/api/notifications/latest?limit=10', {
      headers: notificationHeaders,
    }),
    enabled: false,
    staleTime: 45_000,
  })

  const unreadQuery = useQuery({
    queryKey: [...customerNotificationKey, 'unread-count'],
    queryFn: () => apiRequest<UnreadCountResponse>('/api/notifications/unread-count', {
      headers: notificationHeaders,
    }).then((response) => Number(response?.data ?? 0)),
    enabled: Boolean(customerSession?.customerId),
    refetchInterval: 45_000,
    staleTime: 45_000,
    refetchOnWindowFocus: false,
  })

  const notifications = useMemo<HeadNotification[]>(
    () => (latestQuery.data?.data ?? []).map((item, index) => ({
        id: String(item.id ?? `customer-notification-${index}`),
        text: item.title || item.message || 'Your account has been updated.',
        timeLabel: formatNotificationTime(item.createdAt ?? item.timestamp),
        unread: item.read !== true,
        link: typeof item.link === 'string' ? item.link : undefined,
      })),
    [latestQuery.data],
  )

  function markAllRead() {
    queryClient.setQueryData<number>([...customerNotificationKey, 'unread-count'], 0)
    queryClient.setQueryData<CustomerNotificationPage>([...customerNotificationKey, 'latest'], (page) => ({
      ...page,
      data: (page?.data ?? []).map((item) => ({ ...item, read: true })),
    }))
    if (!customerSession) return
    const headers = {
      username: customerSession.username || customerSession.email,
      ...(customerSession.accessToken ? { Authorization: `Bearer ${customerSession.accessToken}` } : {}),
    }
    void apiRequest('/api/notifications/read-all', { method: 'POST', headers })
  }
  const dashboard = (
    <div className="cdb-shell">
      <CustomerDashboardSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        activeKey={activeKey}
      />

      <main className="cdb-main">
        <CustomerDashboardTopbar
          onToggleSidebar={() => setCollapsed((v) => !v)}
          businessSwitcher={customerSession && businesses.length > 1 ? (
            <div className="cdb-business-menu">
              <button
                type="button"
                className="cdb-business-trigger"
                aria-label="Switch business"
                aria-haspopup="listbox"
                aria-expanded={businessMenuOpen}
                onClick={() => setBusinessMenuOpen((open) => !open)}
              >
                <span className="cdb-business-trigger-name">
                  {activeBusiness?.businessName || `Business #${activeBusinessId}`}
                </span>
                {activeBusiness?.main ? <span className="cdb-business-main-tag">Main</span> : null}
                <ChevronDown size={17} aria-hidden="true" />
              </button>
              {businessMenuOpen ? (
                <>
                  <button
                    type="button"
                    className="cdb-business-dismiss"
                    aria-label="Close business menu"
                    onClick={() => setBusinessMenuOpen(false)}
                  />
                  <div className="cdb-business-options" role="listbox" aria-label="Choose a business">
                    {businesses.map((business, index) => {
                      const selected = String(business.customerId) === activeBusinessId
                      const name = business.businessName || `Business #${business.customerId}`
                      return (
                        <button
                          key={business.customerId}
                          type="button"
                          className={`cdb-business-option${selected ? ' is-selected' : ''}`}
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setBusinessMenuOpen(false)
                            selectCustomerBusiness(customerSession.customerId, String(business.customerId))
                            window.location.reload()
                          }}
                        >
                          <span className="cdb-business-option-copy">
                            <span className="cdb-business-option-name">{name}</span>
                            <span className="cdb-business-option-meta">
                              {business.main ? 'Main business' : `Business ${index + 1}`}
                            </span>
                          </span>
                          {selected ? <Check size={18} aria-hidden="true" /> : null}
                        </button>
                      )
                    })}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        />
        {isCustomerAuthenticated ? <AnnouncementBanner /> : null}
        {children}
      </main>
    </div>
  )
  if (standalone) {
    return <div className="cdb-public-form-shell">{children}</div>
  }
  return isCustomerAuthenticated ? (
    <NotificationCenter
      items={notifications}
      roleLabel="Customer"
      onMarkAllRead={markAllRead}
      onOpen={() => void latestQuery.refetch()}
      unreadCount={unreadQuery.data ?? 0}
    >{dashboard}</NotificationCenter>
  ) : dashboard
}

function formatNotificationTime(value: unknown): string {
  if (!value) return 'Recently'
  const date = new Date(Array.isArray(value) ? new Date(value[0], (value[1] ?? 1) - 1, value[2] ?? 1).toISOString() : String(value))
  if (Number.isNaN(date.getTime())) return 'Recently'
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
