import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { MapContainer, Marker, Polyline, Tooltip } from 'react-leaflet'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Navigation,
  RefreshCw,
  X,
} from 'lucide-react'
import {
  getFieldSalesTimeline,
  type FieldTimelineEvent,
  type FieldTimelinePoint,
} from '../../../api/field-sales.api'
import { safeHttpUrl, toLocalYmd } from '../fieldSalesUtils'
import {
  distanceText,
  eventTitle,
  formatClock,
  routeMarkerLabels,
  shiftYmd,
  statusLine,
  statusStyle,
  type TimelineTarget,
} from '../fieldTrackingUtils'
import { FitBounds, OsmTiles, AutoResize, isTouchDevice } from './FieldMapParts'
import { DEFAULT_CENTER, DEFAULT_ZOOM, routeIcon } from './fieldMapIcons'
import { Avatar, EventTypeIcon, MapLink, SectionEmpty, SectionError, SectionLoading } from './FieldSalesUi'
import { errorMessage, inputClass } from './fieldSalesStyles'

interface EmployeeTimelineDrawerProps {
  /** Employee to show; `date` on the target overrides `defaultDate`. */
  target: TimelineTarget
  /** Page date the view starts on; the view then has its own date navigation. */
  defaultDate: string
  onClose: () => void
}

const REFRESH_MS = 60_000

function SummaryTile({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm">
      <div className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-base font-bold text-slate-900">{value}</div>
    </div>
  )
}

function RouteMap({ points }: { points: FieldTimelinePoint[] }) {
  const valid = useMemo(
    () =>
      points.filter(
        (p) =>
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude) &&
          !(p.latitude === 0 && p.longitude === 0),
      ),
    [points],
  )
  const positions = useMemo<Array<[number, number]>>(() => valid.map((p) => [p.latitude, p.longitude]), [valid])
  const labels = useMemo(() => routeMarkerLabels(valid), [valid])
  const icons = useMemo(
    () => valid.map((p, idx) => routeIcon(labels[idx], statusStyle(p.type).color)),
    [valid, labels],
  )

  return (
    <div className="relative isolate h-64 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-72">
      <MapContainer center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} scrollWheelZoom={!isTouchDevice()} className="h-full w-full">
        <OsmTiles />
        <FitBounds positions={positions} maxZoom={17} />
        <AutoResize />
        {positions.length > 1 ? (
          <Polyline positions={positions} pathOptions={{ color: '#4f46e5', weight: 4, opacity: 0.75 }} />
        ) : null}
        {valid.map((point, idx) => (
          <Marker key={`${point.time}-${idx}`} position={positions[idx]} icon={icons[idx]} zIndexOffset={idx}>
            <Tooltip direction="top">
              <div className="text-xs">
                <div className="font-bold text-slate-900">{point.label || statusStyle(point.type).label}</div>
                <div className="text-slate-600">{formatClock(point.time)}</div>
              </div>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
      {valid.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center">
          <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-600 shadow">
            No locations recorded for this day
          </span>
        </div>
      ) : null}
    </div>
  )
}

