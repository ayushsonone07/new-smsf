/**
 * Display helpers for dates that arrive from the API as ISO text
 * ("2026-11-12T11:46:28" or "2026-11-12"). Use these instead of printing the raw value,
 * which shows the "T" separator to users.
 */

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const SERIALIZED_DATE_ARRAY = /^\[?\s*\d{4}\s*,\s*\d{1,2}\s*,\s*\d{1,2}(?:\s*,\s*\d{1,2}){0,4}\s*\]?$/

function parseSerializedDateArray(value: string): Date | null {
  if (!SERIALIZED_DATE_ARRAY.test(value.trim())) return null
  const parts = value.trim().replace(/^\[|\]$/g, '').split(',').map((part) => Number(part.trim()))
  if (parts.some((part) => !Number.isFinite(part))) return null
  const [year, month, day, hour = 0, minute = 0, second = 0, nanoseconds = 0] = parts
  const date = new Date(year, month - 1, day, hour, minute, second, Math.floor(nanoseconds / 1_000_000))
  return Number.isNaN(date.getTime()) ? null : date
}

/** The live server sends some dates as [2026, 12, 26, 17, 22]. This is the same time as "2026-12-26T17:22:00". */
export function isoDateTime(value: unknown): string | null {
  if (!Array.isArray(value)) return typeof value === 'string' && value ? value : null
  if (value.length < 3 || value.some((part) => typeof part !== 'number')) return null
  const [year, ...rest] = value as number[]
  const [month, day, hour, minute, second] = rest.map((part) => String(part).padStart(2, '0'))
  return `${year}-${month}-${day}T${hour ?? '00'}:${minute ?? '00'}:${second ?? '00'}`
}

/** Formats ISO strings or Jackson's numeric LocalDateTime array representation. */
export function formatApiDate(value: unknown, includeTime = false): string {
  if (value === null || value === undefined || value === '') return ''

  let date: Date | null = null
  if (value instanceof Date) {
    date = Number.isNaN(value.getTime()) ? null : value
  } else if (Array.isArray(value)) {
    const iso = isoDateTime(value)
    date = iso ? new Date(iso) : null
  } else if (typeof value === 'string') {
    const serializedDate = parseSerializedDateArray(value)
    if (serializedDate) date = serializedDate
    else if (ISO_DATE_TIME.test(value.trim()) || ISO_DATE.test(value.trim())) {
      const parsed = new Date(value.trim().replace(' ', 'T'))
      if (!Number.isNaN(parsed.getTime())) date = parsed
    }
  }

  if (!date) return String(value)
  return includeTime
    ? date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    : date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
}

/** True for "yyyy-MM-ddTHH:mm..." (also with a space instead of "T"). */
export function isIsoDateTime(value: string): boolean {
  return ISO_DATE_TIME.test(value.trim())
}

/** True for a plain "yyyy-MM-dd". */
export function isIsoDate(value: string): boolean {
  return ISO_DATE.test(value.trim())
}

/** "2026-11-12T11:46:28" -> "12 Nov 2026, 11:46 am". Returns the input unchanged if it is not a date. */
export function formatDisplayDateTime(value: string): string {
  return formatApiDate(value, true)
}

/** "2026-11-12" -> "12 Nov 2026". Built from the parts, so the day never shifts with the time zone. */
export function formatDisplayDate(value: string): string {
  const serializedDate = parseSerializedDateArray(value)
  if (serializedDate) {
    return serializedDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return value
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Formats ISO date or date-time text for display; any other text is returned unchanged. */
export function formatIfDate(value: string): string {
  if (parseSerializedDateArray(value)) return formatApiDate(value, true)
  if (isIsoDateTime(value)) return formatDisplayDateTime(value)
  if (isIsoDate(value)) return formatDisplayDate(value)
  return value
}
