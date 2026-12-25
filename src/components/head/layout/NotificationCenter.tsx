import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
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
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set())
  const visibleItems = useMemo(
    () => items.filter((item) => !dismissedIds.has(item.id)),
    [dismissedIds, items],
  )
  const filteredItems = useMemo(() => {
    const value = search.trim().toLowerCase()
    if (!value) return visibleItems
    return visibleItems.filter((item) =>
      `${item.text} ${item.timeLabel}`.toLowerCase().includes(value),
    )
  }, [search, visibleItems])
  const unreadCount = unreadCountOverride ?? visibleItems.filter((item) => item.unread).length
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
          <div>
            <h2>Notifications</h2>
            <p>{roleLabel}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close notifications">
            <Icon name="x" size={17} />
          </button>
        </div>

        <div className="hnotify-drawer__toolbar">
          <span>{unreadCount} unread</span>
          {visibleItems.length > 0 ? (
            <button type="button" onClick={dismissAll}>Mark all as read</button>
          ) : null}
        </div>

        <div className="hnotify-drawer__search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search notifications..."
            aria-label="Search notifications"
          />
        </div>

        <div className="hnotify-drawer__list">
          {filteredItems.length === 0 ? (
            <div className="hnotify-drawer__empty">
              <Icon name="bell" size={28} />
              <strong>{search ? 'No notifications found' : "You're all caught up"}</strong>
              <span>{search ? 'Try a different search term.' : 'New notifications will appear here.'}</span>
            </div>
          ) : (
            filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`hnotify-item${item.unread ? ' is-unread' : ''} ${item.kind === 'call-initiated' ? 'is-call' : notificationTone(item.text, item.link)}`}
                onClick={() => {
                  if (item.link) openNotificationLink(item.link)
                }}
                disabled={!item.link}
                aria-label={item.link ? `Open notification: ${item.text}` : item.text}
              >
                <span className="hnotify-item__icon">
                  <Icon name={item.kind === 'call-initiated' ? 'phone' : 'bell'} size={15} />
                </span>
                <div>
                  <p>{item.text}</p>
                  <time>{item.timeLabel}</time>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    </NotificationCenterContext.Provider>
  )
}

function notificationTone(text: string, link?: string): 'is-completed' | 'is-pending' {
  if (link && isConfirmationLinkCompleted(link)) return 'is-completed'
  const normalized = text.toLowerCase()
  // Calls to action such as "Complete your onboarding" are still pending.
  if (/complete your onboarding|finish your onboarding|onboarding pending|incomplete|review and acknowledge|awaiting acknowledgement/.test(normalized)) {
    return 'is-pending'
  }

  return /completed|approved|successful|successfully|acknowledged|generated/.test(normalized)
    ? 'is-completed'
    : 'is-pending'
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
