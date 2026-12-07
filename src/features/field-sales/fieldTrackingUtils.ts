import type { FieldTimelineEvent, FieldTrackingUser } from '../../api/field-sales.api'
import { formatKm, formatMinutes, toLocalYmd } from './fieldSalesUtils'

/** Employee whose day timeline should be opened (from the map, list, table or activity feed). */
export interface TimelineTarget {
  empId: string
  name?: string | null
  /** Date to open the timeline on (defaults to the page date). */
  date?: string
}

/** Visual style per Lystloc status / event type (hex for Leaflet markers, Tailwind classes for text). */
export interface StatusStyle {
  label: string
  color: string
  textClass: string
  bgClass: string
}

const STATUS_STYLES: Record<string, StatusStyle> = {
  CHECKED_IN: { label: 'Checked In', color: '#0e7490', textClass: 'text-emerald-600', bgClass: 'bg-emerald-600' },
  LOGGED_IN: { label: 'Logged In', color: '#2563eb', textClass: 'text-blue-600', bgClass: 'bg-blue-600' },
  CHECKED_OUT: { label: 'Checked Out', color: '#3b82f6', textClass: 'text-amber-600', bgClass: 'bg-amber-600' },
  LOGGED_OUT: { label: 'Logged Out', color: '#5f6f84', textClass: 'text-slate-500', bgClass: 'bg-slate-500' },
  ABSENT: { label: 'Absent', color: '#4338ca', textClass: 'text-rose-600', bgClass: 'bg-rose-500' },
}

const UNKNOWN_STYLE: StatusStyle = {
  label: 'Unknown',
  color: '#8a99ae',
  textClass: 'text-slate-400',
  bgClass: 'bg-slate-400',
}

export function statusStyle(status: string | null | undefined): StatusStyle {
  return STATUS_STYLES[(status || '').toUpperCase()] ?? UNKNOWN_STYLE
}

/** Up to two initials from a name ("Yogendra Singh" → "YS"); falls back to "?". */
export function initials(name: string | null | undefined): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0].charAt(0)
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : parts[0].charAt(1)
  return `${first}${last || ''}`.toUpperCase()
}

/** Escapes text for use inside Leaflet divIcon HTML strings. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Shifts a YYYY-MM-DD date by `days` calendar days (local time). */
export function shiftYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  return toLocalYmd(new Date(y, m - 1, d + days))
}

const DATE_PART = /^(\d{4}-\d{2}-\d{2})/
const CLOCK_PART = /(?:^|[ T])(\d{1,2}):(\d{2})/
const ALREADY_12H = /^\d{1,2}:\d{2}\s*[AP]M$/i

/** Date part (YYYY-MM-DD) of a Lystloc timestamp, or null. */
export function ymdOf(value: string | null | undefined): string | null {
  const match = DATE_PART.exec((value || '').trim())
  return match ? match[1] : null
}

/**
 * 12-hour clock from a Lystloc timestamp ("2026-12-03 18:41:00" → "6:41 PM").
 * Lystloc times are already IST wall-clock, so the digits are used as-is
 * (no timezone conversion). `padHour` gives "06:41 PM".
 */
export function formatClock(value: string | null | undefined, padHour = false): string {
  const raw = (value || '').trim()
  if (!raw) return '—'
  if (ALREADY_12H.test(raw)) return raw.toUpperCase()
  const match = CLOCK_PART.exec(raw)
  if (!match) return raw
  const hours24 = Number(match[1])
  if (!Number.isFinite(hours24) || hours24 > 23) return raw
  const suffix = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  const hourText = padHour ? String(hours12).padStart(2, '0') : String(hours12)
  return `${hourText}:${match[2]} ${suffix}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Today" / "Yesterday" / "01 Dec" (relative to `today`, YYYY-MM-DD). */
export function relativeDayLabel(ymd: string | null, today: string = toLocalYmd()): string {
  if (!ymd) return ''
  if (ymd === today) return 'Today'
  if (ymd === shiftYmd(today, -1)) return 'Yesterday'
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  const sameYear = today.startsWith(`${y}-`)
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]}${sameYear ? '' : ` ${y}`}`
}

