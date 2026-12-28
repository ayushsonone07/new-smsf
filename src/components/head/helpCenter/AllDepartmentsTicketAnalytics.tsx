import { useState, useMemo } from 'react'
import { Ticket, UserCheck, Inbox, Clock, AlertTriangle } from 'lucide-react'
import type { HelpCenterDashboardUserAnalytics } from '../../../features/departments/types/help-center.types'
import './HelpCenterAnalyticsView.css'

export interface AllDeptCounts {
  total: number
  open: number
  inProgress: number
  waiting: number
  escalated: number
  resolved: number
  closed: number
}

export interface AllDeptSummary extends AllDeptCounts {
  id: number
  name: string
  members: Array<AllDeptCounts & { email: string; name: string }>
}

interface AllDepartmentsTicketAnalyticsProps {
  departments: AllDeptSummary[]
  overall: AllDeptCounts
  rawUsers: HelpCenterDashboardUserAnalytics[]
  onViewDepartment: (departmentId: number) => void
  animSeed?: number
}

function cleanDeptLabel(raw: string) {
  return raw
    .replace(/_DEPARTMENT$/i, '')
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>) {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const cx = (p0.x + p1.x) / 2
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
  }
  return d
}

export function AllDepartmentsTicketAnalytics({
  departments,
  overall,
  rawUsers,
  onViewDepartment,
  animSeed = 0,
}: AllDepartmentsTicketAnalyticsProps) {
  const [hoveredDeptIdx, setHoveredDeptIdx] = useState<number | null>(null)

  const sortedDepts = useMemo(
    () => [...departments].sort((a, b) => b.total - a.total),
    [departments]
  )
  const busiestDeptMax = Math.max(...sortedDepts.map((d) => d.total), 1)

  // Unique users across all departments
  const { uniqueUserCount, busiestUsers, userRowCount } = useMemo(() => {
    const byEmail = new Map<
      string,
      { name: string; email: string; total: number; depts: Set<string> }
    >()
    for (const u of rawUsers) {
      const key = (u.userEmail || u.userName || 'unknown').toLowerCase()
      const existing = byEmail.get(key)
      const deptShort = cleanDeptLabel(u.departmentName || `Dept ${u.departmentId}`)
      if (!existing) {
        byEmail.set(key, {
          name: u.userName || u.userEmail,
          email: u.userEmail,
          total: u.totalTickets ?? 0,
          depts: new Set([deptShort]),
        })
      } else {
        existing.total += u.totalTickets ?? 0
        existing.depts.add(deptShort)
      }
    }
    const list = [...byEmail.values()].sort((a, b) => b.total - a.total)
    return {
      uniqueUserCount: byEmail.size,
      busiestUsers: list.slice(0, 7),
      userRowCount: rawUsers.length,
    }
  }, [rawUsers])

  const avgPerUser = uniqueUserCount > 0 ? overall.total / uniqueUserCount : 0
  const busiestUserMax = Math.max(...busiestUsers.map((u) => u.total), 1)

  // 7 KPI Rings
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

  // Workload Profile SVG geometry
  const wpW = 600
  const wpH = 215
  const wpPad = { top: 18, right: 24, bottom: 30, left: 36 }
  const wpPlotW = wpW - wpPad.left - wpPad.right
  const wpPlotH = wpH - wpPad.top - wpPad.bottom
  const wpSlice = sortedDepts.slice(0, 10)
  const wpPtsTotal = wpSlice.map((d, idx) => {
    const x = wpSlice.length === 1 ? wpPad.left + wpPlotW / 2 : wpPad.left + (idx / (wpSlice.length - 1)) * wpPlotW
    const y = wpPad.top + wpPlotH - (d.total / busiestDeptMax) * wpPlotH
    return { x, y, d }
  })
  const wpPtsResolved = wpSlice.map((d, idx) => {
    const x = wpSlice.length === 1 ? wpPad.left + wpPlotW / 2 : wpPad.left + (idx / (wpSlice.length - 1)) * wpPlotW
    const y = wpPad.top + wpPlotH - (d.resolved / busiestDeptMax) * wpPlotH
    return { x, y }
  })
  const wpPtsClosed = wpSlice.map((d, idx) => {
    const x = wpSlice.length === 1 ? wpPad.left + wpPlotW / 2 : wpPad.left + (idx / (wpSlice.length - 1)) * wpPlotW
    const y = wpPad.top + wpPlotH - (d.closed / busiestDeptMax) * wpPlotH
    return { x, y }
  })
  const wpBaseY = wpPad.top + wpPlotH
  const wpTotalLine = buildSmoothPath(wpPtsTotal)
  const wpResolvedLine = buildSmoothPath(wpPtsResolved)
  const wpClosedLine = buildSmoothPath(wpPtsClosed)
  const wpTotalArea =
    wpPtsTotal.length > 1
      ? `${wpTotalLine} L ${wpPtsTotal[wpPtsTotal.length - 1].x.toFixed(1)} ${wpBaseY} L ${wpPtsTotal[0].x.toFixed(1)} ${wpBaseY} Z`
      : ''
  const wpResolvedArea =
    wpPtsResolved.length > 1
      ? `${wpResolvedLine} L ${wpPtsResolved[wpPtsResolved.length - 1].x.toFixed(1)} ${wpBaseY} L ${wpPtsResolved[0].x.toFixed(1)} ${wpBaseY} Z`
      : ''

  // Performance Radar SVG
  const radarSize = 235
  const radarCx = radarSize / 2
  const radarCy = radarSize / 2
  const radarR = 76
  const radarDepts = sortedDepts.slice(0, 8)
  const radarAxes = Math.max(radarDepts.length, 3)
  const getRadarPt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / radarAxes - Math.PI / 2
    return {
      x: radarCx + Math.cos(angle) * radarR * ratio,
      y: radarCy + Math.sin(angle) * radarR * ratio,
    }
  }
  const radarSharePoly = Array.from({ length: radarAxes }, (_, i) => {
    const d = radarDepts[i % Math.max(radarDepts.length, 1)]
    const p = getRadarPt(i, d && busiestDeptMax > 0 ? d.total / busiestDeptMax : 0)
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(' ')
  const radarResPoly = Array.from({ length: radarAxes }, (_, i) => {
    const d = radarDepts[i % Math.max(radarDepts.length, 1)]
    const p = getRadarPt(i, d && d.total > 0 ? d.resolved / d.total : 0)
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(' ')
  const radarClosedPoly = Array.from({ length: radarAxes }, (_, i) => {
    const d = radarDepts[i % Math.max(radarDepts.length, 1)]
    const p = getRadarPt(i, d && d.total > 0 ? d.closed / d.total : 0)
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(' ')

  // Ticket Status Donut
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

  // Activity Area Curve (Tickets by department, highest first)
  const actW = 360
  const actH = 115
  const actPad = { top: 12, right: 8, bottom: 8, left: 8 }
  const actPlotW = actW - actPad.left - actPad.right
  const actPlotH = actH - actPad.top - actPad.bottom
  const actPts = sortedDepts.slice(0, 10).map((d, idx, arr) => {
    const x = arr.length === 1 ? actPad.left + actPlotW / 2 : actPad.left + (idx / (arr.length - 1)) * actPlotW
    const y = actPad.top + actPlotH - (d.total / busiestDeptMax) * actPlotH
    return { x, y }
  })
  const actLine = buildSmoothPath(actPts)
  const actBaseY = actPad.top + actPlotH
  const actArea =
    actPts.length > 1
      ? `${actLine} L ${actPts[actPts.length - 1].x.toFixed(1)} ${actBaseY} L ${actPts[0].x.toFixed(1)} ${actBaseY} Z`
      : ''

  // Dynamic Insights ("What stands out")
  const topUser = busiestUsers[0]
  const topUserShare =
    topUser && overall.total > 0 ? ((topUser.total / overall.total) * 100).toFixed(0) : '0'
  const openShare = overall.total > 0 ? ((overall.open / overall.total) * 100).toFixed(0) : '0'
  const zeroFinishedDepts = sortedDepts.filter((d) => d.total > 0 && d.resolved + d.closed === 0)
  const topResolvingDept = [...sortedDepts].sort((a, b) => b.resolved + b.closed - (a.resolved + a.closed))[0]

  const insights = [
    {
      title: topUser
        ? `${topUser.name} holds ${topUserShare}% of all tickets`
        : 'No user ticket volume yet',
      desc: topUser
        ? `${topUser.total} of ${overall.total} tickets across ${[...topUser.depts].join(' + ')}.`
        : 'Department workload appears once tickets are assigned.',
      tone: 'border-rose-200/80 bg-rose-50/50 text-slate-900',
      iconBg: 'bg-rose-100 text-rose-700',
      Icon: UserCheck,
    },
    {
      title: `${openShare}% of tickets are still open`,
      desc: `${overall.open} of ${overall.total} tickets are Open. ${overall.resolved} are Resolved and ${overall.closed} are Closed.`,
      tone: 'border-blue-200/80 bg-blue-50/50 text-slate-900',
      iconBg: 'bg-blue-100 text-blue-700',
      Icon: Inbox,
    },
    {
      title:
        zeroFinishedDepts.length > 0
          ? `${zeroFinishedDepts.length} of ${sortedDepts.length} departments have no Resolved or Closed tickets`
          : 'All departments have Resolved or Closed tickets',
      desc:
        zeroFinishedDepts.length > 0
          ? `${zeroFinishedDepts
              .slice(0, 2)
              .map((d) => `${cleanDeptLabel(d.name)} (${d.total})`)
              .join(' and ')} have none yet.${
              topResolvingDept && topResolvingDept.resolved + topResolvingDept.closed > 0
                ? ` ${cleanDeptLabel(topResolvingDept.name)} leads with ${topResolvingDept.resolved} Resolved and ${topResolvingDept.closed} Closed.`
                : ''
            }`
          : 'Every active department has closed or resolved at least one ticket.',
      tone: 'border-amber-200/80 bg-amber-50/50 text-slate-900',
      iconBg: 'bg-amber-100 text-amber-700',
      Icon: Clock,
    },
    {
      title: `${overall.escalated} escalated, ${overall.inProgress} in progress`,
      desc: `${overall.waiting} waiting on customer across ${sortedDepts.length} departments.`,
      tone: 'border-slate-200 bg-slate-50/80 text-slate-900',
      iconBg: 'bg-slate-200 text-slate-700',
      Icon: AlertTriangle,
    },
  ]

  // Grouped Vertical Bar Chart (Tickets by status group)
  const grpDepts = sortedDepts.slice(0, 7)
  const grpMax = Math.max(
    ...grpDepts.map((d) => Math.max(d.open, d.inProgress + d.waiting + d.escalated, d.resolved, d.closed)),
    1
  )
  const grpW = 580
  const grpH = 215
  const grpPad = { top: 16, right: 16, bottom: 28, left: 34 }
  const grpPlotW = grpW - grpPad.left - grpPad.right
  const grpPlotH = grpH - grpPad.top - grpPad.bottom
  const grpColW = grpDepts.length > 0 ? grpPlotW / grpDepts.length : grpPlotW

  return (
    <div key={animSeed} className="hca-root">
      {/* ── 7 KPI Cards ── */}
      <div className="hca-kg-7">
        <div className="hca-kpi hca-anim-card" style={{ animationDelay: '0ms' }}>
          <div className="min-w-0">
            <div className="hca-kpi-label">Total tickets</div>
            <div className="hca-kpi-val">{overall.total}</div>
            <div className="hca-kpi-sub">across {sortedDepts.length} departments</div>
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
                  {ring.value}
                </div>
                <div className="hca-kpi-sub">
                  {ring.value > 0 && clamped < 1 ? 'less than 1%' : `${clamped.toFixed(0)}% of tickets`}
                </div>
              </div>
              <svg width="42" height="42" viewBox="0 0 42 42" className="flex-shrink-0">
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

      {/* ── Row 1: Workload profile (2fr) + Performance radar (1fr) ── */}
      <div className="hca-ra">
        <div className="hca-card hca-anim-card" style={{ animationDelay: '100ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Workload profile</h3>
              <p className="hca-card-sub">Total, resolved and closed tickets by department · hover to inspect</p>
            </div>
            <div className="hca-legend-row">
              <span>
                <span className="hca-legend-dot" style={{ background: '#4f46e5' }} />
                Total tickets
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: 'var(--color-emerald-500)' }} />
                Resolved
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: '#64748b' }} />
                Closed
              </span>
            </div>
          </div>

          <div className="relative w-full">
            <svg viewBox={`0 0 ${wpW} ${wpH}`} className="w-full h-56 overflow-visible">
              <defs>
                <linearGradient id="hcaAllTotalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="hcaAllResGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-emerald-500)" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="var(--color-emerald-500)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = wpPad.top + wpPlotH * (1 - t)
                return (
                  <g key={t}>
                    <line x1={wpPad.left} y1={y} x2={wpW - wpPad.right} y2={y} stroke="#eef2f7" strokeDasharray="3 4" />
                    <text x={wpPad.left - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#94a3b8">
                      {Math.round(busiestDeptMax * t)}
                    </text>
                  </g>
                )
              })}

              {wpTotalArea && <path d={wpTotalArea} fill="url(#hcaAllTotalGrad)" className="hca-area-fade" />}
              {wpResolvedArea && <path d={wpResolvedArea} fill="url(#hcaAllResGrad)" className="hca-area-fade" />}
              {wpTotalLine && (
                <path d={wpTotalLine} fill="none" stroke="#4f46e5" strokeWidth="2.4" strokeLinecap="round" className="hca-line-draw" />
              )}
              {wpResolvedLine && (
                <path d={wpResolvedLine} fill="none" stroke="var(--color-emerald-500)" strokeWidth="2.4" strokeLinecap="round" className="hca-line-draw" />
              )}
              {wpClosedLine && (
                <path d={wpClosedLine} fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" className="hca-line-draw" />
              )}

              {hoveredDeptIdx !== null && wpPtsTotal[hoveredDeptIdx] && (
                <line
                  x1={wpPtsTotal[hoveredDeptIdx].x}
                  y1={wpPad.top}
                  x2={wpPtsTotal[hoveredDeptIdx].x}
                  y2={wpBaseY}
                  stroke="#4f46e5"
                  strokeOpacity="0.4"
                  strokeDasharray="4 4"
                />
              )}

              {wpPtsTotal.map((pt, idx) => {
                const rp = wpPtsResolved[idx]
                const isHov = hoveredDeptIdx === idx
                const shortName = cleanDeptLabel(pt.d.name)
                return (
                  <g
                    key={pt.d.id}
                    onMouseEnter={() => setHoveredDeptIdx(idx)}
                    onMouseLeave={() => setHoveredDeptIdx(null)}
                    onClick={() => onViewDepartment(pt.d.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect x={pt.x - 22} y={wpPad.top} width="44" height={wpPlotH + 22} fill="transparent" />
                    <circle cx={pt.x} cy={pt.y} r={isHov ? 5.5 : 3.5} fill="#ffffff" stroke="#4f46e5" strokeWidth="2.2" />
                    {rp && (
                      <circle cx={rp.x} cy={rp.y} r={isHov ? 5 : 3} fill="#ffffff" stroke="var(--color-emerald-500)" strokeWidth="2" />
                    )}
                    <text
                      x={pt.x}
                      y={wpH - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fill={isHov ? '#0f172a' : '#64748b'}
                      fontWeight={isHov ? '700' : '500'}
                    >
                      {shortName.length > 10 ? `${shortName.slice(0, 9)}…` : shortName}
                    </text>
                  </g>
                )
              })}
            </svg>

            {hoveredDeptIdx !== null && wpPtsTotal[hoveredDeptIdx] && (
              <div
                className="hca-tooltip"
                style={{
                  left: `${(wpPtsTotal[hoveredDeptIdx].x / wpW) * 100}%`,
                  top: `${(wpPtsTotal[hoveredDeptIdx].y / wpH) * 100}%`,
                }}
              >
                <div className="font-semibold text-white truncate mb-1">
                  {cleanDeptLabel(wpPtsTotal[hoveredDeptIdx].d.name)}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-indigo-300">Total tickets</span>
                  <span className="font-bold">{wpPtsTotal[hoveredDeptIdx].d.total}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-emerald-300">Resolved</span>
                  <span className="font-bold">{wpPtsTotal[hoveredDeptIdx].d.resolved}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-300">Closed</span>
                  <span className="font-bold">{wpPtsTotal[hoveredDeptIdx].d.closed}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '140ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Performance</h3>
              <p className="hca-card-sub">Share of tickets vs resolved and closed rates</p>
            </div>
          </div>

          <div className="flex flex-col items-center">
            <svg viewBox={`0 0 ${radarSize} ${radarSize}`} className="w-56 h-52 overflow-visible">
              <defs>
                <linearGradient id="hcaAllRadarGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.32" />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((lvl) => {
                const poly = Array.from({ length: radarAxes }, (_, i) => {
                  const p = getRadarPt(i, lvl)
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
                }).join(' ')
                return <polygon key={lvl} points={poly} fill="none" stroke="#e2e8f0" strokeWidth="1" />
              })}

              {Array.from({ length: radarAxes }, (_, i) => {
                const p = getRadarPt(i, 1)
                const lbl = getRadarPt(i, 1.19)
                const d = radarDepts[i]
                const shortName = d ? cleanDeptLabel(d.name) : ''
                return (
                  <g key={i}>
                    <line x1={radarCx} y1={radarCy} x2={p.x} y2={p.y} stroke="#e2e8f0" strokeWidth="1" />
                    {d && (
                      <text x={lbl.x} y={lbl.y + 3} textAnchor="middle" fontSize="9.5" fill="#64748b" fontWeight="500">
                        {shortName.length > 10 ? `${shortName.slice(0, 9)}…` : shortName}
                      </text>
                    )}
                  </g>
                )
              })}

              <g className="hca-radar-pop">
                <polygon points={radarSharePoly} fill="url(#hcaAllRadarGrad)" stroke="#4f46e5" strokeWidth="2" />
                <polygon points={radarResPoly} fill="rgba(16, 185, 129, 0.25)" stroke="var(--color-emerald-500)" strokeWidth="2" />
                <polygon points={radarClosedPoly} fill="rgba(100, 116, 139, 0.2)" stroke="#64748b" strokeWidth="1.8" />
              </g>
            </svg>

            <div className="hca-legend-row mt-1 justify-center">
              <span>
                <span className="hca-legend-dot" style={{ background: '#4f46e5' }} />
                Share (vs busiest dept)
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: 'var(--color-emerald-500)' }} />
                Resolved rate
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: '#64748b' }} />
                Closed rate
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 2: Ticket status donut (1fr) + Tickets by department (1.6fr) ── */}
      <div className="hca-rb">
        <div className="hca-card hca-anim-card" style={{ animationDelay: '180ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Ticket status</h3>
              <p className="hca-card-sub">All {overall.total} tickets</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative flex-shrink-0">
              <svg width="144" height="144" viewBox="0 0 144 144">
                <circle cx="72" cy="72" r={donutR} fill="none" stroke="#f1f5f9" strokeWidth="16" />
                {overall.total > 0 &&
                  donutSegments.map((seg) =>
                    seg.len > 0 ? (
                      <circle
                        key={seg.key}
                        cx="72"
                        cy="72"
                        r={donutR}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={`${seg.len} ${donutCirc}`}
                        strokeDashoffset={seg.offset}
                        transform="rotate(-90 72 72)"
                        className="hca-area-fade"
                      />
                    ) : null
                  )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-bold text-slate-900 leading-none">{overall.total}</span>
                <span className="text-[11px] text-slate-500 mt-1">tickets</span>
              </div>
            </div>

            <div className="hca-status-list flex-1 w-full">
              {donutStatuses.map((st) => {
                const pct = overall.total > 0 ? (st.count / overall.total) * 100 : 0
                return (
                  <div key={st.key} className="hca-status-row">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: st.color }} />
                      <span className="font-medium text-slate-700 truncate">{st.label}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="hca-pct-chip">
                        {st.count > 0 && pct < 1 ? '<1%' : `${pct.toFixed(0)}%`}
                      </span>
                      <span className="font-bold text-slate-900 w-8 text-right">{st.count}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '220ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Tickets by department</h3>
              <p className="hca-card-sub">Bar length is relative to the busiest department</p>
            </div>
            <div className="hca-legend-row">
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-blue-600)' }} />Open</span>
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-violet-500)' }} />In progress</span>
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-amber-500)' }} />Waiting</span>
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-green-600)' }} />Resolved</span>
              <span><span className="hca-legend-dot" style={{ background: '#64748b' }} />Closed</span>
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-red-600)' }} />Escalated</span>
            </div>
          </div>

          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {sortedDepts.map((d, idx) => {
              const rowWidthPct = (d.total / busiestDeptMax) * 100
              const segs = [
                { key: 'open', val: d.open, color: '#2563eb' },
                { key: 'inProgress', val: d.inProgress, color: '#8b5cf6' },
                { key: 'waiting', val: d.waiting, color: '#f59e0b' },
                { key: 'resolved', val: d.resolved, color: '#16a34a' },
                { key: 'closed', val: d.closed, color: '#64748b' },
                { key: 'escalated', val: d.escalated, color: '#dc2626' },
              ]
              return (
                <div
                  key={d.id}
                  onClick={() => onViewDepartment(d.id)}
                  className="cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-800 group-hover:text-indigo-600 transition-colors truncate">
                        {cleanDeptLabel(d.name)}
                      </span>
                      <span className="text-[11px] text-slate-400 flex-shrink-0">
                        {d.members.length} {d.members.length === 1 ? 'user' : 'users'}
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 flex-shrink-0">{d.total}</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full flex rounded-full overflow-hidden gap-[1.5px] hca-bar-grow"
                      style={{
                        width: `${Math.max(rowWidthPct, d.total > 0 ? 3 : 0)}%`,
                        animationDelay: `${idx * 40}ms`,
                      }}
                    >
                      {d.total > 0 &&
                        segs.map((s) =>
                          s.val > 0 ? (
                            <div
                              key={s.key}
                              style={{ width: `${(s.val / d.total) * 100}%`, backgroundColor: s.color }}
                              title={`${s.key}: ${s.val}`}
                            />
                          ) : null
                        )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Row 3: Activity (1fr) + What stands out (1.3fr) ── */}
      <div className="hca-rc2">
        <div className="hca-card hca-anim-card" style={{ animationDelay: '260ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Activity</h3>
              <p className="hca-card-sub">Tickets by department, highest first</p>
            </div>
            <span className="hca-pill">Whole company</span>
          </div>

          <div className="hca-act-grid">
            <div className="hca-act-box">
              <div className="text-[11px] font-medium text-slate-500">Departments</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{sortedDepts.length}</div>
              <div className="text-[10px] text-indigo-600">with tickets</div>
            </div>
            <div className="hca-act-box">
              <div className="text-[11px] font-medium text-slate-500">Users</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{uniqueUserCount}</div>
              <div className="text-[10px] text-indigo-600">{userRowCount} user-dept rows</div>
            </div>
            <div className="hca-act-box">
              <div className="text-[11px] font-medium text-slate-500">Tickets per user</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{avgPerUser.toFixed(1)}</div>
              <div className="text-[10px] text-indigo-600">average</div>
            </div>
          </div>

          {actPts.length > 0 && (
            <svg viewBox={`0 0 ${actW} ${actH}`} className="w-full h-28 overflow-visible">
              <defs>
                <linearGradient id="hcaAllActGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.06" />
                </linearGradient>
              </defs>
              {actArea && <path d={actArea} fill="url(#hcaAllActGrad)" className="hca-area-fade" />}
              {actLine && (
                <path d={actLine} fill="none" stroke="#4f46e5" strokeWidth="2.4" strokeLinecap="round" className="hca-line-draw" />
              )}
            </svg>
          )}
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '300ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">What stands out</h3>
              <p className="hca-card-sub">Worked out from the ticket numbers</p>
            </div>
          </div>

          <div className="hca-insights">
            {insights.map((ins, i) => {
              const InsIcon = ins.Icon
              return (
                <div key={i} className={`hca-insight-card border ${ins.tone}`}>
                  <div className="flex items-start gap-2.5">
                    <span className={`h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0 ${ins.iconBg}`}>
                      <InsIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">{ins.title}</div>
                      <div className="text-[11px] text-slate-600 mt-1 leading-relaxed">{ins.desc}</div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Row 4: Tickets by status group (1.6fr) + Busiest users (1fr) ── */}
      <div className="hca-rd">
        <div className="hca-card hca-anim-card" style={{ animationDelay: '340ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Tickets by status group</h3>
              <p className="hca-card-sub">By department</p>
            </div>
            <div className="hca-legend-row">
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-blue-600)' }} />Open</span>
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-amber-600)' }} />Other active</span>
              <span><span className="hca-legend-dot" style={{ background: 'var(--color-green-600)' }} />Resolved</span>
              <span><span className="hca-legend-dot" style={{ background: '#64748b' }} />Closed</span>
            </div>
          </div>

          <svg viewBox={`0 0 ${grpW} ${grpH}`} className="w-full h-52 overflow-visible">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = grpPad.top + grpPlotH * (1 - t)
              return (
                <g key={t}>
                  <line x1={grpPad.left} y1={y} x2={grpW - grpPad.right} y2={y} stroke="#eef2f7" />
                  <text x={grpPad.left - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#94a3b8">
                    {Math.round(grpMax * t)}
                  </text>
                </g>
              )
            })}

            {grpDepts.map((d, idx) => {
              const baseX = grpPad.left + idx * grpColW + grpColW / 2
              const vals = [
                { val: d.open, color: '#2563eb', label: 'Open' },
                { val: d.inProgress + d.waiting + d.escalated, color: '#d97706', label: 'Other active' },
                { val: d.resolved, color: '#16a34a', label: 'Resolved' },
                { val: d.closed, color: '#64748b', label: 'Closed' },
              ]
              const barW = 10
              const gap = 3
              const totalW = vals.length * barW + (vals.length - 1) * gap
              const startX = baseX - totalW / 2
              const shortName = cleanDeptLabel(d.name)
              return (
                <g key={d.id} onClick={() => onViewDepartment(d.id)} style={{ cursor: 'pointer' }}>
                  {vals.map((v, bIdx) => {
                    const h = v.val > 0 ? Math.max((v.val / grpMax) * grpPlotH, 4) : 3
                    const y = grpPad.top + grpPlotH - h
                    return (
                      <rect
                        key={bIdx}
                        x={startX + bIdx * (barW + gap)}
                        y={y}
                        width={barW}
                        height={h}
                        rx="3.5"
                        fill={v.color}
                        opacity={v.val > 0 ? 0.92 : 0.25}
                        className="hca-bar-grow-y"
                        style={{ animationDelay: `${idx * 45 + bIdx * 20}ms` }}
                      >
                        <title>{`${shortName} · ${v.label}: ${v.val}`}</title>
                      </rect>
                    )
                  })}
                  <text x={baseX} y={grpH - 8} textAnchor="middle" fontSize="10" fill="#64748b" fontWeight="500">
                    {shortName.length > 10 ? `${shortName.slice(0, 9)}…` : shortName}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '380ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Busiest users</h3>
              <p className="hca-card-sub">Top users across all departments added up</p>
            </div>
          </div>

          <div className="space-y-3">
            {busiestUsers.map((u, idx) => (
              <div key={u.email}>
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800 block truncate">{u.name}</span>
                    <span className="text-[10.5px] text-slate-400 block truncate">
                      {[...u.depts].join(' + ')}
                    </span>
                  </div>
                  <span className="font-bold text-slate-900 flex-shrink-0">{u.total}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full hca-bar-grow"
                    style={{
                      width: `${Math.max((u.total / busiestUserMax) * 100, u.total > 0 ? 4 : 0)}%`,
                      background: 'linear-gradient(90deg, #818cf8, #4f46e5)',
                      animationDelay: `${idx * 45}ms`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Row 5: Departments table (click row to drill down) ── */}
      <div className="hca-card p-0 overflow-hidden hca-anim-card" style={{ animationDelay: '420ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="hca-card-title">Departments</h3>
            <p className="hca-card-sub">Status split is each department&apos;s own tickets · click a department to inspect</p>
          </div>
          <div className="hca-legend-row">
            <span><span className="hca-legend-dot" style={{ background: 'var(--color-blue-600)' }} />Open</span>
            <span><span className="hca-legend-dot" style={{ background: 'var(--color-violet-500)' }} />In progress</span>
            <span><span className="hca-legend-dot" style={{ background: 'var(--color-amber-500)' }} />Waiting</span>
            <span><span className="hca-legend-dot" style={{ background: 'var(--color-green-600)' }} />Resolved</span>
            <span><span className="hca-legend-dot" style={{ background: '#64748b' }} />Closed</span>
            <span><span className="hca-legend-dot" style={{ background: 'var(--color-red-600)' }} />Escalated</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 px-5 font-semibold whitespace-nowrap">Department</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Users</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Tickets</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Status split</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Open</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Other active</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Resolved</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Closed</th>
                <th className="py-3 px-5 font-semibold whitespace-nowrap text-right">Resolved %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedDepts.map((d) => {
                const otherActive = d.inProgress + d.waiting + d.escalated
                const resPct = d.total > 0 ? Math.round((d.resolved / d.total) * 100) : 0
                const shortName = cleanDeptLabel(d.name)
                const segs = [
                  { val: d.open, color: '#2563eb' },
                  { val: d.inProgress, color: '#8b5cf6' },
                  { val: d.waiting, color: '#f59e0b' },
                  { val: d.resolved, color: '#16a34a' },
                  { val: d.closed, color: '#64748b' },
                  { val: d.escalated, color: '#dc2626' },
                ]
                return (
                  <tr
                    key={d.id}
                    onClick={() => onViewDepartment(d.id)}
                    className="hover:bg-indigo-50/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-blue-600">
                          {shortName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{shortName}</p>
                          <p className="text-[11px] text-slate-500">{d.name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-slate-700 whitespace-nowrap">
                      {d.members.length}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      {d.total}
                    </td>
                    <td className="py-3 px-3 min-w-[150px]">
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex gap-[1px]">
                        {d.total > 0 &&
                          segs.map((s, i) =>
                            s.val > 0 ? (
                              <div
                                key={i}
                                style={{ width: `${(s.val / d.total) * 100}%`, backgroundColor: s.color }}
                              />
                            ) : null
                          )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700 whitespace-nowrap">{d.open}</td>
                    <td className="py-3 px-3 text-right text-slate-700 whitespace-nowrap">{otherActive}</td>
                    <td className="py-3 px-3 text-right text-slate-700 whitespace-nowrap">{d.resolved}</td>
                    <td className="py-3 px-3 text-right text-slate-700 whitespace-nowrap">{d.closed}</td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          resPct >= 50
                            ? 'bg-emerald-50 text-emerald-700'
                            : resPct > 0
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {resPct}%
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
