import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DashboardHeader } from '../../../../components/head/dashboard/DashboardHeader'
import { OnboardingTrend } from '../../../../components/head/dashboard/OnboardingTrend'
import {
  TeamTargetPerformance,
  type TeamMemberPerformance,
} from '../../../../components/head/dashboard/TeamTargetPerformance'
import {
  MemberDetailsModal,
  type MemberWorkItem,
} from '../../../../components/head/dashboard/MemberDetailsModal'
import '../../../../components/head/dashboard/Dashboard.css'
import '../../../../components/head/dashboard/HeadDash.css'
import {
  BarList,
  Columns,
  DashCard,
  Kpi,
  KpiRow,
  Ring,
  Segmented,
  SplitBar,
  type SplitPart,
} from '../../../../components/dash/Dash'
import { fmt, pct } from '../../../../components/dash/format'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { ErrorState } from '../../../../components/ui/ErrorState'
import { useDepartmentColumnPermissions } from '../../../permissions/hooks/useDepartmentColumnPermissions'
import { getSession } from '../../../../app/auth/session'
import { resolveDeptFromPath } from '../utils/routeUtils'
import { UserDashboardPage } from './UserDashboardPage'
import { RecurringDashboardPage } from './RecurringDashboardPage'
import { useOnboardingDashboardSummary } from '../../hooks/useOnboardingDashboardSummary'
import { useInfiniteOnboardingDashboardMembers } from '../../hooks/useOnboardingDashboardMembers'
import { useInfiniteMemberDetails } from '../../hooks/useMemberDetails'
import {
  type OnboardingSummaryParams,
} from '../../../../api/onboarding-dashboard.api'
import { fetchLightAutowebisionCustomers } from '../../../../api/autowebsion.api'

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

