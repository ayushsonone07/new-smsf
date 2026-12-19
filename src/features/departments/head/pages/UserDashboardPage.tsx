import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSession } from '../../../../app/auth/session'
import { useOnboardingDashboardSummary } from '../../hooks/useOnboardingDashboardSummary'
import { useOnboardingDashboardMembers } from '../../hooks/useOnboardingDashboardMembers'
import { getDepartmentSummary } from '../../../../api/service-flow.api'
import { RecurringDashboardPage } from './RecurringDashboardPage'
import { DashboardHeader } from '../../../../components/head/dashboard/DashboardHeader'
import { OnboardingTrend } from '../../../../components/head/dashboard/OnboardingTrend'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { ErrorState } from '../../../../components/ui/ErrorState'
import type { OnboardingSummaryKpis } from '../../types/onboarding-dashboard.types'
import { useDepartmentColumnPermissions } from '../../../permissions/hooks/useDepartmentColumnPermissions'
import { resolveDeptFromPath, buildDepartmentRoute } from '../utils/routeUtils'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, RotateCw } from 'lucide-react'
import {
  fetchAutomationCount,
  fetchLightAutowebisionCustomers,
} from '../../../../api/autowebsion.api'
import {
  BarList,
  Columns,
  DashCard,
  DashHeader,
  Kpi,
  KpiRow,
  Ring,
  Segmented,
  SplitBar,
  type SplitPart,
} from '../../../../components/dash/Dash'
import { fmt, pct } from '../../../../components/dash/format'
import '../../../../components/head/dashboard/Dashboard.css'
import '../../../../components/head/dashboard/HeadDash.css'

const EMPTY_KPIS: OnboardingSummaryKpis = {
  totalCustomers: 0,
  totalOnboarded: 0,
  totalCompleted: 0,
  totalInProgress: 0,
  totalPending: 0,
  totalDelayed: 0,
  presentUsers: 0,
  absentUsers: 0,
}

interface DateRange {
  startDate?: string
  endDate?: string
  allTime?: boolean
}

/** Local-timezone `YYYY-MM-DD` (UTC slicing would shift the day). */
function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function shiftDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/**
 * Period dropdown → `startDate` / `endDate` of the summary API.
 * "Custom range" has no date picker yet — it falls back to the
 * last 7 days.
 */
