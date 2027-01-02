import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { Drawer } from '../ui/Drawer'
import { Pill } from '../ui/Pill'
import { FilterTabs } from '../ui/FilterTabs'
import type { FilterTab } from '../ui/FilterTabs'
import { StatTileRow, StatValue } from '../ui/StatTile'
import type { StatTileProps } from '../ui/StatTile'
import { ProfileHeader } from '../common/ProfileHeader'
import { WorkReportTable } from './WorkReportTable'
import { RefreshButton } from '../ui/RefreshButton'
import type {
  StaffReportPerson,
  StaffReportSummary,
  WorkReportFilter,
  WorkReportItem,
} from '../../features/reports/types/staff-report.types'

interface StaffReportModalProps {
  open: boolean
  onClose: () => void
  person: StaffReportPerson
  items: WorkReportItem[]
  /** Daily target. Used to compute "Achieved %". */
  target: number
  /**
   * Override any computed summary number — e.g. when
   * the backend already returns totals.
   */
  summary?: Partial<StaffReportSummary>
  /** Replace the whole stats row with custom tiles. */
  stats?: StatTileProps[]
  /** Text shown right of the tabs. */
  hint?: ReactNode
  initialFilter?: WorkReportFilter
  /** Reloads only this person's work items (the parent's query). */
  onRefresh?: () => unknown
  isRefreshing?: boolean
}

/**
 * Per-staff daily work report.
 *
 * Fully data-driven: pass a person + list of work
 * items and it derives stats, tab counts and the
 * filtered table. Nothing is hard-coded for a
 * specific employee or department.
 */
