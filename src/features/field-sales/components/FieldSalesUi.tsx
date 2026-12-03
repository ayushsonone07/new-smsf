import type { ReactNode } from 'react'
import { AlertCircle, ExternalLink, Inbox, Loader2, LogIn, LogOut, MapPin, MapPinCheck } from 'lucide-react'
import { buildMapUrl } from '../fieldSalesUtils'
import { initials, statusStyle } from '../fieldTrackingUtils'

/** Icon per timeline / activity event type (login, check-in, check-out, logout). */
export function EventTypeIcon({ type, className = 'h-4 w-4' }: { type?: string | null; className?: string }) {
  switch ((type || '').toUpperCase()) {
    case 'LOGGED_IN':
      return <LogIn className={className} aria-hidden="true" />
    case 'CHECKED_OUT':
      return <MapPinCheck className={className} aria-hidden="true" />
    case 'LOGGED_OUT':
      return <LogOut className={className} aria-hidden="true" />
    default:
      return <MapPin className={className} aria-hidden="true" />
  }
}

/** Round initials avatar coloured by the employee's Lystloc status. */
export function Avatar({
  name,
  status,
  size = 'md',
}: {
  name?: string | null
  status?: string | null
  size?: 'md' | 'lg'
}) {
  const style = statusStyle(status)
  const dims = size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm'
  return (
    <span
      className={`inline-flex flex-none items-center justify-center rounded-full font-bold text-white ${dims} ${style.bgClass}`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}

export function MapLink({ lat, lng, label = 'Open map' }: { lat: unknown; lng: unknown; label?: string }) {
  const url = buildMapUrl(lat, lng)
  if (!url) return <span className="text-xs text-slate-400">—</span>
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
    >
      <ExternalLink className="h-3 w-3" aria-hidden="true" />
      {label}
    </a>
  )
}

export function AttendanceBadge({ value }: { value?: string | null }) {
  const v = (value || '').toUpperCase()
  if (v === 'P') {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
        P
      </span>
    )
  }
  if (v === 'A') {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">
        A
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-600">
      {value || '—'}
    </span>
  )
}

export function KpiCard({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        {icon ? <span className="text-slate-400">{icon}</span> : null}
      </div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value}</div>
    </div>
  )
}

export function SectionLoading({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      {message}
    </div>
  )
}

export function SectionError({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-8 text-center text-sm text-rose-700">
      <AlertCircle className="h-5 w-5" aria-hidden="true" />
      <span>{message || 'Something went wrong.'}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
        >
          Try again
        </button>
      ) : null}
    </div>
  )
}

export function SectionEmpty({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Inbox className="h-5 w-5 text-slate-400" aria-hidden="true" />
      {message}
    </div>
  )
}
