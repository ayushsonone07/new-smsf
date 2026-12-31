import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Megaphone, X } from 'lucide-react'
import {
  ACTIVE_ANNOUNCEMENTS_QUERY_KEY,
  fetchActiveAnnouncements,
  type Announcement,
  type AnnouncementTone,
} from '../../../api/announcements.api'
import { Crackers } from './Crackers'
import { hasCrackers } from './hasCrackers'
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
  festive?: boolean
  onDismiss?: () => void
}

const GIFT_COLORS = ['#ef4444', '#22c55e', '#f59e0b', '#3b82f6', '#a855f7']

type FallingGift = {
  id: number
  left: number
  top: number
  dx: number
  rot: number
  fall: number
  color: string
}

function SleighSvg() {
  return (
    <svg viewBox="0 0 220 96" focusable="false">
      <path d="M96 56 Q112 50 132 52" fill="none" stroke="#c9a15b" strokeWidth="2" />
      <path d="M6 74 H98 Q108 74 104 62" fill="none" stroke="#f4c95d" strokeWidth="4" strokeLinecap="round" />
      <path d="M26 60 V74 M78 60 V74" stroke="#f4c95d" strokeWidth="3" strokeLinecap="round" />
      <path d="M12 46 H94 Q98 46 96 54 Q90 66 70 66 H34 Q14 66 12 46Z" fill="#d62839" />
      <path d="M14 52 H92" stroke="#f4c95d" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M16 46 Q16 22 34 24 Q46 26 44 46Z" fill="#a8743a" />
      <path d="M30 24 q4 -6 8 0" stroke="#7a4e22" fill="none" strokeWidth="2.5" />
      <circle cx="26" cy="34" r="3" fill="var(--color-red-500)" />
      <circle cx="36" cy="38" r="3" fill="var(--color-green-500)" />
      <rect x="56" y="30" width="22" height="20" rx="8" fill="var(--color-rose-600)" />
      <circle cx="68" cy="24" r="8" fill="#f6c9a5" />
      <path d="M60 27 Q68 40 76 27 Q68 31 60 27Z" fill="#fff" />
      <path d="M60 22 Q62 8 74 10 Q80 12 77 22Z" fill="var(--color-rose-600)" />
      <rect x="59" y="20" width="18" height="4" rx="2" fill="#fff" />
      <circle cx="77" cy="10" r="3.5" fill="#fff" />
      <circle cx="65" cy="24" r="1.2" fill="#1f2937" />
      <circle cx="71" cy="24" r="1.2" fill="#1f2937" />
      <g stroke="#7a4e22" strokeWidth="3" strokeLinecap="round" fill="none">
        <path className="xmas__leg" d="M124 62 L120 82" />
        <path className="xmas__leg" d="M132 62 L136 82" />
        <path className="xmas__leg" d="M148 62 L144 82" />
        <path className="xmas__leg" d="M156 62 L162 80" />
      </g>
      <ellipse cx="140" cy="56" rx="24" ry="11" fill="#9a6a38" />
      <path d="M158 52 L170 38" stroke="#9a6a38" strokeWidth="9" strokeLinecap="round" />
      <circle cx="176" cy="34" r="8" fill="#9a6a38" />
      <ellipse cx="184" cy="37" rx="5" ry="4" fill="#b98550" />
      <circle cx="188" cy="36" r="3.2" fill="var(--color-red-500)" />
      <circle cx="178" cy="32" r="1.4" fill="#1f2937" />
      <path d="M172 27 L168 14 M168 14 L162 10 M168 14 L172 8 M178 26 L184 14 M184 14 L190 12 M184 14 L184 8" stroke="#7a4e22" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="116" cy="54" r="4" fill="#fff" />
    </svg>
  )
}

function isFestiveAnnouncement(item?: Announcement): boolean {
  if (!item) return false
  const text = `${item.title ?? ''} ${item.message ?? ''}`
  return /christmas|xmas|santa|🎄|🎅/i.test(text)
}

/**
 * Announcement strip: renders a clean static bar for normal announcements,
 * and enables the scrolling ticker + flying Santa sleigh for Christmas/festive announcements.
 * Automatically updates/disappears when announcements are updated or deleted.
 */
