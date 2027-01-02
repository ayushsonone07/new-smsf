import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  PhoneCall,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { fetchNotificationPage } from '../../../api/notifications.api'
import { PageLayout } from '../../../components/layout/PageLayout'
import './NotificationHistoryPage.css'

export function NotificationHistoryPage() {
  const [search, setSearch] = useState('')
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL')
  const [audienceFilter, setAudienceFilter] = useState<string>('ALL')
  const [page, setPage] = useState(0)
  const notificationsQuery = useQuery({
    queryKey: ['notification-history', page],
    queryFn: () => fetchNotificationPage(page, 20),
    refetchOnWindowFocus: true,
  })

  const rawItems = notificationsQuery.data?.items ?? []

  const audienceOptions = useMemo(() => {
    const set = new Set<string>()
    for (const item of rawItems) {
      if (item.audience) set.add(item.audience.toUpperCase())
    }
    return Array.from(set).sort()
  }, [rawItems])

  const analytics = useMemo(() => {
    let unread = 0
    let read = 0
    const byCategory = new Map<string, { label: string; tone: HistoryTone; count: number }>()
    for (const item of rawItems) {
      if (item.read) read++
      else unread++
      const meta = classifyHistoryNotification(item)
      const existing = byCategory.get(meta.label)
      if (existing) existing.count++
      else byCategory.set(meta.label, { label: meta.label, tone: meta.tone, count: 1 })
    }
    const categories = Array.from(byCategory.values()).sort((a, b) => b.count - a.count)
    const topCategory = categories[0] ?? null
    const unreadPct = rawItems.length > 0 ? Math.round((unread / rawItems.length) * 100) : 0
    return {
      total: notificationsQuery.data?.totalElements ?? rawItems.length,
      pageTotal: rawItems.length,
      unread,
      read,
      unreadPct,
      topCategory,
      categories,
    }
  }, [notificationsQuery.data?.totalElements, rawItems])

  const notifications = useMemo(() => {
    const value = search.trim().toLowerCase()
    return rawItems.filter((item) => {
      if (readFilter === 'unread' && item.read) return false
      if (readFilter === 'read' && !item.read) return false
      const meta = classifyHistoryNotification(item)
      if (categoryFilter !== 'ALL' && meta.label !== categoryFilter) return false
      if (audienceFilter !== 'ALL' && (item.audience ?? '').toUpperCase() !== audienceFilter) return false
      if (!value) return true
      return [item.title, item.message, item.kind, item.audience, item.departmentType, meta.label]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(value)
    })
  }, [audienceFilter, categoryFilter, rawItems, readFilter, search])

  return (
    <PageLayout>
      <section className="nh-analytics" aria-label="Notification analytics">
        <div className="nh-analytics__kpis">
          <div className="nh-kpi">
            <span className="nh-kpi__label">Total Notifications</span>
            <strong className="nh-kpi__val">{analytics.total.toLocaleString('en-IN')}</strong>
            <span className="nh-kpi__sub">Showing {analytics.pageTotal} on page {page + 1}</span>
          </div>
          <div className="nh-kpi">
            <span className="nh-kpi__label">Unread (Page)</span>
            <strong className="nh-kpi__val nh-kpi__val--blue">{analytics.unread}</strong>
            <div className="nh-kpi__bar" aria-hidden="true">
              <span style={{ width: `${analytics.unreadPct}%` }} />
            </div>
          </div>
          <div className="nh-kpi">
            <span className="nh-kpi__label">Read (Page)</span>
            <strong className="nh-kpi__val nh-kpi__val--green">{analytics.read}</strong>
            <span className="nh-kpi__sub">{100 - analytics.unreadPct}% read rate on page</span>
          </div>
          <div className="nh-kpi">
            <span className="nh-kpi__label">Top Category</span>
            <strong className="nh-kpi__val">
              {analytics.topCategory ? analytics.topCategory.label : '—'}
            </strong>
            <span className="nh-kpi__sub">
              {analytics.topCategory ? `${analytics.topCategory.count} of ${analytics.pageTotal} items` : 'No items'}
            </span>
          </div>
        </div>

        {analytics.categories.length > 0 && (
          <div className="nh-analytics__cats">
            <span className="nh-analytics__cats-label">By purpose:</span>
            <div className="nh-analytics__cats-list">
              {analytics.categories.map((cat) => {
                const active = categoryFilter === cat.label
                return (
                  <button
                    key={cat.label}
                    type="button"
                    onClick={() => setCategoryFilter(active ? 'ALL' : cat.label)}
                    className={`nh-cat-chip nh-tone--${cat.tone}${active ? ' is-active' : ''}`}
                    title={active ? 'Clear category filter' : `Filter by ${cat.label}`}
                  >
                    <span>{cat.label}</span>
                    <b>{cat.count}</b>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>

      <section className="notification-history">
        <div className="notification-history__toolbar">
          <div className="notification-history__filters">
            <div className="notification-history__pills" role="tablist" aria-label="Read status">
              {(['all', 'unread', 'read'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={readFilter === status}
                  className={`notification-history__pill${readFilter === status ? ' is-on' : ''}`}
                  onClick={() => setReadFilter(status)}
                >
                  {status === 'all' ? 'All' : status === 'unread' ? 'Unread' : 'Read'}
                </button>
              ))}
            </div>

            <select
              className="notification-history__select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="ALL">All Categories</option>
              <option value="Call Initiated">Call Initiated</option>
              <option value="Status Update">Status Update</option>
              <option value="SOP Complete">SOP Complete</option>
              <option value="Approval">Approval</option>
              <option value="Onboarding">Onboarding</option>
              <option value="Task Assigned">Task Assigned</option>
              <option value="Action Needed">Action Needed</option>
              <option value="Notification">Notification</option>
            </select>

            <select
              className="notification-history__select"
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(e.target.value)}
              aria-label="Filter by audience"
            >
              <option value="ALL">All Audiences</option>
              {audienceOptions.map((aud) => (
                <option key={aud} value={aud}>
                  {formatLabel(aud)}
                </option>
              ))}
            </select>
          </div>

          <div className="notification-history__actions">
            <label className="notification-history__search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search notifications..."
                aria-label="Search notification history"
              />
              {search ? (
                <button
                  type="button"
                  className="notification-history__search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              ) : null}
            </label>
            <button
              className="notification-history__refresh"
              type="button"
              onClick={() => void notificationsQuery.refetch()}
              disabled={notificationsQuery.isFetching}
            >
              <RefreshCw size={14} className={notificationsQuery.isFetching ? 'is-spinning' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {notificationsQuery.isLoading ? (
          <div className="notification-history__state">Loading notification history...</div>
        ) : notificationsQuery.isError ? (
          <div className="notification-history__state is-error">
            Unable to load notifications from the backend.
          </div>
        ) : notifications.length === 0 ? (
          <div className="notification-history__state">
            <Bell size={30} />
            {search ? 'No notifications match your search.' : 'No notifications are available.'}
          </div>
        ) : (
          <div className="notification-history__list">
            {notifications.map((item) => {
              const safeLink = getSafeNotificationLink(item.link)
              const meta = classifyHistoryNotification(item)
              const CategoryIcon = meta.icon
              const openLink = () => {
                if (!safeLink) return
                window.open(safeLink, '_blank', 'noopener,noreferrer')
              }

              return (
                <article
                  className={`notification-history__item nh-tone--${meta.tone}${item.read ? '' : ' is-unread'}${safeLink ? ' is-clickable' : ''}`}
                  key={item.id}
                  role={safeLink ? 'link' : undefined}
                  tabIndex={safeLink ? 0 : undefined}
                  onClick={safeLink ? openLink : undefined}
                  onKeyDown={
                    safeLink
                      ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            openLink()
                          }
                        }
                      : undefined
                  }
                >
                  <span className="notification-history__icon">
                    <CategoryIcon size={15} aria-hidden="true" />
                  </span>
                  <div className="notification-history__content">
                    <div className="notification-history__item-top">
                      <div className="notification-history__item-head">
                        <span className="notification-history__category">{meta.label}</span>
                        <h3>{item.title || 'Notification'}</h3>
                      </div>
                      <div className="notification-history__item-right">
                        <time className="notification-history__time">{formatDate(item.createdAt)}</time>
                        {item.audience ? <span className="notification-history__chip">{formatLabel(item.audience)}</span> : null}
                        {item.departmentType ? <span className="notification-history__chip">{formatLabel(item.departmentType)}</span> : null}
                        <span className={`notification-history__status${item.read ? '' : ' is-unread'}`}>
                          {item.read ? <CheckCircle2 size={11} /> : <Circle size={11} />}
                          {item.read ? 'Read' : 'Unread'}
                        </span>
                      </div>
                    </div>
                    <div className="notification-history__msg-row">
                      <p>{item.message}</p>
                      {safeLink ? (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="notification-history__link"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <ExternalLink size={11} aria-hidden="true" />
                          Open
                        </a>
                      ) : null}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
        {(notificationsQuery.data?.totalPage ?? 0) > 1 ? (
          <div className="notification-history__pagination">
            <button type="button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
              Previous
            </button>
            <span>Page {page + 1} of {notificationsQuery.data?.totalPage}</span>
            <button
              type="button"
              disabled={page + 1 >= (notificationsQuery.data?.totalPage ?? 0)}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </section>
    </PageLayout>
  )
}

type HistoryTone =
  | 'call'
  | 'sop'
  | 'approval'
  | 'status'
  | 'onboarding'
  | 'assigned'
  | 'alert'
  | 'general'

function classifyHistoryNotification(item: {
  title?: string | null
  message?: string | null
  kind?: string | null
}): { label: string; tone: HistoryTone; icon: typeof Bell } {
  const combined = `${item.kind ?? ''} ${item.title ?? ''} ${item.message ?? ''}`.toLowerCase()
  if (/call[-_ ]?initiated|initiated a call|airtel call|missed call/.test(combined)) {
    return { label: 'Call Initiated', tone: 'call', icon: PhoneCall }
  }
  if (/sop|step completed|checklist|milestone|delivery/.test(combined)) {
    return { label: 'SOP Complete', tone: 'sop', icon: ClipboardCheck }
  }
  if (/approv|acknowledged|review and acknowledge|permission/.test(combined)) {
    return { label: 'Approval', tone: 'approval', icon: ShieldCheck }
  }
  if (/status|moved to|changed from|updated to|marked as|completed|in progress/.test(combined)) {
    return { label: 'Status Update', tone: 'status', icon: RefreshCw }
  }
  if (/onboard|welcome|new customer/.test(combined)) {
    return { label: 'Onboarding', tone: 'onboarding', icon: UserPlus }
  }
  if (/assign|reassign|allocated|handover/.test(combined)) {
    return { label: 'Task Assigned', tone: 'assigned', icon: UserPlus }
  }
  if (/pending|incomplete|overdue|reminder|failed|alert|warning/.test(combined)) {
    return { label: 'Action Needed', tone: 'alert', icon: AlertCircle }
  }
  return { label: 'Notification', tone: 'general', icon: Bell }
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function formatLabel(value: string) {
  return value.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function getSafeNotificationLink(link?: string | null): string | null {
  if (!link) return null
  const trimmed = link.trim()
  if (/^https?:\/\//i.test(trimmed) || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return trimmed
  }
  return null
}