function TimelineEvent({ event, last }: { event: FieldTimelineEvent; last: boolean }) {
  const style = statusStyle(event.type)
  const images = event.images.map((src) => safeHttpUrl(src)).filter((src): src is string => Boolean(src))
  return (
    <li className="relative flex gap-3 pb-5">
      {!last ? <span className="absolute left-[15px] top-8 bottom-0 w-px bg-slate-200" aria-hidden="true" /> : null}
      <span
        className={`relative z-[1] mt-0.5 inline-flex h-8 w-8 flex-none items-center justify-center rounded-full text-white ${style.bgClass}`}
      >
        <EventTypeIcon type={event.type} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xs font-bold text-slate-500">{formatClock(event.time)}</span>
          <span className={`text-sm font-bold ${style.textClass}`}>{eventTitle(event)}</span>
        </div>
        {event.address ? <div className="mt-0.5 text-xs text-slate-600">{event.address}</div> : null}
        {event.notes.length > 0 ? (
          <dl className="mt-1 space-y-0.5 text-xs">
            {event.notes.map((note, idx) => (
              <div key={`${note.label}-${idx}`} className="text-slate-700">
                <dt className="inline font-semibold text-slate-600">{note.label}: </dt>
                <dd className="inline whitespace-pre-wrap">{note.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {images.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {images.map((src, idx) => (
              <a key={`${src}-${idx}`} href={src} target="_blank" rel="noopener noreferrer" title="Open image">
                <img
                  src={src}
                  alt={`${eventTitle(event)} attachment ${idx + 1}`}
                  loading="lazy"
                  className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                  // Lystloc's same-day (v1.0) photo links are often not public yet (HTTP 403); hide them
                  // instead of showing a broken image. Next day's data carries working links.
                  onError={(e) => {
                    const link = e.currentTarget.parentElement
                    if (link) link.style.display = 'none'
                  }}
                />
              </a>
            ))}
          </div>
        ) : null}
        <div className="mt-1">
          <MapLink lat={event.latitude} lng={event.longitude} />
        </div>
      </div>
    </li>
  )
}

/** Lystloc-style user detail: summary tiles, route map and the day's event timeline. */
export function EmployeeTimelineDrawer({ target, defaultDate, onClose }: EmployeeTimelineDrawerProps) {
  const today = toLocalYmd()
  const [date, setDate] = useState(target.date || defaultDate)
  const isToday = date === today
  const empId = target.empId

  const query = useQuery({
    queryKey: ['field-sales', 'timeline', date, empId],
    queryFn: () => getFieldSalesTimeline(date, empId),
    enabled: Boolean(empId),
    staleTime: 30_000,
    refetchInterval: isToday ? REFRESH_MS : false,
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    // UI standard: lock page scroll behind the drawer.
    document.body.classList.add('ui-scroll-locked')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('ui-scroll-locked')
    }
  }, [onClose])

  const data = query.data
  const name = data?.name || target.name || empId
  const style = statusStyle(data?.status)

  return createPortal(
    // UI standard: drawer layer token instead of z-[1000], so modals/toasts always sit above it.
    <div className="fixed inset-0 flex justify-end bg-slate-900/40" style={{ zIndex: 'var(--z-drawer)' }} onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Timeline for ${name}`}
        className="flex h-full w-full max-w-2xl flex-col bg-slate-50 shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="space-y-3 border-b border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md border-transparent"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <Avatar name={name} status={data?.status} size="lg" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-bold text-slate-900">{name}</h2>
              {data ? (
                <p className={`truncate text-xs font-semibold ${style.textClass}`}>
                  {statusLine(data.status, data.statusTime, null, today)}
                </p>
              ) : null}
              <p className="truncate text-xs text-slate-500">
                Emp ID {empId}
                {data?.phone ? ` · ${data.phone}` : ''}
                {data?.branch ? ` · ${data.branch}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              aria-label="Refresh"
              title="Refresh"
              className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md border-transparent"
            >
              <RefreshCw className={`h-5 w-5 ${query.isFetching ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md border-transparent"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setDate((d) => shiftYmd(d, -1))}
              aria-label="Previous day"
              className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              aria-label="Timeline date"
              className={`${inputClass} w-auto`}
              value={date}
              max={today}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value)
              }}
            />
            <button
              type="button"
              onClick={() => setDate((d) => shiftYmd(d, 1))}
              disabled={date >= today}
              aria-label="Next day"
              className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {query.isPending ? (
            <SectionLoading message="Loading timeline..." />
          ) : query.isError ? (
            <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <SummaryTile
                  label="Duration"
                  icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}
                  value={query.data.summary.duration || '—'}
                />
                <SummaryTile
                  label="Distance"
                  icon={<Navigation className="h-3.5 w-3.5" aria-hidden="true" />}
                  value={<span className="text-sm sm:text-base">{distanceText(query.data.summary)}</span>}
                />
                <SummaryTile
                  label="CheckIns"
                  icon={<MapPin className="h-3.5 w-3.5" aria-hidden="true" />}
                  value={query.data.summary.checkins}
                />
              </div>

              <RouteMap points={query.data.points} />

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Timeline</h3>
                {query.data.events.length === 0 ? (
                  <SectionEmpty message="No activity recorded for this day." />
                ) : (
                  <ol>
                    {query.data.events.map((event, idx) => (
                      <TimelineEvent
                        key={`${event.type}-${event.time}-${idx}`}
                        event={event}
                        last={idx === query.data.events.length - 1}
                      />
                    ))}
                  </ol>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  )
}
