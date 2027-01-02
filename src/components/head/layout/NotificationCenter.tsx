import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import type { HeadNotification } from '../../../features/departments/head/types/head.types'
import { Icon } from '../shared/Icon'

interface NotificationCenterValue {
  open: () => void
  isOpen: boolean
  unreadCount: number
}

const NotificationCenterContext = createContext<NotificationCenterValue | null>(null)

interface NotificationCenterProps {
  children: ReactNode
  items: HeadNotification[]
  roleLabel?: string
  onMarkAllRead?: () => void
  onOpen?: () => void
  unreadCount?: number
}

export function NotificationCenter({
  children,
  items,
  roleLabel = 'Account',
  onMarkAllRead,
  onOpen,
  unreadCount: unreadCountOverride,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set())
  const visibleItems = useMemo(
    () => items.filter((item) => !dismissedIds.has(item.id)),
    [dismissedIds, items],
  )
  const unreadCount = unreadCountOverride ?? visibleItems.filter((item) => item.unread).length
  const filteredItems = useMemo(() => {
    const base = tab === 'unread' ? visibleItems.filter((item) => item.unread) : visibleItems
    const value = search.trim().toLowerCase()
    if (!value) return base
    return base.filter((item) => {
      const meta = classifyNotification(item)
      return `${item.text} ${item.timeLabel} ${meta.label}`.toLowerCase().includes(value)
    })
  }, [search, tab, visibleItems])
  const close = useCallback(() => setOpen(false), [])

  const dismissAll = useCallback(() => {
    setDismissedIds((current) => {
      const next = new Set(current)
      items.forEach((item) => next.add(item.id))
      return next
    })
    setSearch('')
    onMarkAllRead?.()
  }, [items, onMarkAllRead])

  const openDrawer = useCallback(() => {
    setOpen(true)
    onOpen?.()
  }, [onOpen])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [close, open])

  const value = useMemo(
    () => ({ open: openDrawer, isOpen: open, unreadCount }),
    [open, openDrawer, unreadCount],
  )

  return (
    <NotificationCenterContext.Provider value={value}>
      {children}
      <div
        className={`hnotify-backdrop${open ? ' is-open' : ''}`}
        onClick={close}
        aria-hidden="true"
      />
      <aside
        className={`hnotify-drawer${open ? ' is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        aria-label={`${roleLabel} notifications`}
      >
        <div className="hnotify-drawer__header">
          <div className="hnotify-drawer__title">
            <div className="hnotify-drawer__title-row">
              <h2>Notifications</h2>
              {unreadCount > 0 && (
                <span className="hnotify-drawer__badge">{unreadCount} unread</span>
              )}
            </div>
            <p>{roleLabel}</p>
          </div>
          <button type="button" className="hnotify-drawer__close" onClick={close} aria-label="Close notifications">
            <Icon name="x" size={17} />
          </button>
        </div>

        <div className="hnotify-drawer__controls">
          <div className="hnotify-drawer__toolbar">
            <div className="hnotify-drawer__tabs" role="tablist" aria-label="Filter notifications">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'all'}
                className={`hnotify-drawer__tab${tab === 'all' ? ' is-active' : ''}`}
                onClick={() => setTab('all')}
              >
                All <span>{visibleItems.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'unread'}
                className={`hnotify-drawer__tab${tab === 'unread' ? ' is-active' : ''}`}
                onClick={() => setTab('unread')}
              >
                Unread <span>{unreadCount}</span>
              </button>
            </div>
            {visibleItems.length > 0 ? (
              <button type="button" className="hnotify-drawer__mark" onClick={dismissAll}>
                <Icon name="check" size={14} />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="hnotify-drawer__search">
            <Icon name="search" size={15} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notifications..."
              aria-label="Search notifications"
            />
            {search ? (
              <button
                type="button"
                className="hnotify-drawer__search-clear"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <Icon name="x" size={13} />
              </button>
            ) : null}
          </div>
        </div>

        <div className="hnotify-drawer__list">
          {filteredItems.length === 0 ? (
            <div className="hnotify-drawer__empty">
              <span className="hnotify-drawer__empty-ico">
                <Icon name="bell" size={24} />
              </span>
              <strong>
                {search
                  ? 'No notifications found'
                  : tab === 'unread'
                    ? 'No unread notifications'
                    : "You're all caught up"}
              </strong>
              <span>
                {search
                  ? 'Try a different search term.'
                  : tab === 'unread'
                    ? 'Switch to All to see earlier notifications.'
                    : 'New notifications will appear here.'}
              </span>
            </div>
          ) : (
            filteredItems.map((item) => {
              const meta = classifyNotification(item)
              const CategoryIcon = meta.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`hnotify-item${item.unread ? ' is-unread' : ''} hnotify-tone--${meta.tone}`}
                  onClick={() => {
                    if (item.link) openNotificationLink(item.link)
                  }}
                  disabled={!item.link}
                  aria-label={item.link ? `Open notification: ${item.text}` : item.text}
                >
                  <span className="hnotify-item__icon">
                    <CategoryIcon size={17} aria-hidden="true" />
                  </span>
                  <div className="hnotify-item__body">
                    <div className="hnotify-item__top">
                      <span className="hnotify-item__tag">{meta.label}</span>
                      {item.unread && <span className="hnotify-item__dot" aria-label="Unread" />}
                    </div>
                    <p>{item.text}</p>
                    <div className="hnotify-item__meta">
                      <time>{item.timeLabel}</time>
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </aside>
    </NotificationCenterContext.Provider>
  )
}

type NotificationCategoryTone =
  | 'call'
  | 'sop'
  | 'approval'
  | 'status'
  | 'onboarding'
  | 'assigned'
  | 'alert'
  | 'general'

function classifyNotification(item: HeadNotification): {
  label: string
  tone: NotificationCategoryTone
  icon: typeof Bell
} {
  const kind = (item.kind || '').trim().toLowerCase()
  const text = (item.text || '').trim().toLowerCase()
  const combined = `${kind} ${text}`

  if (kind === 'call-initiated' || /call initiated|initiated a call|airtel call|missed call/.test(combined)) {
    return { label: 'Call Initiated', tone: 'call', icon: PhoneCall }
  }
  if (/sop|step completed|checklist|milestone|completed your|delivery/.test(combined)) {
    return { label: 'SOP Complete', tone: 'sop', icon: ClipboardCheck }
  }
  if (/approv|acknowledged|review and acknowledge|awaiting acknowledgement|permission/.test(combined)) {
    return { label: 'Approval', tone: 'approval', icon: ShieldCheck }
  }
  if (/status|moved to|changed from|updated to|marked as|completed|in progress/.test(combined)) {
    return {
      label: 'Status Update',
      tone: 'status',
      icon: item.link && isConfirmationLinkCompleted(item.link) ? CheckCircle2 : RefreshCw,
    }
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

function openNotificationLink(link: string) {
  const trimmed = link.trim()
  try {
    const target = new URL(trimmed, window.location.origin)
    if (target.origin !== window.location.origin) {
      window.open(target.toString(), '_blank', 'noopener,noreferrer')
      return
    }
    if (target.pathname.startsWith('/confirmation/')) {
      sessionStorage.setItem(
        'smsf.active-confirmation-link',
        `${target.pathname}${target.search}`,
      )
    }
    // Keep same-origin navigation in the current tab so authenticated routes
    // preserve sessionStorage.
    window.location.assign(`${target.pathname}${target.search}${target.hash}`)
  } catch {
    if (/^https?:\/\//i.test(trimmed)) {
      window.open(trimmed, '_blank', 'noopener,noreferrer')
      return
    }
    window.location.assign(trimmed)
  }
}

function isConfirmationLinkCompleted(link: string) {
  try {
    const target = new URL(link, window.location.origin)
    const key = `${target.pathname}${target.search}`
    const stored = JSON.parse(
      localStorage.getItem('smsf.completed-confirmation-links') || '[]',
    ) as unknown
    return Array.isArray(stored) && stored.includes(key)
  } catch {
    return false
  }
}

export function useNotificationCenter() {
  return useContext(NotificationCenterContext)
}
