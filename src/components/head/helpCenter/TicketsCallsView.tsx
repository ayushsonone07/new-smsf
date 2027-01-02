import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Eye,
  Loader2,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Search,
} from 'lucide-react'
import {
  getAirtelCallDetail,
  getCallsHistory,
  type AirtelCallDetail,
  type AirtelCallSummary,
} from '../../../api/airtel.api'
import { TablePagination } from '../../ui/TablePagination'
import { IconButton } from '../../ui/IconButton'
import { AirtelCallDetailModal } from '../../../features/departments/pages/airtel/AirtelCalls'
import { DepartmentDateRangePicker } from '../../../features/departments/pages/components/DepartmentDateRangePicker'
import './HelpCenterAnalyticsView.css'

const toYmd = (date?: Date): string => {
  if (!date) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const fromYmd = (value: string): Date | undefined => (value ? new Date(`${value}T00:00:00`) : undefined)

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]

const DEPARTMENT_OPTIONS = [
  'ONBOARDING_DEPARTMENT',
  'GOOGLE_DEPARTMENT',
  'AUTOWEBSION_DEPARTMENT',
  'ADVERTISEMENT_DEPARTMENT',
  'SMO_DEPARTMENT',
  'SUPPORT_DEPARTMENT',
  'AUTOMATION_DEPARTMENT',
  'WEBSITE_DEPARTMENT',
  'SEO_DEPARTMENT',
  'SALES_DEPARTMENT',
  'BILLING_DEPARTMENT',
  'DELIVERY_DEPARTMENT',
]

function formatWhen(value?: string) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatMs(ms?: number | null) {
  if (!ms || ms <= 0) return '—'
  const total = Math.round(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}h ${m}m`
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`
}

function parseSearchQuery(value: string): { search?: string; ticketNumber?: string } {
  const v = value.trim()
  if (!v) return {}
  const compact = v.replace(/\s+/g, '')
  if (/^ticket/i.test(compact)) {
    return { ticketNumber: compact.toUpperCase() }
  }
  const digits = v.replace(/\D/g, '')
  if (/^\d+$/.test(compact) && digits.length >= 11) {
    return { ticketNumber: `TICKET${digits}` }
  }
  if (/^[\d\s+()-]+$/.test(v) && digits.length >= 10) {
    return { search: digits.slice(-10) }
  }
  return { search: v }
}

