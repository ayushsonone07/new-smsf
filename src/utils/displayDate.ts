/**
 * Display helpers for dates that arrive from the API as ISO text
 * ("2026-11-12T11:46:28" or "2026-11-12"). Use these instead of printing the raw value,
 * which shows the "T" separator to users.
 */

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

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
  const date = new Date(value.trim().replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** "2026-11-12" -> "12 Nov 2026". Built from the parts, so the day never shifts with the time zone. */
export function formatDisplayDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return value
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Formats ISO date or date-time text for display; any other text is returned unchanged. */
export function formatIfDate(value: string): string {
  if (isIsoDateTime(value)) return formatDisplayDateTime(value)
  if (isIsoDate(value)) return formatDisplayDate(value)
  return value
}
