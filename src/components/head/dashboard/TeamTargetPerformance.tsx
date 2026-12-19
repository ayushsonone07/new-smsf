import { useState, useMemo, useRef, useEffect, type UIEvent } from 'react'
import { ChevronRight, RotateCw } from 'lucide-react'
import { Chip, DashCard, Initial, Meter } from '../../dash/Dash'
import { fmt } from '../../dash/format'
import { DataTable, type DataTableColumn } from '../../ui/DataTable'
import { SearchInput } from '../../ui/SearchInput'
import './HeadDash.css'

export interface TeamMemberPerformance {
  id: string
  name: string
  email: string
  allTimeCustomers: number
  attendance: 'Present' | 'Absent'
  presentDays: number
  absentDays: number
  assigned: number
  completed: number
  delayed: number
  target: number
  achievedPercent: number
}

export interface TeamTargetPerformanceProps {
  members: TeamMemberPerformance[]
  onSelectMember: (member: TeamMemberPerformance) => void
  onRefresh?: () => void
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  onLoadMore?: () => void
  totalMembers?: number
  /** Spins the refresh icon while the list reloads. */
  refreshing?: boolean
}

const COLUMNS: DataTableColumn[] = [
  { key: 'member', title: 'Member' },
  { key: 'attendance', title: 'Attendance' },
  { key: 'days', title: 'Days' },
  { key: 'assigned', title: 'Assigned', className: 'hd-num' },
  { key: 'done', title: 'Done', className: 'hd-num' },
  { key: 'late', title: 'Late', className: 'hd-num' },
  { key: 'target', title: 'Target', className: 'hd-num' },
  { key: 'achieved', title: 'Achieved' },
  { key: 'open', title: <span className="sr-only">Open</span>, className: 'hd-team__arrow' },
]

/**
 * Team table: one row per member, click a row for the member's details.
 * Loads 10 members at a time: more load when the table (or the page) is scrolled
 * near the end, or with the "Load 10 more" button.
 */