function rangeFor(period: string, customRange?: { from: string; to: string }): DateRange {
  const today = new Date()
  const end = toIsoDate(today)

  switch (period) {
    // The header offers "3 days"; it used to fall through to "today" here.
    case 'Last 3 days':
      return {
        startDate: toIsoDate(shiftDays(today, -2)),
        endDate: end,
      }
    case 'Last 7 days':
      return {
        startDate: toIsoDate(shiftDays(today, -6)),
        endDate: end,
      }
    case 'Custom range':
      return customRange?.from && customRange?.to
        ? { startDate: customRange.from, endDate: customRange.to }
        : { startDate: end, endDate: end }
    case 'This month':
      return {
        startDate: toIsoDate(
          new Date(today.getFullYear(), today.getMonth(), 1),
        ),
        endDate: end,
      }
    case 'All time':
      return { allTime: true }
    default:
      return { startDate: end, endDate: end }
  }
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/** "▲ 12.5%" pill, empty string hides the pill. */
function growthLabel(
  current: number,
  previous: number,
): string {
  if (!previous) return ''
  const change = ((current - previous) / previous) * 100
  return `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(1)}%`
}

function AutowebsionUserDashboard({ rawDepartment }: { rawDepartment: string }) {
  const session = getSession()
  const userEmail = session?.user.email || session?.user.username || ''
  const navigate = useNavigate()

  const query = useQuery({
    queryKey: ['userAutomationCount', userEmail],
    queryFn: () => fetchAutomationCount(userEmail),
    enabled: Boolean(userEmail),
  })

  const countData = query.data || []
  const webEntry = countData.find((c) => c.serviceCategory?.toUpperCase() === 'WEBSITE') || {
    serviceCategory: 'WEBSITE',
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
  }
  const autoEntry = countData.find((c) => c.serviceCategory?.toUpperCase() === 'AUTOMATION') || {
    serviceCategory: 'AUTOMATION',
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
  }
  const allEntry = countData.find((c) => c.serviceCategory?.toUpperCase() === 'AUTOWEBSION') || {
    serviceCategory: 'AUTOWEBSION',
    total: webEntry.total + autoEntry.total,
    pending: webEntry.pending + autoEntry.pending,
    inProgress: webEntry.inProgress + autoEntry.inProgress,
    completed: webEntry.completed + autoEntry.completed,
  }

  const hasWebsiteAssigned = webEntry.total > 0 || rawDepartment.toUpperCase().includes('WEBSITE')
  const hasAutomationAssigned = autoEntry.total > 0 || rawDepartment.toUpperCase().includes('AUTOMATION')
  const hasBoth =
    (hasWebsiteAssigned && hasAutomationAssigned) ||
    (!hasWebsiteAssigned && !hasAutomationAssigned && rawDepartment.toUpperCase().includes('AUTOWEB'))

  const [tab, setTab] = useState<'ALL' | 'WEBSITE' | 'AUTOMATION'>(
    hasBoth ? 'ALL' : hasAutomationAssigned ? 'AUTOMATION' : 'WEBSITE',
  )
  const [chartMode, setChartMode] = useState<'bar' | 'realtime'>('bar')

  const userCustomersQuery = useQuery({
    queryKey: ['userAutowebCustomers', tab, userEmail],
    queryFn: () => {
      const dept =
        tab === 'WEBSITE'
          ? 'WEBSITE_DEPARTMENT'
          : tab === 'AUTOMATION'
            ? 'AUTOMATION_DEPARTMENT'
            : undefined
      return fetchLightAutowebisionCustomers({
        page: 0,
        size: 5,
        departmentType: dept,
        assignedUserEmail: userEmail,
      })
    },
    enabled: Boolean(userEmail),
  })

  if (query.isPending) {
    return <LoadingState message="Loading your personal dashboard..." />
  }

  if (query.isError) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        message={query.error.message}
        onRetry={() => {
          void query.refetch()
          void userCustomersQuery.refetch()
        }}
      />
    )
  }

  const activeEntry = tab === 'WEBSITE' ? webEntry : tab === 'AUTOMATION' ? autoEntry : allEntry
  const completionRate = pct(activeEntry.completed, activeEntry.total)
  const refreshing = query.isFetching || userCustomersQuery.isFetching
  // Light "refreshing" state for the sections fed by the counts query.
  const countsDimClass = query.isFetching ? 'hd-busy' : 'hd-idle'
  const scopeLabel = hasBoth ? 'Website & Automation' : hasAutomationAssigned ? 'Automation' : 'Website'

  const partsOf = (entry: typeof activeEntry): SplitPart[] => [
    { key: 'done', label: 'Done', value: entry.completed, tone: 'done' },
    { key: 'active', label: 'In progress', value: entry.inProgress, tone: 'active' },
    { key: 'waiting', label: 'Not started', value: entry.pending, tone: 'waiting' },
  ]
  const serviceRows = hasBoth && tab === 'ALL'
    ? [
        { key: 'web', name: 'Website', entry: webEntry },
        { key: 'auto', name: 'Automation', entry: autoEntry },
      ]
    : [{ key: 'active', name: tab === 'ALL' ? 'Autowebsion' : tab === 'WEBSITE' ? 'Website' : 'Automation', entry: activeEntry }]

  const openList = (list: 'website-customers' | 'automation-customers') => {
    const target = buildDepartmentRoute(list, rawDepartment, 'USER')
    navigate({ to: target as never })
  }

  return (
    <div className="dash-page hd-page">
      <DashHeader title="My dashboard" meta={`${session?.user.name || 'User'} · ${scopeLabel}`}>
        {hasBoth && (
          <Segmented<'ALL' | 'WEBSITE' | 'AUTOMATION'>
            label="Service"
            value={tab}
            onChange={(next) => {
              setTab(next)
              void query.refetch()
            }}
            options={[
              { value: 'ALL', label: `All ${fmt(allEntry.total)}`, title: 'Autowebsion' },
              { value: 'WEBSITE', label: `Website ${fmt(webEntry.total)}` },
              { value: 'AUTOMATION', label: `Automation ${fmt(autoEntry.total)}` },
            ]}
          />
        )}
        <button
          type="button"
          className="dash-icon-btn"
          title="Refresh"
          aria-label="Refresh dashboard data"
          onClick={() => {
            void query.refetch()
            void userCustomersQuery.refetch()
          }}
          disabled={refreshing}
        >
          <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </DashHeader>

      <div className={countsDimClass} aria-busy={query.isFetching}>
        <KpiRow>
          <Kpi label="Customers" value={fmt(activeEntry.total)} />
          <Kpi
            label="Done"
            value={`${completionRate}%`}
            percent={completionRate}
            tone="done"
            note={<><b>{fmt(activeEntry.completed)}</b> customers</>}
          />
          <Kpi
            label="In progress"
            value={fmt(activeEntry.inProgress)}
            percent={pct(activeEntry.inProgress, activeEntry.total)}
            tone="active"
            note={<><b>{pct(activeEntry.inProgress, activeEntry.total)}%</b> of customers</>}
          />
          <Kpi
            label="Not started"
            value={fmt(activeEntry.pending)}
            percent={pct(activeEntry.pending, activeEntry.total)}
            tone="waiting"
            note={<><b>{pct(activeEntry.pending, activeEntry.total)}%</b> of customers</>}
          />
        </KpiRow>
      </div>

      <div className={`dash-grid-2 dash-grid-2--wide-right ${countsDimClass}`} aria-busy={query.isFetching}>
        <DashCard title="Completion">
          <div className="hd-ring-row">
            <Ring percent={completionRate} tone="done" caption="done" />
            <ul className="hd-figures hd-ring-row__side">
              <li><span>Done</span><b>{fmt(activeEntry.completed)}</b></li>
              <li><span>Open</span><b>{fmt(activeEntry.inProgress + activeEntry.pending)}</b></li>
              <li><span>Total</span><b>{fmt(activeEntry.total)}</b></li>
            </ul>
          </div>
        </DashCard>

        <DashCard
          title="By service"
          aside={
            <Segmented<'bar' | 'realtime'>
              label="Chart type"
              value={chartMode}
              onChange={setChartMode}
              options={[
                { value: 'bar', label: 'Split' },
                { value: 'realtime', label: 'Columns' },
              ]}
            />
          }
        >
          {chartMode === 'bar' ? (
            <div className="hd-services">
              {serviceRows.map(({ key, name, entry }) => (
                <div key={key}>
                  <div className="hd-service__head">
                    <span className="hd-service__name">{name}</span>
                    <span className="hd-service__meta">
                      <b>{pct(entry.completed, entry.total)}%</b> done · {fmt(entry.total)} total
                    </span>
                  </div>
                  <SplitBar parts={partsOf(entry)} />
                </div>
              ))}
            </div>
          ) : (
            <Columns
              tone="brand"
              items={[
                { key: 'done', label: 'Done', value: activeEntry.completed },
                { key: 'active', label: 'In progress', value: activeEntry.inProgress },
                { key: 'waiting', label: 'Not started', value: activeEntry.pending },
              ]}
            />
          )}
        </DashCard>
      </div>

      {(hasWebsiteAssigned || hasAutomationAssigned) && (
        <div className="hd-links">
          {hasWebsiteAssigned && (
            <button type="button" className="hd-link" onClick={() => openList('website-customers')}>
              <span className="hd-link__text">
                <span className="hd-link__title">Website customers</span>
                <span className="hd-link__sub">{fmt(webEntry.total)} assigned</span>
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {hasAutomationAssigned && (
            <button type="button" className="hd-link" onClick={() => openList('automation-customers')}>
              <span className="hd-link__text">
                <span className="hd-link__title">Automation customers</span>
                <span className="hd-link__sub">{fmt(autoEntry.total)} assigned</span>
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Personal dashboard of a logged-in department USER — routes between
 * Autowebsion / Website / Automation personal dashboard and standard dashboard.
 */
export function UserDashboardPage() {
  const session = getSession()
  const deptFromUrl = typeof window !== 'undefined' ? resolveDeptFromPath(window.location.pathname) : null
  const rawDepartment = session?.user.departmentType || deptFromUrl || ''
  const isAutowebsion = Boolean(
    rawDepartment && (
      rawDepartment.toUpperCase().includes('AUTOWEB') ||
      rawDepartment.toUpperCase().includes('WEBSITE') ||
      rawDepartment.toUpperCase().includes('AUTOMATION')
    ) ||
    (typeof window !== 'undefined' && (
      window.location.pathname.includes('autoweb') ||
      window.location.pathname.includes('website') ||
      window.location.pathname.includes('automation')
    ))
  )

  const isRecurring = Boolean(rawDepartment && rawDepartment.toUpperCase().includes('RECURRING')) || (typeof window !== 'undefined' && window.location.pathname.includes('recurring'))
  if (isRecurring) {
    return <RecurringDashboardPage />
  }
  if (isAutowebsion) {
    return <AutowebsionUserDashboard rawDepartment={rawDepartment} />
  }

  return <StandardUserDashboard rawDepartment={rawDepartment} />
}

function StandardUserDashboard({ rawDepartment }: { rawDepartment: string }) {
  const [datePeriod, setDatePeriod] = useState('Today')
  const [customRange, setCustomRange] = useState({ from: '', to: '' })
  const session = getSession()
  const name = session?.user.name
  const isGoogle =
    rawDepartment.toUpperCase().includes('GOOGLE') ||
    (typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/google-user') ||
        window.location.pathname.startsWith('/google')))

  const range = useMemo(
    () => rangeFor(datePeriod, customRange),
    [datePeriod, customRange],
  )
  const summaryParams = useMemo(
    () => ({
      department: 'ONBOARDING_DEPARTMENT',
      startDate: range.startDate,
      endDate: range.endDate,
      allTime: range.allTime,
    }),
    [range],
  )
  const query = useOnboardingDashboardSummary(summaryParams, { enabled: !isGoogle })

  const membersParams = useMemo(
    () => ({
      department: 'ONBOARDING_DEPARTMENT',
      page: 0,
      size: 10,
      startDate: range.startDate,
      endDate: range.endDate,
      allTime: range.allTime,
    }),
    [range],
  )
  const membersQuery = useOnboardingDashboardMembers(membersParams, { enabled: !isGoogle })

  const googleQuery = useQuery({
    queryKey: ['department-summary', range.startDate, range.endDate, range.allTime],
    queryFn: () =>
      getDepartmentSummary({
        startDate: range.allTime ? undefined : (range.startDate ? `${range.startDate}T00:00:00` : undefined),
        endDate: range.allTime ? undefined : (range.endDate ? `${range.endDate}T23:59:59` : undefined),
      }),
    enabled: isGoogle,
  })

  const { isColumnEnabled, refetch: refetchPermissions } =
    useDepartmentColumnPermissions(isGoogle ? 'GOOGLE_DEPARTMENT' : 'ONBOARDING_DEPARTMENT')
  const isStatusVisible = isColumnEnabled('Status')

  if (isGoogle) {
    if (googleQuery.isPending) {
      return <LoadingState message="Loading your dashboard..." />
    }
    if (googleQuery.isError) {
      return (
        <ErrorState
          title="Unable to load dashboard"
          message={googleQuery.error.message}
          onRetry={() => {
            void googleQuery.refetch()
          }}
        />
      )
    }
  } else {
    if (query.isPending || membersQuery.isPending) {
      return <LoadingState message="Loading your dashboard..." />
    }
    if (query.isError) {
      return (
        <ErrorState
          title="Unable to load dashboard"
          message={query.error.message}
          onRetry={() => {
            void query.refetch()
            void membersQuery.refetch()
            void refetchPermissions()
          }}
        />
      )
    }
  }

  const summary = query.data
  const googleSummary = googleQuery.data

  const kpis: OnboardingSummaryKpis = isGoogle
    ? {
        totalCustomers: googleSummary?.totalCustomers ?? 0,
        totalOnboarded: googleSummary?.completedServices ?? 0,
        totalCompleted: googleSummary?.completedServices ?? 0,
        totalInProgress: googleSummary?.inProgressServices ?? 0,
        totalPending: googleSummary?.pendingServices ?? 0,
        totalDelayed: googleSummary?.followUps ?? 0,
        // Was `?? 1`: a made-up "1 present day" when the API sent nothing.
        presentUsers: googleSummary?.presentUsers ?? 0,
        absentUsers: googleSummary?.absentUsers ?? 0,
      }
    : (summary?.kpis ?? EMPTY_KPIS)

  const trend = summary?.trend
  const target = isGoogle
    ? {
        target: googleSummary?.target ?? 0,
        achieved: googleSummary?.completedServices ?? 0,
        remaining: Math.max(0, (googleSummary?.target ?? 0) - (googleSummary?.completedServices ?? 0)),
        percentage:
          (googleSummary?.target ?? 0) > 0
            ? Math.round(
                ((googleSummary?.completedServices ?? 0) / (googleSummary?.target ?? 1)) * 100,
              )
            : 0,
      }
    : summary?.teamTarget

  // Parts of one whole. Onboarding: one status per customer (late is not a separate
  // part: a late customer is also in one of the statuses). Google: services, with
  // follow-ups as their own status.
  const done = kpis.totalCompleted
  const inProgress = kpis.totalInProgress
  const notStarted = kpis.totalPending
  const followUps = isGoogle ? (googleSummary?.followUps ?? 0) : 0
  const statusSum = done + inProgress + notStarted + followUps
  const whole = isGoogle ? statusSum : Math.max(kpis.totalCustomers, statusSum)
  const other = whole - statusSum
  const late = isGoogle ? 0 : (summary?.totalDelayed ?? kpis.totalDelayed)
  const donePct = pct(done, whole)
  const latePct = pct(late, whole)
  const unit = isGoogle ? 'services' : 'customers'
  const days = kpis.presentUsers + kpis.absentUsers
  const presentPct = pct(kpis.presentUsers, days)

  const statusParts: SplitPart[] = [
    { key: 'done', label: 'Done', value: done, tone: 'done' },
    { key: 'active', label: 'In progress', value: inProgress, tone: 'active' },
    { key: 'waiting', label: 'Not started', value: notStarted, tone: 'waiting' },
    ...(isGoogle ? [{ key: 'follow', label: 'Follow-up', value: followUps, tone: 'muted' as const }] : []),
    ...(other > 0 ? [{ key: 'other', label: 'Other', value: other, tone: 'muted' as const }] : []),
  ]

  const delay = summary?.delayBreakdown
  const delayRows = [
    { key: 'client', label: 'Client', value: delay?.clientSide?.count ?? 0 },
    { key: 'ours', label: 'Our side', value: delay?.ourSide?.count ?? 0 },
    { key: 'tech', label: 'Tech / other team', value: delay?.techOtherDepartment?.count ?? 0 },
  ]
  const delayTotal = sum(delayRows.map((row) => row.value))
  // Google has no delay split; the old card showed an invented 60 / 40 split there.
  const showDelay = !isGoogle && delay?.available !== false && delayTotal > 0

  const newTotal = isGoogle ? 0 : sum(trend?.newCustomers ?? [])
  const previousTotal = isGoogle ? 0 : sum(trend?.previousPeriod ?? [])
  const growth = growthLabel(newTotal, previousTotal)

  const activeDays = (summary?.mostActiveDay ?? []).map((item) => ({
    key: item.day,
    label: item.day,
    value: item.count,
  }))
  const busiestDay = activeDays.reduce<{ label: string; value: number } | null>(
    (best, d) => (d.value > 0 && (!best || d.value > best.value) ? d : best),
    null,
  )

  const dailyDone = (googleSummary?.dailyCompletedServices ?? []).slice(-14).map((d, idx) => {
    const date = new Date(d.date)
    return {
      key: `${d.date}-${idx}`,
      label: Number.isNaN(date.getTime())
        ? String(d.date)
        : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      value: d.completedCount ?? 0,
    }
  })

  function handleRefresh() {
    if (isGoogle) {
      void googleQuery.refetch()
    } else {
      void query.refetch()
      void membersQuery.refetch()
      void refetchPermissions()
    }
  }

  // Light "refreshing" state for the sections fed by the summary query.
  const summaryFetching = isGoogle ? googleQuery.isFetching : query.isFetching
  const summaryDimClass = summaryFetching ? 'hd-busy' : 'hd-idle'
  const caption = isGoogle ? undefined : summary?.period?.caption

  const targetValue = target?.target ?? 0
  const targetAchieved = target?.achieved ?? 0
  const targetRemaining = target?.remaining ?? Math.max(0, targetValue - targetAchieved)
  const targetPct = Math.round(target?.percentage ?? 0)

  const targetCard = (
    <DashCard title="My target">
      {targetValue > 0 ? (
        <div className="hd-ring-row">
          <Ring percent={targetPct} tone={targetPct >= 100 ? 'done' : 'active'} caption="achieved" />
          <ul className="hd-figures hd-ring-row__side">
            <li><span>Target</span><b>{fmt(targetValue)}</b></li>
            <li><span>Achieved</span><b>{fmt(targetAchieved)}</b></li>
            <li><span>Remaining</span><b>{fmt(targetRemaining)}</b></li>
          </ul>
        </div>
      ) : (
        <p className="hd-note">
          No target set · <b>{fmt(targetAchieved)}</b> achieved
        </p>
      )}
    </DashCard>
  )

  return (
    <div className="dash-page hd-page">
      <DashboardHeader
        title="My dashboard"
        subtitle={
          caption
            ? [name, datePeriod === 'Custom range' ? 'Custom' : datePeriod, caption].filter(Boolean).join(' · ')
            : undefined
        }
        datePeriod={datePeriod}
        onDatePeriodChange={setDatePeriod}
        customDateFrom={customRange.from}
        customDateTo={customRange.to}
        onCustomDateRangeChange={(from, to) => setCustomRange({ from, to })}
        onRefresh={handleRefresh}
        refreshing={summaryFetching}
      />

      <div className={summaryDimClass} aria-busy={summaryFetching}>
        <KpiRow min={150}>
          <Kpi
            label="Customers"
            value={fmt(kpis.totalCustomers)}
            note={isGoogle ? <><b>{fmt(googleSummary?.totalServices ?? whole)}</b> services</> : undefined}
          />
          <Kpi
            label="Done"
            value={`${donePct}%`}
            percent={donePct}
            tone="done"
            note={<><b>{fmt(done)}</b> {unit}</>}
          />
          <Kpi
            label="In progress"
            value={fmt(inProgress)}
            percent={pct(inProgress, whole)}
            tone="active"
            note={<><b>{pct(inProgress, whole)}%</b> of {unit}</>}
          />
          <Kpi
            label="Not started"
            value={fmt(notStarted)}
            percent={pct(notStarted, whole)}
            tone="waiting"
            note={<><b>{pct(notStarted, whole)}%</b> of {unit}</>}
          />
          {isGoogle ? (
            <Kpi
              label="Follow-ups"
              value={fmt(followUps)}
              percent={pct(followUps, whole)}
              tone="muted"
              note={<><b>{pct(followUps, whole)}%</b> of {unit}</>}
            />
          ) : (
            <Kpi
              label="Late"
              value={`${latePct}%`}
              percent={latePct}
              tone="late"
              note={<><b>{fmt(late)}</b> {unit}</>}
            />
          )}
          {days > 0 ? (
            <Kpi
              label="Present days"
              value={`${presentPct}%`}
              percent={presentPct}
              tone="done"
              note={<><b>{fmt(kpis.presentUsers)}</b> of {fmt(days)} days</>}
            />
          ) : null}
        </KpiRow>
      </div>

      <div className={`${isStatusVisible ? 'dash-grid-2 ' : ''}${summaryDimClass}`} aria-busy={summaryFetching}>
        {isStatusVisible && (
          <DashCard title="Work status">
            <div className="hd-ring-row">
              <Ring percent={donePct} tone="done" caption="done" />
              <div className="hd-ring-row__side">
                <SplitBar parts={statusParts} size="lg" />
              </div>
            </div>
          </DashCard>
        )}
        {targetCard}
      </div>

      {isGoogle ? (
        dailyDone.length > 0 ? (
          <div className={summaryDimClass} aria-busy={summaryFetching}>
            <DashCard title="Done per day">
              <Columns items={dailyDone} tone="done" />
            </DashCard>
          </div>
        ) : null
      ) : (
        <div className={`dash-grid-2 dash-grid-2--wide-left ${summaryDimClass}`} aria-busy={summaryFetching}>
          <OnboardingTrend
            growth={growth}
            labels={trend?.labels}
            newCustomers={trend?.newCustomers}
            completed={trend?.completed}
            previousPeriod={trend?.previousPeriod}
          />
          <DashCard
            title="Most active day"
            aside={busiestDay ? <span><b>{busiestDay.label}</b> · {fmt(busiestDay.value)} done</span> : null}
          >
            {activeDays.length > 0 ? (
              <Columns items={activeDays} tone="done" />
            ) : (
              <p className="dash-empty">No activity in this range</p>
            )}
          </DashCard>
        </div>
      )}

      {showDelay && (
        <div className={`dash-grid-2 ${summaryDimClass}`} aria-busy={summaryFetching}>
          <DashCard title="Late: whose side" aside={<span><b>{fmt(late)}</b> late</span>}>
            <BarList
              rows={delayRows.map((row) => ({
                ...row,
                tone: 'late' as const,
                hint: `${pct(row.value, delayTotal)}%`,
              }))}
            />
          </DashCard>
        </div>
      )}
    </div>
  )
}
