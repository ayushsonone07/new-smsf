import { useState } from 'react'

export interface PerformanceUserItem {
  id: string
  name: string
  updates: number
  isTop?: boolean
}

/**
 * Demo data kept for Storybook-style previews only.
 * UI fix (data): the head dashboard rendered this widget with NO props, so every department head
 * saw these five made-up people and "237 total updates" as if they were real. The dashboard now
 * passes real team numbers; the defaults below are no longer used by any page.
 */
export const DEFAULT_PERFORMANCE_USERS: PerformanceUserItem[] = [
  { id: 'u-1', name: 'Abhishek Sahu', updates: 64, isTop: true },
  { id: 'u-2', name: 'Mahima', updates: 52 },
  { id: 'u-3', name: 'Mohit', updates: 47 },
  { id: 'u-4', name: 'Bhupinder', updates: 41 },
  { id: 'u-5', name: 'Gungun', updates: 33 },
]

export interface PerformanceOverviewProps {
  totalUpdates?: number
  users?: PerformanceUserItem[]
  /** What the number means, e.g. "assigned" or "updates". */
  metricLabel?: string
}

/**
 * Performance Overview widget with total updates metric and horizontal performer bars.
 */
export function PerformanceOverview({
  totalUpdates = 0,
  users = [],
  metricLabel = 'updates',
}: PerformanceOverviewProps) {
  const [filterUser, setFilterUser] = useState('all')
  // UI fix: the bar scale had a hard-coded floor of 70, so small real numbers showed as tiny bars.
  const maxVal = Math.max(...users.map((u) => u.updates), 1)
  const shown = filterUser === 'all' ? users : users.filter((u) => u.id === filterUser)

  return (
    <div className="hdb-card">
      <div className="hdb-card__header">
        <h3 className="hdb-card__title">Performance Overview</h3>
        <select
          value={filterUser}
          onChange={(e) => setFilterUser(e.target.value)}
          className="cl-assignee-btn"
          style={{ height: 32, fontSize: 12.5, padding: '0 8px' }}
          aria-label="Filter performance by user"
        >
          <option value="all">All users</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      <div className="hdb-perf-body">
        {/* Left summary */}
        <div className="hdb-perf-summary">
          <div className="hdb-perf-num">{totalUpdates}</div>
          <div className="hdb-perf-sub">total {metricLabel} across users</div>
          <div className="hdb-perf-controls">
            <span className="hdb-perf-tag">By {metricLabel}</span>
            <span className="hdb-perf-tag">Top {Math.min(users.length, 5)}</span>
          </div>
        </div>

        {/* Right bars */}
        <div className="hdb-perf-bars">
          {shown.length === 0 ? (
            <p className="hdb-perf-sub">No team activity in this period yet.</p>
          ) : null}
          {shown.map((u) => {
            const widthPercent = Math.round((u.updates / maxVal) * 100)

            return (
              <div key={u.id} className="hdb-perf-bar-row">
                <span className="hdb-perf-bar-name" title={u.name}>
                  {u.name}
                </span>

                <div className="hdb-perf-track">
                  <div
                    className={`hdb-perf-fill ${
                      u.isTop ? 'hdb-perf-fill--top' : ''
                    }`}
                    style={{ width: `${widthPercent}%` }}
                  />
                </div>

                <span className="hdb-perf-count">{u.updates}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
