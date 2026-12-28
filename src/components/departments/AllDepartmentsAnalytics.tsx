import { useMemo, useState } from 'react'
import type { EnrichedDepartment } from './DepartmentTable'
import './AllDepartmentsAnalytics.css'

interface AllDepartmentsAnalyticsProps {
  departments: EnrichedDepartment[]
  animKey?: number
}

const numFmt = new Intl.NumberFormat('en-IN')

function formatCompact(n: number): string {
  if (n >= 1000) return `${Math.round((n / 1000) * 10) / 10}k`
  return String(n)
}

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const cx = (p0.x + p1.x) / 2
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`
  }
  return d
}

export function AllDepartmentsAnalytics({
  departments,
  animKey = 0,
}: AllDepartmentsAnalyticsProps) {
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')
  const [helpCenterFilter, setHelpCenterFilter] = useState<'ALL' | 'ENABLED' | 'DISABLED'>('ALL')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [selectedDeptId, setSelectedDeptId] = useState<string>('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return departments.filter((d) => {
      if (departmentFilter !== 'ALL' && d.id !== departmentFilter) return false
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false
      if (helpCenterFilter === 'ENABLED' && !d.showInHelpCenter) return false
      if (helpCenterFilter === 'DISABLED' && d.showInHelpCenter) return false
      if (!q) return true
      return (
        d.label.toLowerCase().includes(q) ||
        d.headName.toLowerCase().includes(q) ||
        d.headEmail.toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q)
      )
    })
  }, [departments, search, departmentFilter, statusFilter, helpCenterFilter])

  const sortedByCustomers = useMemo(
    () => [...filtered].sort((a, b) => b.customers - a.customers),
    [filtered],
  )

  const kpis = useMemo(() => {
    const total = filtered.length
    const active = filtered.filter((d) => d.status === 'ACTIVE').length
    const inactive = total - active
    const users = filtered.reduce((s, d) => s + d.userCount, 0)
    const customers = filtered.reduce((s, d) => s + d.customers, 0)
    const delayed = filtered.reduce((s, d) => s + d.delayed, 0)
    const helpCenter = filtered.filter((d) => Boolean(d.showInHelpCenter)).length
    const reporting = filtered.filter((d) => d.customers > 0 || d.completionPercent > 0)
    const avgCompletion =
      reporting.length > 0
        ? Math.round(
            (reporting.reduce((s, d) => s + d.completionPercent, 0) / reporting.length) * 10,
          ) / 10
        : 0
    return {
      total,
      active,
      inactive,
      users,
      customers,
      delayed,
      helpCenter,
      reportingCount: reporting.length,
      avgCompletion,
    }
  }, [filtered])

  const selectedDept = useMemo(() => {
    if (sortedByCustomers.length === 0) return null
    return (
      sortedByCustomers.find((d) => d.id === selectedDeptId) ?? sortedByCustomers[0]
    )
  }, [sortedByCustomers, selectedDeptId])

  // Workload profile chart geometry (0..640 x 0..190)
  const wpMax = useMemo(() => {
    const m = Math.max(
      1,
      ...sortedByCustomers.map((d) => Math.max(d.customers, d.delayed)),
    )
    return Math.ceil(m / 5000) * 5000 || Math.ceil(m / 5) * 5
  }, [sortedByCustomers])

  const wpPoints = useMemo(() => {
    const n = sortedByCustomers.length
    const left = 38
    const right = 622
    const top = 16
    const bottom = 166
    const w = right - left
    const h = bottom - top
    return sortedByCustomers.map((d, i) => {
      const x = n <= 1 ? left + w / 2 : left + (i / (n - 1)) * w
      const yCust = bottom - (d.customers / wpMax) * h
      const yDelay = bottom - (d.delayed / wpMax) * h
      return { x, yCust, yDelay, dept: d }
    })
  }, [sortedByCustomers, wpMax])

  const activePoint =
    hoverIdx != null && wpPoints[hoverIdx]
      ? wpPoints[hoverIdx]
      : wpPoints[Math.floor(wpPoints.length / 2)] ?? null

  // Radar chart (6 axes)
  const radarData = useMemo(() => {
    const maxCust = Math.max(1, ...filtered.map((d) => d.customers))
    const maxUsers = Math.max(1, ...filtered.map((d) => d.userCount))
    const maxDelay = Math.max(1, ...filtered.map((d) => d.delayed))

    const toScores = (d: EnrichedDepartment) => [
      (d.customers / maxCust) * 100,
      d.completionPercent,
      (d.userCount / maxUsers) * 100,
      (d.delayed / maxDelay) * 100,
      d.showInHelpCenter ? 100 : 0,
      d.status === 'ACTIVE' ? 100 : 0,
    ]

    const avgScores = [0, 1, 2, 3, 4, 5].map((idx) => {
      if (filtered.length === 0) return 0
      return (
        filtered.reduce((s, d) => s + toScores(d)[idx], 0) / filtered.length
      )
    })

    const deptScores = selectedDept ? toScores(selectedDept) : [0, 0, 0, 0, 0, 0]
    const labels = ['Customers', 'Completion', 'Users', 'Delays', 'Help center', 'Active']
    const cx = 130
    const cy = 120
    const r = 74

    const poly = (scores: number[]) =>
      scores
        .map((score, i) => {
          const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 6
          const rad = (Math.max(4, score) / 100) * r
          return `${cx + rad * Math.cos(angle)},${cy + rad * Math.sin(angle)}`
        })
        .join(' ')

    const coords = (scores: number[]) =>
      scores.map((score, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 6
        const rad = (Math.max(4, score) / 100) * r
        return { x: cx + rad * Math.cos(angle), y: cy + rad * Math.sin(angle) }
      })

    return { labels, cx, cy, r, deptPoly: poly(deptScores), avgPoly: poly(avgScores), deptCoords: coords(deptScores) }
  }, [filtered, selectedDept])

  // Activity completion curve
  const activityStats = useMemo(() => {
    const count = Math.max(1, filtered.length)
    const sorted = [...filtered].sort((a, b) => b.completionPercent - a.completionPercent)
    const highest = sorted[0]
    const lowest = sorted[sorted.length - 1]
    const pts = sortedByCustomers.map((d, i) => {
      const x =
        sortedByCustomers.length <= 1
          ? 160
          : 10 + (i / (sortedByCustomers.length - 1)) * 300
      const y = 96 - (Math.min(100, Math.max(0, d.completionPercent)) / 100) * 76
      return { x, y }
    })
    return {
      avgCust: Math.round(kpis.customers / count),
      avgDelay: Math.round(kpis.delayed / count),
      avgUsers: Math.round(kpis.users / count),
      highest,
      lowest,
      linePath: smoothPath(pts),
      pts,
    }
  }, [filtered, sortedByCustomers, kpis])

  const top6 = useMemo(() => sortedByCustomers.slice(0, 6), [sortedByCustomers])
  const top6Max = useMemo(
    () => Math.max(1, ...top6.map((d) => Math.max(d.customers, d.delayed))),
    [top6],
  )

  return (
    <div key={animKey} className="ada-root">
      {/* Filter Bar */}
      <div className="ada-filters">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search department or department head..."
          className="ada-search"
        />
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="ada-select"
        >
          <option value="ALL">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          className="ada-select"
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
        <select
          value={helpCenterFilter}
          onChange={(e) =>
            setHelpCenterFilter(e.target.value as 'ALL' | 'ENABLED' | 'DISABLED')
          }
          className="ada-select"
        >
          <option value="ALL">All help center</option>
          <option value="ENABLED">Help center enabled</option>
          <option value="DISABLED">Help center disabled</option>
        </select>
        <button
          type="button"
          className="ada-reset"
          onClick={() => {
            setSearch('')
            setDepartmentFilter('ALL')
            setStatusFilter('ALL')
            setHelpCenterFilter('ALL')
          }}
        >
          Reset
        </button>
        <span className="ada-count">
          {filtered.length} of {departments.length} departments
        </span>
      </div>

      {/* 6 KPI Cards */}
      <div className="ada-kpis">
        <div className="ada-kpi">
          <span>Departments</span>
          <strong className="is-indigo">{kpis.total}</strong>
          <small>{kpis.active} active · {kpis.inactive} inactive</small>
        </div>
        <div className="ada-kpi">
          <span>Assigned users</span>
          <strong>{numFmt.format(kpis.users)}</strong>
          <small>Across selected departments</small>
        </div>
        <div className="ada-kpi">
          <span>Customer assignments</span>
          <strong>{numFmt.format(kpis.customers)}</strong>
          <small>Sum of department counts</small>
        </div>
        <div className="ada-kpi">
          <span>Avg. completion</span>
          <strong className="is-teal">{kpis.avgCompletion}%</strong>
          <div className="ada-kpi__bar">
            <div className="is-teal" style={{ width: `${Math.min(100, kpis.avgCompletion)}%` }} />
          </div>
          <small>{kpis.reportingCount} reporting departments</small>
        </div>
        <div className="ada-kpi">
          <span>Delayed workload</span>
          <strong className="is-red">{numFmt.format(kpis.delayed)}</strong>
          <small>Reported delayed counts</small>
        </div>
        <div className="ada-kpi">
          <span>Help center enabled</span>
          <strong className="is-indigo">{kpis.helpCenter}</strong>
          <div className="ada-kpi__bar">
            <div
              className="is-indigo"
              style={{
                width: `${kpis.total > 0 ? (kpis.helpCenter / kpis.total) * 100 : 0}%`,
              }}
            />
          </div>
          <small>{kpis.helpCenter} of {kpis.total} departments</small>
        </div>
      </div>

      {/* Middle Row: Workload profile + Performance Radar */}
      <div className="ada-grid-top">
        <div className="ada-card">
          <div className="ada-card__head">
            <div>
              <h3>Workload profile</h3>
              <p>Customers and reported delays by department · hover to inspect</p>
            </div>
            <div className="ada-legend">
              <span><i className="is-purple" /> Customers</span>
              <span><i className="is-teal" /> Delayed</span>
            </div>
          </div>

          {wpPoints.length > 0 ? (
            <div className="ada-chart-wrap">
              <svg viewBox="0 0 640 198" className="ada-svg">
                <defs>
                  <linearGradient id="adaCustGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="adaDelayGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-emerald-500)" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="var(--color-emerald-500)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                  const y = 166 - t * 150
                  return (
                    <g key={i}>
                      <line x1="38" y1={y} x2="622" y2={y} stroke="#eef2f6" strokeWidth="1" />
                      <text x="32" y={y + 3} textAnchor="end" className="ada-axis-text">
                        {formatCompact(Math.round(wpMax * t))}
                      </text>
                    </g>
                  )
                })}

                <path
                  d={`${smoothPath(wpPoints.map((p) => ({ x: p.x, y: p.yCust })))} L ${wpPoints[wpPoints.length - 1].x} 166 L ${wpPoints[0].x} 166 Z`}
                  fill="url(#adaCustGrad)"
                />
                <path
                  d={`${smoothPath(wpPoints.map((p) => ({ x: p.x, y: p.yDelay })))} L ${wpPoints[wpPoints.length - 1].x} 166 L ${wpPoints[0].x} 166 Z`}
                  fill="url(#adaDelayGrad)"
                />
                <path
                  d={smoothPath(wpPoints.map((p) => ({ x: p.x, y: p.yCust })))}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="2.2"
                />
                <path
                  d={smoothPath(wpPoints.map((p) => ({ x: p.x, y: p.yDelay })))}
                  fill="none"
                  stroke="var(--color-emerald-500)"
                  strokeWidth="2.2"
                />

                {activePoint && (
                  <g>
                    <line
                      x1={activePoint.x}
                      y1="16"
                      x2={activePoint.x}
                      y2="166"
                      stroke="#cbd5e1"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={activePoint.x}
                      cy={activePoint.yCust}
                      r="4"
                      fill="#ffffff"
                      stroke="#6366f1"
                      strokeWidth="2"
                    />
                    <circle
                      cx={activePoint.x}
                      cy={activePoint.yDelay}
                      r="4"
                      fill="#ffffff"
                      stroke="var(--color-emerald-500)"
                      strokeWidth="2"
                    />
                  </g>
                )}

                {wpPoints.map((pt, i) => (
                  <g key={pt.dept.id}>
                    <text
                      x={pt.x}
                      y="184"
                      textAnchor="middle"
                      className="ada-axis-text"
                    >
                      {pt.dept.label.length > 8 ? `${pt.dept.label.slice(0, 7)}…` : pt.dept.label}
                    </text>
                    <rect
                      x={pt.x - 16}
                      y="10"
                      width="32"
                      height="160"
                      fill="transparent"
                      onMouseEnter={() => setHoverIdx(i)}
                    />
                  </g>
                ))}
              </svg>

              {activePoint && (
                <div className="ada-wp-tooltip">
                  <strong>{activePoint.dept.label}</strong>
                  <span className="is-purple">
                    Customers {numFmt.format(activePoint.dept.customers)}
                  </span>
                  <span className="is-teal">
                    Delayed {numFmt.format(activePoint.dept.delayed)}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="ada-empty">No departments match the current filter.</p>
          )}
          <p className="ada-foot">
            Departments are sorted by customers; curves connect departments to make the comparison easier to read.
          </p>
        </div>

        {/* Performance Radar */}
        <div className="ada-card">
          <div className="ada-card__head">
            <div>
              <h3>Performance</h3>
              <p>Department vs. average</p>
            </div>
            <select
              value={selectedDept?.id ?? ''}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="ada-select ada-select--sm"
            >
              {sortedByCustomers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="ada-radar-wrap">
            <svg viewBox="0 0 260 236" className="ada-radar-svg">
              {[0.25, 0.5, 0.75, 1].map((ring, idx) => {
                const pts = [0, 1, 2, 3, 4, 5]
                  .map((i) => {
                    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 6
                    const rad = ring * radarData.r
                    return `${radarData.cx + rad * Math.cos(a)},${radarData.cy + rad * Math.sin(a)}`
                  })
                  .join(' ')
                return (
                  <polygon
                    key={idx}
                    points={pts}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                )
              })}

              {[0, 1, 2, 3, 4, 5].map((i) => {
                const a = -Math.PI / 2 + (i * 2 * Math.PI) / 6
                const x2 = radarData.cx + radarData.r * Math.cos(a)
                const y2 = radarData.cy + radarData.r * Math.sin(a)
                const lx = radarData.cx + (radarData.r + 18) * Math.cos(a)
                const ly = radarData.cy + (radarData.r + 15) * Math.sin(a)
                return (
                  <g key={i}>
                    <line
                      x1={radarData.cx}
                      y1={radarData.cy}
                      x2={x2}
                      y2={y2}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      textAnchor="middle"
                      className="ada-radar-label"
                    >
                      {radarData.labels[i]}
                    </text>
                  </g>
                )
              })}

              <polygon
                points={radarData.avgPoly}
                fill="rgba(16, 185, 129, 0.16)"
                stroke="var(--color-emerald-500)"
                strokeWidth="1.8"
              />
              <polygon
                points={radarData.deptPoly}
                fill="rgba(99, 102, 241, 0.24)"
                stroke="#6366f1"
                strokeWidth="2"
              />
              {radarData.deptCoords.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  fill="#ffffff"
                  stroke="#6366f1"
                  strokeWidth="2"
                />
              ))}
            </svg>
          </div>

          <div className="ada-legend ada-legend--center">
            <span><i className="is-purple" /> {selectedDept?.label ?? 'Department'}</span>
            <span><i className="is-teal" /> Average</span>
          </div>
          <p className="ada-foot ada-foot--center">
            Customers, users and delays are scaled to the highest department (100).
          </p>
        </div>
      </div>

      {/* Bottom Row: Activity + Department comparison */}
      <div className="ada-grid-bottom">
        <div className="ada-card">
          <div className="ada-card__head">
            <div>
              <h3>Activity</h3>
            </div>
            <span className="ada-badge">Selected departments</span>
          </div>

          <div className="ada-activity-stats">
            <div>
              <strong>{numFmt.format(kpis.customers)}</strong>
              <span>Customers</span>
              <small>avg {numFmt.format(activityStats.avgCust)} / dept</small>
            </div>
            <div>
              <strong>{numFmt.format(kpis.delayed)}</strong>
              <span>Delayed</span>
              <small>avg {numFmt.format(activityStats.avgDelay)} / dept</small>
            </div>
            <div>
              <strong>{numFmt.format(kpis.users)}</strong>
              <span>Assigned users</span>
              <small>avg {numFmt.format(activityStats.avgUsers)} / dept</small>
            </div>
          </div>

          <p className="ada-activity-sub">
            Completion by department
            {activityStats.highest
              ? ` · highest ${activityStats.highest.label} ${activityStats.highest.completionPercent}%`
              : ''}
            {activityStats.lowest
              ? ` · lowest ${activityStats.lowest.label} ${activityStats.lowest.completionPercent}%`
              : ''}
          </p>

          {activityStats.pts.length > 0 && (
            <svg viewBox="0 0 320 110" className="ada-activity-svg">
              <defs>
                <linearGradient id="adaActGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-blue-500)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--color-blue-500)" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path
                d={`${activityStats.linePath} L ${activityStats.pts[activityStats.pts.length - 1].x} 96 L ${activityStats.pts[0].x} 96 Z`}
                fill="url(#adaActGrad)"
              />
              <path
                d={activityStats.linePath}
                fill="none"
                stroke="var(--color-blue-500)"
                strokeWidth="2"
              />
            </svg>
          )}
        </div>

        <div className="ada-card">
          <div className="ada-card__head">
            <div>
              <h3>Department comparison</h3>
              <p>Top 6 departments by customers</p>
            </div>
            <div className="ada-legend">
              <span><i className="is-cyan" /> Customers</span>
              <span><i className="is-teal" /> Completed (est.)</span>
              <span><i className="is-purple" /> Delayed</span>
            </div>
          </div>

          <div className="ada-compare-chart">
            {top6.map((d) => {
              const estCompleted = Math.round((d.customers * d.completionPercent) / 100)
              const hCust = Math.max(d.customers > 0 ? 4 : 0, (d.customers / top6Max) * 100)
              const hComp = Math.max(estCompleted > 0 ? 4 : 0, (estCompleted / top6Max) * 100)
              const hDelay = Math.max(d.delayed > 0 ? 4 : 0, (d.delayed / top6Max) * 100)
              return (
                <div key={d.id} className="ada-compare-group">
                  <div className="ada-compare-bars">
                    <span
                      className="ada-compare-bar is-cyan"
                      style={{ height: `${hCust}%` }}
                      title={`${d.label} Customers: ${numFmt.format(d.customers)}`}
                    />
                    <span
                      className="ada-compare-bar is-teal"
                      style={{ height: `${hComp}%` }}
                      title={`${d.label} Completed (est.): ${numFmt.format(estCompleted)}`}
                    />
                    <span
                      className="ada-compare-bar is-purple"
                      style={{ height: `${hDelay}%` }}
                      title={`${d.label} Delayed: ${numFmt.format(d.delayed)}`}
                    />
                  </div>
                  <span className="ada-compare-label" title={d.label}>
                    {d.label.length > 9 ? `${d.label.slice(0, 8)}…` : d.label}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="ada-foot">
            Completed (est.) = customers × completion %. Departments without a reported rate count as 0.
          </p>
        </div>
      </div>
    </div>
  )
}
