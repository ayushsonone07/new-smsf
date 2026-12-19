/** Formatting helpers for the Airtel call pages. */

const pad = (n: number) => String(n).padStart(2, '0')

export const formatMs = (ms?: number | null): string => {
  if (ms == null || ms <= 0) return '—'
  const totalSec = Math.round(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const toYmd = (d?: Date): string | undefined => {
  if (!d) return undefined
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const shortDate = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** "All dates", "12 Dec 2026" or "1 Dec 2026 – 19 Dec 2026" for the header meta line. */
export function dateRangeLabel(start?: Date, end?: Date): string {
  if (!start && !end) return 'All dates'
  if (start && end) {
    const a = shortDate(start)
    const b = shortDate(end)
    return a === b ? a : `${a} – ${b}`
  }
  return start ? `From ${shortDate(start)}` : `Until ${shortDate(end!)}`
}
