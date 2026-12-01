import { useState, useEffect, useRef } from 'react'
import type { TeamMemberPerformance } from './TeamTargetPerformance'
import { RefreshButton } from '../../ui/RefreshButton'

export interface MemberWorkItem {
  id: string
  customerName: string
  contactAndCity: string
  status: 'Completed' | 'Pending' | 'In progress'
  delayDays: number
  delaySide?: 'CLIENT' | 'OURS' | 'TECH'
  reason?: string
  remark: string
}

export interface MemberDetailsModalProps {
  member: TeamMemberPerformance | null
  workItems?: MemberWorkItem[]
  isLoading?: boolean
  /** Reloads only this member's work items (the parent's member-details query). */
  onRefresh?: () => unknown
  isRefreshing?: boolean
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  onLoadMore?: () => unknown
  totalItems?: number
  onClose: () => void
}

type ModalTab = 'all' | 'delayed' | 'in-progress' | 'pending' | 'completed'

/**
 * Member Details Modal matching the reference screenshot.
 * Displays member KPI summary, filter tabs, and customer work items table.
 */
export function MemberDetailsModal({
  member,
  workItems = [],
  isLoading = false,
  onRefresh,
  isRefreshing = false,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
  totalItems,
  onClose,
}: MemberDetailsModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('all')
  const tableContainerRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef<HTMLDivElement>(null)

  const [prevMemberId, setPrevMemberId] = useState(member?.id)
  if (member?.id !== prevMemberId) {
    setPrevMemberId(member?.id)
    setActiveTab('all')
  }

  // Escape key handler
  useEffect(() => {
    if (!member) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [member, onClose])

  useEffect(() => {
    if (!member || !hasNextPage || isFetchingNextPage || !onLoadMore) return
    const root = tableContainerRef.current
    const target = loadMoreRef.current
    if (!root || !target) return

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) onLoadMore()
    }, { root, rootMargin: '120px 0px', threshold: 0 })

    observer.observe(target)
    return () => observer.disconnect()
  }, [member, hasNextPage, isFetchingNextPage, onLoadMore, workItems.length, activeTab])

  if (!member) return null

  // Tab counts
  const delayedItems = workItems.filter((i) => i.delayDays > 0)
  const inProgressItems = workItems.filter((i) => i.status === 'In progress')
  const pendingItems = workItems.filter((i) => i.status === 'Pending')
  const completedItems = workItems.filter((i) => i.status === 'Completed')

  // Filtered items based on active tab
  const displayedItems =
    activeTab === 'delayed'
      ? delayedItems
      : activeTab === 'in-progress'
        ? inProgressItems
        : activeTab === 'pending'
          ? pendingItems
          : activeTab === 'completed'
            ? completedItems
            : workItems

  function selectTab(tab: ModalTab) {
    setActiveTab(tab)
    tableContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const initialLetter = member.name.charAt(0).toUpperCase()

  // Breakdown metrics
  const clientDelays = workItems.filter((i) => i.delaySide === 'CLIENT').length
  const ourDelays = workItems.filter((i) => i.delaySide === 'OURS').length
  const techDelays = workItems.filter((i) => i.delaySide === 'TECH').length

  return (
    <div
      className="hdb-modal-overlay"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="hdb-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Performance details for ${member.name}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="hdb-modal__header">
          <div className="hdb-modal__header-left">
            <div className="hdb-modal__avatar">{initialLetter}</div>
            <div className="hdb-modal__header-text">
              <h2>{member.name}</h2>
              <p>{member.email} · Last 7 days</p>
            </div>
          </div>

          <div className="hdb-modal__header-right">
            <span
              className={`hdb-pill ${
                member.attendance === 'Present'
                  ? 'hdb-pill--present'
                  : 'hdb-pill--absent'
              }`}
            >
              {member.attendance}
            </span>

            {onRefresh && (
              <RefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} label="member details" />
            )}
            <button
              type="button"
              className="hdb-modal__close"
              onClick={onClose}
              aria-label="Close modal"
            >
              ×
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="hdb-modal__kpi-strip">
          <div className="hdb-modal__kpi-item">
            <div className="hdb-modal__kpi-lbl">TARGET</div>
            <div className="hdb-modal__kpi-val">{member.target}</div>
          </div>

          <div className="hdb-modal__kpi-item">
            <div className="hdb-modal__kpi-lbl">COMPLETED</div>
            <div className="hdb-modal__kpi-val hdb-modal__kpi-val--green">
              {member.completed}
            </div>
          </div>

          <div className="hdb-modal__kpi-item">
            <div className="hdb-modal__kpi-lbl">ACHIEVED</div>
            <div className="hdb-modal__kpi-val hdb-modal__kpi-val--blue">
              {member.achievedPercent}%
            </div>
          </div>

          <div className="hdb-modal__kpi-item">
            <div className="hdb-modal__kpi-lbl">DELAYED</div>
            <div className="hdb-modal__kpi-val hdb-modal__kpi-val--red">
              {member.delayed}
            </div>
          </div>

          <div className="hdb-modal__kpi-item">
            <div className="hdb-modal__kpi-lbl">PRESENT / ABSENT</div>
            <div className="hdb-modal__kpi-val">
              {member.presentDays} / {member.absentDays}
            </div>
          </div>

          <div className="hdb-modal__kpi-item">
            <div className="hdb-modal__kpi-lbl">CLIENT / OURS / TECH</div>
            <div className="hdb-modal__kpi-val">
              {clientDelays} / {ourDelays} / {techDelays}
            </div>
          </div>
        </div>

        {/* Tabs & Helper Text */}
        <div className="hdb-modal__controls-row">
          <div className="hdb-modal__tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              className={`hdb-modal__tab-btn ${
                activeTab === 'all' ? 'is-active' : ''
              }`}
              onClick={() => selectTab('all')}
            >
              All <span className="hdb-modal__tab-count">{totalItems ?? workItems.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'delayed'}
              className={`hdb-modal__tab-btn ${
                activeTab === 'delayed' ? 'is-active' : ''
              }`}
              onClick={() => selectTab('delayed')}
            >
              Delayed{' '}
              <span className="hdb-modal__tab-count">{member.delayed}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'in-progress'}
              className={`hdb-modal__tab-btn ${
                activeTab === 'in-progress' ? 'is-active' : ''
              }`}
              onClick={() => selectTab('in-progress')}
            >
              In progress{' '}
              <span className="hdb-modal__tab-count">
                {inProgressItems.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pending'}
              className={`hdb-modal__tab-btn ${
                activeTab === 'pending' ? 'is-active' : ''
              }`}
              onClick={() => selectTab('pending')}
            >
              Pending{' '}
              <span className="hdb-modal__tab-count">{pendingItems.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'completed'}
              className={`hdb-modal__tab-btn ${
                activeTab === 'completed' ? 'is-active' : ''
              }`}
              onClick={() => selectTab('completed')}
            >
              Completed{' '}
              <span className="hdb-modal__tab-count">
                {member.completed}
              </span>
            </button>
          </div>

          <span className="hdb-modal__helper-text">
            Hover a remark to read it in full
          </span>
        </div>

        {/* Table */}
        <div className="hdb-modal__table-container" ref={tableContainerRef}>
          <table className="hdb-modal__table">
            <thead>
              <tr>
                <th style={{ width: '28%' }}>CUSTOMER</th>
                <th style={{ width: '18%' }}>STATUS</th>
                <th style={{ width: '22%' }}>DELAY - SIDE</th>
                <th style={{ width: '32%' }}>REASON / REMARK</th>
              </tr>
            </thead>
            <tbody
              className={`transition-opacity ${isRefreshing ? 'opacity-60 pointer-events-none' : ''}`}
              aria-busy={isRefreshing}
            >
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="hdb-modal__empty">Loading customer activity…</td>
                </tr>
              ) : displayedItems.length === 0 && !hasNextPage ? (
                <tr>
                  <td colSpan={4} className="hdb-modal__empty">No customer activity found in the last 7 days.</td>
                </tr>
              ) : null}
              {displayedItems.map((item) => (
                <tr key={item.id}>
                  {/* Customer */}
                  <td>
                    <div className="hdb-modal__cust-name">
                      {item.customerName}
                    </div>
                    <div className="hdb-modal__cust-sub">
                      {item.contactAndCity}
                    </div>
                  </td>

                  {/* Status */}
                  <td>
                    <span
                      className={`cl-status-btn ${
                        item.status === 'Completed'
                          ? 'cl-status-btn--completed'
                          : item.status === 'In progress'
                            ? 'cl-status-btn--in-progress'
                            : 'cl-status-btn--pending'
                      }`}
                      style={{ padding: '3px 9px', fontSize: 12 }}
                    >
                      {item.status}
                    </span>
                  </td>

                  {/* Delay Side */}
                  <td>
                    {item.delayDays > 0 ? (
                      <div>
                        <div className="hdb-modal__delay-txt">
                          {item.delayDays} days delayed
                        </div>
                        <div className="hdb-modal__delay-side">
                          {item.delaySide === 'CLIENT'
                            ? 'Client side'
                            : item.delaySide === 'OURS'
                              ? 'Our side'
                              : 'Tech side'}
                        </div>
                      </div>
                    ) : (
                      <span className="hdb-modal__delay-ontime">On time</span>
                    )}
                  </td>

                  {/* Reason / Remark */}
                  <td>
                    {item.reason && (
                      <div className="hdb-modal__reason-lead">
                        {item.reason}
                      </div>
                    )}
                    <div
                      className="hdb-modal__remark-body"
                      title={item.remark}
                    >
                      {item.remark}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div ref={loadMoreRef} className="hdb-modal__load-more" aria-live="polite">
            {isFetchingNextPage
              ? 'Loading more customer activity...'
              : hasNextPage
                ? 'Scroll to load more'
                : workItems.length > 0
                  ? `All ${totalItems ?? workItems.length} records loaded`
                  : null}
          </div>
        </div>
      </div>
    </div>
  )
}
