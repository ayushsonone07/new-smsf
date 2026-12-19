import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { RotateCw, Maximize2, LogIn } from 'lucide-react'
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

      <KpiRow>
        <Kpi
          label="Customers"
          value={fmt(totals?.totalCustomers)}
          note={`${fmt(totalServices)} services`}
          loading={loading}
        />
        <Kpi
          label="Done"
          value={`${completedPercent}%`}
          percent={completedPercent}
          tone="done"
          note={<><b>{fmt(totals?.completedServices)}</b> services</>}
          loading={loading}
        />
        <Kpi
          label="Open"
          value={fmt(open)}
          percent={pct(open, totalServices)}
          tone="active"
          note={<><b>{fmt(totals?.inProgressServices)}</b> in progress · <b>{fmt(totals?.pendingServices)}</b> not started</>}
          loading={loading}
        />
        <Kpi
          label="Late"
          value={`${latePercentOfOpen}%`}
          percent={latePercentOfOpen}
          tone="late"
          note={<><b>{fmt(totals?.delayedServices)}</b> open over 3 days</>}
          loading={loading}
        />
      </KpiRow>

      <div className="dash-grid-2 dash-grid-2--wide-right">
        <DashCard title="Work status">
          <div className="overview-status">
            <Ring percent={completedPercent} tone="done" caption="done" loading={loading} />
            <div className="overview-status__split">
              <SplitBar parts={statusParts} size="lg" />
            </div>
          </div>
        </DashCard>

        <DashCard title="Late work" aside={<span>% of each team's open work</span>}>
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
