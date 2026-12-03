import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getFieldSalesActivity } from '../../../api/field-sales.api'
import { toLocalYmd } from '../fieldSalesUtils'
import {
  dayHeading,
  eventTitle,
  formatClock,
  groupByDay,
  statusStyle,
  type TimelineTarget,
} from '../fieldTrackingUtils'
import { EventTypeIcon, SectionEmpty, SectionError, SectionLoading } from './FieldSalesUi'
import { errorMessage } from './fieldSalesStyles'

interface FieldSalesActivityFeedTabProps {
  date: string
  empId?: string
  onSelect: (target: TimelineTarget) => void
}

const REFRESH_MS = 60_000

/** Lystloc-style notification feed: "Yogendra Checked Out - 06:41 PM", newest first, grouped by day. */
export function FieldSalesActivityFeedTab({ date, empId, onSelect }: FieldSalesActivityFeedTabProps) {
  const today = toLocalYmd()
  const isToday = date === today

  const query = useQuery({
    queryKey: ['field-sales', 'activity', date],
    queryFn: () => getFieldSalesActivity(date),
    staleTime: 30_000,
    // The tab is only mounted while visible; poll only for today's live feed.
    refetchInterval: isToday ? REFRESH_MS : false,
  })

  const groups = useMemo(() => {
    const items = query.data ?? []
    return groupByDay(empId ? items.filter((item) => item.empId === empId) : items)
  }, [query.data, empId])

  if (query.isPending) return <SectionLoading message="Loading activity..." />
  if (query.isError) {
    return <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  }
  if (groups.length === 0) return <SectionEmpty message="No activity for this date yet." />

  return (
    <div className="space-y-4">
      {isToday ? <p className="text-xs text-slate-500">Auto-refreshes every minute.</p> : null}
      {groups.map((group) => (
        <section key={group.day ?? 'unknown'} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <h3 className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            {dayHeading(group.day, today)}
          </h3>
          <ul className="divide-y divide-slate-100">
            {group.items.map((item, idx) => {
              const style = statusStyle(item.type)
              const notesPreview = item.notes
                .slice(0, 2)
                .map((note) => `${note.label}: ${note.value}`)
                .join(' · ')
              return (
                <li key={`${item.empId}-${item.type}-${item.time}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => onSelect({ empId: item.empId, name: item.name, date: group.day ?? date })}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-indigo-50/50 focus:bg-indigo-50/50 focus:outline-none"
                  >
                    <span
                      className={`mt-0.5 inline-flex h-8 w-8 flex-none items-center justify-center rounded-full text-white ${style.bgClass}`}
                    >
                      <EventTypeIcon type={item.type} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-slate-800">
                        <span className="font-bold text-slate-900">{item.name || item.empId}</span>{' '}
                        <span className={`font-semibold ${style.textClass}`}>{eventTitle(item)}</span>
                        <span className="text-slate-500"> - {formatClock(item.time, true)}</span>
                      </span>
                      {item.address ? (
                        <span className="mt-0.5 block truncate text-xs text-slate-500">{item.address}</span>
                      ) : null}
                      {notesPreview ? (
                        <span className="mt-0.5 block truncate text-xs text-slate-600">{notesPreview}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
