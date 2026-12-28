import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { RotateCw, Maximize2, LogIn, Users, AlertTriangle, Clock, FileText } from 'lucide-react'
import {
  getAdminAllDepartmentsSummary,
  toLocalDateTimeParam,
  type AdminDepartmentSummary,
} from '../../api/admin-summary.api'
import { getAdminDepartmentUserCounts } from '../../api/admin-departments.api'
import {
  getAdminBackup,
  restoreAdminSession,
  getSession,
  openSessionInNewTab,
  prepareLoginWindow,
  homeForRole,
} from '../../app/auth/session'
import { useLoginAsDepartment } from '../../features/auth/hooks/useLoginAsDepartment'
import type { Department } from '../../features/departments/types/department.types'
import { OverviewDatePicker } from './OverviewDatePicker'
import {
  BarList,
  Chip,
  DashCard,
  DashHeader,
  Initial,
  Kpi,
  KpiRow,
  Ring,
  Segmented,
  SplitBar,
} from '../dash/Dash'
import { fmt, pct } from '../dash/format'
import './AdminOverview.css'

type RangePreset = '7d' | '30d' | '90d' | '365d' | 'custom'

const RANGE_OPTIONS: { value: RangePreset; label: string; chip: string; days?: number }[] = [
  { value: '7d', label: 'Last 7 days', chip: '7D', days: 7 },
  { value: '30d', label: 'Last 30 days', chip: '30D', days: 30 },
  { value: '90d', label: 'Last 90 days', chip: '90D', days: 90 },
  { value: '365d', label: 'Last 12 months', chip: '1Y', days: 365 },
  { value: 'custom', label: 'Custom range', chip: 'Custom' },
]

/** GOOGLE_DEPARTMENT -> Google */
export function departmentLabel(type: string): string {
  if (!type) return 'Department'
  return type
    .replace(/_DEPARTMENT$/i, '')
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
}

/** Loading state with the same shape as the page, so nothing jumps when data arrives. */
export function AdminOverviewSkeleton() {
  return (
    <div className="dash-page" role="status" aria-live="polite" aria-label="Loading overview">
      <DashHeader title="Overview" meta="Loading…" />
      <KpiRow>
        {Array.from({ length: 4 }, (_, i) => (
          <Kpi key={i} label={'\u00a0'} value="" percent={0} note=" " loading />
        ))}
      </KpiRow>
      <div className="dash-grid-2">
        <DashCard title="Work status">
          <BarList rows={[]} loading rowsWhileLoading={3} />
        </DashCard>
        <DashCard title="Late work">
          <BarList rows={[]} loading />
        </DashCard>
      </div>
      <DashCard title="Departments">
        <BarList rows={[]} loading rowsWhileLoading={6} />
      </DashCard>
    </div>
  )
}

function toDateInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatDateInput(value: string): string {
  if (!value) return ''
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function useRange(preset: RangePreset, customStart: string, customEnd: string) {
  return useMemo(() => {
    if (preset === 'custom') {
      return {
        startDate: `${customStart}T00:00:00`,
        endDate: `${customEnd}T23:59:59`,
      }
    }
    const days = RANGE_OPTIONS.find((option) => option.value === preset)?.days ?? 30
    const end = new Date()
    const start = new Date(end)
    start.setDate(start.getDate() - days)
    start.setHours(0, 0, 0, 0)
    return { startDate: toLocalDateTimeParam(start), endDate: toLocalDateTimeParam(end) }
  }, [preset, customStart, customEnd])
}

type SortFilter = 'delayed' | 'customers' | 'done' | 'alphabetical'

interface AdminOverviewProps {
  /** Department heads list */
  departments?: Department[]
  /** Department types */
  departmentTypes: string[]
  /** Global refresh action */
  onRefreshAll?: () => void
}

export function AdminOverview({
  departments = [],
  departmentTypes,
  onRefreshAll,
}: AdminOverviewProps) {
  const navigate = useNavigate()
  const [preset, setPreset] = useState<RangePreset>('30d')
  const [sortFilter, setSortFilter] = useState<SortFilter>('delayed')
  const [logScale, setLogScale] = useState(true)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [animKey, setAnimKey] = useState(0)
  const [loggingInEmail, setLoggingInEmail] = useState<string | null>(null)
  const [customStart, setCustomStart] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return toDateInputValue(date)
  })
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()))
  const range = useRange(preset, customStart, customEnd)

  // Login-as API mutation
  const loginAsMutation = useLoginAsDepartment()

  // Check if admin is currently impersonating/parking
  const adminBackup = useMemo(() => getAdminBackup(), [])

  // 1. Fetch Company-wide Totals and All Departments Breakdown in 1 Single Query
  const totalsQuery = useQuery({
    queryKey: ['admin-summary-all', preset, customStart, customEnd],
    queryFn: () => getAdminAllDepartmentsSummary(range),
    staleTime: 60_000,
  })

  // 2. Fetch User Counts across departments for head ranking
  const userCountsQuery = useQuery({
    queryKey: ['admin-departments-users-count'],
    queryFn: getAdminDepartmentUserCounts,
    staleTime: 120_000,
  })

  // Map departmentType -> user count
  const userCountByDept = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of userCountsQuery.data ?? []) {
      if (item.departmentType) map.set(item.departmentType, item.userCount)
    }
    return map
  }, [userCountsQuery.data])

  // Map departmentType -> head object
  const headByDept = useMemo(() => {
    const map = new Map<string, Department>()
    for (const d of departments) {
      if (d.type && !map.has(d.type)) {
        map.set(d.type, d)
      }
    }
    return map
  }, [departments])

  // 3. Map departmentType -> summary object from the single query
  const summaryByDept = useMemo(() => {
    const map = new Map<string, AdminDepartmentSummary>()
    const list = totalsQuery.data?.departments ?? []
    for (const item of list) {
      if (item.departmentType) {
        map.set(item.departmentType.toUpperCase(), item)
      }
    }
    return map
  }, [totalsQuery.data])

  // Combine query data with department details
  const enrichedDepartments = useMemo(() => {
    return departmentTypes.map((departmentType) => {
      const summary = summaryByDept.get(departmentType.toUpperCase())
      const head = headByDept.get(departmentType)

      const label = departmentLabel(departmentType)
      const headName = head?.name || head?.username || `${label} Head`
      const headEmail = head?.email || ''
      const userCount = userCountByDept.get(departmentType)

      const totalCustomers = summary?.totalCustomers ?? 0
      const delayedServices = summary?.delayedServices ?? 0
      const completedServices = summary?.completedServices ?? 0
      const inProgressServices = summary?.inProgressServices ?? 0
      const pendingServices = summary?.pendingServices ?? 0
      const cancelledServices = summary?.cancelledServices ?? 0

      const totalServices =
        completedServices + inProgressServices + pendingServices + cancelledServices ||
        totalCustomers

      const completionPercent =
        totalServices > 0 ? Math.round((completedServices / totalServices) * 100) : 0

      const delayPercent =
        totalServices > 0 ? Math.round((delayedServices / totalServices) * 100) : 0

      return {
        departmentType,
        label,
        headName,
        headEmail,
        userCount,
        summary,
        totalCustomers,
        delayedServices,
        completedServices,
        inProgressServices,
        pendingServices,
        totalServices,
        completionPercent,
        delayPercent,
        isPending: totalsQuery.isPending,
      }
    })
  }, [departmentTypes, summaryByDept, headByDept, userCountByDept, totalsQuery.isPending])

  // Sorted departments for Department Health
  const sortedDepartments = useMemo(() => {
    const items = [...enrichedDepartments]
    if (sortFilter === 'delayed') {
      return items.sort((a, b) => b.delayedServices - a.delayedServices)
    }
    if (sortFilter === 'customers') {
      return items.sort((a, b) => b.totalCustomers - a.totalCustomers)
    }
    if (sortFilter === 'done') {
      return items.sort((a, b) => b.completionPercent - a.completionPercent || b.completedServices - a.completedServices)
    }
    if (sortFilter === 'alphabetical') {
      return items.sort((a, b) => a.label.localeCompare(b.label))
    }
    return items
  }, [enrichedDepartments, sortFilter])

  // Delayed ranking for "Where delays are"
  const delayedRanking = useMemo(() => {
    return [...enrichedDepartments]
      .filter((d) => d.delayedServices > 0)
      .sort((a, b) => b.delayedServices - a.delayedServices)
  }, [enrichedDepartments])

  const isRefreshing =
    (totalsQuery.isFetching && !totalsQuery.isPending) ||
    (userCountsQuery.isFetching && !userCountsQuery.isPending)

  const handleRefresh = async () => {
    setAnimKey((k) => k + 1)
    onRefreshAll?.()
    await Promise.all([
      totalsQuery.refetch(),
      userCountsQuery.refetch(),
    ])
  }

  // Login as department head API action
  const handleLoginAsHead = (email: string, headName: string) => {
    if (!email) {
      alert(`No login credentials found for ${headName}`)
      return
    }

    setLoggingInEmail(email)
    const newWindow = window.open('', '_blank')
    prepareLoginWindow(newWindow)
    const adminSession = getSession()

    loginAsMutation.mutate(email, {
      onSuccess: (session) => {
        const targetRoute = homeForRole(
          session.user.role,
          session.user.departmentType,
        )
        openSessionInNewTab(session, targetRoute, newWindow, adminSession)
      },
      onError: (err) => {
        if (newWindow) {
          newWindow.close()
        }
        console.error('Failed to log in as department head:', err)
        alert(`Login failed: ${err.message}`)
      },
      onSettled: () => {
        setLoggingInEmail(null)
      },
    })
  }

  const totals = totalsQuery.data?.totals
  const totalServices =
    (totals?.completedServices ?? 0) +
    (totals?.inProgressServices ?? 0) +
    (totals?.pendingServices ?? 0) +
    (totals?.cancelledServices ?? 0) || (totals?.totalCustomers ?? 1)

  const completedPercent =
    totalServices > 0
      ? Math.round(((totals?.completedServices ?? 0) / totalServices) * 100)
      : 0

  const activeRangeLabel =
    preset === 'custom'
      ? `${formatDateInput(customStart)} – ${formatDateInput(customEnd)}`
      : RANGE_OPTIONS.find((r) => r.value === preset)?.label ?? 'Last 30 days'

  const changeCustomStart = (value: string) => {
    if (!value) return
    setCustomStart(value)
    if (value > customEnd) setCustomEnd(value)
  }

  const changeCustomEnd = (value: string) => {
    if (!value) return
    setCustomEnd(value)
    if (value < customStart) setCustomStart(value)
  }

  const open = (totals?.pendingServices ?? 0) + (totals?.inProgressServices ?? 0)
  const latePercentOfOpen = pct(totals?.delayedServices ?? 0, open)
  const loading = totalsQuery.isPending

  // Late work is part of pending / in progress (open for more than 3 days), so it is not
  // added to the whole again. The old donut did that and showed a total that was too big.
  const statusParts = [
    { key: 'done', label: 'Done', value: totals?.completedServices ?? 0, tone: 'done' as const },
    { key: 'active', label: 'In progress', value: totals?.inProgressServices ?? 0, tone: 'active' as const },
    { key: 'waiting', label: 'Not started', value: totals?.pendingServices ?? 0, tone: 'waiting' as const },
    { key: 'cancelled', label: 'Cancelled', value: totals?.cancelledServices ?? 0, tone: 'muted' as const },
  ]

  const openDepartment = (departmentType: string) =>
    navigate({ to: '/admin', search: { departmentType } as any })

  // Derived analytics datasets for the Overview charts
  const activeDeptsByCustomers = useMemo(
    () =>
      [...enrichedDepartments]
        .filter((d) => d.totalCustomers > 0 || d.delayedServices > 0)
        .sort((a, b) => b.totalCustomers - a.totalCustomers),
    [enrichedDepartments],
  )

  const chartDepts = activeDeptsByCustomers.length > 0 ? activeDeptsByCustomers : enrichedDepartments.slice(0, 7)

  // Customers vs Late curve (log10 or linear)
  const cvlMax = useMemo(
    () => Math.max(10, ...chartDepts.map((d) => Math.max(d.totalCustomers, d.delayedServices))),
    [chartDepts],
  )

  const cvlPoints = useMemo(() => {
    const n = chartDepts.length
    const left = 40
    const right = 600
    const top = 16
    const bottom = 160
    const w = right - left
    const h = bottom - top
    const logMax = Math.log10(Math.max(10, cvlMax))

    const mapY = (val: number) => {
      if (logScale) {
        const lv = Math.log10(Math.max(1, val))
        return bottom - (lv / logMax) * h
      }
      return bottom - (Math.max(0, val) / cvlMax) * h
    }

    return chartDepts.map((d, i) => ({
      x: n <= 1 ? left + w / 2 : left + (i / (n - 1)) * w,
      yCust: mapY(d.totalCustomers),
      yLate: mapY(d.delayedServices),
      dept: d,
    }))
  }, [chartDepts, cvlMax, logScale])

  const cvlActive = hoverIdx != null && cvlPoints[hoverIdx] ? cvlPoints[hoverIdx] : cvlPoints[0] ?? null

  const smoothLine = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return ''
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
    let d = `M ${pts[0].x} ${pts[0].y}`
    for (let i = 0; i < pts.length - 1; i++) {
      const cx = (pts[i].x + pts[i + 1].x) / 2
      d += ` C ${cx} ${pts[i].y}, ${cx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`
    }
    return d
  }

  // Activity late curve
  const peakLateDept = delayedRanking[0] ?? null
  const lateCurvePts = useMemo(() => {
    const n = chartDepts.length
    const maxL = Math.max(1, ...chartDepts.map((d) => d.delayedServices))
    return chartDepts.map((d, i) => ({
      x: n <= 1 ? 150 : 8 + (i / (n - 1)) * 284,
      y: 86 - (d.delayedServices / maxL) * 70,
    }))
  }, [chartDepts])

  // Radar (Performance: Late % vs Done %)
  const radarDepts = useMemo(() => chartDepts.slice(0, 7), [chartDepts])
  const radarGeom = useMemo(() => {
    const n = Math.max(3, radarDepts.length)
    const cx = 120
    const cy = 112
    const r = 68
    const poly = (vals: number[]) =>
      vals
        .map((v, i) => {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
          const rad = (Math.max(4, Math.min(100, v)) / 100) * r
          return `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`
        })
        .join(' ')
    const coords = (vals: number[]) =>
      vals.map((v, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
        const rad = (Math.max(4, Math.min(100, v)) / 100) * r
        return { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) }
      })
    const lateVals = radarDepts.map((d) => {
      const dOpen = d.pendingServices + d.inProgressServices
      return dOpen > 0 ? Math.min(100, pct(d.delayedServices, dOpen)) : 0
    })
    const doneVals = radarDepts.map((d) => d.completionPercent)
    return {
      n,
      cx,
      cy,
      r,
      latePoly: radarDepts.length >= 3 ? poly(lateVals) : '',
      donePoly: radarDepts.length >= 3 ? poly(doneVals) : '',
      lateCoords: radarDepts.length >= 3 ? coords(lateVals) : [],
      doneCoords: radarDepts.length >= 3 ? coords(doneVals) : [],
    }
  }, [radarDepts])

  // Spotlight (biggest team) + smaller teams grouped bar chart
  const spotlightDept = activeDeptsByCustomers[0] ?? null
  const secondDept = activeDeptsByCustomers[1] ?? null
  const excludeSpotlight = Boolean(
    spotlightDept && secondDept && spotlightDept.totalCustomers > Math.max(1, secondDept.totalCustomers) * 3,
  )
  const smallTeams = useMemo(
    () => (excludeSpotlight ? activeDeptsByCustomers.slice(1, 7) : activeDeptsByCustomers.slice(0, 6)),
    [activeDeptsByCustomers, excludeSpotlight],
  )
  const smallTeamsMax = useMemo(
    () =>
      Math.max(
        4,
        ...smallTeams.map((d) => Math.max(d.totalCustomers, d.delayedServices, d.completedServices)),
      ),
    [smallTeams],
  )

  // Late items per team member
  const latePerMember = useMemo(
    () =>
      enrichedDepartments
        .filter((d) => (d.userCount ?? 0) > 0 && d.delayedServices > 0)
        .map((d) => ({
          ...d,
          perMember: Math.round((d.delayedServices / (d.userCount || 1)) * 10) / 10,
        }))
        .sort((a, b) => b.perMember - a.perMember)
        .slice(0, 6),
    [enrichedDepartments],
  )
  const maxPerMember = useMemo(
    () => Math.max(1, ...latePerMember.map((d) => d.perMember)),
    [latePerMember],
  )

  // What stands out insights
  const totalDelayedSum = delayedRanking.reduce((s, d) => s + d.delayedServices, 0)
  const noWorkDepts = enrichedDepartments.filter(
    (d) => d.totalCustomers === 0 && d.delayedServices === 0 && d.totalServices === 0,
  )

  const cancelledPct = pct(totals?.cancelledServices ?? 0, totalServices)
  const notStartedPct = pct(totals?.pendingServices ?? 0, totalServices)
  const inProgressPct = pct(totals?.inProgressServices ?? 0, totalServices)

  return (
    <div className="dash-page">
      <DashHeader
        title="Overview"
        meta={`${departmentTypes.length} departments · ${activeRangeLabel}`}
      >
        <Segmented<RangePreset>
          label="Date range"
          value={preset}
          onChange={setPreset}
          options={RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.chip, title: o.label }))}
        />
        {preset === 'custom' && (
          <div className="overview-custom-range">
            <OverviewDatePicker
              label="Custom range start"
              value={customStart}
              max={customEnd}
              onChange={changeCustomStart}
            />
            <span>to</span>
            <OverviewDatePicker
              label="Custom range end"
              value={customEnd}
              min={customStart}
              max={toDateInputValue(new Date())}
              onChange={changeCustomEnd}
            />
          </div>
        )}
        <button
          type="button"
          className="dash-icon-btn"
          onClick={handleRefresh}
          title="Refresh"
          aria-label="Refresh overview"
          disabled={isRefreshing}
        >
          <RotateCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
        <button
          type="button"
          className="dash-icon-btn dash-hide-phone"
          onClick={() => {
            if (!document.fullscreenElement) {
              document.documentElement.requestFullscreen().catch(() => {})
            } else {
              document.exitFullscreen().catch(() => {})
            }
          }}
          title="Full screen"
          aria-label="Toggle full screen"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </DashHeader>

      {adminBackup && (
        <section className="overview-notice-banner" role="status">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
            <span>
              You are logged in as <strong>{adminBackup.user.name || 'Onboarding Head'}</strong> -{' '}
              {adminBackup.user.role || 'Department head'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="overview-notice-btn-amber"
              onClick={() => navigate({ to: '/head' })}
            >
              Open their dashboard
            </button>
            <button
              type="button"
              className="overview-notice-btn-blue"
              onClick={() => {
                restoreAdminSession()
                window.location.reload()
              }}
            >
              Back to Super Admin
            </button>
          </div>
        </section>
      )}

      <div key={`ov-kpi-${animKey}`} className="ov-kpis ov-anim-fade">
        <div className="ov-kpi">
          <div className="ov-kpi__left">
            <span>Customers</span>
            <strong>{loading ? '—' : fmt(totals?.totalCustomers)}</strong>
            <small>{fmt(totalServices)} services</small>
          </div>
          <div className="ov-kpi__icon">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="ov-kpi">
          <div className="ov-kpi__left">
            <span>Done</span>
            <strong className="is-done">{loading ? '—' : `${completedPercent}%`}</strong>
            <small>{fmt(totals?.completedServices)} services</small>
          </div>
          <div className="ov-kpi__ring">
            <svg viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="17" className="ov-mini-track" />
              <circle
                cx="22"
                cy="22"
                r="17"
                className="ov-mini-fill is-done"
                pathLength={100}
                strokeDasharray="100"
                style={{ ['--ov-offset' as string]: `${100 - completedPercent}` }}
              />
            </svg>
          </div>
        </div>

        <div className="ov-kpi">
          <div className="ov-kpi__left">
            <span>Open</span>
            <strong className="is-active">{loading ? '—' : fmt(open)}</strong>
            <small>
              {fmt(totals?.inProgressServices)} in progress · {fmt(totals?.pendingServices)} not started
            </small>
          </div>
          <div className="ov-kpi__meter">
            <div className="ov-kpi__meter-track">
              <div
                className="ov-kpi__meter-fill"
                style={{ width: `${Math.min(100, pct(open, totalServices))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="ov-kpi">
          <div className="ov-kpi__left">
            <span>Late</span>
            <strong className="is-late">{loading ? '—' : `${latePercentOfOpen}%`}</strong>
            <small>{fmt(totals?.delayedServices)} open over 2 days</small>
          </div>
          <div className="ov-kpi__ring">
            <svg viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="17" className="ov-mini-track" />
              <circle
                cx="22"
                cy="22"
                r="17"
                className="ov-mini-fill is-late"
                pathLength={100}
                strokeDasharray="100"
                style={{ ['--ov-offset' as string]: `${100 - Math.min(100, latePercentOfOpen)}` }}
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Row 2: Customers vs late + Activity */}
      <div key={`ov-r2-${animKey}`} className="ov-grid-r2 ov-anim-fade">
        <DashCard
          title="Customers vs late"
          aside={
            <div className="ov-card-tools">
              <span className="ov-dot-label"><i className="is-purple" /> Customers</span>
              <span className="ov-dot-label"><i className="is-teal" /> Late</span>
              <button
                type="button"
                className={`ov-scale-btn${logScale ? ' is-on' : ''}`}
                onClick={() => setLogScale((v) => !v)}
              >
                Log scale
              </button>
            </div>
          }
        >
          <p className="ov-subhead">By department · hover a point to inspect</p>
          {cvlPoints.length > 0 ? (
            <div className="ov-cvl-wrap">
              <svg viewBox="0 0 620 185" className="ov-svg">
                <defs>
                  <linearGradient id="ovCustGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="ovLateGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-emerald-500)" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="var(--color-emerald-500)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {(logScale ? ['1', '10', '100', '1k', '10k'] : ['0', '25%', '50%', '75%', '100%']).map((lbl, i) => {
                  const y = 160 - (i / 4) * 144
                  return (
                    <g key={lbl}>
                      <line x1="40" y1={y} x2="600" y2={y} stroke="#eef2f6" strokeWidth="1" />
                      <text x="34" y={y + 3} textAnchor="end" className="ov-axis-text">
                        {logScale ? lbl : fmt(Math.round((cvlMax * i) / 4))}
                      </text>
                    </g>
                  )
                })}
                <path
                  d={`${smoothLine(cvlPoints.map((p) => ({ x: p.x, y: p.yCust })))} L ${cvlPoints[cvlPoints.length - 1].x} 160 L ${cvlPoints[0].x} 160 Z`}
                  fill="url(#ovCustGrad)"
                />
                <path
                  d={`${smoothLine(cvlPoints.map((p) => ({ x: p.x, y: p.yLate })))} L ${cvlPoints[cvlPoints.length - 1].x} 160 L ${cvlPoints[0].x} 160 Z`}
                  fill="url(#ovLateGrad)"
                />
                <path d={smoothLine(cvlPoints.map((p) => ({ x: p.x, y: p.yCust })))} fill="none" stroke="#6366f1" strokeWidth="2.2" />
                <path d={smoothLine(cvlPoints.map((p) => ({ x: p.x, y: p.yLate })))} fill="none" stroke="var(--color-emerald-500)" strokeWidth="2.2" />
                {cvlActive && (
                  <g>
                    <line x1={cvlActive.x} y1="16" x2={cvlActive.x} y2="160" stroke="#cbd5e1" strokeDasharray="3 3" />
                    <circle cx={cvlActive.x} cy={cvlActive.yCust} r="4" fill="#fff" stroke="#6366f1" strokeWidth="2" />
                    <circle cx={cvlActive.x} cy={cvlActive.yLate} r="4" fill="#fff" stroke="var(--color-emerald-500)" strokeWidth="2" />
                  </g>
                )}
                {cvlPoints.map((pt, i) => (
                  <g key={pt.dept.departmentType}>
                    <text x={pt.x} y="177" textAnchor="middle" className="ov-axis-text">
                      {pt.dept.label.length > 10 ? `${pt.dept.label.slice(0, 9)}…` : pt.dept.label}
                    </text>
                    <rect
                      x={pt.x - 20}
                      y="10"
                      width="40"
                      height="155"
                      fill="transparent"
                      onMouseEnter={() => setHoverIdx(i)}
                    />
                  </g>
                ))}
              </svg>
              {cvlActive && (
                <div className="ov-cvl-tip">
                  <strong>{cvlActive.dept.label}</strong>
                  <span className="is-purple">Customers {fmt(cvlActive.dept.totalCustomers)}</span>
                  <span className="is-teal">Late {fmt(cvlActive.dept.delayedServices)}</span>
                </div>
              )}
            </div>
          ) : (
            <p className="dash-empty">No data available</p>
          )}
        </DashCard>

        <DashCard title="Activity" aside={<span className="ov-pill-muted">{activeRangeLabel}</span>}>
          <div className="ov-act-stats">
            <div>
              <strong>{fmt(totals?.totalCustomers)}</strong>
              <span>Customers</span>
              <small>{departmentTypes.length} departments</small>
            </div>
            <div>
              <strong>{fmt(totalServices)}</strong>
              <span>Services</span>
              <small>{fmt(totals?.completedServices)} done · {fmt(totals?.inProgressServices)} in progress</small>
            </div>
            <div>
              <strong>{fmt(open)}</strong>
              <span>Open work</span>
              <small>{fmt(totals?.delayedServices)} over 2 days</small>
            </div>
          </div>
          <p className="ov-subhead">
            Late work by department · peak {peakLateDept ? `${peakLateDept.label} ${fmt(peakLateDept.delayedServices)}` : '—'}
          </p>
          {lateCurvePts.length > 0 && (
            <svg viewBox="0 0 300 96" className="ov-act-svg">
              <defs>
                <linearGradient id="ovRedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-red-500)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--color-red-500)" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path
                d={`${smoothLine(lateCurvePts)} L ${lateCurvePts[lateCurvePts.length - 1].x} 86 L ${lateCurvePts[0].x} 86 Z`}
                fill="url(#ovRedGrad)"
              />
              <path d={smoothLine(lateCurvePts)} fill="none" stroke="var(--color-red-500)" strokeWidth="2" />
            </svg>
          )}
        </DashCard>
      </div>

      {/* Row 3: Work status + Late work + Performance radar */}
      <div key={`ov-r3-${animKey}`} className="ov-grid-r3 ov-anim-fade">
        <DashCard title="Work status">
          <p className="ov-subhead">Share of all services</p>
          <div className="ov-ws-center">
            <Ring percent={completedPercent} tone="done" caption="done" loading={loading} />
          </div>
          <ul className="ov-ws-list">
            <li>
              <span><i className="dash-dot dash-fill--done" /> Done</span>
              <span><em>{completedPercent}%</em> <b>{fmt(totals?.completedServices)}</b></span>
            </li>
            <li>
              <span><i className="dash-dot dash-fill--active" /> In progress</span>
              <span><em>{inProgressPct}%</em> <b>{fmt(totals?.inProgressServices)}</b></span>
            </li>
            <li>
              <span><i className="dash-dot dash-fill--waiting" /> Not started</span>
              <span><em>{notStartedPct}%</em> <b>{fmt(totals?.pendingServices)}</b></span>
            </li>
            <li>
              <span><i className="dash-dot dash-fill--muted" /> Cancelled</span>
              <span><em>{cancelledPct}%</em> <b>{fmt(totals?.cancelledServices)}</b></span>
            </li>
          </ul>
        </DashCard>

        <DashCard title="Late work">
          <p className="ov-subhead">% of each team's open work</p>
          <BarList
            loading={loading}
            empty="Nothing is late"
            rows={delayedRanking.map((dept) => ({
              key: dept.departmentType,
              label: dept.label,
              value: dept.delayedServices,
              hint: `${pct(dept.delayedServices, dept.pendingServices + dept.inProgressServices)}%`,
              tone: 'late',
              onClick: () => openDepartment(dept.departmentType),
            }))}
          />
        </DashCard>

        <DashCard title="Performance">
          <p className="ov-subhead">Late share vs done share by department</p>
          {radarDepts.length >= 3 ? (
            <div className="ov-radar-wrap">
              <svg viewBox="0 0 240 224" className="ov-radar-svg">
                {[0.25, 0.5, 0.75, 1].map((ring, idx) => {
                  const pts = Array.from({ length: radarGeom.n }, (_, i) => {
                    const a = -Math.PI / 2 + (i * 2 * Math.PI) / radarGeom.n
                    const rad = ring * radarGeom.r
                    return `${radarGeom.cx + rad * Math.cos(a)},${radarGeom.cy + rad * Math.sin(a)}`
                  }).join(' ')
                  return <polygon key={idx} points={pts} fill="none" stroke="#e2e8f0" strokeWidth="1" />
                })}
                {radarDepts.map((d, i) => {
                  const a = -Math.PI / 2 + (i * 2 * Math.PI) / radarGeom.n
                  const x2 = radarGeom.cx + radarGeom.r * Math.cos(a)
                  const y2 = radarGeom.cy + radarGeom.r * Math.sin(a)
                  const lx = radarGeom.cx + (radarGeom.r + 17) * Math.cos(a)
                  const ly = radarGeom.cy + (radarGeom.r + 15) * Math.sin(a)
                  return (
                    <g key={d.departmentType}>
                      <line x1={radarGeom.cx} y1={radarGeom.cy} x2={x2} y2={y2} stroke="#e2e8f0" strokeWidth="1" />
                      <text x={lx} y={ly + 3} textAnchor="middle" className="ov-axis-text">
                        {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
                      </text>
                    </g>
                  )
                })}
                <polygon points={radarGeom.donePoly} fill="rgba(16, 185, 129, 0.16)" stroke="var(--color-emerald-500)" strokeWidth="1.8" />
                <polygon points={radarGeom.latePoly} fill="rgba(249, 115, 22, 0.28)" stroke="var(--color-red-500)" strokeWidth="2" />
                {radarGeom.lateCoords.map((pt, idx) => (
                  <circle key={idx} cx={pt.x} cy={pt.y} r="3" fill="#fff" stroke="var(--color-red-500)" strokeWidth="1.8" />
                ))}
              </svg>
              <div className="ov-radar-legend">
                <span><i className="is-late" /> Late %</span>
                <span><i className="is-done" /> Done %</span>
              </div>
            </div>
          ) : (
            <p className="dash-empty">Need at least 3 active departments</p>
          )}
        </DashCard>
      </div>

      {/* Row 4: Customers, late and done by team + Spotlight */}
      <div key={`ov-r4-${animKey}`} className="ov-grid-r4 ov-anim-fade">
        <DashCard
          title="Customers, late and done by team"
          aside={
            <div className="ov-card-tools">
              <span className="ov-dot-label"><i className="is-cyan" /> Customers</span>
              <span className="ov-dot-label"><i className="is-late" /> Late</span>
              <span className="ov-dot-label"><i className="is-done" /> Done</span>
            </div>
          }
        >
          <p className="ov-subhead">
            {excludeSpotlight && spotlightDept
              ? `Smaller teams · ${spotlightDept.label} shown separately`
              : 'Top active teams'}
          </p>
          {smallTeams.length > 0 ? (
            <div className="ov-grouped-bars">
              {smallTeams.map((d) => {
                const hC = Math.max(d.totalCustomers > 0 ? 4 : 0, (d.totalCustomers / smallTeamsMax) * 100)
                const hL = Math.max(d.delayedServices > 0 ? 4 : 0, (d.delayedServices / smallTeamsMax) * 100)
                const hD = Math.max(d.completedServices > 0 ? 4 : 0, (d.completedServices / smallTeamsMax) * 100)
                return (
                  <div key={d.departmentType} className="ov-grouped-col" onClick={() => openDepartment(d.departmentType)}>
                    <div className="ov-grouped-bars__pair">
                      <span className="ov-gbar is-cyan" style={{ height: `${hC}%` }} title={`Customers: ${fmt(d.totalCustomers)}`} />
                      <span className="ov-gbar is-late" style={{ height: `${hL}%` }} title={`Late: ${fmt(d.delayedServices)}`} />
                      <span className="ov-gbar is-done" style={{ height: `${hD}%` }} title={`Done: ${fmt(d.completedServices)}`} />
                    </div>
                    <span className="ov-grouped-lbl">{d.label}</span>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="dash-empty">No team activity</p>
          )}
        </DashCard>

        {spotlightDept && (
          <DashCard title={`${spotlightDept.label} spotlight`}>
            <p className="ov-subhead">The biggest team{excludeSpotlight ? ', left out of the bar chart' : ''}</p>
            <div className="ov-spot-big">
              <strong>{fmt(spotlightDept.totalCustomers)}</strong>
              <span>customers</span>
            </div>
            <SplitBar
              size="sm"
              parts={[
                { key: 'done', label: 'Done', value: spotlightDept.completedServices, tone: 'done' },
                { key: 'active', label: 'In progress', value: spotlightDept.inProgressServices, tone: 'active' },
                { key: 'waiting', label: 'Not started', value: spotlightDept.pendingServices, tone: 'waiting' },
              ]}
            />
            <div className="ov-spot-grid">
              <div>
                <span>Late items</span>
                <b className="is-late">{fmt(spotlightDept.delayedServices)}</b>
              </div>
              <div>
                <span>Of open work</span>
                <b className="is-late">
                  {pct(spotlightDept.delayedServices, spotlightDept.pendingServices + spotlightDept.inProgressServices)}%
                </b>
              </div>
              <div>
                <span>Team members</span>
                <b>{fmt(spotlightDept.userCount ?? 0)}</b>
              </div>
              <div>
                <span>Late per member</span>
                <b>
                  {spotlightDept.userCount
                    ? Math.round((spotlightDept.delayedServices / spotlightDept.userCount) * 10) / 10
                    : '—'}
                </b>
              </div>
            </div>
          </DashCard>
        )}
      </div>

      {/* Row 5: Late items per team member + What stands out */}
      <div key={`ov-r5-${animKey}`} className="ov-grid-r5 ov-anim-fade">
        <DashCard title="Late items per team member">
          <p className="ov-subhead">Late items ÷ assigned users</p>
          {latePerMember.length > 0 ? (
            <div className="ov-lpm-chart">
              {latePerMember.map((d, idx) => {
                const h = Math.max(6, (d.perMember / maxPerMember) * 100)
                return (
                  <div key={d.departmentType} className="ov-lpm-col" onClick={() => openDepartment(d.departmentType)}>
                    <span className="ov-lpm-val">{d.perMember}</span>
                    <div className="ov-lpm-track">
                      <span
                        className={`ov-lpm-bar${idx === 0 ? ' is-top' : ''}`}
                        style={{ height: `${h}%` }}
                      />
                    </div>
                    <span className="ov-lpm-lbl">{d.label}</span>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="dash-empty">No late items with assigned users</p>
          )}
        </DashCard>

        <DashCard title="What stands out">
          <p className="ov-subhead">Worked out from the numbers on this page</p>
          <div className="ov-insights">
            <div className="ov-insight is-late">
              <span className="ov-insight__icon"><AlertTriangle className="w-4 h-4" /></span>
              <div>
                <strong>
                  {peakLateDept && totalDelayedSum > 0
                    ? `${peakLateDept.label} holds ${pct(peakLateDept.delayedServices, totalDelayedSum)}% of late work`
                    : 'No late work recorded'}
                </strong>
                <p>
                  {peakLateDept
                    ? `${fmt(peakLateDept.delayedServices)} of ${fmt(totalDelayedSum)} late items across ${delayedRanking.length} teams.`
                    : 'All departments are currently on schedule.'}
                </p>
              </div>
            </div>

            <div className="ov-insight is-warn">
              <span className="ov-insight__icon"><Clock className="w-4 h-4" /></span>
              <div>
                <strong>
                  {completedPercent === 0
                    ? 'Nothing is done yet'
                    : `${completedPercent}% overall completion`}
                </strong>
                <p>
                  {fmt(totals?.completedServices)} completed out of {fmt(totalServices)} services in this period.
                </p>
              </div>
            </div>

            <div className="ov-insight is-info">
              <span className="ov-insight__icon"><FileText className="w-4 h-4" /></span>
              <div>
                <strong>
                  {noWorkDepts.length} of {enrichedDepartments.length} departments have no work
                </strong>
                <p>
                  {noWorkDepts.length > 0
                    ? noWorkDepts.map((d) => d.label).join(', ')
                    : 'Every department has active or completed items.'}
                </p>
              </div>
            </div>
          </div>
        </DashCard>
      </div>

      <DashCard
        title="Departments"
        aside={
          <Segmented<SortFilter>
            label="Sort departments"
            value={sortFilter}
            onChange={setSortFilter}
            options={[
              { value: 'delayed', label: 'Most late' },
              { value: 'customers', label: 'Most customers' },
              { value: 'done', label: 'Best done %' },
              { value: 'alphabetical', label: 'A–Z' },
            ]}
          />
        }
      >
        {loading ? (
          <BarList rows={[]} loading rowsWhileLoading={6} />
        ) : (
          <>
            <div className="overview-board__key" aria-hidden="true">
              <span><i className="dash-dot dash-fill--done" />Done</span>
              <span><i className="dash-dot dash-fill--active" />In progress</span>
              <span><i className="dash-dot dash-fill--waiting" />Not started</span>
            </div>
            <ul className="overview-board">
              {sortedDepartments.map((dept) => {
                const isLoggingIn = loggingInEmail === dept.headEmail
                return (
                  <li key={dept.departmentType} className="overview-board__row">
                    <button
                      type="button"
                      className="overview-board__main"
                      onClick={() => openDepartment(dept.departmentType)}
                      title={`Open ${dept.label}`}
                    >
                      <span className="overview-board__name">
                        <Initial name={dept.label} />
                        <span className="min-w-0">
                          <span className="overview-board__title">{dept.label}</span>
                          <span className="overview-board__sub">
                            {dept.headName}
                            {dept.userCount != null ? ` · ${dept.userCount} users` : ''}
                          </span>
                        </span>
                      </span>
                      <span className="overview-board__customers">
                        <b>{fmt(dept.totalCustomers)}</b>
                        <span>customers</span>
                      </span>
                      <span className="overview-board__bar">
                        <SplitBar
                          legend={false}
                          size="sm"
                          parts={[
                            { key: 'done', label: 'Done', value: dept.completedServices, tone: 'done' },
                            { key: 'active', label: 'In progress', value: dept.inProgressServices, tone: 'active' },
                            { key: 'waiting', label: 'Not started', value: dept.pendingServices, tone: 'waiting' },
                          ]}
                        />
                      </span>
                      <span className="overview-board__pct">{dept.completionPercent}%</span>
                      <span className="overview-board__late">
                        {dept.delayedServices > 0 ? (
                          <Chip tone="late">{fmt(dept.delayedServices)} late</Chip>
                        ) : dept.pendingServices + dept.inProgressServices > 0 ? (
                          <Chip tone="done">On time</Chip>
                        ) : (
                          <Chip tone="muted">No work</Chip>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="dash-icon-btn overview-board__login"
                      onClick={() => handleLoginAsHead(dept.headEmail, dept.headName)}
                      title={dept.headEmail ? `Login as ${dept.headName}` : `No email found for ${dept.headName}`}
                      disabled={isLoggingIn || !dept.headEmail}
                      aria-label={`Login as ${dept.headName}`}
                    >
                      {isLoggingIn ? <RotateCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </DashCard>
    </div>
  )
}
