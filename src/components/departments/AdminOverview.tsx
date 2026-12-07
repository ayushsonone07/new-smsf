import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  Users,
  Clock,
  Zap,
  CheckCircle2,
  AlertTriangle,
  LayoutGrid,
  RotateCw,
  Loader2,
  ShieldCheck,
  Maximize2,
  LogIn,
  type LucideIcon,
} from 'lucide-react'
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
import './AdminOverview.css'

type RangePreset = '7d' | '30d' | '90d' | '365d' | 'custom'

const RANGE_OPTIONS: { value: RangePreset; label: string; chip: string; days?: number }[] = [
  { value: '7d', label: 'Last 7 days', chip: '7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', chip: '30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', chip: 'Quarter', days: 90 },
  { value: '365d', label: 'Last 12 months', chip: '12 months', days: 365 },
  { value: 'custom', label: 'Custom range', chip: 'Custom' },
]

const numberFormat = new Intl.NumberFormat('en-IN')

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

/** Design: department initial on a blue or light-blue tile (alternating by first letter). */
function getDepartmentVisual(deptName: string) {
  const initial = deptName.charAt(0).toUpperCase() || 'D'
  const tone = initial.charCodeAt(0) % 2 ? 'overview-dept-badge--sky' : 'overview-dept-badge--yel'
  return { initial, bg: tone }
}

/** Design: "Service status" donut (completed / in progress / pending / delayed). */
function ServiceStatusDonut({
  parts,
  loading,
}: {
  parts: { label: string; value: number; color: string }[]
  loading: boolean
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius
  let offset = 0
  return (
    <div className="overview-donut">
      <svg viewBox="0 0 140 140" className="overview-donut__svg" role="img" aria-label="Service status">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#eff3f8" strokeWidth="18" />
        {total > 0 &&
          parts.map((part) => {
            const length = (part.value / total) * circumference
            const dash = `${Math.max(0, length - 2)} ${circumference}`
            const circle = (
              <circle
                key={part.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={part.color}
                strokeWidth="18"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              >
                <title>{`${part.label}: ${numberFormat.format(part.value)}`}</title>
              </circle>
            )
            offset += length
            return circle
          })}
        <text x="70" y="68" textAnchor="middle" className="overview-donut__total">
          {loading ? '…' : numberFormat.format(total)}
        </text>
        <text x="70" y="86" textAnchor="middle" className="overview-donut__caption">
          SERVICES
        </text>
      </svg>
      <ul className="overview-donut__legend">
        {parts.map((part) => (
          <li key={part.label}>
            <i style={{ background: part.color }} />
            <span>{part.label}</span>
            <b>{numberFormat.format(part.value)}</b>
            <em>{total > 0 ? Math.round((part.value / total) * 100) : 0}%</em>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SkeletonBar({ className = '' }: { className?: string }) {
  return (
    <span
      className={`overview-skeleton-bar skeleton-shimmer ${className}`.trim()}
      aria-hidden="true"
    />
  )
}

function DelayRowsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <div className="overview-delay-row" key={index} aria-hidden="true">
          <SkeletonBar className="overview-skeleton-bar--delay-label" />
          <SkeletonBar className="overview-skeleton-bar--delay-track" />
          <SkeletonBar className="overview-skeleton-bar--delay-stat" />
        </div>
      ))}
    </>
  )
}

function DepartmentHealthSkeleton({ count }: { count: number }) {
  return (
    <div className="overview-dept-grid" aria-hidden="true">
      {Array.from({ length: Math.max(count, 3) }, (_, index) => (
        <article className="overview-dept-card overview-skeleton-dept-card" key={index}>
          <div className="overview-dept-card-top">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="overview-skeleton-avatar skeleton-shimmer" />
              <div className="overview-skeleton-stack">
                <SkeletonBar className="overview-skeleton-bar--title" />
                <SkeletonBar className="overview-skeleton-bar--sub" />
              </div>
            </div>
          </div>
          <div className="overview-dept-card-counts">
            <SkeletonBar className="overview-skeleton-bar--value" />
            <SkeletonBar className="overview-skeleton-bar--tiny" />
          </div>
          <span className="overview-skeleton-track skeleton-shimmer" />
          <div className="overview-dept-legend">
            <SkeletonBar className="overview-skeleton-bar--legend" />
            <SkeletonBar className="overview-skeleton-bar--legend" />
            <SkeletonBar className="overview-skeleton-bar--legend" />
          </div>
        </article>
      ))}
    </div>
  )
}

function HeadsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <div className="overview-head-row" key={index} aria-hidden="true">
          <span className="overview-skeleton-rank skeleton-shimmer" />
          <div className="overview-head-info min-w-0 flex-1">
            <SkeletonBar className="overview-skeleton-bar--head-name" />
            <SkeletonBar className="overview-skeleton-bar--sub" />
          </div>
          <div className="overview-head-stat-group">
            <SkeletonBar className="overview-skeleton-bar--head-bar" />
            <SkeletonBar className="overview-skeleton-bar--tiny" />
          </div>
          <span className="overview-skeleton-action skeleton-shimmer" />
        </div>
      ))}
    </>
  )
}