export function StaffReportModal({
  open,
  onClose,
  person,
  items,
  target,
  summary: summaryOverride,
  stats: statsOverride,
  hint,
  initialFilter = 'ALL',
  onRefresh,
  isRefreshing = false,
}: StaffReportModalProps) {
  const [filter, setFilter] =
    useState<WorkReportFilter>(initialFilter)
  const [search, setSearch] = useState('')
  const [visibleCount, setVisibleCount] = useState(10)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setVisibleCount(10)
  }, [filter, search, person.email])

  const summary = useMemo<StaffReportSummary>(() => {
    const completed = items.filter(
      (item) => item.status === 'COMPLETED',
    ).length

    const delayedItems = items.filter(
      (item) => item.delayDays > 0,
    )

    const computed: StaffReportSummary = {
      target,
      completed,
      achievedPercent:
        target > 0
          ? Math.round((completed / target) * 100)
          : 0,
      delayed: delayedItems.length,
      present: person.attendance === 'ABSENT' ? 0 : 1,
      absent: person.attendance === 'ABSENT' ? 1 : 0,
      clientSide: delayedItems.filter(
        (item) => item.delaySide === 'CLIENT',
      ).length,
      ourSide: delayedItems.filter(
        (item) => item.delaySide === 'OURS',
      ).length,
      techSide: delayedItems.filter(
        (item) => item.delaySide === 'TECH',
      ).length,
    }

    return { ...computed, ...summaryOverride }
  }, [items, target, person.attendance, summaryOverride])

  const stats: StatTileProps[] = statsOverride ?? [
    { label: 'Target', value: summary.target },
    {
      label: 'Completed',
      value: summary.completed,
      tone: 'success',
    },
    {
      label: 'Achieved',
      value: `${summary.achievedPercent}%`,
      tone: 'primary',
    },
    {
      label: 'Delayed',
      value: summary.delayed,
      tone: 'danger',
    },
    {
      label: 'Present / Absent',
      value: (
        <>
          <StatValue tone="teal">
            {summary.present}
          </StatValue>
          {' / '}
          <StatValue tone="teal">
            {summary.absent}
          </StatValue>
        </>
      ),
    },
    {
      label: 'Client / Ours / Tech',
      value: (
        <>
          <StatValue tone="warning">
            {summary.clientSide}
          </StatValue>
          {' / '}
          <StatValue tone="warning">
            {summary.ourSide}
          </StatValue>
          {' / '}
          <StatValue tone="warning">
            {summary.techSide}
          </StatValue>
        </>
      ),
    },
  ]

  const counts = useMemo(
    () => ({
      ALL: items.length,
      DELAYED: items.filter((item) => item.delayDays > 0)
        .length,
      IN_PROGRESS: items.filter(
        (item) => item.status === 'IN_PROGRESS',
      ).length,
      PENDING: items.filter(
        (item) => item.status === 'PENDING',
      ).length,
      COMPLETED: items.filter(
        (item) => item.status === 'COMPLETED',
      ).length,
    }),
    [items],
  )

  const tabs: FilterTab<WorkReportFilter>[] = [
    { value: 'ALL', label: 'All', count: counts.ALL },
    {
      value: 'DELAYED',
      label: 'Delayed',
      count: counts.DELAYED,
    },
    {
      value: 'IN_PROGRESS',
      label: 'In progress',
      count: counts.IN_PROGRESS,
    },
    {
      value: 'PENDING',
      label: 'Pending',
      count: counts.PENDING,
    },
    {
      value: 'COMPLETED',
      label: 'Completed',
      count: counts.COMPLETED,
    },
  ]

  const visibleItems = useMemo(() => {
    let base = items
    if (filter === 'DELAYED') {
      base = items.filter((item) => item.delayDays > 0)
    } else if (filter !== 'ALL') {
      base = items.filter((item) => item.status === filter)
    }
    const q = search.trim().toLowerCase()
    if (!q) return base
    return base.filter((item) =>
      [item.customerName, item.contactName, item.city, item.reason, item.remark]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [items, filter, search])

  const pagedItems = useMemo(
    () => visibleItems.slice(0, visibleCount),
    [visibleItems, visibleCount],
  )
  const hasMore = visibleCount < visibleItems.length

  useEffect(() => {
    const el = loadMoreRef.current
    if (!open || !hasMore || !el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 10, visibleItems.length))
        }
      },
      { rootMargin: '120px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [open, hasMore, visibleItems.length])

  const subtitle = [person.email, person.dateLabel]
    .filter(Boolean)
    .join(' · ')

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={680}
      ariaLabel={`${person.name} work report`}
      header={
        <ProfileHeader
          title={person.name}
          subtitle={subtitle}
          avatarText={person.avatarText}
          avatarSrc={person.avatarSrc}
          onClose={onClose}
          actions={
            <>
              {onRefresh ? (
                <RefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} label="work report" />
              ) : null}
              {person.attendance ? (
                <Pill
                  tone={
                    person.attendance === 'PRESENT'
                      ? 'success'
                      : 'danger'
                  }
                >
                  {person.attendance === 'PRESENT'
                    ? 'Present'
                    : 'Absent'}
                </Pill>
              ) : null}
            </>
          }
        />
      }
    >
      <div
        className={`staff-report-modal__body space-y-3 p-4 transition-opacity ${isRefreshing ? 'opacity-60 pointer-events-none' : ''}`}
        aria-busy={isRefreshing}
      >
        <StatTileRow items={stats} />

        <div className="flex flex-col gap-2.5">
          <FilterTabs
            tabs={tabs}
            value={filter}
            onChange={(value) => setFilter(value)}
            trailing={hint}
            ariaLabel="Filter work items"
          />

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, contact, city, or remark..."
              aria-label="Search work items"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-8 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <WorkReportTable items={pagedItems} />

        {visibleItems.length > 0 && (
          <div
            ref={loadMoreRef}
            className="flex items-center justify-between px-2 py-2 text-[11px] font-medium text-slate-400"
          >
            <span>
              Showing {pagedItems.length} of {visibleItems.length}
            </span>
            {hasMore ? (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => Math.min(prev + 10, visibleItems.length))}
                className="font-semibold text-blue-600 hover:underline"
              >
                Load 10 more
              </button>
            ) : null}
          </div>
        )}
      </div>
    </Drawer>
  )
}
