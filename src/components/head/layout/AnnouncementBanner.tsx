import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Megaphone, X } from 'lucide-react'
import {
  ACTIVE_ANNOUNCEMENTS_QUERY_KEY,
  fetchActiveAnnouncements,
  type Announcement,
  type AnnouncementTone,
} from '../../../api/announcements.api'
import './AnnouncementBanner.css'

const TONE_LABELS: Record<AnnouncementTone, string> = {
  INFO: 'Announcement',
  SUCCESS: 'Update',
  WARNING: 'Notice',
  URGENT: 'Urgent',
}

function toneClass(tone: AnnouncementTone | string | undefined): string {
  switch ((tone ?? 'INFO').toUpperCase()) {
    case 'SUCCESS':
      return 'success'
    case 'WARNING':
      return 'warning'
    case 'URGENT':
      return 'urgent'
    default:
      return 'info'
  }
}

function formatAnnouncementTime(iso: string | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export interface AnnouncementStripProps {
  items: Announcement[]
  className?: string
  onDismiss?: () => void
}

/**
 * Pure presentation component for the static top announcement strip.
 * Does not scroll; truncates to a single line and shows the full message on hover/focus.
 */
export function AnnouncementStrip({ items, className, onDismiss }: AnnouncementStripProps) {
  if (items.length === 0) return null

  const primary = items[0]
  const tone = toneClass(primary.tone)
  const label = TONE_LABELS[(primary.tone ?? 'INFO').toUpperCase() as AnnouncementTone] ?? 'Announcement'
  const extraCount = items.length - 1
  const singleLineMessage = primary.message.replace(/\s+/g, ' ').trim()

  return (
    <div
      className={`announcement-strip announcement-strip--${tone}${className ? ` ${className}` : ''}`}
      role="region"
      aria-label="Announcements"
      tabIndex={0}
    >
      <span className="announcement-strip__badge">
        <Megaphone size={13} strokeWidth={2.3} aria-hidden="true" />
        {label}
      </span>

      <div className="announcement-strip__content">
        {primary.title ? (
          <>
            <span className="announcement-strip__title">{primary.title}</span>
            <span className="announcement-strip__sep" aria-hidden="true">·</span>
          </>
        ) : null}
        <span className="announcement-strip__text">{singleLineMessage}</span>
      </div>

      {extraCount > 0 ? (
        <span className="announcement-strip__count">+{extraCount} more</span>
      ) : null}

      <span className="announcement-strip__hint">Hover for full message</span>

      {onDismiss ? (
        <button
          type="button"
          className="announcement-strip__close"
          aria-label="Dismiss announcement"
          title="Dismiss announcement"
          onClick={(event) => {
            event.stopPropagation()
            onDismiss()
          }}
        >
          <X size={14} strokeWidth={2.4} aria-hidden="true" />
        </button>
      ) : null}

      <div className="announcement-strip__popover" role="tooltip">
        <div className="announcement-strip__popover-list">
          {items.map((item) => {
            const itemTone = toneClass(item.tone)
            const itemLabel =
              TONE_LABELS[(item.tone ?? 'INFO').toUpperCase() as AnnouncementTone] ?? 'Announcement'
            const updatedLabel = formatAnnouncementTime(item.updatedAt || item.createdAt)

            return (
              <div className="announcement-strip__popover-item" key={item.id}>
                <div className="announcement-strip__popover-head">
                  <span
                    className={`announcement-strip__popover-tone announcement-strip__popover-tone--${itemTone}`}
                  >
                    {itemLabel}
                  </span>
                  {item.title ? (
                    <h4 className="announcement-strip__popover-title">{item.title}</h4>
                  ) : null}
                  {updatedLabel ? (
                    <span className="announcement-strip__popover-meta">{updatedLabel}</span>
                  ) : null}
                </div>
                <p className="announcement-strip__popover-message">{item.message}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

const DISMISSED_KEY = 'smsf.dismissed-announcements'

function readDismissed(): Set<string> {
  try {
    const raw = sessionStorage.getItem(DISMISSED_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

function writeDismissed(keys: Set<string>) {
  try {
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify([...keys]))
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function itemKey(item: Announcement): string {
  return `${item.id}:${item.updatedAt || item.createdAt || ''}`
}

/**
 * Fetches active superadmin announcements and renders the static top strip.
 * Renders nothing if there are no active announcements, all are dismissed, or the request fails.
 */
export function AnnouncementBanner() {
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed())

  const { data = [] } = useQuery({
    queryKey: ACTIVE_ANNOUNCEMENTS_QUERY_KEY,
    queryFn: fetchActiveAnnouncements,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  })

  const visible = data.filter((item) => !dismissed.has(itemKey(item)))

  if (visible.length === 0) return null

  function handleDismiss() {
    const next = new Set(dismissed)
    visible.forEach((item) => next.add(itemKey(item)))
    setDismissed(next)
    writeDismissed(next)
  }

  return <AnnouncementStrip items={visible} onDismiss={handleDismiss} />
}