export function AdminOverviewSkeleton() {
  return (
    <div
      className="overview-page-wrapper"
      role="status"
      aria-live="polite"
      aria-label="Loading overview"
    >
      <div className="overview-hero-frame">
        <section className="overview-welcome-banner overview-skeleton-banner">
          <div className="overview-skeleton-banner-left">
            <span className="overview-skeleton-avatar overview-skeleton-avatar--hero skeleton-shimmer" />
            <div className="overview-skeleton-stack">
              <SkeletonBar className="overview-skeleton-bar--hero-title" />
              <SkeletonBar className="overview-skeleton-bar--hero-sub" />
            </div>
          </div>
        </section>
      </div>

      <section className="overview-kpi-grid">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="overview-kpi-card" key={index}>
            <div className="overview-kpi-head">
              <SkeletonBar className="overview-skeleton-bar--label" />
              <span className="overview-skeleton-icon skeleton-shimmer" aria-hidden="true" />
            </div>
            <SkeletonBar className="overview-skeleton-bar--value" />
            <SkeletonBar className="overview-skeleton-bar--sub" />
          </div>
        ))}
      </section>

      <section className="overview-status-row">
        <article className="overview-widget-card overview-skeleton-widget">
          <SkeletonBar className="overview-skeleton-bar--section-title" />
          <span className="overview-skeleton-donut skeleton-shimmer" aria-hidden="true" />
        </article>
        <article className="overview-widget-card overview-skeleton-widget">
          <SkeletonBar className="overview-skeleton-bar--section-title" />
          <div className="overview-delays-list">
            <DelayRowsSkeleton />
          </div>
        </article>
      </section>

      <section className="overview-health-section">
        <div className="overview-health-header">
          <SkeletonBar className="overview-skeleton-bar--section-title" />
        </div>
        <DepartmentHealthSkeleton count={6} />
      </section>

      <section className="overview-bottom-grid overview-bottom-grid--single">
        <article className="overview-widget-card overview-skeleton-widget">
          <SkeletonBar className="overview-skeleton-bar--section-title" />
          <div className="overview-heads-list">
            <HeadsSkeleton />
          </div>
        </article>
      </section>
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

