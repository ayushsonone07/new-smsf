import type { LystlocMeetingNote, LystlocUploadValue } from '../../api/field-sales.api'

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD (never toISOString, which shifts to UTC). */
export function toLocalYmd(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

/** Google Maps link for a coordinate pair, or null when either value is missing/invalid. */
export function buildMapUrl(lat: unknown, lng: unknown): string | null {
  const la = toNumber(lat)
  const ln = toNumber(lng)
  if (la === null || ln === null) return null
  if (la === 0 && ln === 0) return null
  return `https://www.google.com/maps?q=${la},${ln}`
}

/** Only allow http(s) URLs coming from Lystloc data. */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : null
}

export function formatMinutes(totalMinutes: number | null | undefined): string {
  if (totalMinutes === null || totalMinutes === undefined || !Number.isFinite(totalMinutes)) return '—'
  const mins = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return h > 0 ? `${h}h ${pad(m)}m` : `${m}m`
}

export function formatKm(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(value >= 100 ? 0 : 1)} km`
}

const NAIVE_DATE_TIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/**
 * Formats a Lystloc/SMSB timestamp. `assumeUtc` treats a timestamp without a
 * zone (e.g. `last_seen_utc`) as UTC. Unparseable values (e.g. "09:15 AM") are
 * shown as-is.
 */
export function formatDateTime(value: string | null | undefined, assumeUtc = false): string {
  if (!value) return '—'
  const raw = String(value).trim()
  if (!raw) return '—'
  let parseable = raw
  if (NAIVE_DATE_TIME.test(raw)) {
    parseable = raw.replace(' ', 'T') + (assumeUtc ? 'Z' : '')
  } else if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw
  }
  const d = new Date(parseable)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Time-of-day only (falls back to the raw value). */
export function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  const raw = String(value).trim()
  if (!NAIVE_DATE_TIME.test(raw) && !/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw || '—'
  const d = new Date(NAIVE_DATE_TIME.test(raw) ? raw.replace(' ', 'T') : raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function isUploadValue(value: unknown): value is LystlocUploadValue {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      ('file_url' in (value as Record<string, unknown>) ||
        'file_name' in (value as Record<string, unknown>)),
  )
}

/** Collects every `{ file_name, file_url }` object found in a meeting note. */
export function extractUploads(value: unknown, depth = 0): LystlocUploadValue[] {
  if (depth > 4 || value === null || value === undefined) return []
  if (Array.isArray(value)) return value.flatMap((item) => extractUploads(item, depth + 1))
  if (isUploadValue(value)) return [value]
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    if ('value' in record) return extractUploads(record.value, depth + 1)
  }
  return []
}

/** Text shown for a note's value; empty string when the value is only uploads. */
export function noteText(note: LystlocMeetingNote): string {
  const v = note.field_value
  if (v === null || v === undefined) return ''
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) {
    const parts = v
      .filter((item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean')
      .map(String)
    return parts.join(', ')
  }
  return ''
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|heic|svg)(\?|#|$)/i

export function isImageUpload(upload: LystlocUploadValue, fieldType?: string): boolean {
  const url = upload.file_url || ''
  const name = upload.file_name || ''
  if (IMAGE_EXT.test(url) || IMAGE_EXT.test(name)) return true
  const type = (fieldType || '').toLowerCase()
  return type.includes('image') || type.includes('photo') || type.includes('camera') || type.includes('selfie')
}