export function TeamTargetPerformance({
  members,
  onSelectMember,
  onRefresh,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  totalMembers,
  refreshing = false,
}: TeamTargetPerformanceProps) {
  const [search, setSearch] = useState('')
  const sentinelRef = useRef<HTMLTableRowElement>(null)

  // Latest callbacks/state for the observer so it is not re-created on every
  // render. Re-creating it meant a sentinel that was already on screen fired a
  // fresh "load more" on each render, cascading into unbounded auto-pagination
  // (and an out-of-memory crash) for departments with many members.
  const onLoadMoreRef = useRef(onLoadMore)
  const hasNextPageRef = useRef(hasNextPage)
  const isFetchingNextPageRef = useRef(isFetchingNextPage)

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore
    hasNextPageRef.current = hasNextPage
    isFetchingNextPageRef.current = isFetchingNextPage
  })

  const presentCount = members.filter((m) => m.attendance === 'Present').length
  const absentCount = members.length - presentCount

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return members
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        String(m.allTimeCustomers).includes(q),
    )
  }, [members, search])

  // 1. IntersectionObserver on the sentinel row at the table bottom.
  useEffect(() => {
    if (!hasNextPage) return
    const el = sentinelRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        if (!hasNextPageRef.current || isFetchingNextPageRef.current) return
        onLoadMoreRef.current?.()
      },
      { root: null, rootMargin: '250px', threshold: 0 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasNextPage])

  // 2. Scrolling inside the table (scroll does not bubble, so listen in the capture phase).
  const handleTableScroll = (e: UIEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (!target.classList?.contains('hd-team__table')) return
    const { scrollTop, scrollHeight, clientHeight } = target
    if (scrollHeight - scrollTop - clientHeight < 150) {
      if (hasNextPage && !isFetchingNextPage && onLoadMore) onLoadMore()
    }
  }

  // 3. Scrolling the page down to the end of the table.
  useEffect(() => {
    if (!hasNextPage) return
    const handleWindowScroll = () => {
      if (!sentinelRef.current) return
      const rect = sentinelRef.current.getBoundingClientRect()
      if (rect.top <= window.innerHeight + 250 && !isFetchingNextPageRef.current) {
        onLoadMoreRef.current?.()
      }
    }
    window.addEventListener('scroll', handleWindowScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleWindowScroll)
  }, [hasNextPage])

  return (
    <DashCard
      title="Team"
      aside={
        <div className="hd-team__tools">
          <Chip tone="done">{fmt(presentCount)} present</Chip>
          <Chip tone="late">{fmt(absentCount)} absent</Chip>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search members"
            ariaLabel="Search team members"
          />
          <button
            type="button"
            className="dash-icon-btn"
            title="Refresh team"
            aria-label="Refresh team performance"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      }
    >
      <div onScrollCapture={handleTableScroll}>
        <DataTable columns={COLUMNS} className="hd-team__table">
          {filteredMembers.length === 0 && !isFetchingNextPage ? (
            <tr className="hd-team__status-cell">
              <td colSpan={COLUMNS.length}>No team members found for this period</td>
            </tr>
          ) : (
            filteredMembers.map((member) => {
              const achieved = Math.max(0, member.achievedPercent)
              return (
                <tr
                  key={member.id}
                  className="hd-team__row"
                  tabIndex={0}
                  onClick={() => onSelectMember(member)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectMember(member)
                    }
                  }}
                  title="Open member details"
                >
                  <td>
                    <span className="hd-team__member">
                      <Initial name={member.name} />
                      <span className="min-w-0">
                        <span className="hd-team__name">{member.name}</span>
                        <span className="hd-team__sub">{fmt(member.allTimeCustomers)} all-time</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <Chip tone={member.attendance === 'Present' ? 'done' : 'late'}>
                      {member.attendance}
                    </Chip>
                  </td>
                  <td className="hd-team__days">
                    <b>{fmt(member.presentDays)}</b> P · <b>{fmt(member.absentDays)}</b> A
                  </td>
                  <td className="hd-num">{fmt(member.assigned)}</td>
                  <td className="hd-num">{fmt(member.completed)}</td>
                  <td className="hd-num">
                    <span className={member.delayed > 0 ? 'hd-team__late' : 'hd-team__zero'}>
                      {fmt(member.delayed)}
                    </span>
                  </td>
                  <td className="hd-num">{fmt(member.target)}</td>
                  <td>
                    {member.target > 0 ? (
                      <span className="hd-team__achieved">
                        <Meter
                          value={achieved}
                          tone={achieved >= 100 ? 'done' : 'active'}
                          label={`${member.name}: ${achieved}% of target`}
                        />
                        <b>{achieved}%</b>
                      </span>
                    ) : (
                      <span className="hd-team__zero">No target</span>
                    )}
                  </td>
                  <td className="hd-team__arrow">
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </td>
                </tr>
              )
            })
          )}

          {hasNextPage && (
            <tr ref={sentinelRef} className="hd-team__sentinel" aria-hidden="true">
              <td colSpan={COLUMNS.length} />
            </tr>
          )}

          {isFetchingNextPage && (
            <tr className="hd-team__status-cell">
              <td colSpan={COLUMNS.length}>Loading more members…</td>
            </tr>
          )}
        </DataTable>
      </div>

      <div className="hd-team__foot">
        <span>
          <b>{fmt(filteredMembers.length)}</b>
          {totalMembers && totalMembers > filteredMembers.length ? ` of ${fmt(totalMembers)}` : ''} members
        </span>
        {hasNextPage ? (
          <button
            type="button"
            className="hd-team__more"
            onClick={onLoadMore}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? 'Loading…' : 'Load 10 more'}
          </button>
        ) : members.length > 0 ? (
          <span>All loaded</span>
        ) : null}
      </div>
    </DashCard>
  )
}