export function AnnouncementStrip({ items, className, festive, onDismiss }: AnnouncementStripProps) {
  const flyRef = useRef<HTMLDivElement>(null)
  const sleighRef = useRef<HTMLDivElement>(null)
  const copyRef = useRef<HTMLSpanElement>(null)
  const nextId = useRef(0)
  const [gifts, setGifts] = useState<FallingGift[]>([])
  const [dur, setDur] = useState(24)

  const primary = items[0]
  const isFestive = festive ?? isFestiveAnnouncement(primary)
  const crackers = hasCrackers(primary)
  // Festive and New Year messages scroll; the sleigh stays for Christmas only.
  const scrolling = isFestive || crackers
  const singleLineMessage = primary ? primary.message.replace(/\s+/g, ' ').trim() : ''

  useLayoutEffect(() => {
    if (!scrolling) return
    const w = copyRef.current?.offsetWidth ?? 0
    if (w > 0) setDur(Math.max(12, w / 60))
  }, [singleLineMessage, scrolling])

  useEffect(() => {
    if (items.length === 0 || !isFestive) return
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      const fly = flyRef.current
      const sleigh = sleighRef.current
      if (!fly || !sleigh || document.hidden) return
      const b = fly.getBoundingClientRect()
      const s = sleigh.getBoundingClientRect()
      const x = s.left - b.left + s.width * 0.3
      if (x < 0 || x > b.width) return
      const top = s.bottom - b.top - 12
      const id = ++nextId.current
      const gift: FallingGift = {
        id,
        left: x,
        top,
        dx: Math.round(Math.random() * 30 - 15),
        rot: Math.round(Math.random() * 360 - 180),
        fall: 110,
        color: GIFT_COLORS[id % GIFT_COLORS.length],
      }
      setGifts((prev) => [...prev.slice(-12), gift])
      window.setTimeout(() => setGifts((prev) => prev.filter((g) => g.id !== id)), 2000)
    }, 800)
    return () => window.clearInterval(timer)
  }, [items.length])

  if (items.length === 0 || !primary) return null

  const tone = toneClass(primary.tone)
  const label = TONE_LABELS[(primary.tone ?? 'INFO').toUpperCase() as AnnouncementTone] ?? 'Announcement'
  const extraCount = items.length - 1

  return (
    <div
      className={`announcement-strip announcement-strip--${tone}${crackers ? ' has-crackers' : ''}${className ? ` ${className}` : ''}`}
      role="region"
      aria-label="Announcements"
      tabIndex={0}
    >
      {crackers ? <Crackers celebrate year={primary.title?.match(/\b20\d\d\b/)?.[0]} /> : null}

      <span className="announcement-strip__badge">
        <Megaphone size={13} strokeWidth={2.3} aria-hidden="true" />
        {label}
      </span>

      {scrolling ? (
        <>
          {primary.title ? (
            <span className="announcement-strip__title">
              {primary.title}
              <span className="announcement-strip__sep" aria-hidden="true"> ·</span>
            </span>
          ) : null}

          <div className="announcement-strip__view">
            <div className="announcement-strip__track" style={{ '--dur': `${dur}s` } as CSSProperties}>
              <span ref={copyRef} className="announcement-strip__copy">{singleLineMessage}</span>
              <span className="announcement-strip__copy" aria-hidden="true">{singleLineMessage}</span>
            </div>
          </div>
        </>
      ) : (
        <div className="announcement-strip__content">
          {primary.title ? (
            <>
              <span className="announcement-strip__title">{primary.title}</span>
              <span className="announcement-strip__sep" aria-hidden="true">·</span>
            </>
          ) : null}
          <span className="announcement-strip__text">{singleLineMessage}</span>
        </div>
      )}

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

      {isFestive ? (
        <div ref={flyRef} className="xt__fly" aria-hidden="true">
          <div ref={sleighRef} className="xt__sleigh">
            <SleighSvg />
          </div>
          {gifts.map((g) => (
            <span
              key={g.id}
              className="xt__gift"
              style={{
                left: g.left,
                top: g.top,
                '--c': g.color,
                '--dx': `${g.dx}px`,
                '--rot': `${g.rot}deg`,
                '--fall': `${g.fall}px`,
              } as CSSProperties}
            />
          ))}
        </div>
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
    staleTime: 10_000,
    // refetchInterval: usePoll(30_000),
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
