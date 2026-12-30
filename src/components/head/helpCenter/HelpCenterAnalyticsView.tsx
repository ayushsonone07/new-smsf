import { useState, useMemo, useEffect } from 'react'
import {
  Ticket,
  RefreshCw,
  Search,
  ArrowLeft,
  AlertCircle,
  Loader2,
  TrendingUp,
  Layers,
  Activity,
  Sparkles,
  BarChart3,
} from 'lucide-react'
import { fetchAssignedTickets } from '../../../api/help-center.api'
import { AssignedTicketsView } from './AssignedTicketsView'
import { DelayedTicketsSection } from './DelayedTicketsSection'
import type { TimeRangeFilterValue } from './TimeRangeFilter'
import './HelpCenterAnalyticsView.css'
import type {
  HelpCenterDashboardAnalytics,
  HelpCenterDashboardUserAnalytics,
  EmployeeTicketWithCreator,
} from '../../../features/departments/types/help-center.types'

interface HelpCenterAnalyticsViewProps {
  analytics: HelpCenterDashboardAnalytics | null
  tickets?: EmployeeTicketWithCreator[]
  isLoading: boolean
  isRefreshing?: boolean
  error?: string | null
  onRefresh: () => void
  isDepartmentHead?: boolean
  currentUserEmail?: string
  departmentType?: string
  timeFilter?: TimeRangeFilterValue
}

const statusCardConfig = [
  { key: 'open', label: 'Open', barClass: 'bg-amber-400', pillClass: 'bg-amber-100 text-amber-800' },
  { key: 'inProgress', label: 'In Progress', barClass: 'bg-blue-500', pillClass: 'bg-blue-100 text-blue-700' },
  { key: 'waitingOnCustomer', label: 'Waiting', barClass: 'bg-purple-400', pillClass: 'bg-purple-100 text-purple-700' },
  { key: 'resolved', label: 'Resolved', barClass: 'bg-emerald-500', pillClass: 'bg-emerald-100 text-emerald-700' },
  { key: 'closed', label: 'Closed', barClass: 'bg-slate-400', pillClass: 'bg-slate-100 text-slate-700' },
  { key: 'escalated', label: 'Escalated', barClass: 'bg-rose-500', pillClass: 'bg-rose-100 text-rose-700' },
]

