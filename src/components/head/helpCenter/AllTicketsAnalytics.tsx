import { useMemo } from 'react'
import { Ticket } from 'lucide-react'
import type { AllDeptCounts, AllDeptSummary } from './AllDepartmentsTicketAnalytics'
import './HelpCenterAnalyticsView.css'

interface AllTicketsAnalyticsProps {
  overall: AllDeptCounts
  departments: AllDeptSummary[]
  rows: Array<{ priority?: string | null }>
  totalRecords: number
  selectedDeptName?: string
  animSeed?: number
}

function cleanDeptLabel(raw: string) {
  return raw
    .replace(/_DEPARTMENT$/i, '')
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function AllTicketsAnalytics({
  overall,
  departments,
  rows,
  totalRecords,
  selectedDeptName,
  animSeed = 0,
}: AllTicketsAnalyticsProps) {
  const ringRadius = 16
  const ringCirc = 2 * Math.PI * ringRadius
  const kpiRings = [
    {
      key: 'open',
      label: 'Open',
      value: overall.open,
      pct: overall.total > 0 ? (overall.open / overall.total) * 100 : 0,
      color: '#2563eb',
      track: '#dbeafe',
      valColor: '#1d4ed8',
    },
    {
      key: 'inProgress',
      label: 'In progress',
      value: overall.inProgress,
      pct: overall.total > 0 ? (overall.inProgress / overall.total) * 100 : 0,
      color: '#7c3aed',
      track: '#ede9fe',
      valColor: '#5b21b6',
    },
    {
      key: 'waiting',
      label: 'Waiting on customer',
      value: overall.waiting,
      pct: overall.total > 0 ? (overall.waiting / overall.total) * 100 : 0,
      color: '#d97706',
      track: '#fef3c7',
      valColor: '#8a4b00',
    },
    {
      key: 'resolved',
      label: 'Resolved',
      value: overall.resolved,
      pct: overall.total > 0 ? (overall.resolved / overall.total) * 100 : 0,
      color: '#16a34a',
      track: '#dcfce7',
      valColor: '#166534',
    },
    {
      key: 'closed',
      label: 'Closed',
      value: overall.closed,
      pct: overall.total > 0 ? (overall.closed / overall.total) * 100 : 0,
      color: '#475569',
      track: '#e2e8f0',
      valColor: '#334155',
    },
    {
      key: 'escalated',
      label: 'Escalated',
      value: overall.escalated,
      pct: overall.total > 0 ? (overall.escalated / overall.total) * 100 : 0,
      color: '#dc2626',
      track: '#fee2e2',
      valColor: '#b91c1c',
    },
  ]

  const donutR = 54
  const donutCirc = 2 * Math.PI * donutR
  const donutStatuses = [
    { key: 'open', label: 'Open', count: overall.open, color: '#2563eb' },
    { key: 'inProgress', label: 'In progress', count: overall.inProgress, color: '#8b5cf6' },
    { key: 'waiting', label: 'Waiting on customer', count: overall.waiting, color: '#f59e0b' },
    { key: 'resolved', label: 'Resolved', count: overall.resolved, color: '#16a34a' },
    { key: 'closed', label: 'Closed', count: overall.closed, color: '#64748b' },
    { key: 'escalated', label: 'Escalated', count: overall.escalated, color: '#dc2626' },
  ]
  let donutAcc = 0
  const donutSegments = donutStatuses.map((st) => {
    const len = overall.total > 0 ? (st.count / overall.total) * donutCirc : 0
    const seg = { ...st, len, offset: -donutAcc }
    donutAcc += len
    return seg
  })

  const priorityBreakdown = useMemo(() => {
    const counts = { URGENT: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }
    for (const r of rows) {
      const p = String(r.priority || 'MEDIUM').toUpperCase()
      if (p === 'URGENT' || p === 'CRITICAL') counts.URGENT++
      else if (p === 'HIGH') counts.HIGH++
      else if (p === 'LOW') counts.LOW++
      else counts.MEDIUM++
    }
    const max = Math.max(counts.URGENT, counts.HIGH, counts.MEDIUM, counts.LOW, 1)
    return {
      max,
      items: [
        { key: 'URGENT', label: 'Urgent / Critical', count: counts.URGENT, color: '#dc2626' },
        { key: 'HIGH', label: 'High', count: counts.HIGH, color: '#f97316' },
        { key: 'MEDIUM', label: 'Medium', count: counts.MEDIUM, color: '#2563eb' },
        { key: 'LOW', label: 'Low', count: counts.LOW, color: '#16a34a' },
      ],
    }
  }, [rows])

  const topDepartments = useMemo(
    () => [...departments].sort((a, b) => b.total - a.total).slice(0, 5),
    [departments],
  )
  const topDeptMax = Math.max(...topDepartments.map((d) => d.total), 1)

  const resolvedRate =
    overall.total > 0 ? Math.round(((overall.resolved + overall.closed) / overall.total) * 100) : 0

  return (
    <div key={animSeed} className="hca-root mb-5">
      {/* ── 7 KPI Cards (matching All Departments) ── */}
      <div className="hca-kg-7">
        <div className="hca-kpi hca-anim-card" style={{ animationDelay: '0ms' }}>
          <div className="min-w-0">
            <div className="hca-kpi-label">Total tickets</div>
            <div className="hca-kpi-val">{overall.total.toLocaleString()}</div>
            <div className="hca-kpi-sub">
              {selectedDeptName ? cleanDeptLabel(selectedDeptName) : `across ${departments.length} departments`}
            </div>
          </div>
          <div className="hca-ib">
            <Ticket className="h-5 w-5" />
          </div>
        </div>

        {kpiRings.map((ring, idx) => {
          const clamped = Math.max(0, Math.min(100, ring.pct))
          const targetOffset = ringCirc * (1 - clamped / 100)
          return (
            <div
              key={ring.key}
              className="hca-kpi hca-anim-card"
              style={{ animationDelay: `${(idx + 1) * 40}ms` }}
            >
              <div className="min-w-0">
                <div className="hca-kpi-label">{ring.label}</div>
                <div className="hca-kpi-val" style={{ color: ring.valColor }}>
                  {ring.value.toLocaleString()}
                </div>
                <div className="hca-kpi-sub">
                  {ring.value > 0 && clamped < 1 ? 'less than 1%' : `${clamped.toFixed(0)}% of tickets`}
                </div>
              </div>
              <svg width="42" height="42" viewBox="0 0 42 42" className="flex-shrink-0" aria-hidden="true">
                <circle cx="21" cy="21" r={ringRadius} fill="none" stroke={ring.track} strokeWidth="4.5" />
                <circle
                  cx="21"
                  cy="21"
                  r={ringRadius}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  className="hca-ring-fg"
                  style={
                    {
                      '--hca-ring-circ': ringCirc,
                      '--hca-ring-target': targetOffset,
                    } as React.CSSProperties
                  }
                />
              </svg>
            </div>
          )
        })}
      </div>

      {/* ── 2-Column Analytics Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        {/* Card 1: Ticket Status Donut */}
        <section className="hca-card hca-anim-card" style={{ animationDelay: '120ms' }}>
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">Ticket status distribution</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedDeptName ? `${cleanDeptLabel(selectedDeptName)} · ` : ''}
              {resolvedRate}% resolved or closed · {totalRecords.toLocaleString()} matching tickets
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg viewBox="0 0 140 140" width="144" height="144" className="flex-shrink-0" aria-hidden="true">
              <circle cx="70" cy="70" r={donutR} fill="none" stroke="#eef2f7" strokeWidth="16" />
              {donutSegments.map((seg) =>
                seg.len > 0 ? (
                  <circle
                    key={seg.key}
                    cx="70"
                    cy="70"
                    r={donutR}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${seg.len} ${donutCirc}`}
                    strokeDashoffset={seg.offset}
                    transform="rotate(-90 70 70)"
                  />
                ) : null,
              )}
              <text x="70" y="66" textAnchor="middle" className="fill-slate-900 text-[18px] font-bold">
                {overall.total.toLocaleString()}
              </text>
              <text x="70" y="83" textAnchor="middle" className="fill-slate-500 text-[10px] font-semibold">
                Total tickets
              </text>
            </svg>
            <div className="flex-1 w-full grid grid-cols-1 gap-2">
              {donutSegments.map((seg) => (
                <div key={seg.key} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: seg.color }} />
                    <span className="text-slate-600 font-medium truncate">{seg.label}</span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">{seg.count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Card 2: Priority Breakdown & Top Departments */}
        <section className="hca-card hca-anim-card" style={{ animationDelay: '160ms' }}>
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">Priority &amp; department volume</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Priority from current {rows.length} ticket(s) · Top departments overall
            </p>
          </div>

          <div className="space-y-2.5">
            {priorityBreakdown.items.map((p) => (
              <div key={p.key} className="flex items-center gap-3 text-xs">
                <span className="w-28 text-slate-600 font-medium truncate">{p.label}</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full hca-bar-grow"
                    style={{
                      width: `${Math.max((p.count / priorityBreakdown.max) * 100, p.count > 0 ? 4 : 0)}%`,
                      background: p.color,
                    }}
                  />
                </div>
                <span className="w-8 text-right font-bold text-slate-900 tabular-nums">{p.count}</span>
              </div>
            ))}
          </div>

          {topDepartments.length > 0 && (
            <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-2.5">
              {topDepartments.slice(0, 4).map((d) => (
                <div key={d.id} className="flex items-center gap-3 text-xs">
                  <span className="w-28 text-slate-600 font-medium truncate" title={cleanDeptLabel(d.name)}>
                    {cleanDeptLabel(d.name)}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full hca-bar-grow"
                      style={{
                        width: `${Math.max((d.total / topDeptMax) * 100, d.total > 0 ? 4 : 0)}%`,
                        background: '#3b82f6',
                      }}
                    />
                  </div>
                  <span className="w-8 text-right font-bold text-slate-900 tabular-nums">
                    {d.total.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