function prettyDept(value?: string) {
  if (!value) return '—'
  return value
    .replace(/_DEPARTMENT$/i, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function statusClass(status?: string) {
  const s = (status || '').toUpperCase()
  if (s.includes('ANSWER') || s.includes('COMPLETE') || s.includes('CONNECTED')) {
    return 'bg-emerald-50 text-emerald-700'
  }
  if (s.includes('MISS') || s.includes('NO_ANSWER') || s.includes('FAIL') || s.includes('BUSY')) {
    return 'bg-rose-50 text-rose-700'
  }
  return 'bg-slate-100 text-slate-600'
}

export function TicketsCallsView({
  onViewTicket,
}: {
  onViewTicket?: (ticketNumber: string) => void
}) {
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [callTypeFilter, setCallTypeFilter] = useState('ALL')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(20)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState<AirtelCallDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)

  const loadDetail = (id: number) => {
    setDetailLoading(true)
    setDetail(null)
    return getAirtelCallDetail(id)
      .then((res) => setDetail(res))
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false))
  }

  const openDetail = (id: number) => {
    setDetailOpen(true)
    setDetailId(id)
    void loadDetail(id)
  }

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput)
      setPage(0)
    }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const parsedSearch = useMemo(() => parseSearchQuery(debouncedSearch), [debouncedSearch])

  const query = useQuery({
    queryKey: [
      'tickets-calls-tab',
      parsedSearch.search ?? '',
      parsedSearch.ticketNumber ?? '',
      fromDate,
      toDate,
      departmentFilter,
      page,
      pageSize,
    ],
    queryFn: () =>
      getCallsHistory({
        page,
        size: pageSize,
        search: parsedSearch.search,
        ticketNumber: parsedSearch.ticketNumber,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        contextType: 'TICKET',
        ...(departmentFilter !== 'ALL' ? ({ departmentType: departmentFilter } as Record<string, string>) : {}),
      }),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  })

  const rawCalls: AirtelCallSummary[] = query.data?.data ?? []
  const calls = useMemo(() => {
    return rawCalls.filter((c) => {
      if (statusFilter !== 'ALL') {
        const s = (c.overallCallStatus || '').toUpperCase()
        const isAns = s.includes('ANSWER') || s.includes('COMPLETE') || s.includes('CONNECTED')
        const isMiss = s.includes('MISS') || s.includes('NO_ANSWER') || s.includes('FAIL') || s.includes('BUSY')
        if (statusFilter === 'ANSWERED' && !isAns) return false
        if (statusFilter === 'MISSED' && !isMiss) return false
        if (statusFilter === 'PENDING' && (isAns || isMiss)) return false
      }
      if (callTypeFilter !== 'ALL') {
        const t = (c.callType || '').toUpperCase()
        const isOut = t.includes('OUT')
        if (callTypeFilter === 'OUTBOUND' && !isOut) return false
        if (callTypeFilter === 'INBOUND' && (isOut || !t)) return false
      }
      return true
    })
  }, [rawCalls, statusFilter, callTypeFilter])
  const total = query.data?.totalElements ?? 0

  const analytics = useMemo(() => {
    let answered = 0
    let missed = 0
    let other = 0
    let outbound = 0
    let inbound = 0
    let recorded = 0
    let talkMs = 0
    let talkCount = 0
    const deptCounts = new Map<string, number>()

    for (const c of calls) {
      const s = (c.overallCallStatus || '').toUpperCase()
      if (s.includes('ANSWER') || s.includes('COMPLETE') || s.includes('CONNECTED')) answered++
      else if (s.includes('MISS') || s.includes('NO_ANSWER') || s.includes('FAIL') || s.includes('BUSY')) missed++
      else other++

      const t = (c.callType || '').toUpperCase()
      if (t.includes('OUT')) outbound++
      else if (t) inbound++

      if (c.recordingUrl || c.hasRecording) recorded++

      if (c.conversationDurationMs && c.conversationDurationMs > 0) {
        talkMs += c.conversationDurationMs
        talkCount++
      }

      const dLabel = prettyDept(c.departmentType)
      if (dLabel !== '—') {
        deptCounts.set(dLabel, (deptCounts.get(dLabel) ?? 0) + 1)
      }
    }

    const pageLen = calls.length
    const avgTalkMs = talkCount > 0 ? talkMs / talkCount : 0
    const topDepts = Array.from(deptCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
    const topDeptMax = Math.max(...topDepts.map((d) => d.count), 1)

    return {
      pageLen,
      answered,
      missed,
      other,
      outbound,
      inbound,
      recorded,
      avgTalkMs,
      topDepts,
      topDeptMax,
    }
  }, [calls])

  const ringRadius = 16
  const ringCirc = 2 * Math.PI * ringRadius
  const kpiRings = [
    {
      key: 'answered',
      label: 'Answered (Page)',
      value: analytics.answered,
      pct: analytics.pageLen > 0 ? (analytics.answered / analytics.pageLen) * 100 : 0,
      color: '#16a34a',
      track: '#dcfce7',
      valColor: '#166534',
    },
    {
      key: 'missed',
      label: 'Missed / Failed',
      value: analytics.missed,
      pct: analytics.pageLen > 0 ? (analytics.missed / analytics.pageLen) * 100 : 0,
      color: '#dc2626',
      track: '#fee2e2',
      valColor: '#b91c1c',
    },
    {
      key: 'outbound',
      label: 'Outbound',
      value: analytics.outbound,
      pct: analytics.pageLen > 0 ? (analytics.outbound / analytics.pageLen) * 100 : 0,
      color: '#2563eb',
      track: '#dbeafe',
      valColor: '#1d4ed8',
    },
    {
      key: 'inbound',
      label: 'Inbound',
      value: analytics.inbound,
      pct: analytics.pageLen > 0 ? (analytics.inbound / analytics.pageLen) * 100 : 0,
      color: '#7c3aed',
      track: '#ede9fe',
      valColor: '#5b21b6',
    },
    {
      key: 'recorded',
      label: 'Recorded',
      value: analytics.recorded,
      pct: analytics.pageLen > 0 ? (analytics.recorded / analytics.pageLen) * 100 : 0,
      color: '#0891b2',
      track: '#cffafe',
      valColor: '#0e7490',
    },
    {
      key: 'other',
      label: 'Pending / Other',
      value: analytics.other,
      pct: analytics.pageLen > 0 ? (analytics.other / analytics.pageLen) * 100 : 0,
      color: '#d97706',
      track: '#fef3c7',
      valColor: '#8a4b00',
    },
  ]

  const donutR = 54
  const donutCirc = 2 * Math.PI * donutR
  const donutStatuses = [
    { key: 'answered', label: 'Answered', count: analytics.answered, color: '#16a34a' },
    { key: 'missed', label: 'Missed / Failed', count: analytics.missed, color: '#dc2626' },
    { key: 'other', label: 'Pending / Other', count: analytics.other, color: '#f59e0b' },
  ]
  let donutAcc = 0
  const donutSegments = donutStatuses.map((st) => {
    const len = analytics.pageLen > 0 ? (st.count / analytics.pageLen) * donutCirc : 0
    const seg = { ...st, len, offset: -donutAcc }
    donutAcc += len
    return seg
  })

  return (
    <div className="space-y-5">
      {/* ── Analytics Section (matching All Departments / All Tickets) ── */}
      <div className="hca-root">
        <div className="hca-kg-7">
          <div className="hca-kpi hca-anim-card" style={{ animationDelay: '0ms' }}>
            <div className="min-w-0">
              <div className="hca-kpi-label">Total Ticket Calls</div>
              <div className="hca-kpi-val">{total.toLocaleString()}</div>
              <div className="hca-kpi-sub">
                Avg talk: {formatMs(analytics.avgTalkMs)}
              </div>
            </div>
            <div className="hca-ib">
              <PhoneCall className="h-5 w-5" />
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
                    {ring.value > 0 && clamped < 1 ? 'less than 1%' : `${clamped.toFixed(0)}% of page`}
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
          {/* Call Outcome Donut */}
          <section className="hca-card hca-anim-card" style={{ animationDelay: '120ms' }}>
            <div className="mb-4">
              <h3 className="text-sm font-bold text-slate-900">Call outcome distribution</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {analytics.pageLen} calls on page {page + 1} · {total.toLocaleString()} total ticket calls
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
                  {analytics.pageLen}
                </text>
                <text x="70" y="83" textAnchor="middle" className="fill-slate-500 text-[10px] font-semibold">
                  Page calls
                </text>
              </svg>
              <div className="flex-1 w-full grid grid-cols-1 gap-2">
                {donutSegments.map((seg) => (
                  <div key={seg.key} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: seg.color }} />
                      <span className="text-slate-600 font-medium truncate">{seg.label}</span>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums">{seg.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Department Call Volume */}
          <section className="hca-card hca-anim-card" style={{ animationDelay: '160ms' }}>
            <div className="mb-4">
              <h3 className="text-sm font-bold text-slate-900">Department call volume</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {analytics.recorded} recorded · {analytics.outbound} outbound · {analytics.inbound} inbound
              </p>
            </div>
            {analytics.topDepts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No department call data on this page.</p>
            ) : (
              <div className="space-y-3">
                {analytics.topDepts.map((d) => (
                  <div key={d.name} className="flex items-center gap-3 text-xs">
                    <span className="w-32 text-slate-600 font-medium truncate" title={d.name}>
                      {d.name}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full hca-bar-grow"
                        style={{
                          width: `${Math.max((d.count / analytics.topDeptMax) * 100, 4)}%`,
                          background: '#2563eb',
                        }}
                      />
                    </div>
                    <span className="w-8 text-right font-bold text-slate-900 tabular-nums">{d.count}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ── Ticket Calls Table Card ── */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative min-w-[220px] flex-1 max-w-[300px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search customer, phone or ticket #"
                aria-label="Search customer, phone or ticket number"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value)
                setPage(0)
              }}
              aria-label="Filter by department"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All departments</option>
              {DEPARTMENT_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {prettyDept(d)}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by call status"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All statuses</option>
              <option value="ANSWERED">Answered</option>
              <option value="MISSED">Missed / Failed</option>
              <option value="PENDING">Pending / Other</option>
            </select>
            <select
              value={callTypeFilter}
              onChange={(e) => setCallTypeFilter(e.target.value)}
              aria-label="Filter by call type"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">All types</option>
              <option value="OUTBOUND">Outbound</option>
              <option value="INBOUND">Inbound</option>
            </select>
            <DepartmentDateRangePicker
              startDate={fromYmd(fromDate)}
              endDate={fromYmd(toDate)}
              onDateChange={(start, end) => {
                setFromDate(toYmd(start))
                setToDate(toYmd(end))
                setPage(0)
              }}
              onReset={() => {
                setFromDate('')
                setToDate('')
                setPage(0)
              }}
              placeholder="Date range"
            />
            {(searchInput ||
              fromDate ||
              toDate ||
              departmentFilter !== 'ALL' ||
              statusFilter !== 'ALL' ||
              callTypeFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('')
                  setFromDate('')
                  setToDate('')
                  setDepartmentFilter('ALL')
                  setStatusFilter('ALL')
                  setCallTypeFilter('ALL')
                  setPage(0)
                }}
                className="h-9 rounded-lg px-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          {query.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading ticket calls…
            </div>
          ) : query.isError ? (
            <div className="py-16 text-center text-sm text-rose-600">Couldn't load ticket calls. Try Refresh.</div>
          ) : calls.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">No ticket calls found.</div>
          ) : (
            <table className="w-full min-w-[1050px] text-left text-xs">
              <thead className="bg-[#f8fafe] border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Date &amp; time</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Caller</th>
                  <th className="px-3 py-2.5 font-semibold">Customer</th>
                  <th className="px-3 py-2.5 font-semibold">Department</th>
                  <th className="px-3 py-2.5 font-semibold">Ticket</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">Talk time</th>
                  <th className="px-3 py-2.5 font-semibold">Total</th>
                  <th className="px-4 py-2.5 font-semibold">Recording</th>
                  <th className="px-3 py-2.5 text-center font-semibold">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.map((c) => {
                  const outbound = (c.callType || '').toUpperCase().includes('OUT')
                  const DirIcon = outbound ? PhoneOutgoing : PhoneIncoming
                  return (
                    <tr key={String(c.id)} className="align-top hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatWhen(c.callTimestamp || c.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <DirIcon className="h-3.5 w-3.5 text-slate-400" />
                          {outbound ? 'Outbound' : c.callType ? 'Inbound' : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="max-w-[170px] truncate font-medium text-slate-800" title={c.callerName}>
                          {c.callerName || '—'}
                        </div>
                        <div className="text-[11px] text-slate-400">{c.callerNumber || ''}</div>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setSearchInput(c.destinationNumber || c.customerName || '')}
                          title="Show only this customer's calls"
                          className="block max-w-[170px] text-left hover:underline"
                        >
                          <span className="block truncate font-medium text-slate-800">
                            {c.destinationName || c.customerName || '—'}
                          </span>
                          <span className="block text-[11px] text-slate-400">{c.destinationNumber || ''}</span>
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-700">{prettyDept(c.departmentType)}</td>
                      <td className="px-3 py-3">
                        {c.ticketNumber ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (onViewTicket) onViewTicket(c.ticketNumber!)
                              else setSearchInput(c.ticketNumber || '')
                            }}
                            title="Open ticket details"
                            className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] text-blue-700 hover:bg-blue-100"
                          >
                            {c.ticketNumber}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Department</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(c.overallCallStatus)}`}>
                          {c.overallCallStatus || 'PENDING'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                        {formatMs(c.conversationDurationMs)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                        {c.durationMs ? formatMs(c.durationMs) : c.overallCallDuration || '—'}
                      </td>
                      <td className="px-4 py-3">
                        {c.recordingUrl ? (
                          <audio controls preload="none" src={c.recordingUrl} className="h-8 w-[220px]" />
                        ) : (
                          <span className="text-[11px] text-slate-400">Not available</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <IconButton
                          label="View call details"
                          icon={<Eye size={16} aria-hidden="true" />}
                          onClick={() => openDetail(Number(c.id))}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-3">
          <TablePagination
            page={page}
            pageSize={pageSize}
            totalResults={total}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(0)
            }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            disabled={query.isFetching}
          />
        </div>
      </div>

      <AirtelCallDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        detail={detail}
        loading={detailLoading}
        onRefresh={detailId !== null ? () => loadDetail(detailId) : undefined}
      />
    </div>
  )
}