export function HelpCenterAnalyticsView({
  analytics: apiAnalytics,
  tickets = [],
  isLoading,
  isRefreshing,
  error,
  onRefresh,
  isDepartmentHead = false,
  currentUserEmail,
  departmentType,
  timeFilter,
}: HelpCenterAnalyticsViewProps) {
  const [selectedUserEmail, setSelectedUserEmail] = useState<string | null>(null)
  const [showUserTickets, setShowUserTickets] = useState(false)
  const [userTickets, setUserTickets] = useState<EmployeeTicketWithCreator[]>([])
  const [isLoadingUserTickets, setIsLoadingUserTickets] = useState(false)
  const [userTicketsError, setUserTicketsError] = useState<string | null>(null)
  const [userTicketsRefreshKey, setUserTicketsRefreshKey] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [animKey, setAnimKey] = useState(0)
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  useEffect(() => {
    setAnimKey((k) => k + 1)
  }, [apiAnalytics])

  useEffect(() => {
    if (!showUserTickets || !selectedUserEmail) return
    let cancelled = false
    setIsLoadingUserTickets(true)
    setUserTicketsError(null)
    fetchAssignedTickets(selectedUserEmail, {
      days: timeFilter?.days,
      months: timeFilter?.months,
      period: timeFilter?.period,
      startDate: timeFilter?.startDate,
      endDate: timeFilter?.endDate,
      size: 200,
    })
      .then((page) => {
        if (!cancelled) {
          setUserTickets(page.content || [])
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setUserTicketsError(
            err instanceof Error ? err.message : 'Failed to load user tickets'
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingUserTickets(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [showUserTickets, selectedUserEmail, timeFilter, userTicketsRefreshKey])

  // Derive analytics if apiAnalytics is empty or not provided
  const analytics: HelpCenterDashboardAnalytics = useMemo(() => {
    // ── For Department User: ALWAYS strictly scope to currentUserEmail ──
    if (!isDepartmentHead) {
      // 1. Check if apiAnalytics has the user's data
      const myApiUser =
        currentUserEmail && apiAnalytics?.users
          ? apiAnalytics.users.find(
              (u) => u.userEmail?.toLowerCase() === currentUserEmail.toLowerCase()
            )
          : null

      if (myApiUser) {
        return {
          users: [myApiUser],
          overallTotalTickets: myApiUser.totalTickets,
          overallOpen: myApiUser.open,
          overallInProgress: myApiUser.inProgress,
          overallWaitingOnCustomer: myApiUser.waitingOnCustomer,
          overallResolved: myApiUser.resolved,
          overallClosed: myApiUser.closed,
          overallEscalated: myApiUser.escalated,
          overallSolved: myApiUser.resolved + myApiUser.closed,
          overallUnsolved:
            myApiUser.open +
            myApiUser.inProgress +
            myApiUser.waitingOnCustomer +
            myApiUser.escalated,
        }
      }

      // 2. Otherwise derive directly from user's assigned tickets (which are filtered by the active date filter!)
      let open = 0
      let inProgress = 0
      let waiting = 0
      let resolved = 0
      let closed = 0
      let escalated = 0

      tickets.forEach((t) => {
        const status = t.ticketStatus?.toUpperCase()
        if (status === 'OPEN') open++
        else if (status === 'IN_PROGRESS') inProgress++
        else if (status === 'WAITING_ON_CUSTOMER') waiting++
        else if (status === 'RESOLVED') resolved++
        else if (status === 'CLOSED') closed++
        else if (status === 'ESCALATED') escalated++
      })

      const userEmail = currentUserEmail || 'me@mbgcard.com'
      const userName = userEmail.split('@')[0] || 'My Performance'
      const myUser: HelpCenterDashboardUserAnalytics = {
        userId: 1,
        userName,
        userEmail,
        departmentId: 1,
        departmentName: 'DEPARTMENT',
        totalTickets: tickets.length,
        open,
        inProgress,
        waitingOnCustomer: waiting,
        resolved,
        closed,
        escalated,
      }

      return {
        users: [myUser],
        overallTotalTickets: tickets.length,
        overallOpen: open,
        overallInProgress: inProgress,
        overallWaitingOnCustomer: waiting,
        overallResolved: resolved,
        overallClosed: closed,
        overallEscalated: escalated,
        overallSolved: resolved + closed,
        overallUnsolved: open + inProgress + waiting + escalated,
      }
    }

    // ── For Department Head: Full team view ──
    if (apiAnalytics) {
      return apiAnalytics
    }

    // Build derived analytics from tickets
    const userMap = new Map<string, HelpCenterDashboardUserAnalytics>()
    let open = 0
    let inProgress = 0
    let waiting = 0
    let resolved = 0
    let closed = 0
    let escalated = 0

    tickets.forEach((t) => {
      const status = t.ticketStatus?.toUpperCase()
      if (status === 'OPEN') open++
      else if (status === 'IN_PROGRESS') inProgress++
      else if (status === 'WAITING_ON_CUSTOMER') waiting++
      else if (status === 'RESOLVED') resolved++
      else if (status === 'CLOSED') closed++
      else if (status === 'ESCALATED') escalated++

      const userEmail = t.creatorEmail || 'unknown'
      const userName = t.creatorName || userEmail.split('@')[0] || 'Team User'
      const deptName = t.departmentName || 'DEPARTMENT'

      if (!userMap.has(userEmail)) {
        userMap.set(userEmail, {
          userId: t.creatorId || 1,
          userName,
          userEmail,
          departmentId: 1,
          departmentName: deptName,
          totalTickets: 0,
          open: 0,
          inProgress: 0,
          waitingOnCustomer: 0,
          resolved: 0,
          closed: 0,
          escalated: 0,
        })
      }

      const u = userMap.get(userEmail)!
      u.totalTickets++
      if (status === 'OPEN') u.open++
      else if (status === 'IN_PROGRESS') u.inProgress++
      else if (status === 'WAITING_ON_CUSTOMER') u.waitingOnCustomer++
      else if (status === 'RESOLVED') u.resolved++
      else if (status === 'CLOSED') u.closed++
      else if (status === 'ESCALATED') u.escalated++
    })

    return {
      users: Array.from(userMap.values()),
      overallTotalTickets: tickets.length,
      overallOpen: open,
      overallInProgress: inProgress,
      overallWaitingOnCustomer: waiting,
      overallResolved: resolved,
      overallClosed: closed,
      overallEscalated: escalated,
      overallSolved: resolved + closed,
      overallUnsolved: open + inProgress + waiting + escalated,
    }
  }, [apiAnalytics, tickets, isDepartmentHead, currentUserEmail])

  const selectedUser = useMemo(() => {
    if (!selectedUserEmail) return null
    return (analytics.users || []).find(
      (u) => u.userEmail?.toLowerCase() === selectedUserEmail.toLowerCase()
    ) ?? null
  }, [analytics.users, selectedUserEmail])

  const overallTotal = useMemo(() => {
    if (selectedUser) return selectedUser.totalTickets
    return analytics.overallTotalTickets
  }, [analytics, selectedUser])

  const solved = useMemo(() => {
    if (selectedUser) return selectedUser.resolved + selectedUser.closed
    return analytics.overallResolved + analytics.overallClosed
  }, [analytics, selectedUser])

  const notSolved = useMemo(() => {
    if (selectedUser) {
      return (
        selectedUser.open +
        selectedUser.inProgress +
        selectedUser.waitingOnCustomer +
        selectedUser.escalated
      )
    }
    return (
      analytics.overallOpen +
      analytics.overallInProgress +
      analytics.overallWaitingOnCustomer +
      analytics.overallEscalated
    )
  }, [analytics, selectedUser])

  // Filtered users for the user table
  const userList = useMemo(() => {
    if (selectedUser) return [selectedUser]
    const users = analytics.users || []
    if (!isDepartmentHead && currentUserEmail) {
      return users.filter(
        (u) => u.userEmail?.toLowerCase() === currentUserEmail.toLowerCase()
      )
    }
    const q = searchQuery.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => {
      const name = u.userName?.toLowerCase() || ''
      const email = u.userEmail?.toLowerCase() || ''
      const dept = u.departmentName?.toLowerCase() || ''
      return name.includes(q) || email.includes(q) || dept.includes(q)
    })
  }, [analytics, selectedUser, searchQuery, isDepartmentHead, currentUserEmail])

  function getStatusValue(key: string) {
    if (selectedUser) {
      switch (key) {
        case 'open':
          return selectedUser.open
        case 'inProgress':
          return selectedUser.inProgress
        case 'waitingOnCustomer':
          return selectedUser.waitingOnCustomer
        case 'resolved':
          return selectedUser.resolved
        case 'closed':
          return selectedUser.closed
        case 'escalated':
          return selectedUser.escalated
        default:
          return 0
      }
    }
    switch (key) {
      case 'open':
        return analytics.overallOpen
      case 'inProgress':
        return analytics.overallInProgress
      case 'waitingOnCustomer':
        return analytics.overallWaitingOnCustomer
      case 'resolved':
        return analytics.overallResolved
      case 'closed':
        return analytics.overallClosed
      case 'escalated':
        return analytics.overallEscalated
      default:
        return 0
    }
  }

  // Calculate percentages for KPIs & charts
  const openCount = getStatusValue('open')
  const inProgressCount = getStatusValue('inProgress')
  const waitingCount = getStatusValue('waitingOnCustomer')
  const resolvedCount = getStatusValue('resolved')
  const closedCount = getStatusValue('closed')
  const escalatedCount = getStatusValue('escalated')
  const resolutionRate = overallTotal > 0 ? (solved / overallTotal) * 100 : 0

  if (isLoading && overallTotal === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl border border-slate-200">
        <Loader2 className="h-8 w-8 text-indigo-600 animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-700">Loading Ticket analytics…</p>
      </div>
    )
  }

  if (error && overallTotal === 0) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Failed to load analytics</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </div>
    )
  }

  // Sorted users by totalTickets desc for charts
  const chartUsers = [...userList].sort((a, b) => b.totalTickets - a.totalTickets)
  const memberMax = Math.max(...chartUsers.map((x) => x.totalTickets), 1)
  const avgPerUser = chartUsers.length > 0 ? overallTotal / chartUsers.length : 0

  // 6 KPI rings
  const ringRadius = 16
  const ringCirc = 2 * Math.PI * ringRadius
  const kpiRings = [
    {
      key: 'open',
      label: 'Open',
      value: openCount,
      pct: overallTotal > 0 ? (openCount / overallTotal) * 100 : 0,
      color: '#2563eb',
      track: '#dbeafe',
    },
    {
      key: 'waiting',
      label: 'Waiting on customer',
      value: waitingCount,
      pct: overallTotal > 0 ? (waitingCount / overallTotal) * 100 : 0,
      color: '#d97706',
      track: '#fef3c7',
    },
    {
      key: 'resolved',
      label: 'Resolved',
      value: resolvedCount,
      pct: overallTotal > 0 ? (resolvedCount / overallTotal) * 100 : 0,
      color: '#16a34a',
      track: '#dcfce7',
    },
    {
      key: 'closed',
      label: 'Closed',
      value: closedCount,
      pct: overallTotal > 0 ? (closedCount / overallTotal) * 100 : 0,
      color: '#475569',
      track: '#e2e8f0',
    },
    {
      key: 'rate',
      label: 'Resolution rate',
      value: `${resolutionRate.toFixed(0)}%`,
      pct: resolutionRate,
      color: '#6d28d9',
      track: '#ede9fe',
      sub: `${solved} of ${overallTotal}`,
    },
  ]

  // Helper for smooth cubic Bezier SVG path
  const buildSmoothPath = (pts: Array<{ x: number; y: number }>) => {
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

  // Workload Profile SVG geometry
  const wpW = 560
  const wpH = 205
  const wpPad = { top: 18, right: 20, bottom: 30, left: 36 }
  const wpPlotW = wpW - wpPad.left - wpPad.right
  const wpPlotH = wpH - wpPad.top - wpPad.bottom
  const wpSlice = chartUsers.slice(0, 10)
  const wpPtsTotal = wpSlice.map((u, idx) => {
    const x = wpSlice.length === 1 ? wpPad.left + wpPlotW / 2 : wpPad.left + (idx / (wpSlice.length - 1)) * wpPlotW
    const y = wpPad.top + wpPlotH - (u.totalTickets / memberMax) * wpPlotH
    return { x, y, u }
  })
  const wpPtsSolved = wpSlice.map((u, idx) => {
    const done = u.resolved + u.closed
    const x = wpSlice.length === 1 ? wpPad.left + wpPlotW / 2 : wpPad.left + (idx / (wpSlice.length - 1)) * wpPlotW
    const y = wpPad.top + wpPlotH - (done / memberMax) * wpPlotH
    return { x, y, done }
  })
  const wpTotalLine = buildSmoothPath(wpPtsTotal)
  const wpSolvedLine = buildSmoothPath(wpPtsSolved)
  const wpBaseY = wpPad.top + wpPlotH
  const wpTotalArea =
    wpPtsTotal.length > 1
      ? `${wpTotalLine} L ${wpPtsTotal[wpPtsTotal.length - 1].x.toFixed(1)} ${wpBaseY} L ${wpPtsTotal[0].x.toFixed(1)} ${wpBaseY} Z`
      : ''
  const wpSolvedArea =
    wpPtsSolved.length > 1
      ? `${wpSolvedLine} L ${wpPtsSolved[wpPtsSolved.length - 1].x.toFixed(1)} ${wpBaseY} L ${wpPtsSolved[0].x.toFixed(1)} ${wpBaseY} Z`
      : ''

  // Performance Radar SVG geometry
  const radarSize = 230
  const radarCx = radarSize / 2
  const radarCy = radarSize / 2
  const radarR = 76
  const radarUsers = chartUsers.slice(0, 8)
  const radarAxesCount = Math.max(radarUsers.length, 3)
  const getRadarPoint = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / radarAxesCount - Math.PI / 2
    return {
      x: radarCx + Math.cos(angle) * radarR * ratio,
      y: radarCy + Math.sin(angle) * radarR * ratio,
    }
  }
  const radarWorkPoly = Array.from({ length: radarAxesCount }, (_, i) => {
    const u = radarUsers[i % Math.max(radarUsers.length, 1)]
    const ratio = u && memberMax > 0 ? u.totalTickets / memberMax : 0
    const p = getRadarPoint(i, ratio)
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(' ')
  const radarRatePoly = Array.from({ length: radarAxesCount }, (_, i) => {
    const u = radarUsers[i % Math.max(radarUsers.length, 1)]
    const ratio = u && u.totalTickets > 0 ? (u.resolved + u.closed) / u.totalTickets : 0
    const p = getRadarPoint(i, ratio)
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(' ')

  // Ticket status Donut SVG geometry
  const donutR = 54
  const donutCirc = 2 * Math.PI * donutR
  const donutStatuses = [
    { key: 'open', label: 'Open', count: openCount, color: '#2563eb' },
    { key: 'inProgress', label: 'In progress', count: inProgressCount, color: '#6366f1' },
    { key: 'waitingOnCustomer', label: 'Waiting on customer', count: waitingCount, color: '#d97706' },
    { key: 'resolved', label: 'Resolved', count: resolvedCount, color: '#16a34a' },
    { key: 'closed', label: 'Closed', count: closedCount, color: '#475569' },
    { key: 'escalated', label: 'Escalated', count: escalatedCount, color: '#e11d48' },
  ]
  let donutAcc = 0
  const donutSegments = donutStatuses.map((st) => {
    const len = overallTotal > 0 ? (st.count / overallTotal) * donutCirc : 0
    const seg = { ...st, len, offset: -donutAcc }
    donutAcc += len
    return seg
  })

  // Activity Resolution Rate Curve
  const actW = 360
  const actH = 115
  const actPad = { top: 14, right: 12, bottom: 20, left: 12 }
  const actPlotW = actW - actPad.left - actPad.right
  const actPlotH = actH - actPad.top - actPad.bottom
  const rateByUser = chartUsers.map((u) => ({
    userName: u.userName,
    rate: u.totalTickets > 0 ? ((u.resolved + u.closed) / u.totalTickets) * 100 : 0,
  }))
  const bestUser =
    rateByUser.length > 0
      ? rateByUser.reduce((best, cur) => (cur.rate > best.rate ? cur : best), rateByUser[0])
      : null
  const lowestUser =
    rateByUser.length > 0
      ? rateByUser.reduce((low, cur) => (cur.rate < low.rate ? cur : low), rateByUser[0])
      : null
  const actPts = rateByUser.slice(0, 12).map((item, idx, arr) => {
    const x = arr.length === 1 ? actPad.left + actPlotW / 2 : actPad.left + (idx / (arr.length - 1)) * actPlotW
    const y = actPad.top + actPlotH - (item.rate / 100) * actPlotH
    return { x, y }
  })
  const actLine = buildSmoothPath(actPts)
  const actBaseY = actPad.top + actPlotH
  const actArea =
    actPts.length > 1
      ? `${actLine} L ${actPts[actPts.length - 1].x.toFixed(1)} ${actBaseY} L ${actPts[0].x.toFixed(1)} ${actBaseY} Z`
      : ''

  // Dynamic "What stands out" insights
  const busiestUser = chartUsers[0]
  const busiestShare =
    busiestUser && overallTotal > 0 ? ((busiestUser.totalTickets / overallTotal) * 100).toFixed(0) : '0'
  const zeroFinishedUsers = chartUsers.filter((u) => u.totalTickets > 0 && u.resolved + u.closed === 0)
  const insights = [
    {
      title: busiestUser
        ? `${busiestUser.userName} holds ${busiestShare}% of tickets`
        : 'No ticket volume yet',
      desc: busiestUser
        ? `${busiestUser.totalTickets} of ${overallTotal} tickets assigned to the busiest member.`
        : 'Assign or create tickets to see workload concentration.',
      tone: 'border-indigo-200 bg-indigo-50/60 text-indigo-950',
      iconColor: 'text-indigo-600',
      Icon: TrendingUp,
    },
    {
      title: `${resolutionRate.toFixed(0)}% overall completion rate`,
      desc: `${solved} tickets resolved or closed out of ${overallTotal} total tickets.`,
      tone: 'border-emerald-200 bg-emerald-50/60 text-emerald-950',
      iconColor: 'text-emerald-600',
      Icon: Activity,
    },
    {
      title: `${inProgressCount + escalatedCount + waitingCount} active follow-ups`,
      desc: `${inProgressCount} in progress · ${waitingCount} waiting on customer · ${escalatedCount} escalated.`,
      tone: 'border-amber-200 bg-amber-50/60 text-amber-950',
      iconColor: 'text-amber-600',
      Icon: Layers,
    },
    {
      title:
        zeroFinishedUsers.length > 0
          ? `${zeroFinishedUsers.length} user${zeroFinishedUsers.length > 1 ? 's' : ''} with 0 finished`
          : 'All active members resolving tickets',
      desc:
        zeroFinishedUsers.length > 0
          ? zeroFinishedUsers
              .slice(0, 3)
              .map((u) => u.userName)
              .join(', ') + (zeroFinishedUsers.length > 3 ? ` +${zeroFinishedUsers.length - 3} more` : '')
          : 'Every member with assigned tickets has resolved or closed at least one.',
      tone: 'border-purple-200 bg-purple-50/60 text-purple-950',
      iconColor: 'text-purple-600',
      Icon: Sparkles,
    },
  ]

  return (
    <div key={`${animKey}-${selectedUser?.userEmail || 'all'}-${showUserTickets ? 'tickets' : 'stats'}`} className={`hca-root transition-opacity ${isRefreshing ? 'opacity-65' : ''}`}>
      {/* ── Back to team & View Tickets bar (shown when drilled into a user) ── */}
      {selectedUser && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 hca-anim-card">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedUserEmail(null)
                setShowUserTickets(false)
                setSearchQuery('')
              }}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to team</span>
            </button>
            <button
              type="button"
              onClick={() => setShowUserTickets((v) => !v)}
              className={`h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold shadow-sm transition-colors ${
                showUserTickets
                  ? 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              {showUserTickets ? (
                <>
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>View Analytics</span>
                </>
              ) : (
                <>
                  <Ticket className="h-3.5 w-3.5" />
                  <span>View Tickets</span>
                </>
              )}
            </button>
          </div>
          <span className="hca-pill">
            {selectedUser.userName} · {selectedUser.userEmail}
          </span>
        </div>
      )}

      {selectedUser && showUserTickets ? (
        userTicketsError ? (
          <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center">
            <AlertCircle className="h-8 w-8 text-red-500 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">{userTicketsError}</p>
            <button
              type="button"
              onClick={() => setUserTicketsRefreshKey((k) => k + 1)}
              className="mt-3 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
            >
              Retry
            </button>
          </div>
        ) : (
          <AssignedTicketsView
            tickets={userTickets}
            email={selectedUser.userEmail}
            departmentType={departmentType || selectedUser.departmentName}
            isLoading={isLoadingUserTickets}
            onRefresh={() => setUserTicketsRefreshKey((k) => k + 1)}
            onTicketUpdated={() => setUserTicketsRefreshKey((k) => k + 1)}
            canViewHistory={true}
            canUpdateStatus={false}
            canCall={false}
          />
        )
      ) : (
        <>

      {/* ── 6 KPI Cards (.kg) ── */}
      <div className="hca-kg">
        <div className="hca-kpi hca-anim-card" style={{ animationDelay: '0ms' }}>
          <div className="min-w-0">
            <div className="hca-kpi-label">Total tickets</div>
            <div className="hca-kpi-val">{overallTotal}</div>
            <div className="hca-kpi-sub">
              {selectedUser ? selectedUser.userName : isDepartmentHead ? 'All team tickets' : 'Assigned to me'}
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
              style={{ animationDelay: `${(idx + 1) * 45}ms` }}
            >
              <div className="min-w-0">
                <div className="hca-kpi-label">{ring.label}</div>
                <div className="hca-kpi-val">{ring.value}</div>
                <div className="hca-kpi-sub">
                  {ring.sub || `${clamped.toFixed(0)}% of total`}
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
        <div className="hca-card hca-anim-card" style={{ animationDelay: '120ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Workload profile</h3>
              <p className="hca-card-sub">Total tickets vs. resolved or closed per user · hover to inspect</p>
            </div>
            <div className="hca-legend-row">
              <span>
                <span className="hca-legend-dot" style={{ background: '#4f46e5' }} />
                Total tickets
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: 'var(--color-emerald-500)' }} />
                Resolved or closed
              </span>
            </div>
          </div>

          {wpSlice.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No user workload data available</div>
          ) : (
            <div className="relative w-full">
              <svg viewBox={`0 0 ${wpW} ${wpH}`} className="w-full h-52 overflow-visible">
                <defs>
                  <linearGradient id="hcaTotalGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="hcaSolvedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-emerald-500)" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="var(--color-emerald-500)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = wpPad.top + wpPlotH * (1 - t)
                  const labelVal = Math.round(memberMax * t)
                  return (
                    <g key={t}>
                      <line x1={wpPad.left} y1={y} x2={wpW - wpPad.right} y2={y} stroke="#f1f5f9" strokeWidth="1" />
                      <text x={wpPad.left - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#94a3b8">
                        {labelVal}
                      </text>
                    </g>
                  )
                })}

                {wpTotalArea && <path d={wpTotalArea} fill="url(#hcaTotalGrad)" className="hca-area-fade" />}
                {wpSolvedArea && <path d={wpSolvedArea} fill="url(#hcaSolvedGrad)" className="hca-area-fade" />}
                {wpTotalLine && (
                  <path
                    d={wpTotalLine}
                    fill="none"
                    stroke="#4f46e5"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    className="hca-line-draw"
                  />
                )}
                {wpSolvedLine && (
                  <path
                    d={wpSolvedLine}
                    fill="none"
                    stroke="var(--color-emerald-500)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    className="hca-line-draw"
                  />
                )}

                {hoveredIdx !== null && wpPtsTotal[hoveredIdx] && (
                  <line
                    x1={wpPtsTotal[hoveredIdx].x}
                    y1={wpPad.top}
                    x2={wpPtsTotal[hoveredIdx].x}
                    y2={wpBaseY}
                    stroke="#cbd5e1"
                    strokeDasharray="3 3"
                  />
                )}

                {wpPtsTotal.map((pt, idx) => {
                  const sp = wpPtsSolved[idx]
                  const isHovered = hoveredIdx === idx
                  return (
                    <g
                      key={pt.u.userEmail}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={pt.x - 18}
                        y={wpPad.top}
                        width="36"
                        height={wpPlotH + 20}
                        fill="transparent"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 5.5 : 3.5}
                        fill="#4f46e5"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      {sp && (
                        <circle
                          cx={sp.x}
                          cy={sp.y}
                          r={isHovered ? 5.5 : 3.5}
                          fill="var(--color-emerald-500)"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      )}
                      <text
                        x={pt.x}
                        y={wpH - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fill={isHovered ? '#0f172a' : '#64748b'}
                        fontWeight={isHovered ? '600' : '400'}
                      >
                        {pt.u.userName.length > 8 ? `${pt.u.userName.slice(0, 7)}…` : pt.u.userName}
                      </text>
                    </g>
                  )
                })}
              </svg>

              {hoveredIdx !== null && wpPtsTotal[hoveredIdx] && (
                <div
                  className="hca-tooltip"
                  style={{
                    left: `${(wpPtsTotal[hoveredIdx].x / wpW) * 100}%`,
                    top: `${(Math.min(wpPtsTotal[hoveredIdx].y, wpPtsSolved[hoveredIdx]?.y ?? wpPtsTotal[hoveredIdx].y) / wpH) * 100}%`,
                  }}
                >
                  <div className="font-semibold text-white truncate">{wpPtsTotal[hoveredIdx].u.userName}</div>
                  <div className="text-[10px] text-slate-300 truncate mb-1">{wpPtsTotal[hoveredIdx].u.userEmail}</div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-indigo-300">Total tickets</span>
                    <span className="font-bold">{wpPtsTotal[hoveredIdx].u.totalTickets}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-emerald-300">Resolved + closed</span>
                    <span className="font-bold">{wpPtsSolved[hoveredIdx]?.done ?? 0}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '160ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Performance</h3>
              <p className="hca-card-sub">Workload (vs busiest) vs. resolution rate</p>
            </div>
          </div>

          {radarUsers.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No performance data available</div>
          ) : (
            <div className="flex flex-col items-center">
              <svg viewBox={`0 0 ${radarSize} ${radarSize}`} className="w-56 h-52 overflow-visible">
                {[0.25, 0.5, 0.75, 1].map((lvl) => {
                  const poly = Array.from({ length: radarAxesCount }, (_, i) => {
                    const p = getRadarPoint(i, lvl)
                    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
                  }).join(' ')
                  return <polygon key={lvl} points={poly} fill="none" stroke="#e2e8f0" strokeWidth="1" />
                })}

                {Array.from({ length: radarAxesCount }, (_, i) => {
                  const p = getRadarPoint(i, 1)
                  const lbl = getRadarPoint(i, 1.18)
                  const u = radarUsers[i]
                  return (
                    <g key={i}>
                      <line x1={radarCx} y1={radarCy} x2={p.x} y2={p.y} stroke="#e2e8f0" strokeWidth="1" />
                      {u && (
                        <text
                          x={lbl.x}
                          y={lbl.y + 3}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="#64748b"
                          fontWeight="500"
                        >
                          {u.userName.length > 9 ? `${u.userName.slice(0, 8)}…` : u.userName}
                        </text>
                      )}
                    </g>
                  )
                })}

                <g className="hca-radar-pop">
                  <polygon
                    points={radarWorkPoly}
                    fill="rgba(79, 70, 229, 0.18)"
                    stroke="#4f46e5"
                    strokeWidth="2"
                  />
                  <polygon
                    points={radarRatePoly}
                    fill="rgba(16, 185, 129, 0.18)"
                    stroke="var(--color-emerald-500)"
                    strokeWidth="2"
                  />
                </g>
              </svg>

              <div className="hca-legend-row mt-1 justify-center">
                <span>
                  <span className="hca-legend-dot" style={{ background: '#4f46e5' }} />
                  Workload (vs busiest)
                </span>
                <span>
                  <span className="hca-legend-dot" style={{ background: 'var(--color-emerald-500)' }} />
                  Resolution rate
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Row 2: Ticket status donut (1fr) + Tickets by user stacked bars (1.6fr) ── */}
      <div className="hca-rb">
        <div className="hca-card hca-anim-card" style={{ animationDelay: '200ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Ticket status</h3>
              <p className="hca-card-sub">Distribution across all 6 ticket states</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative flex-shrink-0">
              <svg width="144" height="144" viewBox="0 0 144 144">
                <circle cx="72" cy="72" r={donutR} fill="none" stroke="#f1f5f9" strokeWidth="16" />
                {overallTotal > 0 &&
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
                <span className="text-xl font-bold text-slate-900 leading-none">{overallTotal}</span>
                <span className="text-[11px] text-slate-500 mt-1">tickets</span>
              </div>
            </div>

            <div className="hca-status-list flex-1 w-full">
              {donutStatuses.map((st) => {
                const pct = overallTotal > 0 ? (st.count / overallTotal) * 100 : 0
                return (
                  <div key={st.key} className="hca-status-row">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: st.color }} />
                      <span className="font-medium text-slate-700 truncate">{st.label}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="hca-pct-chip">{pct.toFixed(0)}%</span>
                      <span className="font-bold text-slate-900 w-7 text-right">{st.count}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '240ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Tickets by user</h3>
              <p className="hca-card-sub">Stacked by status · scaled to busiest user</p>
            </div>
            <div className="hca-legend-row">
              <span>
                <span className="hca-legend-dot" style={{ background: 'var(--color-blue-600)' }} />
                Open
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: 'var(--color-amber-600)' }} />
                Waiting
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: 'var(--color-green-600)' }} />
                Resolved
              </span>
              <span>
                <span className="hca-legend-dot" style={{ background: '#475569' }} />
                Closed
              </span>
            </div>
          </div>

          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {chartUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">No user ticket data available</p>
            ) : (
              chartUsers.slice(0, 8).map((u, idx) => {
                const rowWidthPct = (u.totalTickets / memberMax) * 100
                const segs = [
                  { key: 'open', val: u.open, color: '#2563eb' },
                  { key: 'inProgress', val: u.inProgress, color: '#6366f1' },
                  { key: 'waiting', val: u.waitingOnCustomer, color: '#d97706' },
                  { key: 'resolved', val: u.resolved, color: '#16a34a' },
                  { key: 'closed', val: u.closed, color: '#475569' },
                  { key: 'escalated', val: u.escalated, color: '#e11d48' },
                ]
                return (
                  <div key={u.userEmail}>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700">
                          {u.userName.charAt(0).toUpperCase()}
                        </span>
                        <span className="font-semibold text-slate-800 truncate">{u.userName}</span>
                      </span>
                      <span className="text-slate-500 flex-shrink-0">
                        <span className="font-bold text-slate-900">{u.totalTickets}</span> tickets
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full flex rounded-full overflow-hidden hca-bar-grow"
                        style={{
                          width: `${Math.max(rowWidthPct, u.totalTickets > 0 ? 4 : 0)}%`,
                          animationDelay: `${idx * 45}ms`,
                        }}
                      >
                        {u.totalTickets > 0 &&
                          segs.map((s) =>
                            s.val > 0 ? (
                              <div
                                key={s.key}
                                style={{
                                  width: `${(s.val / u.totalTickets) * 100}%`,
                                  backgroundColor: s.color,
                                }}
                                title={`${s.key}: ${s.val}`}
                              />
                            ) : null
                          )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* ── Row 3: Activity (1fr) + What stands out (1.3fr) ── */}
      <div className="hca-rc2">
        <div className="hca-card hca-anim-card" style={{ animationDelay: '280ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">Activity</h3>
              <p className="hca-card-sub">
                {bestUser && lowestUser
                  ? `Resolution rate by user · best ${bestUser.userName} (${bestUser.rate.toFixed(0)}%) · lowest ${lowestUser.userName} (${lowestUser.rate.toFixed(0)}%)`
                  : 'Resolution rate across users'}
              </p>
            </div>
          </div>

          <div className="hca-act-grid">
            <div className="hca-act-box">
              <div className="text-[11px] font-medium text-slate-500">Total tickets</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{overallTotal}</div>
              <div className="text-[10px] text-slate-400">avg {avgPerUser.toFixed(1)} per user</div>
            </div>
            <div className="hca-act-box">
              <div className="text-[11px] font-medium text-slate-500">Open</div>
              <div className="text-lg font-bold text-blue-600 mt-0.5">{openCount}</div>
              <div className="text-[10px] text-slate-400">
                {overallTotal > 0 ? ((openCount / overallTotal) * 100).toFixed(0) : 0}% of total
              </div>
            </div>
            <div className="hca-act-box">
              <div className="text-[11px] font-medium text-slate-500">Resolved + closed</div>
              <div className="text-lg font-bold text-emerald-600 mt-0.5">{solved}</div>
              <div className="text-[10px] text-slate-400">{resolutionRate.toFixed(0)}% resolved</div>
            </div>
          </div>

          {actPts.length > 0 && (
            <svg viewBox={`0 0 ${actW} ${actH}`} className="w-full h-28 overflow-visible">
              <defs>
                <linearGradient id="hcaActGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.24" />
                </linearGradient>
                <linearGradient id="hcaActStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#4f46e5" />
                  <stop offset="100%" stopColor="#06b6d4" />
                </linearGradient>
              </defs>
              {actArea && <path d={actArea} fill="url(#hcaActGrad)" className="hca-area-fade" />}
              {actLine && (
                <path
                  d={actLine}
                  fill="none"
                  stroke="url(#hcaActStroke)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  className="hca-line-draw"
                />
              )}
              {actPts.map((pt, i) => (
                <circle key={i} cx={pt.x} cy={pt.y} r="3" fill="#4f46e5" stroke="#ffffff" strokeWidth="1.5" />
              ))}
            </svg>
          )}
        </div>

        <div className="hca-card hca-anim-card" style={{ animationDelay: '320ms' }}>
          <div className="hca-card-head">
            <div>
              <h3 className="hca-card-title">What stands out</h3>
              <p className="hca-card-sub">Key signals computed from live ticket metrics</p>
            </div>
          </div>

          <div className="hca-insights">
            {insights.map((ins, i) => {
              const InsIcon = ins.Icon
              return (
                <div key={i} className={`hca-insight-card border ${ins.tone}`}>
                  <div className="flex items-start gap-2.5">
                    <InsIcon className={`h-4 w-4 mt-0.5 flex-shrink-0 ${ins.iconColor}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">{ins.title}</div>
                      <div className="text-[11px] opacity-80 mt-1 leading-relaxed">{ins.desc}</div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Row 4: Users table (preserves search & individual drill-down) ── */}
      <div className="hca-card p-0 overflow-hidden hca-anim-card" style={{ animationDelay: '360ms' }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="hca-card-title">
              {selectedUser ? 'User details' : isDepartmentHead ? 'Users' : 'My Performance Details'}
            </h3>
            {!selectedUser && isDepartmentHead && (
              <p className="hca-card-sub">Click a user row to drill down into their individual ticket analytics</p>
            )}
          </div>

          {!selectedUser && isDepartmentHead && (
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email or department…"
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-200 rounded-xl bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 px-5 font-semibold whitespace-nowrap">User</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-center">Tickets</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Status split</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-center">Open</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-center">Resolved + closed</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">Resolution</th>
                {!selectedUser && (
                  <th className="py-3 px-5 font-semibold whitespace-nowrap text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {chartUsers.length === 0 ? (
                <tr>
                  <td colSpan={selectedUser ? 6 : 7} className="py-10 text-center text-slate-400">
                    No users found
                  </td>
                </tr>
              ) : (
                chartUsers.map((u) => {
                  const userDone = u.resolved + u.closed
                  const userResRate = u.totalTickets > 0 ? (userDone / u.totalTickets) * 100 : 0
                  const segs = [
                    { val: u.open, color: '#2563eb' },
                    { val: u.inProgress, color: '#6366f1' },
                    { val: u.waitingOnCustomer, color: '#d97706' },
                    { val: u.resolved, color: '#16a34a' },
                    { val: u.closed, color: '#475569' },
                    { val: u.escalated, color: '#e11d48' },
                  ]
                  return (
                    <tr
                      key={u.userEmail}
                      onClick={() => {
                        if (!selectedUser) setSelectedUserEmail(u.userEmail)
                      }}
                      className={`transition-colors ${!selectedUser ? 'hover:bg-indigo-50/40 cursor-pointer' : ''}`}
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                            {u.userName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{u.userName}</p>
                            <p className="text-[11px] text-slate-500">{u.userEmail}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center text-sm font-bold text-slate-900 whitespace-nowrap">
                        {u.totalTickets}
                      </td>
                      <td className="py-3 px-3 min-w-[140px]">
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                          {u.totalTickets > 0 &&
                            segs.map((s, idx) =>
                              s.val > 0 ? (
                                <div
                                  key={idx}
                                  style={{ width: `${(s.val / u.totalTickets) * 100}%`, backgroundColor: s.color }}
                                />
                              ) : null
                            )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex min-w-[24px] justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                          {u.open}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex min-w-[24px] justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                          {userDone}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            userResRate >= 60
                              ? 'bg-emerald-50 text-emerald-700'
                              : userResRate >= 30
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {userResRate.toFixed(0)}%
                        </span>
                      </td>
                      {!selectedUser && (
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedUserEmail(u.userEmail)
                              setShowUserTickets(true)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
                          >
                            <Ticket className="h-3 w-3" />
                            <span>View Tickets</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isDepartmentHead && !selectedUser && (
        <DelayedTicketsSection scope="department" userEmail={currentUserEmail} timeFilter={timeFilter} />
      )}
        </>
      )}
    </div>
  )
}