type SortFilter = 'delayed' | 'customers' | 'alphabetical'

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

  const maxDelay = useMemo(() => {
    return Math.max(...delayedRanking.map((d) => d.delayedServices), 1)
  }, [delayedRanking])

  // Heads ranking for "Department heads"
  const rankedHeads = useMemo(() => {
    return [...enrichedDepartments]
      .sort((a, b) => {
        if (b.completionPercent !== a.completionPercent) {
          return b.completionPercent - a.completionPercent
        }
        return b.completedServices - a.completedServices
      })
      .slice(0, 8)
  }, [enrichedDepartments])

  const isRefreshing =
    (totalsQuery.isFetching && !totalsQuery.isPending) ||
    (userCountsQuery.isFetching && !userCountsQuery.isPending)

  const handleRefresh = async () => {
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

  const pendingPercent =
    totalServices > 0
      ? Math.round(((totals?.pendingServices ?? 0) / totalServices) * 100)
      : 0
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

  const kpis: {
    label: string
    icon: LucideIcon
    value: number
    sub: string
    tone: 'ink' | 'sky' | 'ok' | 'bad'
    loading: boolean
  }[] = [
    { label: 'Customers', icon: Users, value: totals?.totalCustomers ?? 0, sub: 'Unique customers in range', tone: 'ink', loading: totalsQuery.isPending },
    { label: 'Pending services', icon: Clock, value: totals?.pendingServices ?? 0, sub: `${pendingPercent}% of all services`, tone: 'sky', loading: totalsQuery.isPending },
    { label: 'In progress services', icon: Zap, value: totals?.inProgressServices ?? 0, sub: 'Currently being worked on', tone: 'sky', loading: totalsQuery.isPending },
    { label: 'Completed services', icon: CheckCircle2, value: totals?.completedServices ?? 0, sub: `${completedPercent}% of all services`, tone: 'ok', loading: totalsQuery.isPending },
    { label: 'Delayed services', icon: AlertTriangle, value: totals?.delayedServices ?? 0, sub: 'Past their TAT', tone: 'bad', loading: totalsQuery.isPending },
    { label: 'Departments', icon: LayoutGrid, value: departmentTypes.length, sub: 'All users in total', tone: 'ink', loading: false },
  ]

  // Design colours: done = cyan, in progress = blue, pending = light blue, delayed = indigo
  const statusParts = [
    { label: 'Completed', value: totals?.completedServices ?? 0, color: '#0e7490' },
    { label: 'In progress', value: totals?.inProgressServices ?? 0, color: '#2563eb' },
    { label: 'Pending', value: totals?.pendingServices ?? 0, color: '#60a5fa' },
    { label: 'Delayed', value: totals?.delayedServices ?? 0, color: '#4338ca' },
  ]

  return (
    <div className="overview-page-wrapper">
      {/* 1. WELCOME HERO (design: light gradient card with a flowing blue border) */}
      <div className="overview-hero-frame">
      <section className="overview-welcome-banner">
        <div className="overview-welcome-left">
          <div className="overview-welcome-avatar">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="overview-welcome-title">Welcome back, Super Admin</h1>
            <p className="overview-welcome-subtitle">
              <span className="overview-live-dot" aria-hidden="true" />
              Across {departmentTypes.length} active departments · {activeRangeLabel}
            </p>
          </div>
        </div>

        <div className="overview-welcome-actions">
          {/* Date range (design: segmented chips instead of a dropdown) */}
          <div className="overview-range-chips" role="radiogroup" aria-label="Date range">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={opt.value === preset}
                title={opt.label}
                className={`overview-range-chip${opt.value === preset ? ' is-active' : ''}`}
                onClick={() => setPreset(opt.value)}
              >
                {opt.chip}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="overview-custom-range">
              <input
                type="date"
                aria-label="Custom range start"
                value={customStart}
                max={customEnd}
                onChange={(event) => changeCustomStart(event.target.value)}
              />
              <span>to</span>
              <input
                type="date"
                aria-label="Custom range end"
                value={customEnd}
                min={customStart}
                max={toDateInputValue(new Date())}
                onChange={(event) => changeCustomEnd(event.target.value)}
              />
            </div>
          )}

          {/* Refresh Button */}
          <button
            type="button"
            className="overview-action-btn"
            onClick={handleRefresh}
            title="Refresh overview"
            aria-label="Refresh overview"
            disabled={isRefreshing}
          >
            <RotateCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            className="overview-action-btn"
            onClick={() => {
              if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(() => {})
              } else {
                document.exitFullscreen().catch(() => {})
              }
            }}
            title="Toggle fullscreen"
            aria-label="Toggle fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </section>
      </div>

      {/* 2. NOTICE / IMPERSONATION STRIP (CONDITIONAL) */}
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

      {/* 3. TOP 6 METRIC CARDS ROW (design: label + icon tile, number in mono) */}
      <section className="overview-kpi-grid">
        {kpis.map((kpi, index) => {
          const KpiIcon = kpi.icon
          return (
            <div
              key={kpi.label}
              className={`overview-kpi-card overview-kpi-card--${kpi.tone}`}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="overview-kpi-head">
                <span>{kpi.label}</span>
                <i className="overview-kpi-icon">
                  <KpiIcon className="w-[15px] h-[15px]" />
                </i>
              </div>
              <div className="overview-kpi-value">
                {kpi.loading ? (
                  <span className="inline-flex items-center gap-2 text-sm" role="status">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                  </span>
                ) : numberFormat.format(kpi.value)}
              </div>
              <div className="overview-kpi-sub">{kpi.sub}</div>
            </div>
          )
        })}
      </section>

      {/* 3b. SERVICE STATUS + WHERE DELAYS ARE (design row under the KPIs) */}
      <section className="overview-status-row">
        <article className="overview-widget-card">
          <div className="overview-widget-header overview-widget-header--row">
            <div>
              <h2 className="overview-section-title">Service status</h2>
              <span className="overview-section-subtitle">All services across departments</span>
            </div>
            {(totals?.delayedServices ?? 0) > 0 && (
              <span className="overview-dept-delayed-badge">
                {numberFormat.format(totals?.delayedServices ?? 0)} delayed
              </span>
            )}
          </div>
          <ServiceStatusDonut parts={statusParts} loading={totalsQuery.isPending} />
        </article>

        {/* Left Widget: Where delays are */}
        <article className="overview-widget-card">
          <div className="overview-widget-header">
            <h2 className="overview-section-title">Where delays are</h2>
            <span className="overview-section-subtitle">Delayed customers by department</span>
          </div>

          <div className="overview-delays-list">
            {totalsQuery.isPending ? (
              <DelayRowsSkeleton />
            ) : delayedRanking.length === 0 ? (
              <p className="overview-empty-state">No delayed customers reported across departments.</p>
            ) : (
              delayedRanking.map((dept) => {
                const widthPercent = Math.max(6, Math.round((dept.delayedServices / maxDelay) * 100))
                const isHigh = dept.delayPercent >= 50

                return (
                  <div key={dept.departmentType} className="overview-delay-row">
                    <span className="overview-delay-label truncate">{dept.label}</span>
                    <div className="overview-delay-bar-container">
                      <div
                        className={`overview-delay-bar ${isHigh ? 'bg-rose-500' : 'bg-amber-500'}`}
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                    <span className="overview-delay-stat">
                      {numberFormat.format(dept.delayedServices)} · {dept.delayPercent}%
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </article>
      </section>

      {/* 4. DEPARTMENT HEALTH SECTION */}
      <section className="overview-health-section">
        <div className="overview-health-header">
          <div className="flex items-baseline gap-2">
            <h2 className="overview-section-title">Department health</h2>
            <span className="overview-section-subtitle">Click a department for details</span>
          </div>

          <div className="overview-sort-tabs">
            <button
              type="button"
              className={`overview-sort-pill ${sortFilter === 'delayed' ? 'is-active' : ''}`}
              onClick={() => setSortFilter('delayed')}
            >
              Most delayed
            </button>
            <button
              type="button"
              className={`overview-sort-pill ${sortFilter === 'customers' ? 'is-active' : ''}`}
              onClick={() => setSortFilter('customers')}
            >
              Most customers
            </button>
            <button
              type="button"
              className={`overview-sort-pill ${sortFilter === 'alphabetical' ? 'is-active' : ''}`}
              onClick={() => setSortFilter('alphabetical')}
            >
              A – Z
            </button>
          </div>
        </div>

        {/* Department Health Grid */}
        {totalsQuery.isPending ? (
          <DepartmentHealthSkeleton count={Math.max(departmentTypes.length, 3)} />
        ) : (
          <div className="overview-dept-grid">
            {sortedDepartments.map((dept) => {
            const visual = getDepartmentVisual(dept.label)
            const completed = dept.completedServices
            const inProgress = dept.inProgressServices
            const pending = dept.pendingServices
            const delayed = dept.delayedServices
            const total = dept.totalServices || 1

            const pctCompleted = (completed / total) * 100
            const pctInProgress = (inProgress / total) * 100
            const pctPending = (pending / total) * 100
            const pctDelayed = (delayed / total) * 100

            return (
              <article
                key={dept.departmentType}
                className="overview-dept-card"
                onClick={() =>
                  navigate({
                    to: '/admin',
                    search: { departmentType: dept.departmentType } as any,
                  })
                }
              >
                {/* Top Row: Icon, Title, Head, Delayed Badge */}
                <div className="overview-dept-card-top">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`overview-dept-badge ${visual.bg}`}>
                      {visual.initial}
                    </div>
                    <div className="min-w-0">
                      <h3 className="overview-dept-title truncate">{dept.label}</h3>
                      <p className="overview-dept-head-name truncate">{dept.headName}</p>
                    </div>
                  </div>

                  {delayed > 0 && (
                    <span className="overview-dept-delayed-badge">
                      {numberFormat.format(delayed)} delayed
                    </span>
                  )}
                </div>

                {/* Middle Row: Customers Count & Completion % */}
                <div className="overview-dept-card-counts">
                  <div>
                    <span className="overview-dept-count-number">
                      {numberFormat.format(dept.totalCustomers)}
                    </span>
                    <span className="overview-dept-count-label">customers</span>
                  </div>
                  <span
                    className={`overview-dept-pct ${
                      dept.completionPercent > 50 ? 'text-emerald-600' : 'text-slate-600'
                    }`}
                  >
                    {dept.completionPercent}%
                  </span>
                </div>

                {/* Multi-segment Progress Bar */}
                <div className="overview-dept-bar-track">
                  {pctCompleted > 0 && (
                    <span
                      className="overview-bar-seg bg-emerald-500"
                      style={{ width: `${pctCompleted}%` }}
                      title={`Completed: ${completed}`}
                    />
                  )}
                  {pctInProgress > 0 && (
                    <span
                      className="overview-bar-seg bg-blue-600"
                      style={{ width: `${pctInProgress}%` }}
                      title={`In progress: ${inProgress}`}
                    />
                  )}
                  {pctPending > 0 && (
                    <span
                      className="overview-bar-seg bg-amber-500"
                      style={{ width: `${pctPending}%` }}
                      title={`Pending: ${pending}`}
                    />
                  )}
                  {pctDelayed > 0 && (
                    <span
                      className="overview-bar-seg bg-rose-500"
                      style={{ width: `${pctDelayed}%` }}
                      title={`Delayed: ${delayed}`}
                    />
                  )}
                </div>

                {/* Bottom Row: Micro Legend with Dots */}
                <div className="overview-dept-legend">
                  <span>
                    <i className="overview-dot bg-emerald-500" />
                    {completed} done
                  </span>
                  <span>
                    <i className="overview-dot bg-blue-600" />
                    {inProgress} active
                  </span>
                  <span>
                    <i className="overview-dot bg-amber-500" />
                    {pending} pending
                  </span>
                </div>
              </article>
            )
          })}
          </div>
        )}
      </section>

      {/* 5. DEPARTMENT HEADS ("Where delays are" moved up next to Service status) */}
      <section className="overview-bottom-grid overview-bottom-grid--single">
        {/* Right Widget: Department heads */}
        <article className="overview-widget-card">
          <div className="overview-widget-header">
            <h2 className="overview-section-title">Department heads</h2>
            <span className="overview-section-subtitle">Ranked by completion</span>
          </div>

          <div className="overview-heads-list">
            {totalsQuery.isPending || userCountsQuery.isPending ? (
              <HeadsSkeleton />
            ) : rankedHeads.map((dept, index) => {
              const rank = index + 1
              const rankClass =
                rank === 1
                  ? 'is-gold'
                  : rank === 2
                  ? 'is-blue'
                  : rank === 3
                  ? 'is-cyan'
                  : 'is-slate'

              const pct = dept.completionPercent
              const barColor =
                pct > 60 ? 'bg-emerald-500' : pct > 20 ? 'bg-amber-400' : 'bg-slate-300'

              const isLoggingIn = loggingInEmail === dept.headEmail

              return (
                <div key={dept.departmentType} className="overview-head-row">
                  {/* Rank Badge */}
                  <div className={`overview-rank-badge ${rankClass}`}>{rank}</div>

                  {/* Head Info */}
                  <div className="overview-head-info min-w-0 flex-1">
                    <div className="overview-head-name truncate">{dept.headName}</div>
                    <div className="overview-head-sub truncate">
                      {dept.label} • {dept.userCount == null ? '— users' : `${dept.userCount} users`}
                    </div>
                  </div>

                  {/* Progress & Stat */}
                  <div className="overview-head-stat-group">
                    <div className="overview-head-mini-bar">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="overview-head-pct-label">{pct}% complete</span>
                  </div>

                  {/* Login as Department Head Button */}
                  <button
                    type="button"
                    className="overview-head-login-btn"
                    onClick={() => handleLoginAsHead(dept.headEmail, dept.headName)}
                    title={
                      dept.headEmail
                        ? `Login as ${dept.headName}`
                        : `No email found for ${dept.headName}`
                    }
                    disabled={isLoggingIn || !dept.headEmail}
                    aria-label={`Login as ${dept.headName}`}
                  >
                    {isLoggingIn ? (
                      <RotateCw className="w-4 h-4 text-blue-600 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4 text-blue-600" />
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        </article>
      </section>
    </div>
  )
}