function rangeFor(period: string, customRange?: { from: string; to: string }): {
  startDate?: string
  endDate?: string
  allTime?: boolean
} {
  const today = new Date()
  const end = toIsoDate(today)

  switch (period) {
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

function departmentLabel(departmentType: string): string {
  return departmentType
    .replace(/_DEPARTMENT$/i, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) + ' Department'
}

const AUTOWEBSION_HEAD_TABS = [
  { key: 'AUTOWEBSION_DEPARTMENT', label: 'Autowebsion' },
  { key: 'AUTOMATION_DEPARTMENT', label: 'Automation' },
  { key: 'WEBSITE_DEPARTMENT', label: 'Website' },
] as const

function AutowebsionMergedHeadDashboard({ rawDepartment }: { rawDepartment: string }) {
  const session = getSession()
  const userDept = session?.user.departmentType || rawDepartment || 'AUTOWEBSION_DEPARTMENT'
  const ownDept =
    AUTOWEBSION_HEAD_TABS.find((t) => t.key.toUpperCase() === userDept.toUpperCase())?.key ||
    'AUTOWEBSION_DEPARTMENT'

  const [selectedDept, setSelectedDept] = useState<string>(ownDept)

  return (
    <div className="dash-page">
      {/* Scope switcher: Autowebsion | Automation | Website */}
      <div className="hd-switcher">
        <Segmented<string>
          label="Department"
          value={selectedDept}
          onChange={setSelectedDept}
          options={AUTOWEBSION_HEAD_TABS.map((tab) => ({ value: tab.key, label: tab.label }))}
        />
      </div>

      {/* key forces a fresh API fetch per department */}
      <HeadDashboard key={selectedDept} overrideDepartment={selectedDept} />
    </div>
  )
}

export function DashboardPage() {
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

  if (session?.user.role === 'USER') {
    return <UserDashboardPage />
  }

  const isRecurring = Boolean(rawDepartment && rawDepartment.toUpperCase().includes('RECURRING')) || (typeof window !== 'undefined' && window.location.pathname.includes('recurring'))
  if (isRecurring) {
    return <RecurringDashboardPage />
  }
  if (isAutowebsion) {
    return <AutowebsionMergedHeadDashboard rawDepartment={rawDepartment} />
  }

  return <HeadDashboard />
}

function HeadDashboard({ overrideDepartment }: { overrideDepartment?: string } = {}) {
  const session = getSession()
  const deptFromUrl = typeof window !== 'undefined' ? resolveDeptFromPath(window.location.pathname) : null
  const rawDepartment = overrideDepartment || session?.user.departmentType || deptFromUrl || ''
  const isGoogle =
    rawDepartment.toUpperCase().includes('GOOGLE') ||
    (typeof window !== 'undefined' && (
      window.location.pathname.startsWith('/google-head') ||
      window.location.pathname.startsWith('/google')
    ))
  const currentDepartment = isGoogle ? 'GOOGLE_DEPARTMENT' : (rawDepartment || 'ONBOARDING_DEPARTMENT')

  const [selectedMember, setSelectedMember] =
    useState<TeamMemberPerformance | null>(null)
  const [datePeriod, setDatePeriod] = useState('Today')
  const [customRange, setCustomRange] = useState({ from: '', to: '' })
  const [rankBy, setRankBy] = useState<'done' | 'assigned'>('done')
  const department = currentDepartment
  const memberReportRange = useMemo(() => rangeFor('Last 7 days'), [])
  const selectedMemberQuery = useInfiniteMemberDetails({
    userId: selectedMember?.id ?? 0,
    department,
    startDate: memberReportRange.startDate
      ? `${memberReportRange.startDate}T00:00:00`
      : undefined,
    endDate: memberReportRange.endDate
      ? `${memberReportRange.endDate}T23:59:59`
      : undefined,
    size: 10,
  })

  const selectedMemberWorkItems = useMemo<MemberWorkItem[]>(
    () =>
      (selectedMemberQuery.data?.pages.flatMap((page) => page.customers ?? []) ?? []).map((customer, index) => {
        const rawStatus = String(customer.status ?? 'PENDING').toUpperCase()
        const status: MemberWorkItem['status'] =
          rawStatus === 'COMPLETED'
            ? 'Completed'
            : rawStatus === 'IN_PROGRESS' || rawStatus === 'IN PROGRESS'
              ? 'In progress'
              : 'Pending'
        const rawDelaySide = String(customer.delaySide ?? '').toUpperCase()
        const delaySide: MemberWorkItem['delaySide'] =
          rawDelaySide === 'CLIENT' || rawDelaySide === 'OURS' || rawDelaySide === 'TECH'
            ? rawDelaySide
            : undefined

        return {
          id: String(customer.customerId ?? index),
          customerName:
            customer.customerName ||
            customer.ownerName ||
            `Customer #${customer.customerId ?? index + 1}`,
          contactAndCity: [
            customer.ownerName,
            customer.email,
            customer.phone,
            customer.city,
          ]
            .filter(Boolean)
            .join(' · '),
          status,
          delayDays: customer.delayDays ?? 0,
          delaySide,
          reason: customer.delayReason,
          remark: customer.remark || 'No remark added',
        }
      }),
    [selectedMemberQuery.data?.pages],
  )

  const range = useMemo(
    () => rangeFor(datePeriod, customRange),
    [datePeriod, customRange],
  )

  const summaryParams: OnboardingSummaryParams = useMemo(
    () => ({
      department,
      startDate: range.startDate,
      endDate: range.endDate,
      allTime: range.allTime,
    }),
    [range, currentDepartment],
  )

  const summaryQuery = useOnboardingDashboardSummary(summaryParams)
  const isAutowebsionScope = AUTOWEBSION_HEAD_TABS.some(
    (tab) => tab.key === currentDepartment,
  )
  const completedCountQuery = useQuery({
    queryKey: [
      'autowebisionDashboardCompletedCount',
      currentDepartment,
      range.startDate,
      range.endDate,
      range.allTime,
    ],
    queryFn: () =>
      fetchLightAutowebisionCustomers({
        page: 0,
        size: 10,
        status: 'COMPLETED',
        departmentType: currentDepartment,
        startDate: range.allTime ? undefined : range.startDate,
        endDate: range.allTime ? undefined : range.endDate,
      }),
    enabled: isAutowebsionScope,
    staleTime: 20_000,
  })

  const membersParams = useMemo(
    () => ({
      department: currentDepartment,
      size: 10,
      startDate: range.startDate,
      endDate: range.endDate,
      allTime: range.allTime,
    }),
    [range, department],
  )

  const infiniteMembersQuery = useInfiniteOnboardingDashboardMembers(membersParams)
  const {
    hasNextPage: membersHasNextPage,
    isFetchingNextPage: membersIsFetchingNextPage,
    fetchNextPage: fetchMoreMembers,
  } = infiniteMembersQuery
  const { refetch: refetchPermissions } =
    useDepartmentColumnPermissions(currentDepartment)

  const handleLoadMoreMembers = useCallback(() => {
    if (membersHasNextPage && !membersIsFetchingNextPage) {
      void fetchMoreMembers()
    }
  }, [membersHasNextPage, membersIsFetchingNextPage, fetchMoreMembers])

  function handleRefresh() {
    summaryQuery.refetch()
    if (isAutowebsionScope) completedCountQuery.refetch()
    infiniteMembersQuery.refetch()
    refetchPermissions()
  }

  // Team performance table refresh: reloads only the members list.
  function handleRefreshMembers() {
    return infiniteMembersQuery.refetch()
  }

  // Light "refreshing" state for sections fed by each query (initial load shows LoadingState).
  const summaryRefreshClass = summaryQuery.isFetching ? 'hd-busy' : 'hd-idle'
  const membersRefreshing =
    infiniteMembersQuery.isFetching && !infiniteMembersQuery.isFetchingNextPage
  const membersRefreshClass = membersRefreshing ? 'hd-busy' : 'hd-idle'

  // All dashboard totals and chart data come from the shared summary endpoint.
  const mergedKpis = {
    totalCustomers: summaryQuery.data?.kpis?.totalCustomers ?? 0,
    totalOnboarded: summaryQuery.data?.kpis?.totalOnboarded ?? 0,
    totalCompleted: isAutowebsionScope
      ? (completedCountQuery.data?.totalElements ?? summaryQuery.data?.kpis?.totalCompleted ?? 0)
      : (summaryQuery.data?.kpis?.totalCompleted ?? 0),
    totalInProgress: summaryQuery.data?.kpis?.totalInProgress ?? 0,
    totalPending: summaryQuery.data?.kpis?.totalPending ?? 0,
    totalDelayed: summaryQuery.data?.kpis?.totalDelayed ?? 0,
    presentUsers: summaryQuery.data?.kpis?.presentUsers ?? 0,
    absentUsers: summaryQuery.data?.kpis?.absentUsers ?? 0,
  }

  const teamMembers = useMemo<TeamMemberPerformance[]>(() => {
    const rawPages = infiniteMembersQuery.data?.pages ?? []
    const allMembers: typeof rawPages[0]['teamMembers'] = []
    const seen = new Set<string>()

    for (const page of rawPages) {
      for (const m of page.teamMembers ?? []) {
        const key = String(m.userId ?? m.email ?? m.name)
        if (!seen.has(key)) {
          seen.add(key)
          allMembers.push(m)
        }
      }
    }

    const sourceList = allMembers.length > 0 ? allMembers : null

    if (sourceList) {
      return sourceList.map((m) => {
        const target = m.target ?? 0
        const completed = m.completed ?? 0
        const isPresent =
          m.attendance === 'Present' || (m.presentDays ?? 0) > 0

        return {
          id: String(m.userId ?? m.email ?? m.name),
          name: m.name || m.email,
          email: m.email,
          allTimeCustomers: m.allTimeCustomers ?? 0,
          attendance: isPresent ? 'Present' : 'Absent',
          presentDays: m.presentDays ?? (isPresent ? 1 : 0),
          absentDays: m.absentDays ?? (isPresent ? 0 : 1),
          assigned: m.assigned ?? 0,
          completed,
          delayed: m.delayed ?? 0,
          target,
          // With no target the old fallback showed 100%; the table now shows "No target".
          achievedPercent: Math.round(
            m.achievedPercentage ??
              (target > 0 ? (completed / target) * 100 : 0),
          ),
        }
      })
    }
    return []
  }, [infiniteMembersQuery.data])

  const totalMembers = infiniteMembersQuery.data?.pages?.[0]?.totalMembers

  // Top performers: top 5 by done (or by assigned), share of the loaded team's total.
  const rankedMembers = useMemo(() => {
    const valueOf = (m: TeamMemberPerformance) => (rankBy === 'done' ? m.completed : m.assigned)
    const teamTotal = teamMembers.reduce((total, m) => total + (valueOf(m) || 0), 0)
    return {
      teamTotal,
      rows: [...teamMembers]
        .filter((m) => valueOf(m) > 0)
        .sort((a, b) => valueOf(b) - valueOf(a))
        .slice(0, 5),
      valueOf,
    }
  }, [teamMembers, rankBy])

  if (summaryQuery.isPending || infiniteMembersQuery.isPending) {
    return <LoadingState message="Loading dashboard..." />
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        message={summaryQuery.error.message}
        onRetry={handleRefresh}
      />
    )
  }



  const summary = summaryQuery.data
  const activeDays = (summary?.mostActiveDay ?? []).map((d) => ({
    key: d.day,
    label: d.day,
    value: d.count,
  }))
  const busiestDay = activeDays.reduce<{ label: string; value: number } | null>(
    (best, d) => (d.value > 0 && (!best || d.value > best.value) ? d : best),
    null,
  )

  const delayBreakdown = summary?.delayBreakdown
  const teamTarget = summary?.teamTarget
  const hasDelayBreakdown =
    delayBreakdown?.available !== false &&
    Boolean(
      delayBreakdown?.clientSide?.count ||
      delayBreakdown?.ourSide?.count ||
      delayBreakdown?.techOtherDepartment?.count,
    )

  // Status parts of one whole. Every customer has one status (done / in progress /
  // not started / other), so the parts add up to the customer count. Late is NOT a
  // separate part: a late customer is also in one of the statuses above.
  const done = mergedKpis.totalCompleted
  const inProgress = mergedKpis.totalInProgress
  const notStarted = mergedKpis.totalPending
  const statusSum = done + inProgress + notStarted
  const whole = Math.max(mergedKpis.totalCustomers, statusSum)
  const other = whole - statusSum
  const late = summary?.totalDelayed ?? mergedKpis.totalDelayed
  const donePct = pct(done, whole)
  const latePct = pct(late, whole)
  // The summary sometimes sends 0 present and 0 absent while the team list below has people.
  // Then count from the loaded team list, so the tile and the "present / absent" badges agree.
  const summaryTeam = mergedKpis.presentUsers + mergedKpis.absentUsers
  const listPresent = teamMembers.filter((m) => m.attendance === 'Present').length
  const presentUsers = summaryTeam > 0 ? mergedKpis.presentUsers : listPresent
  const absentUsers = summaryTeam > 0 ? mergedKpis.absentUsers : teamMembers.length - listPresent
  const teamSize = presentUsers + absentUsers
  const presentPct = pct(presentUsers, teamSize)

  const statusParts: SplitPart[] = [
    { key: 'done', label: 'Done', value: done, tone: 'done' },
    { key: 'active', label: 'In progress', value: inProgress, tone: 'active' },
    { key: 'waiting', label: 'Not started', value: notStarted, tone: 'waiting' },
    ...(other > 0 ? [{ key: 'other', label: 'Other', value: other, tone: 'muted' as const }] : []),
  ]

  const periodCaption = summary?.period?.caption
  const headerMeta = periodCaption
    ? `${datePeriod === 'Custom range' ? 'Custom' : datePeriod} · ${periodCaption}`
    : undefined

  const targetValue = teamTarget?.target ?? 0
  const targetAchieved = teamTarget?.achieved ?? 0
  const targetRemaining = teamTarget?.remaining ?? Math.max(0, targetValue - targetAchieved)
  const targetPct = Math.round(
    teamTarget?.percentage ?? (targetValue > 0 ? (targetAchieved / targetValue) * 100 : 0),
  )

  const topCard = (
    <DashCard
      title="Top performers"
      aside={
        <Segmented<'done' | 'assigned'>
          label="Rank by"
          value={rankBy}
          onChange={setRankBy}
          options={[
            { value: 'done', label: 'Done' },
            { value: 'assigned', label: 'Assigned' },
          ]}
        />
      }
    >
      <BarList
        empty="No work in this range"
        rows={rankedMembers.rows.map((m) => ({
          key: m.id,
          label: m.name,
          value: rankedMembers.valueOf(m),
          // Done: the member's own done rate (done of assigned). Assigned: share of the team's work.
          hint:
            rankBy === 'done'
              ? `${pct(m.completed, m.assigned)}% done`
              : `${pct(rankedMembers.valueOf(m), rankedMembers.teamTotal)}% of team`,
          tone: rankBy === 'done' ? 'done' : 'brand',
          onClick: () => setSelectedMember(m),
        }))}
      />
    </DashCard>
  )

  return (
    <div className="dash-page hd-page">
      <DashboardHeader
        title={departmentLabel(currentDepartment)}
        subtitle={headerMeta}
        datePeriod={datePeriod}
        onDatePeriodChange={setDatePeriod}
        customDateFrom={customRange.from}
        customDateTo={customRange.to}
        onCustomDateRangeChange={(from, to) => setCustomRange({ from, to })}
        onRefresh={handleRefresh}
        refreshing={summaryQuery.isFetching && !summaryQuery.isPending}
      />

      <div className={summaryRefreshClass} aria-busy={summaryQuery.isFetching}>
        <KpiRow min={150}>
          <Kpi label="Customers" value={fmt(whole)} />
          <Kpi
            label="Done"
            value={`${donePct}%`}
            percent={donePct}
            tone="done"
            note={<><b>{fmt(done)}</b> customers</>}
          />
          <Kpi
            label="In progress"
            value={fmt(inProgress)}
            percent={pct(inProgress, whole)}
            tone="active"
            note={<><b>{pct(inProgress, whole)}%</b> of customers</>}
          />
          <Kpi
            label="Not started"
            value={fmt(notStarted)}
            percent={pct(notStarted, whole)}
            tone="waiting"
            note={<><b>{pct(notStarted, whole)}%</b> of customers</>}
          />
          <Kpi
            label="Late"
            value={`${latePct}%`}
            percent={latePct}
            tone="late"
            note={<><b>{fmt(late)}</b> customers</>}
          />
          <Kpi
            label="Team present"
            value={`${presentPct}%`}
            percent={presentPct}
            tone="done"
            note={<><b>{fmt(presentUsers)}</b> of {fmt(teamSize)} · <b>{fmt(absentUsers)}</b> absent</>}
          />
        </KpiRow>
      </div>

      <div className={`dash-grid-2 ${summaryRefreshClass}`} aria-busy={summaryQuery.isFetching}>
        <DashCard title="Work status">
          <div className="hd-ring-row">
            <Ring percent={donePct} tone="done" caption="done" />
            <div className="hd-ring-row__side">
              <SplitBar parts={statusParts} size="lg" />
            </div>
          </div>
        </DashCard>

        <DashCard title="Team target">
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
      </div>

      <div className={`dash-grid-2 dash-grid-2--wide-left ${summaryRefreshClass}`} aria-busy={summaryQuery.isFetching}>
        <OnboardingTrend
          labels={summary?.trend?.labels}
          newCustomers={summary?.trend?.newCustomers}
          completed={summary?.trend?.completed}
          previousPeriod={summary?.trend?.previousPeriod}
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

      <div className={membersRefreshClass} aria-busy={membersRefreshing}>
        <TeamTargetPerformance
          members={teamMembers}
          onSelectMember={setSelectedMember}
          onRefresh={handleRefreshMembers}
          refreshing={membersRefreshing}
          hasNextPage={Boolean(infiniteMembersQuery.hasNextPage)}
          isFetchingNextPage={Boolean(infiniteMembersQuery.isFetchingNextPage)}
          onLoadMore={handleLoadMoreMembers}
          totalMembers={totalMembers}
        />
      </div>

      {hasDelayBreakdown ? (
        <div className="dash-grid-2">
          {topCard}
          <DashCard title="Late: whose side" aside={<span><b>{fmt(late)}</b> late</span>}>
            <BarList
              rows={[
                { key: 'client', label: 'Client', value: delayBreakdown?.clientSide?.count ?? 0 },
                { key: 'ours', label: 'Our side', value: delayBreakdown?.ourSide?.count ?? 0 },
                { key: 'tech', label: 'Tech / other team', value: delayBreakdown?.techOtherDepartment?.count ?? 0 },
              ].map((row) => ({
                ...row,
                tone: 'late' as const,
                hint: `${pct(row.value, (delayBreakdown?.clientSide?.count ?? 0) + (delayBreakdown?.ourSide?.count ?? 0) + (delayBreakdown?.techOtherDepartment?.count ?? 0))}%`,
              }))}
            />
          </DashCard>
        </div>
      ) : (
        topCard
      )}

      <MemberDetailsModal
        member={selectedMember}
        workItems={selectedMemberWorkItems}
        isLoading={selectedMemberQuery.isLoading}
        onRefresh={() => selectedMemberQuery.refetch()}
        isRefreshing={selectedMemberQuery.isFetching && !selectedMemberQuery.isLoading}
        hasNextPage={Boolean(selectedMemberQuery.hasNextPage)}
        isFetchingNextPage={selectedMemberQuery.isFetchingNextPage}
        onLoadMore={() => selectedMemberQuery.fetchNextPage()}
        totalItems={selectedMemberQuery.data?.pages[0]?.totalCustomers}
        onClose={() => setSelectedMember(null)}
      />
    </div>
  )
}
