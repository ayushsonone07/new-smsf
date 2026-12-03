import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MapContainer, Marker, Tooltip } from 'react-leaflet'
import { MapPinOff, Search } from 'lucide-react'
import { getFieldSalesTracking, type FieldTrackingUser } from '../../../api/field-sales.api'
import { toLocalYmd } from '../fieldSalesUtils'
import {
  filterTrackingUsers,
  initials,
  isMappable,
  statusLine,
  statusStyle,
  type PresenceFilter,
  type TimelineTarget,
} from '../fieldTrackingUtils'
import { FitBounds, OsmTiles, AutoResize, isTouchDevice } from './FieldMapParts'
import { DEFAULT_CENTER, DEFAULT_ZOOM, useInitialsIcon } from './fieldMapIcons'
import { Avatar, SectionEmpty, SectionError, SectionLoading } from './FieldSalesUi'
import { errorMessage, inputClass } from './fieldSalesStyles'

interface FieldTrackingMapTabProps {
  date: string
  /** Optional employee filter from the page header. */
  empId?: string
  onSelect: (target: TimelineTarget) => void
}

const REFRESH_MS = 60_000

function UserMarker({ user, onSelect }: { user: FieldTrackingUser; onSelect: (target: TimelineTarget) => void }) {
  const style = statusStyle(user.status)
  const icon = useInitialsIcon(initials(user.name), style.color)
  return (
    <Marker
      position={[user.latitude as number, user.longitude as number]}
      icon={icon}
      title={user.name}
      eventHandlers={{ click: () => onSelect({ empId: user.empId, name: user.name }) }}
    >
      <Tooltip direction="top">
        <div className="text-xs">
          <div className="font-bold text-slate-900">{user.name || user.empId}</div>
          <div className={`font-semibold ${style.textClass}`}>
            {statusLine(user.status, user.statusTime, user.statusLabel)}
          </div>
          {user.address ? <div className="max-w-[240px] whitespace-normal text-slate-600">{user.address}</div> : null}
        </div>
      </Tooltip>
    </Marker>
  )
}

export function FieldTrackingMapTab({ date, empId, onSelect }: FieldTrackingMapTabProps) {
  const isToday = date === toLocalYmd()
  const [presence, setPresence] = useState<PresenceFilter>('all')
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['field-sales', 'tracking', date],
    queryFn: () => getFieldSalesTracking(date),
    staleTime: 30_000,
    // Only the visible (mounted) tab polls, and only for today's live data.
    refetchInterval: isToday ? REFRESH_MS : false,
  })

  const allUsers = useMemo(() => {
    const users = query.data?.users ?? []
    return empId ? users.filter((u) => u.empId === empId) : users
  }, [query.data, empId])

  const listUsers = useMemo(() => filterTrackingUsers(allUsers, presence, search), [allUsers, presence, search])
  const mapUsers = useMemo(() => listUsers.filter(isMappable), [listUsers])
  const positions = useMemo<Array<[number, number]>>(
    () => mapUsers.map((u) => [u.latitude as number, u.longitude as number]),
    [mapUsers],
  )

  if (query.isPending) return <SectionLoading message="Loading team locations..." />
  if (query.isError) {
    return <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  }

  const counts = query.data.counts
  const pills: Array<{ key: PresenceFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'present', label: 'Present', count: counts.present },
    { key: 'absent', label: 'Absent', count: counts.absent },
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
      {/* UI fix: was 100vh (wrong on iOS: hidden behind the browser toolbar) and always zoomed on
          scroll, which trapped page scrolling. Now dvh, shorter on phones (60dvh leaves room to scroll
          past it), and
          scroll-wheel zoom only on mouse devices (pinch-zoom still works on touch). */}
      <div className="relative isolate h-[60dvh] min-h-[320px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:h-[calc(100dvh-260px)] lg:min-h-[420px]">
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom={!isTouchDevice()}
          className="h-full w-full"
        >
          <OsmTiles />
          <FitBounds positions={positions} />
          <AutoResize />
          {mapUsers.map((user) => (
            <UserMarker key={user.empId} user={user} onSelect={onSelect} />
          ))}
        </MapContainer>
        {mapUsers.length === 0 ? (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-600 shadow">
              <MapPinOff className="h-3.5 w-3.5" aria-hidden="true" />
              No locations to show for this selection
            </span>
          </div>
        ) : null}
        {isToday ? (
          <div className="pointer-events-none absolute bottom-6 left-3 z-[500] rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-500 shadow">
            Auto-refreshes every minute
          </div>
        ) : null}
      </div>

      <aside className="flex max-h-[560px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:h-[calc(100vh-260px)] lg:max-h-none lg:min-h-[420px]">
        <div className="space-y-3 border-b border-slate-100 p-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Track</h2>
            <span className="text-xs text-slate-500">{listUsers.length} shown</span>
          </div>
          <label className="relative block">
            <span className="sr-only">Search by name or phone</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              className={`${inputClass} pl-9`}
              placeholder="Search name or phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Attendance filter">
            {pills.map((pill) => (
              <button
                key={pill.key}
                type="button"
                aria-pressed={presence === pill.key}
                onClick={() => setPresence(pill.key)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  presence === pill.key
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {pill.label} ({pill.count})
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {listUsers.length === 0 ? (
            <SectionEmpty message={allUsers.length === 0 ? 'No field employees for this date.' : 'No employees match.'} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {listUsers.map((user) => {
                const style = statusStyle(user.status)
                return (
                  <li key={user.empId}>
                    <button
                      type="button"
                      onClick={() => onSelect({ empId: user.empId, name: user.name })}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-indigo-50/50 focus:bg-indigo-50/50 focus:outline-none"
                    >
                      <Avatar name={user.name} status={user.status} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">
                          {user.name || user.empId}
                        </span>
                        <span className={`block truncate text-xs font-semibold ${style.textClass}`}>
                          {statusLine(user.status, user.statusTime, user.statusLabel)}
                        </span>
                        {user.branch ? (
                          <span className="block truncate text-xs text-slate-500">{user.branch}</span>
                        ) : null}
                      </span>
                      {user.checkins > 0 ? (
                        <span
                          className="flex-none rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700"
                          title="Check-ins"
                        >
                          {user.checkins}
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  )
}