/** Long heading for a date group: "Today" / "Yesterday" / "Tue, 01 Dec 2026". */
export function dayHeading(ymd: string | null, today: string = toLocalYmd()): string {
  if (!ymd) return 'Unknown date'
  if (ymd === today || ymd === shiftYmd(today, -1)) return relativeDayLabel(ymd, today)
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${weekday}, ${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`
}

/** Lystloc-style status line: "Checked In - Today 09:59 AM". */
export function statusLine(
  status: string | null | undefined,
  statusTime: string | null | undefined,
  statusLabel?: string | null,
  today: string = toLocalYmd(),
): string {
  const label = statusLabel || statusStyle(status).label
  if (!statusTime) return label
  const day = relativeDayLabel(ymdOf(statusTime), today)
  const clock = formatClock(statusTime, true)
  return `${label} - ${day ? `${day} ` : ''}${clock}`
}

export type PresenceFilter = 'all' | 'present' | 'absent'

export function isAbsent(user: Pick<FieldTrackingUser, 'attendance' | 'status'>): boolean {
  return (user.status || '').toUpperCase() === 'ABSENT' || (user.attendance || '').toUpperCase() === 'A'
}

/** Applies the presence pill and the free-text (name / phone) search. */
export function filterTrackingUsers(
  users: FieldTrackingUser[],
  presence: PresenceFilter,
  search: string,
): FieldTrackingUser[] {
  const needle = search.trim().toLowerCase()
  const digits = needle.replace(/\D/g, '')
  return users.filter((user) => {
    if (presence === 'present' && isAbsent(user)) return false
    if (presence === 'absent' && !isAbsent(user)) return false
    if (!needle) return true
    if ((user.name || '').toLowerCase().includes(needle)) return true
    const phone = user.phone || ''
    if (phone.toLowerCase().includes(needle)) return true
    return digits.length > 0 && phone.replace(/\D/g, '').includes(digits)
  })
}

/** True when the user has a usable coordinate and should be drawn on the map. */
export function isMappable(user: Pick<FieldTrackingUser, 'latitude' | 'longitude' | 'attendance' | 'status'>): boolean {
  if (isAbsent(user)) return false
  const { latitude, longitude } = user
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false
  return !(latitude === 0 && longitude === 0)
}

/** "20 min" below an hour, "1h 05m" above. */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return ''
  const rounded = Math.max(0, Math.round(minutes))
  return rounded < 60 ? `${rounded} min` : formatMinutes(rounded)
}

/** Event title, appending the visit duration when the backend did not already include it. */
export function eventTitle(event: Pick<FieldTimelineEvent, 'title' | 'type' | 'durationMinutes'>): string {
  const title = event.title || statusStyle(event.type).label
  const duration = formatDuration(event.durationMinutes)
  if (!duration || /\(.*\)/.test(title)) return title
  return `${title} (${duration})`
}

/** Distance tile text; current-day distance is an estimate. */
export function distanceText(summary: {
  distance: string | null
  distanceKm: number | null
  distanceApprox: boolean
}): string {
  const base =
    summary.distanceKm !== null && summary.distanceKm !== undefined && Number.isFinite(summary.distanceKm)
      ? formatKm(summary.distanceKm)
      : summary.distance || ''
  if (!base) return '—'
  return summary.distanceApprox ? `≈ ${base} (estimated)` : base
}

/** Groups items by the date part of `time`, preserving input order (feed is newest first). */
export function groupByDay<T extends { time: string }>(items: T[]): Array<{ day: string | null; items: T[] }> {
  const groups: Array<{ day: string | null; items: T[] }> = []
  const index = new Map<string, { day: string | null; items: T[] }>()
  items.forEach((item) => {
    const day = ymdOf(item.time)
    const key = day ?? ''
    let group = index.get(key)
    if (!group) {
      group = { day, items: [] }
      index.set(key, group)
      groups.push(group)
    }
    group.items.push(item)
  })
  return groups
}

/** Short marker labels for the route map: L = login, 1..n = check-in/out pairs, O = logout. */
export function routeMarkerLabels(points: Array<{ type: string }>): string[] {
  let checkinNo = 0
  return points.map((point, idx) => {
    const type = (point.type || '').toUpperCase()
    if (type === 'LOGGED_IN') return 'L'
    if (type === 'LOGGED_OUT') return 'O'
    if (type === 'CHECKED_IN') {
      checkinNo += 1
      return String(checkinNo)
    }
    if (type === 'CHECKED_OUT') return String(Math.max(checkinNo, 1))
    return String(idx + 1)
  })
}
