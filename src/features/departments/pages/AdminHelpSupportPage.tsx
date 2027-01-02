import { useEffect, useMemo, useState, useCallback } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Copy,
  Check,
  RotateCw,
  Search,
  FileText,
  X,
  Target,
  Shield,
  History as HistoryIcon,
  Loader2,
  ChevronDown,
  Eye,
  User,
  Paperclip,
  Download,
} from 'lucide-react'
import {
  exportAllTickets,
  fetchAllTickets,
  fetchAssignedTickets,
  fetchCustomerTicketHistory,
  fetchHelpCenterAnalytics,
  fetchTicketDetails,
  fetchTicketHistory,
} from '../../../api/help-center.api'
import { TicketAttachmentsView } from '../../../components/customers-dashboard/TicketAttachmentsView'
import { CallsHistoryModal } from '../../../components/head/helpCenter/CallsHistoryModal'
import { PhoneCall } from 'lucide-react'
import { triggerManualObdAckCall } from '../../../api/help-center-config.api'
import { TimeRangeFilter, TimeRangeFilterValue } from '../../../components/head/helpCenter/TimeRangeFilter'
import {
  AllDepartmentsTicketAnalytics,
  type AllDeptCounts,
  type AllDeptSummary,
} from '../../../components/head/helpCenter/AllDepartmentsTicketAnalytics'
import { AllTicketsAnalytics } from '../../../components/head/helpCenter/AllTicketsAnalytics'
import { TicketsCallsView } from '../../../components/head/helpCenter/TicketsCallsView'
import { DelayedTicketsSection } from '../../../components/head/helpCenter/DelayedTicketsSection'
import { getSession } from '../../../app/auth/session'
import type {
  CustomerHistoryTicket,
  HelpCenterDashboardUserAnalytics,
  TicketHistoryEntry,
  TicketHistoryPageResponse,
} from '../types/help-center.types'
import type { TicketsExportFormat } from '../../../api/help-center.api'
import { PageHeader } from '../../../components/layout/PageHeader'
import { PageLayout } from '../../../components/layout/PageLayout'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { LoadingState } from '../../../components/ui/LoadingState'
import { RefreshButton } from '../../../components/ui/RefreshButton'
import { TablePagination } from '../../../components/ui/TablePagination'

/**
 * SuperAdmin Help & Support view:
 * High-performance, read-only analytics, department comparison, ticket inspection,
 * and status timeline for administration.
 */

type Tab = 'departments' | 'tickets' | 'calls'

interface Counts {
  total: number
  open: number
  inProgress: number
  waiting: number
  escalated: number
  resolved: number
  closed: number
}

interface DepartmentSummary extends Counts {
  id: number
  name: string
  members: (Counts & { email: string; name: string })[]
}

const STATUS_OPTIONS = ['OPEN', 'IN_PROGRESS', 'WAITING_ON_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED']
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']

const STATUS_COLORS: Record<string, { bg: string; fg: string; dot: string; border: string }> = {
  OPEN: { bg: '#eaf1fe', fg: '#1d4ed8', dot: '#3b82f6', border: '#bcd2fb' },
  IN_PROGRESS: { bg: '#eef4ff', fg: '#1e4fa8', dot: '#3b82f6', border: '#c7dbfd' },
  WAITING_ON_CUSTOMER: { bg: '#eaf1fe', fg: '#1d4ed8', dot: '#3b82f6', border: '#bcd2fb' },
  ESCALATED: { bg: '#eef0fd', fg: '#3730a3', dot: '#4338ca', border: '#c7cbf6' },
  RESOLVED: { bg: '#e6f4f7', fg: '#155e75', dot: '#0e7490', border: '#a5d8e3' },
  CLOSED: { bg: '#f5f8fc', fg: '#4a5a6f', dot: '#8a99ae', border: '#e3e9f2' },
}

const PRIORITY_COLORS: Record<string, { bg: string; fg: string; dot: string; border: string }> = {
  LOW: { bg: '#f5f8fc', fg: '#4a5a6f', dot: '#8a99ae', border: '#e3e9f2' },
  MEDIUM: { bg: '#eaf1fe', fg: '#1d4ed8', dot: '#3b82f6', border: '#bcd2fb' },
  HIGH: { bg: '#eef4ff', fg: '#1e4fa8', dot: '#3b82f6', border: '#c7dbfd' },
  URGENT: { bg: '#eef0fd', fg: '#3730a3', dot: '#4338ca', border: '#c7cbf6' },
}

const EMPTY_COUNTS: Counts = { total: 0, open: 0, inProgress: 0, waiting: 0, escalated: 0, resolved: 0, closed: 0 }

function humanize(value?: string) {
  return value ? value.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : '—'
}

function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
}

const unresolvedOf = (c: Counts) => c.open + c.inProgress + c.waiting + c.escalated
const resolvedOf = (c: Counts) => c.resolved + c.closed
const resolutionRate = (c: Counts) => (c.total > 0 ? Math.round((resolvedOf(c) / c.total) * 100) : 0)

function addCounts(target: Counts, u: HelpCenterDashboardUserAnalytics) {
  target.total += u.totalTickets ?? 0
  target.open += u.open ?? 0
  target.inProgress += u.inProgress ?? 0
  target.waiting += u.waitingOnCustomer ?? 0
  target.escalated += u.escalated ?? 0
  target.resolved += u.resolved ?? 0
  target.closed += u.closed ?? 0
}

function summarizeDepartments(users: HelpCenterDashboardUserAnalytics[]): DepartmentSummary[] {
  const byId = new Map<number, DepartmentSummary>()
  for (const u of users) {
    let dept = byId.get(u.departmentId)
    if (!dept) {
      dept = { ...EMPTY_COUNTS, id: u.departmentId, name: u.departmentName || `Department ${u.departmentId}`, members: [] }
      byId.set(u.departmentId, dept)
    }
    addCounts(dept, u)
    const member = { ...EMPTY_COUNTS, email: u.userEmail, name: u.userName || u.userEmail }
    addCounts(member, u)
    dept.members.push(member)
  }
  return [...byId.values()].sort((a, b) => b.total - a.total)
}

function formatDepartment(raw?: string): { label: string; className: string } {
  if (!raw) return { label: '—', className: 'bg-slate-50 text-slate-600 border-slate-200' }
  const clean = raw.replace(/_DEPARTMENT$/i, '').replace(/_/g, ' ').trim()
  const upper = raw.toUpperCase()
  let className = 'bg-slate-50 text-slate-700 border-slate-200'
  if (upper.includes('GOOGLE')) {
    className = 'bg-sky-50 text-sky-700 border-sky-200/90'
  } else if (upper.includes('AUTOMATION')) {
    className = 'bg-purple-50 text-purple-700 border-purple-200/90'
  } else if (upper.includes('WEBSITE') || upper.includes('WEB')) {
    className = 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
  } else if (upper.includes('SEO')) {
    className = 'bg-amber-50 text-amber-700 border-amber-200/90'
  } else if (upper.includes('SMO') || upper.includes('SOCIAL')) {
    className = 'bg-indigo-50 text-indigo-700 border-indigo-200/90'
  } else if (upper.includes('SALE')) {
    className = 'bg-rose-50 text-rose-700 border-rose-200/90'
  } else if (upper.includes('DELIVERY') || upper.includes('SUPPORT')) {
    className = 'bg-teal-50 text-teal-700 border-teal-200/90'
  } else if (upper.includes('ONBOARDING')) {
    className = 'bg-blue-50 text-blue-700 border-blue-200/90'
  } else if (upper.includes('AUTOWEBISION')) {
    className = 'bg-violet-50 text-violet-700 border-violet-200/90'
  }
  const label = clean.replace(/\b\w/g, (c) => c.toUpperCase())
  return { label, className }
}

function StatusBadge({ status }: { status?: string }) {
  const norm = (status || 'CLOSED').toUpperCase()
  const cfg = STATUS_COLORS[norm] ?? STATUS_COLORS.CLOSED
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border shadow-2xs"
      style={{ backgroundColor: cfg.bg, color: cfg.fg, borderColor: cfg.border }}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cfg.dot }} />
      {humanize(status)}
    </span>
  )
}

function PriorityBadge({ priority }: { priority?: string }) {
  const norm = (priority || 'MEDIUM').toUpperCase()
  const cfg = PRIORITY_COLORS[norm] ?? PRIORITY_COLORS.MEDIUM
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border shadow-2xs"
      style={{ backgroundColor: cfg.bg, color: cfg.fg, borderColor: cfg.border }}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cfg.dot }} />
      {humanize(priority)}
    </span>
  )
}

/** 7 Stat KPI Cards corresponding to preview (1).html & preview (2).html */
function StatKPISection({ counts }: { counts: Counts }) {
  const stats = [
    {
      label: 'TOTAL TICKETS',
      value: counts.total,
      note: 'All departments',
      icon: <FileText className="w-4 h-4 text-blue-600" />,
      colorClass: 'text-blue-600',
      iconBg: 'bg-[#f1f4ff]',
    },
    {
      label: 'OPEN',
      value: counts.open,
      note: 'Awaiting action',
      icon: <Clock className="w-4 h-4 text-blue-600" />,
      colorClass: 'text-blue-600',
      iconBg: 'bg-[#f1f4ff]',
    },
    {
      label: 'IN PROGRESS',
      value: counts.inProgress,
      note: 'Currently processing',
      icon: <ArrowUpRight className="w-4 h-4 text-[#1e4fa8]" />,
      colorClass: 'text-[#1e4fa8]',
      iconBg: 'bg-[#eef4ff]',
    },
    {
      label: 'WAITING ON CUSTOMER',
      value: counts.waiting,
      note: 'Pending customer reply',
      icon: <Clock className="w-4 h-4 text-[#71809a]" />,
      colorClass: 'text-slate-900',
      iconBg: 'bg-[#f1f4f9]',
    },
    {
      label: 'ESCALATED',
      value: counts.escalated,
      note: 'Requires attention',
      icon: <AlertCircle className="w-4 h-4 text-[#4338ca]" />,
      colorClass: 'text-[#4338ca]',
      iconBg: 'bg-[#eef0fd]',
    },
    {
      label: 'RESOLVED / CLOSED',
      value: resolvedOf(counts),
      note: 'Completed tickets',
      icon: <CheckCircle2 className="w-4 h-4 text-[#0e7490]" />,
      colorClass: 'text-[#0e7490]',
      iconBg: 'bg-[#e6f4f7]',
    },
    {
      label: 'RESOLUTION RATE',
      value: `${resolutionRate(counts)}%`,
      note: 'Overall completion',
      icon: <Target className="w-4 h-4 text-[#0e7490]" />,
      colorClass: 'text-[#0e7490]',
      iconBg: 'bg-[#e6f4f7]',
    },
  ]

  return (
    <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 mb-5">
      {stats.map((s) => (
        <div
          key={s.label}
          className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold tracking-wider text-[#71809a] uppercase">
              {s.label}
            </span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${s.iconBg}`}>
              {s.icon}
            </div>
          </div>
          <div>
            <div className={`text-2xl font-extrabold tracking-tight ${s.colorClass}`}>
              {s.value}
            </div>
            <div className="text-[11px] font-medium text-[#98a3b6] mt-1">{s.note}</div>
          </div>
        </div>
      ))}
    </section>
  )
}

/** Horizontal stacked bar performance & donut resolution card from preview (1).html */
function PerformanceAndOverview({
  departments,
  overall,
}: {
  departments: DepartmentSummary[]
  overall: Counts
}) {
  const maxTotal = useMemo(() => {
    const highest = Math.max(...departments.map((d) => d.total), 1)
    return Math.ceil(highest / 10) * 10
  }, [departments])

  const scaleMarks = useMemo(() => {
    const step = maxTotal / 4
    return [0, Math.round(step), Math.round(step * 2), Math.round(step * 3), maxTotal]
  }, [maxTotal])

  const rate = resolutionRate(overall)
  const totalUnresolved = unresolvedOf(overall)
  const totalResolved = resolvedOf(overall)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-5">
      {/* Department Ticket Performance Horizontal Stacked Bar Chart */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-sm p-5 flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">Department Ticket Performance</h2>
            <p className="text-xs text-slate-500 mt-1">Unresolved and resolved tickets by department</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-[#70809a]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#3978e9]" /> Unresolved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#3aa5bd]" /> Resolved
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {departments.map((d) => {
            const unres = unresolvedOf(d)
            const res = resolvedOf(d)
            const unresPct = (unres / maxTotal) * 100
            const resPct = (res / maxTotal) * 100
            const cleanName = d.name.replace(/_DEPARTMENT$/i, '').replace(/_/g, ' ')

            return (
              <div key={d.id} className="grid grid-cols-[130px_1fr_40px] items-center gap-3">
                <span
                  className="text-xs font-semibold text-[#53637c] truncate"
                  title={d.name}
                >
                  {cleanName}
                </span>
                <div className="h-4 bg-[#f0f3f8] rounded-md overflow-hidden flex">
                  <div
                    className="h-full bg-[#3978e9] transition-all duration-300 hover:brightness-110"
                    style={{ width: `${unresPct}%` }}
                    title={`${unres} Unresolved`}
                  />
                  <div
                    className="h-full bg-[#3aa5bd] transition-all duration-300 hover:brightness-110"
                    style={{ width: `${resPct}%` }}
                    title={`${res} Resolved`}
                  />
                </div>
                <span className="text-xs font-bold text-slate-900 text-right">{d.total}</span>
              </div>
            )
          })}
        </div>

        <div className="flex justify-between ml-[142px] pt-3 mt-4 border-t border-dashed border-[#e6eaf3] text-[11px] font-semibold text-[#96a3b8]">
          {scaleMarks.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
        </div>
      </div>

      {/* Resolution Overview Donut Card */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl shadow-sm p-5 flex flex-col justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">Resolution Overview</h2>
          <p className="text-xs text-slate-500 mt-1">Overall ticket completion rate</p>
        </div>

        <div className="my-5 flex flex-col items-center">
          <div
            className="w-36 h-36 rounded-full flex items-center justify-center shadow-inner"
            style={{
              background: `conic-gradient(#3aa5bd 0 ${rate}%, #eaf0f9 ${rate}% 100%)`,
            }}
          >
            <div className="w-28 h-28 bg-white rounded-full flex flex-col items-center justify-center shadow-sm">
              <span className="text-3xl font-extrabold text-slate-900 tracking-tight">{rate}%</span>
              <span className="text-[11px] font-medium text-slate-500 mt-0.5">Resolution rate</span>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200 text-xs font-medium">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#71819a]">Total Tickets</span>
            <strong className="text-slate-900 font-bold">{overall.total}</strong>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#71819a]">Unresolved</span>
            <strong className="text-slate-900 font-bold">{totalUnresolved}</strong>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#71819a]">Resolved / Closed</span>
            <strong className="text-[#0e7490] font-bold">{totalResolved}</strong>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#71819a]">Escalated</span>
            <strong className={overall.escalated > 0 ? 'text-[#4338ca] font-bold' : 'text-slate-900 font-bold'}>
              {overall.escalated}
            </strong>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Department Comparison Table with search filter & meter bars */
function DepartmentComparisonTable({
  departments,
  attentionId,
  onViewDepartment,
}: {
  departments: DepartmentSummary[]
  attentionId?: number
  onViewDepartment: (id: number) => void
}) {
  const [searchTerm, setSearchTerm] = useState('')

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return departments
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.name.replace(/_/g, ' ').toLowerCase().includes(q)
    )
  }, [departments, searchTerm])

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden mb-6">
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200">
        <div>
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">Department Comparison</h2>
          <p className="text-xs text-slate-500 mt-1">
            Ticket distribution, resolution rates, and department performance
          </p>
        </div>
        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-[#9aa6b9] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-[#9aa6b9] focus:outline-none focus:border-blue-600"
            placeholder="Search departments..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
          <thead>
            <tr className="bg-[#f8fafe] border-b border-slate-200 text-[11px] font-bold text-[#7b89a1] tracking-wider uppercase">
              <th className="py-3 px-4">DEPARTMENT</th>
              <th className="py-3 px-4">TOTAL</th>
              <th className="py-3 px-4">OPEN</th>
              <th className="py-3 px-4">IN PROGRESS</th>
              <th className="py-3 px-4">WAITING</th>
              <th className="py-3 px-4">ESCALATED</th>
              <th className="py-3 px-4">RESOLVED / CLOSED</th>
              <th className="py-3 px-4">RESOLUTION RATE</th>
              <th className="py-3 px-4 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eff2f7]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-xs text-slate-500">
                  No departments found matching &ldquo;{searchTerm}&rdquo;
                </td>
              </tr>
            ) : (
              filtered.map((d) => {
                const isWorst = attentionId !== undefined && d.id === attentionId
                const rate = resolutionRate(d)
                return (
                  <tr
                    key={d.id}
                    className={`hover:bg-[#f9fbff] transition-colors ${
                      isWorst ? 'bg-[#fffaf5]' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <strong className="text-xs font-bold text-slate-900">{d.name}</strong>
                        {isWorst && (
                          <span className="inline-flex items-center gap-1 bg-[#eef4ff] text-blue-500 border border-[#c7dbfd] text-[11px] font-bold px-2 py-0.5 rounded">
                            ⚠ Most unresolved
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#9aa6b9] font-medium mt-0.5">
                        {d.members.length} {d.members.length === 1 ? 'member' : 'members'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{d.total}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-600">{d.open}</td>
                    <td className="py-3.5 px-4 font-medium text-[#1e4fa8]">{d.inProgress}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-600">{d.waiting}</td>
                    <td
                      className={`py-3.5 px-4 font-semibold ${
                        d.escalated > 0 ? 'text-[#3730a3]' : 'text-slate-600'
                      }`}
                    >
                      {d.escalated}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#155e75]">{resolvedOf(d)}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-slate-900 min-w-[32px]">{rate}%</span>
                        <div className="w-16 h-1.5 bg-[#e9edf5] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#3aa5bd] rounded-full transition-all duration-300"
                            style={{ width: `${rate}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => onViewDepartment(d.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dbe4f3] bg-white text-blue-600 font-bold text-xs hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-sm"
                      >
                        View <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Modal to pick an export format; applies the filters already selected on the tickets list. */
function ExportTicketsModal({
  departments,
  departmentId,
  deptFilter,
  status,
  priority,
  search,
  onClose,
  onExported,
}: {
  departments: DepartmentSummary[]
  departmentId?: number
  deptFilter: string
  status: string
  priority: string
  search: string
  onClose: () => void
  onExported: (rowCount: number, truncated: boolean) => void
}) {
  const [format, setFormat] = useState<TicketsExportFormat>('csv')
  const [isExporting, setIsExporting] = useState(false)
  const [error, setError] = useState('')

  const effectiveDeptId = departmentId ?? (deptFilter ? Number(deptFilter) : undefined)
  const deptLabel =
    effectiveDeptId !== undefined
      ? (departments
          .find((d) => d.id === effectiveDeptId)
          ?.name.replace(/_DEPARTMENT$/i, '')
          .replace(/_/g, ' ') ?? `Department #${effectiveDeptId}`)
      : 'All departments'
  const appliedFilters = [
    deptLabel,
    status ? humanize(status) : 'All statuses',
    priority ? humanize(priority) : 'All priorities',
    ...(search ? [`Search: "${search}"`] : []),
  ]

  const formatOptions: Array<{ id: TicketsExportFormat; label: string; hint: string }> = [
    { id: 'csv', label: 'CSV', hint: 'Comma-separated values' },
    { id: 'xls', label: 'XLS', hint: 'Excel spreadsheet' },
    { id: 'pdf', label: 'PDF', hint: 'Printable document' },
    { id: 'json', label: 'JSON', hint: 'Structured data' },
  ]

  const handleExport = async () => {
    setError('')
    setIsExporting(true)
    try {
      const result = await exportAllTickets({
        departmentId: effectiveDeptId,
        status: status || undefined,
        priority: priority || undefined,
        search: search || undefined,
        format,
      })
      if (result.rowCount === 0) {
        setError('No tickets matched the current filters.')
        return
      }
      const url = URL.createObjectURL(result.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = result.fileName
      a.click()
      URL.revokeObjectURL(url)
      onExported(result.rowCount, result.truncated)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export tickets.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#121c30]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-lg max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight">Export Tickets</h2>
            <p className="text-xs text-slate-500 mt-1">
              Choose a format to download the tickets matching your current filters.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-[#5c6b85] hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          {isExporting ? (
            <div className="py-10 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center mb-3">
                <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              </div>
              <strong className="text-sm font-bold text-slate-900">Exporting tickets…</strong>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Fetching and preparing your {format.toUpperCase()} file. Large exports may take a
                moment.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-4 rounded-xl border border-slate-200 bg-[#f8fafe] px-3.5 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7b89a1] mb-1.5">
                  Filters applied from the table
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {appliedFilters.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border border-[#dbe4f3] bg-white text-[#3f4f6d]"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Export Format
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {formatOptions.map((option) => {
                  const active = format === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setFormat(option.id)}
                      className={`flex flex-col items-start px-3.5 py-3 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-blue-600 bg-[#eef4ff] ring-2 ring-blue-600/15'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`text-xs font-extrabold uppercase ${
                          active ? 'text-blue-700' : 'text-slate-900'
                        }`}
                      >
                        {option.label}
                      </span>
                      <span className="text-[11px] font-medium text-[#7b89a1] mt-0.5">
                        {option.hint}
                      </span>
                    </button>
                  )
                })}
              </div>

              {error && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-4 px-5 border-t border-slate-200 bg-[#fafcff]/60 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="px-4 py-2 rounded-lg border border-[#dce4f1] bg-white text-xs font-bold text-[#41526e] hover:bg-[#f5f7fc] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {isExporting ? 'Exporting tickets…' : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Read-only Tickets list corresponding to preview (2).html */
function TicketsListSection({
  departmentId,
  departments,
  overall,
  allDeptSummaries,
  onViewTicket,
}: {
  departmentId?: number
  departments: DepartmentSummary[]
  overall?: AllDeptCounts
  allDeptSummaries?: AllDeptSummary[]
  onViewTicket: (ticketNumber: string) => void
}) {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(20)
  const [copiedTicket, setCopiedTicket] = useState<string | null>(null)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 400)
    return () => clearTimeout(id)
  }, [searchInput])

  const effectiveDept = departmentId ?? (deptFilter ? Number(deptFilter) : undefined)

  const ticketsQuery = useQuery({
    queryKey: ['admin-help-tickets', { page, pageSize, status, priority, search, effectiveDept }],
    queryFn: () =>
      fetchAllTickets({
        page,
        size: pageSize,
        status: status || undefined,
        priority: priority || undefined,
        search: search || undefined,
        departmentId: effectiveDept,
      }),
    placeholderData: keepPreviousData,
  })

  const allRows = ticketsQuery.data?.rows ?? []
  const scopedName =
    departmentId !== undefined ? departments.find((d) => d.id === departmentId)?.name : undefined
  const filterIgnored = !!scopedName && allRows.some((r) => r.department !== scopedName)
  const rows = filterIgnored ? allRows.filter((r) => r.department === scopedName) : allRows
  const totalRecords = ticketsQuery.data?.totalRecords ?? 0
  const isRefreshing = ticketsQuery.isFetching && !ticketsQuery.isLoading

  const hasActiveFilters = Boolean(searchInput || status || priority || deptFilter)

  const handleResetFilters = () => {
    setSearchInput('')
    setSearch('')
    setStatus('')
    setPriority('')
    setDeptFilter('')
    setPage(0)
  }

  const handleCopyTicket = (e: React.MouseEvent, ticketNumber: string) => {
    e.stopPropagation()
    navigator.clipboard.writeText(ticketNumber)
    setCopiedTicket(ticketNumber)
    setTimeout(() => {
      setCopiedTicket((prev) => (prev === ticketNumber ? null : prev))
    }, 1500)
  }

  const selectedDeptSummary =
    departmentId === undefined && deptFilter && allDeptSummaries
      ? allDeptSummaries.find((d) => String(d.id) === deptFilter)
      : undefined
  const activeOverall = selectedDeptSummary ?? overall

  return (
    <>
      {departmentId === undefined && activeOverall && (
        <AllTicketsAnalytics
          overall={activeOverall}
          departments={allDeptSummaries ?? []}
          rows={rows}
          totalRecords={totalRecords}
          selectedDeptName={selectedDeptSummary?.name}
          animSeed={ticketsQuery.dataUpdatedAt}
        />
      )}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden mb-6">
      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-white via-white to-slate-50/50">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">Tickets</h2>
          <span className="text-xs font-semibold text-[#5c6d88] bg-[#f5f7fb] px-2.5 py-1 rounded-full border border-slate-200">
            {totalRecords.toLocaleString()} total
          </span>
          {departmentId === undefined && (
            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-bold whitespace-nowrap shrink-0 hover:bg-blue-700 transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Export Tickets
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Box */}
          <div className="relative min-w-[240px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className="w-full h-9 pl-9 pr-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all shadow-2xs"
              placeholder="Search ticket # or subject"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('')
                  setSearch('')
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Department Filter */}
          {departmentId === undefined && (
            <div className="relative">
              <select
                className="h-9 appearance-none pl-3 pr-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 font-medium focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all cursor-pointer shadow-2xs hover:bg-slate-50"
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name.replace(/_DEPARTMENT$/i, '').replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          )}

          {/* Status Filter */}
          <div className="relative">
            <select
              className="h-9 appearance-none pl-3 pr-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 font-medium focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all cursor-pointer shadow-2xs hover:bg-slate-50"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(0)
              }}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          {/* Priority Filter */}
          <div className="relative">
            <select
              className="h-9 appearance-none pl-3 pr-8 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 font-medium focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all cursor-pointer shadow-2xs hover:bg-slate-50"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value)
                setPage(0)
              }}
            >
              <option value="">All priorities</option>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {humanize(p)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          {/* Reset Filters Button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg border border-dashed border-slate-300 text-slate-400 hover:text-slate-900 hover:border-slate-400 hover:bg-slate-50 transition-colors"
              title="Reset all filters"
              aria-label="Reset all filters"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {exportNotice && (
        <div className="mx-5 mt-3 p-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {exportNotice}
          </span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="p-0.5 rounded-md text-emerald-700 hover:bg-emerald-100 transition-colors"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {filterIgnored && (
        <div className="mx-5 my-3 p-3 rounded-xl bg-[#eef4ff] text-blue-900 border border-[#c7dbfd] text-xs leading-relaxed">
          The Help Center server does not support the department filter yet, so only this page&apos;s{' '}
          <strong>{scopedName}</strong> tickets are shown and the totals cover all departments. Deploy the
          updated Help Center to fix this.
        </div>
      )}

      {ticketsQuery.isLoading ? (
        <div className="p-8">
          <LoadingState message="Loading tickets..." />
        </div>
      ) : ticketsQuery.isError ? (
        <div className="py-12 text-center">
          <p className="text-sm font-semibold text-[#3730a3] mb-3">Could not load tickets.</p>
          <Button variant="secondary" onClick={() => ticketsQuery.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="py-14 text-center">
          <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-400">
            <FileText className="w-5 h-5" />
          </div>
          <strong className="block text-sm font-bold text-slate-800">No tickets found</strong>
          <span className="text-xs text-slate-500 mt-1 block">
            {hasActiveFilters
              ? 'No tickets match your search or filter criteria.'
              : 'No tickets are currently available.'}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      ) : (
        <div className={`transition-opacity ${isRefreshing ? 'opacity-60 pointer-events-none' : ''}`}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-[#f8fafe] border-b border-slate-200 text-[11px] font-bold text-slate-500 tracking-wider uppercase">
                  <th className="py-2.5 px-3 w-[155px]">TICKET #</th>
                  <th className="py-2.5 px-3 min-w-[180px] max-w-[260px]">SUBJECT</th>
                  <th className="py-2.5 px-3 min-w-[140px]">BUSINESS NAME</th>
                  <th className="py-2.5 px-2.5 w-[125px]">DEPARTMENT</th>
                  <th className="py-2.5 px-2 w-[90px]">STATUS</th>
                  <th className="py-2.5 px-2 w-[90px]">PRIORITY</th>
                  <th className="py-2.5 px-3 text-right w-[75px]">DETAILS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eff2f7]">
                {rows.map((row, index) => {
                  const deptStyle = formatDepartment(row.department)
                  const isNearBottom = index >= rows.length - 2 && rows.length > 3
                  return (
                    <tr
                      key={row.ticketNumber}
                      onClick={() => onViewTicket(row.ticketNumber)}
                      className="group hover:bg-[#f6f9fe] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-3 w-[155px]">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                            {row.ticketNumber}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyTicket(e, row.ticketNumber)}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors opacity-60 group-hover:opacity-100"
                            title="Copy ticket number"
                          >
                            {copiedTicket === row.ticketNumber ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 min-w-[180px] max-w-[260px]">
                        <div className="relative group/subject inline-block max-w-full align-middle">
                          <span className="block truncate text-xs font-medium text-slate-800 group-hover:text-blue-600 transition-colors">
                            {row.subject || '—'}
                          </span>
                          {row.subject && row.subject.length > 24 && (
                            <div
                              className={`pointer-events-none absolute left-0 ${
                                isNearBottom ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                              } hidden group-hover/subject:block z-50 w-max max-w-[340px] rounded-lg bg-white px-3 py-2 text-xs font-normal text-slate-900 shadow-lg border border-slate-200 whitespace-normal break-words leading-relaxed animate-in fade-in duration-150 ring-1 ring-black/5`}
                            >
                              {row.subject}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 min-w-[140px]">
                        <strong className="block text-xs font-bold text-slate-800">
                          {row.businessName || row.customerName || '—'}
                        </strong>
                        {row.businessName && row.customerName && row.businessName !== row.customerName && (
                          <span className="block text-[11px] text-slate-500 mt-0.5">
                            {row.customerName}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 w-[125px]">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${deptStyle.className}`}
                        >
                          {deptStyle.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 w-[90px]">
                        <StatusBadge status={row.status || status || 'OPEN'} />
                      </td>
                      <td className="py-2.5 px-2 w-[90px]">
                        <PriorityBadge priority={row.priority || priority || 'MEDIUM'} />
                      </td>
                      <td className="py-2.5 px-3 text-right w-[75px]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onViewTicket(row.ticketNumber)
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#dbe4f3] bg-white text-blue-600 font-semibold text-xs hover:bg-blue-600 hover:text-white transition-all shadow-2xs group/btn active:scale-[0.98]"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600 group-hover/btn:text-white transition-colors" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-slate-200 bg-[#fafcff]/60">
            <TablePagination
              page={page}
              pageSize={pageSize}
              totalResults={totalRecords}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(0)
              }}
              pageSizeOptions={[10, 20, 50, 100]}
              disabled={ticketsQuery.isFetching}
            />
          </div>
        </div>
      )}

      {isExportOpen && (
        <ExportTicketsModal
          departments={departments}
          departmentId={departmentId}
          deptFilter={deptFilter}
          status={status}
          priority={priority}
          search={search}
          onClose={() => setIsExportOpen(false)}
          onExported={(rowCount, truncated) => {
            const count = rowCount.toLocaleString('en-IN')
            setExportNotice(
              truncated
                ? `Exported the first ${count} tickets. Narrow the filters to export the rest.`
                : `Exported ${count} ${rowCount === 1 ? 'ticket' : 'tickets'}.`,
            )
            setTimeout(() => setExportNotice(null), 6000)
          }}
        />
      )}
    </div>
    </>
  )
}

/** Team Workload Table for Department View */
function TeamWorkloadSection({
  dept,
  onViewMember,
}: {
  dept: DepartmentSummary
  onViewMember?: (member: Counts & { email: string; name: string }) => void
}) {
  const [searchTerm, setSearchTerm] = useState('')

  const membersFiltered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    const sorted = [...dept.members].sort((a, b) => unresolvedOf(b) - unresolvedOf(a))
    if (!q) return sorted
    return sorted.filter(
      (m) =>
        (m.name || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q)
    )
  }, [dept.members, searchTerm])

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden mb-6">
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200">
        <div>
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">Department Users</h2>
          <p className="text-xs text-slate-500 mt-1">
            Department users with assigned ticket metrics
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-[#9aa6b9] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-[#9aa6b9] focus:outline-none focus:border-blue-600"
              placeholder="Search user by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="text-xs font-semibold text-[#5c6d88] whitespace-nowrap">
            {dept.members.length} {dept.members.length === 1 ? 'user' : 'users'}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
          <thead>
            <tr className="bg-[#f8fafe] border-b border-slate-200 text-[11px] font-bold text-[#7b89a1] tracking-wider uppercase">
              <th className="py-3 px-4">MEMBER</th>
              <th className="py-3 px-4">TOTAL</th>
              <th className="py-3 px-4">OPEN</th>
              <th className="py-3 px-4">IN PROGRESS</th>
              <th className="py-3 px-4">WAITING</th>
              <th className="py-3 px-4">ESCALATED</th>
              <th className="py-3 px-4">RESOLVED / CLOSED</th>
              <th className="py-3 px-4">RESOLUTION %</th>
              <th className="py-3 px-4 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eff2f7]">
            {membersFiltered.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-xs text-slate-500">
                  No members with assigned tickets found for this department.
                </td>
              </tr>
            ) : (
              membersFiltered.map((m) => {
                const rate = resolutionRate(m)
                return (
                  <tr
                    key={m.email}
                    onClick={() => onViewMember?.(m)}
                    className="hover:bg-[#f9fbff] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4">
                      <strong className="block text-xs font-bold text-slate-900">
                        {m.name || m.email}
                      </strong>
                      {m.name !== m.email && (
                        <span className="block text-[11px] text-[#9aa6b9] font-medium mt-0.5">
                          {m.email}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{m.total}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-600">{m.open}</td>
                    <td className="py-3.5 px-4 font-medium text-[#1e4fa8]">{m.inProgress}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-600">{m.waiting}</td>
                    <td
                      className={`py-3.5 px-4 font-semibold ${
                        m.escalated > 0 ? 'text-[#3730a3]' : 'text-slate-600'
                      }`}
                    >
                      {m.escalated}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#155e75]">{resolvedOf(m)}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-slate-900 min-w-[32px]">{rate}%</span>
                        <div className="w-16 h-1.5 bg-[#e9edf5] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#3aa5bd] rounded-full transition-all duration-300"
                            style={{ width: `${rate}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onViewMember?.(m)
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dbe4f3] bg-white text-blue-600 font-bold text-xs hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-sm"
                      >
                        View User <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Level 3: Department User Details & Assigned Tickets */
function UserDetailsSection({
  member,
  departmentName,
  onBack,
  onViewTicket,
  timeFilter,
}: {
  member: Counts & { email: string; name: string }
  departmentName: string
  onBack: () => void
  onViewTicket: (ticketNumber: string) => void
  timeFilter: TimeRangeFilterValue
}) {
  const [statusTab, setStatusTab] = useState<string>('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(0)
    }, 350)
    return () => clearTimeout(id)
  }, [searchInput])

  const userTicketsQuery = useQuery({
    queryKey: [
      'admin-user-assigned-tickets',
      member.email,
      statusTab,
      page,
      pageSize,
      timeFilter,
    ],
    queryFn: () =>
      fetchAssignedTickets(member.email, {
        page,
        size: pageSize,
        status: statusTab === 'ALL' ? undefined : statusTab,
        days: timeFilter.days,
        months: timeFilter.months !== undefined ? String(timeFilter.months) : undefined,
        period: timeFilter.period,
        startDate: timeFilter.startDate,
        endDate: timeFilter.endDate,
      }),
    placeholderData: keepPreviousData,
  })

  const rawTickets = userTicketsQuery.data?.content ?? []
  const filteredTickets = useMemo(() => {
    if (!search) return rawTickets
    const q = search.toLowerCase()
    return rawTickets.filter(
      (t) =>
        t.ticketNumber?.toLowerCase().includes(q) ||
        t.subject?.toLowerCase().includes(q) ||
        t.creatorName?.toLowerCase().includes(q) ||
        t.creatorEmail?.toLowerCase().includes(q) ||
        t.creatorPhone?.toLowerCase().includes(q),
    )
  }, [rawTickets, search])

  const totalResults = userTicketsQuery.data?.totalRecords ?? 0
  const rate = resolutionRate(member)

  return (
    <div className="space-y-6">
      {/* Breadcrumb & User Profile Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#3f4f6d] hover:bg-[#f8fafe] transition-colors shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Users
            </button>
            <div className="h-6 w-[1px] bg-slate-200" />
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 font-extrabold text-sm border border-blue-100">
                {(member.name || member.email).charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-slate-900">
                    {member.name || member.email}
                  </h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 border border-slate-200">
                    {departmentName}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#687a96] mt-0.5">{member.email}</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-slate-200 bg-[#f8fafe] px-3.5 py-2 text-right">
              <span className="block text-[11px] font-bold uppercase text-slate-500">Resolution Rate</span>
              <span className="text-sm font-extrabold text-[#155e75]">{rate}%</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#f8fafe] px-3.5 py-2 text-right">
              <span className="block text-[11px] font-bold uppercase text-slate-500">Total Assigned</span>
              <span className="text-sm font-extrabold text-slate-900">{member.total}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Member KPI Stat cards */}
      <StatKPISection counts={member} />

      {/* Member Assigned Tickets Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Assigned Tickets</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tickets assigned to {member.name || member.email}
              </p>
            </div>
            <div className="relative min-w-[260px]">
              <Search className="w-4 h-4 text-[#9aa6b9] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-[#9aa6b9] focus:outline-none focus:border-blue-600"
                placeholder="Search ticket #, subject or customer..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {[
              { id: 'ALL', label: 'All', count: member.total },
              { id: 'OPEN', label: 'Open', count: member.open },
              { id: 'IN_PROGRESS', label: 'In Progress', count: member.inProgress },
              { id: 'WAITING_ON_CUSTOMER', label: 'Waiting', count: member.waiting },
              { id: 'ESCALATED', label: 'Escalated', count: member.escalated },
              { id: 'RESOLVED', label: 'Resolved', count: member.resolved },
              { id: 'CLOSED', label: 'Closed', count: member.closed },
            ].map((tab) => {
              const active = statusTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusTab(tab.id)
                    setPage(0)
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-black ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Tickets Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
            <thead>
              <tr className="bg-[#f8fafe] border-b border-slate-200 text-[11px] font-bold text-[#7b89a1] tracking-wider uppercase">
                <th className="py-3 px-4">TICKET</th>
                <th className="py-3 px-4">CUSTOMER</th>
                <th className="py-3 px-4">BUSINESS NAME</th>
                <th className="py-3 px-4">PRIORITY</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4">CREATED</th>
                <th className="py-3 px-4 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff2f7]">
              {userTicketsQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-slate-500">
                    <LoadingState message="Loading user assigned tickets..." />
                  </td>
                </tr>
              ) : filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-slate-500">
                    No tickets found for this filter.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => {
                  const statusConfig = STATUS_COLORS[t.ticketStatus] || STATUS_COLORS.OPEN
                  const priorityConfig = PRIORITY_COLORS[t.priority] || PRIORITY_COLORS.LOW
                  return (
                    <tr
                      key={t.ticketNumber}
                      onClick={() => onViewTicket(t.ticketNumber)}
                      className="cursor-pointer hover:bg-[#f9fbff] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <strong className="block text-xs font-bold text-blue-600 hover:underline">
                            {t.ticketNumber}
                          </strong>
                          {((t.attachments && t.attachments.length > 0) || (t.attachmentCount ?? 0) > 0) && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200"
                              title={`${t.attachments?.length || t.attachmentCount} attachment(s)`}
                            >
                              <Paperclip size={10} className="text-slate-500" />
                              <span>{t.attachments?.length || t.attachmentCount}</span>
                            </span>
                          )}
                        </div>
                        <span className="block text-xs text-slate-900 font-medium max-w-[320px] truncate mt-0.5">
                          {t.subject}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <strong className="block text-xs font-bold text-slate-900">
                          {t.creatorName || '—'}
                        </strong>
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          {t.creatorPhone || t.creatorEmail || '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <strong className="block text-xs font-bold text-slate-900">
                          {t.businessName || '—'}
                        </strong>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                          style={{
                            backgroundColor: priorityConfig.bg,
                            color: priorityConfig.fg,
                            borderColor: priorityConfig.border,
                          }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: priorityConfig.dot }}
                          />
                          {humanize(t.priority)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {(() => {
                          const isWaitingAck = t.ackStatus === 'WAITING_FOR_CUSTOMER_ACK'
                          const isExhaustedAck = t.ackStatus === 'EXHAUSTED_NO_RESPONSE'
                          const isRejectedAck = t.ackStatus === 'REJECTED_BY_CUSTOMER'

                          const effectiveColors = isWaitingAck
                            ? { bg: '#fffbeb', fg: '#b45309', border: '#fcd34d', dot: '#f59e0b' }
                            : isExhaustedAck
                              ? { bg: '#fef2f2', fg: '#b91c1c', border: '#fca5a5', dot: '#ef4444' }
                              : isRejectedAck
                                ? { bg: '#fff1f2', fg: '#be123c', border: '#fda4af', dot: '#f43f5e' }
                                : statusConfig

                          const callDetail = t.ackAttemptCount && t.ackMaxAttempts
                            ? `Attempt ${t.ackAttemptCount}/${t.ackMaxAttempts}${t.ackLastCallStatus ? ` • Call: ${t.ackLastCallStatus}` : ''}`
                            : (t.ackLastCallStatus ? `Call: ${t.ackLastCallStatus}` : '')

                          const ackTooltipMsg = isWaitingAck
                            ? `Wait for OBD Response — Previous/Current Status: ${humanize(t.ticketStatus)}${t.pendingTargetStatus ? ` | Requested: ${humanize(t.pendingTargetStatus)}` : ''}${callDetail ? ` | ${callDetail}` : ''}. Status cannot be changed until customer responds or retries complete.`
                            : isExhaustedAck
                              ? `All OBD attempts exhausted for #${t.ticketNumber} (Status: ${humanize(t.ticketStatus)})${callDetail ? ` • ${callDetail}` : ''}. Please use the Call button to trigger a manual OBD call.`
                              : isRejectedAck
                                ? `Customer rejected closure via OBD (DTMF 2) for #${t.ticketNumber}. Ticket remains in ${humanize(t.ticketStatus)}.`
                                : ''

                          return (
                            <div className="relative inline-block group" onClick={(e) => e.stopPropagation()}>
                              <span
                                role={ackTooltipMsg ? 'button' : undefined}
                                tabIndex={ackTooltipMsg ? 0 : undefined}
                                title={!isWaitingAck ? ackTooltipMsg || undefined : undefined}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${isWaitingAck ? 'cursor-not-allowed select-none' : ackTooltipMsg ? 'cursor-pointer' : ''}`}
                                style={{
                                  backgroundColor: effectiveColors.bg,
                                  color: effectiveColors.fg,
                                  borderColor: effectiveColors.border,
                                }}
                              >
                                {isWaitingAck ? (
                                  <PhoneCall className="w-3 h-3 shrink-0 animate-pulse" />
                                ) : (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: effectiveColors.dot }}
                                  />
                                )}
                                {isWaitingAck ? 'Wait for OBD Response' : humanize(t.ticketStatus)}
                              </span>
                              {isWaitingAck && (
                                <div className="pointer-events-none absolute left-0 top-full z-50 mt-1.5 hidden w-64 rounded-xl border border-slate-200 bg-slate-900 p-3 text-[11px] text-white shadow-xl group-hover:block">
                                  <div className="font-bold text-amber-300">Status Update Locked (OBD Pending)</div>
                                  <div className="mt-1.5 space-y-1 text-slate-200">
                                    <div><span className="text-slate-400">Previous Status:</span> <span className="font-semibold text-white">{humanize(t.ticketStatus)}</span></div>
                                    <div><span className="text-slate-400">Current:</span> <span className="font-semibold text-amber-200">Wait for OBD Response</span></div>
                                    {callDetail && <div><span className="text-slate-400">OBD Call:</span> <span className="font-semibold">{callDetail}</span></div>}
                                    <div className="border-t border-slate-700 pt-1 mt-1">
                                      <div className="text-slate-400">After OBD Response:</div>
                                      <div>• <span className="text-emerald-300 font-semibold">DTMF 1</span> → Updates to <span className="font-semibold">{t.pendingTargetStatus ? humanize(t.pendingTargetStatus) : 'Target Status'}</span></div>
                                      <div>• <span className="text-rose-300 font-semibold">DTMF 2</span> → Stays <span className="font-semibold">{humanize(t.ticketStatus)}</span></div>
                                    </div>
                                  </div>
                                </div>
                              )}
                              {isExhaustedAck && (
                                <div
                                  title={ackTooltipMsg}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    alert(ackTooltipMsg)
                                  }}
                                  className="mt-1 cursor-pointer inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 border border-red-200 hover:bg-red-100"
                                >
                                  <AlertCircle className="w-3 h-3" />
                                  All OBD Attempts Exhausted
                                </div>
                              )}
                              {isRejectedAck && (
                                <div
                                  title={ackTooltipMsg}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    alert(ackTooltipMsg)
                                  }}
                                  className="mt-1 cursor-pointer inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200 hover:bg-rose-100"
                                >
                                  <AlertCircle className="w-3 h-3" />
                                  Customer Rejected (DTMF 2)
                                </div>
                              )}
                            </div>
                          )
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 font-medium">
                        {formatDate(t.ticketCreatedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(t.ackStatus === 'WAITING_FOR_CUSTOMER_ACK' || t.ackStatus === 'EXHAUSTED_NO_RESPONSE') && (
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation()
                                try {
                                  await triggerManualObdAckCall(t.ticketNumber)
                                  alert(`Manual OBD call triggered for #${t.ticketNumber}`)
                                } catch (err) {
                                  alert(err instanceof Error ? err.message : 'Failed to trigger manual call')
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 bg-purple-50 text-purple-700 font-bold text-xs hover:bg-purple-600 hover:text-white transition shadow-sm"
                              title="Trigger manual OBD acknowledgement call"
                            >
                              <PhoneCall className="w-3.5 h-3.5" /> Call
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onViewTicket(t.ticketNumber)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#dbe4f3] bg-white text-blue-600 font-bold text-xs hover:bg-blue-600 hover:text-white transition shadow-sm"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {totalResults > 0 && (
          <div className="p-4 border-t border-slate-200 bg-[#fafcff]/60">
            <TablePagination
              page={page}
              pageSize={pageSize}
              totalResults={totalResults}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setPage(0)
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}

/** Complete Ticket Details & History Modal from preview (3).html */
function TicketDetailsModal({
  ticketNumber,
  onClose,
}: {
  ticketNumber: string | null
  onClose: () => void
}) {
  const [activeTicketNumber, setActiveTicketNumber] = useState<string | null>(ticketNumber)
  const [ticketStack, setTicketStack] = useState<string[]>([])
  const [modalTab, setModalTab] = useState<'details' | 'history' | 'all'>('details')
  const [copied, setCopied] = useState(false)
  const [customerHistoryPage, setCustomerHistoryPage] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    setActiveTicketNumber(ticketNumber)
    setTicketStack([])
    setModalTab('details')
    setCustomerHistoryPage(0)
  }, [ticketNumber])

  const detailsQuery = useQuery({
    queryKey: ['admin-help-ticket', activeTicketNumber],
    queryFn: () => fetchTicketDetails(activeTicketNumber as string),
    enabled: !!activeTicketNumber,
  })

  const rawDetails = detailsQuery.data as {
    creatorId?: number
    createdById?: number
    userDto?: { id?: number; name?: string; email?: string }
  } | undefined
  const creatorId: number | null =
    rawDetails?.userDto?.id ??
    rawDetails?.creatorId ??
    rawDetails?.createdById ??
    null

  const historyQuery = useQuery({
    queryKey: ['admin-help-ticket-history', activeTicketNumber],
    queryFn: () => fetchTicketHistory(activeTicketNumber as string, 0, 50),
    enabled: !!activeTicketNumber && modalTab === 'history',
  })

  const customerHistoryQuery = useQuery({
    queryKey: ['admin-help-customer-history', creatorId, activeTicketNumber, customerHistoryPage],
    queryFn: () =>
      fetchCustomerTicketHistory(creatorId as number, {
        excludeTicket: activeTicketNumber || undefined,
        page: customerHistoryPage,
        size: 10,
      }),
    enabled: !!activeTicketNumber && modalTab === 'all' && typeof creatorId === 'number',
  })

  const details = detailsQuery.data
  const currentStatusKey = String(details?.status || 'OPEN').toUpperCase()
  const isTerminalStatus = currentStatusKey === 'RESOLVED' || currentStatusKey === 'CLOSED'

  useEffect(() => {
    if (!activeTicketNumber || !details?.createdAt || isTerminalStatus) return undefined
    setNowMs(Date.now())
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activeTicketNumber, details?.createdAt, isTerminalStatus])

  const handleCopy = useCallback(() => {
    if (!activeTicketNumber) return
    navigator.clipboard.writeText(activeTicketNumber)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [activeTicketNumber])

  const handleOpenPreviousTicket = useCallback(
    (nextTicketNumber: string) => {
      if (!nextTicketNumber || nextTicketNumber === activeTicketNumber) return
      if (activeTicketNumber) {
        setTicketStack((prev) => [...prev, activeTicketNumber])
      }
      setActiveTicketNumber(nextTicketNumber)
      setModalTab('details')
      setCustomerHistoryPage(0)
    },
    [activeTicketNumber]
  )

  const handleBackTicket = useCallback(() => {
    setTicketStack((prev) => {
      if (prev.length === 0) return prev
      const previous = prev[prev.length - 1]
      setActiveTicketNumber(previous)
      setModalTab('details')
      setCustomerHistoryPage(0)
      return prev.slice(0, -1)
    })
  }, [])

  if (!ticketNumber || !activeTicketNumber) return null

  const statusSteps = [
    { key: 'OPEN', label: 'Open' },
    { key: 'IN_PROGRESS', label: 'In progress' },
    { key: 'WAITING_ON_CUSTOMER', label: 'Waiting on customer' },
    { key: 'ESCALATED', label: 'Escalated' },
    { key: 'RESOLVED', label: 'Resolved' },
    { key: 'CLOSED', label: 'Closed' },
  ]
  const activeStepIdx = Math.max(
    0,
    statusSteps.findIndex((s) => s.key === currentStatusKey)
  )
  const createdMs = details?.createdAt ? new Date(details.createdAt).getTime() : NaN
  const endMs = isTerminalStatus
    ? new Date(details?.resolvedAt || details?.updatedAt || Date.now()).getTime()
    : nowMs
  const elapsedSeconds =
    !Number.isNaN(createdMs) && !Number.isNaN(endMs)
      ? Math.max(0, Math.floor((endMs - createdMs) / 1000))
      : null
  const formatElapsedTimer = (totalSec: number) => {
    const days = Math.floor(totalSec / 86400)
    const hours = Math.floor((totalSec % 86400) / 3600)
    const mins = Math.floor((totalSec % 3600) / 60)
    const secs = totalSec % 60
    const pad = (n: number) => String(n).padStart(2, '0')
    if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`
    if (hours > 0) return `${hours}h ${pad(mins)}m ${pad(secs)}s`
    return `${mins}m ${pad(secs)}s`
  }
  const customerName = details?.userDto?.name || details?.userDto?.email || 'Customer'
  const deptLabel = (details?.departmentName || details?.department?.name || 'Department')
    .replace(/_DEPARTMENT$/i, ' department')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
  const avatarLetter = customerName.trim().charAt(0).toUpperCase() || 'T'

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#121c30]/50 backdrop-blur-[2px] transition-opacity"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-[#f8fafc] w-full max-w-3xl h-full shadow-2xl overflow-hidden flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Blue Gradient Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0 flex-1">
              <div className="w-11 h-11 rounded-xl bg-white/20 border border-white/25 flex items-center justify-center text-base font-extrabold shrink-0">
                {avatarLetter}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold uppercase tracking-tight truncate">
                    {details?.subject || 'Ticket Details'}
                  </h2>
                  {details?.createdAt && (
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                      {formatDate(details.createdAt)}
                    </span>
                  )}
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                    {humanize(details?.priority || 'MEDIUM')} Priority
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-blue-100">
                  {customerName} · {deptLabel}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {ticketStack.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBackTicket}
                      className="inline-flex items-center gap-1 rounded-full bg-white/20 hover:bg-white/30 px-3 py-1 text-xs font-bold text-white transition-colors"
                      title="Go back to previous ticket"
                    >
                      ← Back to {ticketStack[ticketStack.length - 1]}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 font-mono text-xs font-bold transition-colors"
                    title="Copy Ticket ID"
                  >
                    <span>{activeTicketNumber}</span>
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5 text-blue-100" />}
                  </button>
                  {copied && <span className="text-xs font-semibold text-emerald-200">Copied!</span>}
                  {details?.attachments && details.attachments.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                      <Paperclip className="w-3 h-3" />
                      {details.attachments.length} {details.attachments.length === 1 ? 'Attachment' : 'Attachments'}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                    <Shield className="w-3 h-3" /> Read Only
                  </span>
                  {elapsedSeconds !== null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/30 border border-white/20 px-3 py-1 font-mono text-[11px] font-bold text-white">
                      <Clock className="w-3 h-3 text-amber-300" />
                      {isTerminalStatus
                        ? `Resolved in ${formatElapsedTimer(elapsedSeconds)}`
                        : `Time: ${formatElapsedTimer(elapsedSeconds)}`}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scroll Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 overscroll-contain space-y-4">
          {detailsQuery.isLoading ? (
            <div className="py-12">
              <LoadingState message="Loading ticket details..." />
            </div>
          ) : !details ? (
            <div className="py-12 text-center text-sm font-semibold text-red-600">
              Could not load ticket details.
            </div>
          ) : (
            <>
              {/* Horizontal Status Stepper */}
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {statusSteps.map((step, idx) => {
                  const isCurrent = idx === activeStepIdx
                  const isPast = idx < activeStepIdx
                  return (
                    <div key={step.key} className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          isCurrent
                            ? 'border-amber-300 bg-amber-50 text-amber-800 shadow-xs'
                            : isPast
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-400'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isCurrent ? 'bg-amber-500' : isPast ? 'bg-blue-500' : 'bg-slate-300'
                          }`}
                        />
                        {step.label}
                      </span>
                      {idx < statusSteps.length - 1 && (
                        <span className="h-px w-3 bg-slate-300 hidden sm:inline-block" />
                      )}
                    </div>
                  )
                })}
              </div>

              {/* 3 KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-semibold text-emerald-700">Status</div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900">
                    {humanize(details.status)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Step {activeStepIdx + 1} of {statusSteps.length}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-semibold text-blue-600">Department</div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900 truncate">
                    {deptLabel}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {humanize(details.priority)} priority
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-semibold text-indigo-600">Assigned To</div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900 truncate">
                    {details.assignedToName || details.assignedTo || 'Unassigned'}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {details.resolvedAt ? `Resolved ${formatDate(details.resolvedAt)}` : 'Active ticket'}
                  </div>
                </div>
              </div>

              {/* Pill Navigation Tabs */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs">
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { key: 'details', label: 'Overview' },
                    {
                      key: 'history',
                      label: `Status${historyQuery.data?.entries ? ` (${historyQuery.data.entries.length})` : ''}`,
                    },
                    {
                      key: 'all',
                      label: `Previous Tickets${customerHistoryQuery.data?.totalRecords != null ? ` (${customerHistoryQuery.data.totalRecords})` : ''}`,
                    },
                  ].map((t) => {
                    const active = modalTab === t.key
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setModalTab(t.key as 'details' | 'history' | 'all')}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                          active
                            ? 'bg-[#2563eb] text-white shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    detailsQuery.refetch()
                    if (modalTab === 'history') historyQuery.refetch()
                    if (modalTab === 'all') customerHistoryQuery.refetch()
                  }}
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-slate-50 transition-colors shrink-0"
                  title="Refresh"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${detailsQuery.isFetching ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {modalTab === 'details' ? (
                <div key="details" className="space-y-4">
                  {/* Ticket & Customer Information Card */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Ticket &amp; Customer Information
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Copy className="w-3 h-3 text-slate-500" />
                        {activeTicketNumber}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Customer Name
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">
                          {details.userDto?.name || '—'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Business Name
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">
                          {details.businessName || '—'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Email
                        </div>
                        <div className="mt-1 text-xs font-bold text-blue-600 break-all">
                          {details.userDto?.email || '—'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Department
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">{deptLabel}</div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Assigned To
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">
                          {details.assignedToName || details.assignedTo || 'Unassigned'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Resolved At
                        </div>
                        <div
                          className={`mt-1 text-xs font-bold ${
                            details.resolvedAt ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {details.resolvedAt ? formatDate(details.resolvedAt) : 'Not resolved'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Created At
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">
                          {formatDate(details.createdAt)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Last Updated
                        </div>
                        <div className="mt-1 text-xs font-bold text-slate-900">
                          {formatDate(details.updatedAt)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {details.description && (
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                      <div className="text-xs font-extrabold text-slate-900 mb-2">Description</div>
                      <div className="p-3.5 border border-slate-100 rounded-xl bg-slate-50 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {details.description}
                      </div>
                    </div>
                  )}

                  {details.attachments && details.attachments.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                      <div className="text-xs font-extrabold text-slate-900 mb-2 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                        <span>Attachments ({details.attachments.length})</span>
                      </div>
                      <div className="p-3.5 border border-slate-100 rounded-xl bg-slate-50">
                        <TicketAttachmentsView attachments={details.attachments} />
                      </div>
                    </div>
                  )}

                  {details.latestRemark && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 shadow-2xs">
                      <div className="text-xs font-extrabold text-blue-900 mb-1.5">Latest Remark</div>
                      <div className="text-xs text-blue-900 leading-relaxed whitespace-pre-wrap">
                        {details.latestRemark}
                      </div>
                    </div>
                  )}
                </div>
          ) : modalTab === 'history' ? (
            <div key="history">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900">Status History</h3>
                  <p className="text-[11px] font-medium text-[#7c8ba4] mt-0.5">
                    Timeline of changes for this ticket
                  </p>
                </div>
                <StatusBadge status={details.status} />
              </div>

              {historyQuery.isLoading ? (
                <div className="py-8">
                  <LoadingState message="Loading status history..." />
                </div>
              ) : historyQuery.isError ? (
                <div className="py-8 text-center text-xs font-semibold text-red-600">
                  Could not load status transitions.
                </div>
              ) : !historyQuery.data?.entries || historyQuery.data.entries.length === 0 ? (
                <div className="py-10 text-center">
                  <HistoryIcon className="w-8 h-8 text-[#9aa6b9] mx-auto mb-2 opacity-50" />
                  <p className="text-xs font-medium text-[#7c8ba4]">
                    No status transitions recorded yet for this ticket.
                  </p>
                </div>
              ) : (
                <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:top-2 before:bottom-2 before:left-2.5 before:w-0.5 before:bg-[#e5eaf5]">
                  {historyQuery.data.entries.map((entry: TicketHistoryEntry, index: number) => {
                    const isLatest = index === 0
                    return (
                      <div key={entry.id ?? index} className="relative">
                        <div
                          className={`absolute -left-[27px] top-1.5 w-4 h-4 rounded-full border-2 border-white flex items-center justify-center ${
                            isLatest
                              ? 'bg-[#315ff4] ring-2 ring-[#d5e1ff]'
                              : 'bg-slate-400 ring-2 ring-slate-100'
                          }`}
                        />
                        <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-sm">
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={entry.status} />
                              {entry.previousStatus && (
                                <span className="text-[11px] text-[#7c8ba4]">
                                  (from {humanize(entry.previousStatus)})
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-medium text-[#7c8ba4]">
                              {formatDate(entry.updatedAt)}
                            </span>
                          </div>

                          <div className="text-xs text-[#5c6b85] leading-relaxed">
                            {entry.updatedBy && (
                              <span className="font-semibold text-slate-900 mr-2">
                                Updated by {entry.updatedBy}
                              </span>
                            )}
                            {entry.remark && (
                              <p className="mt-1.5 p-2.5 rounded-lg bg-[#f8faff] border border-[#e9edf5] text-xs text-[#475873]">
                                {entry.remark}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div key="all" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900">Customer Previous Tickets</h3>
                  <p className="text-[11px] font-medium text-[#7c8ba4] mt-0.5">
                    {customerHistoryQuery.data?.totalRecords != null
                      ? `${customerHistoryQuery.data.totalRecords} other ticket(s) raised by ${customerHistoryQuery.data.creatorName || details.userDto?.name || 'this customer'}`
                      : 'Previous tickets raised by this customer'}
                  </p>
                </div>
              </div>

              {!creatorId ? (
                <div className="py-10 text-center text-xs font-medium text-[#7c8ba4]">
                  Customer ID not available for this ticket.
                </div>
              ) : customerHistoryQuery.isLoading ? (
                <div className="py-10">
                  <LoadingState message="Loading customer ticket history..." />
                </div>
              ) : customerHistoryQuery.isError ? (
                <div className="py-8 text-center text-xs font-semibold text-red-600">
                  Could not load customer previous tickets.
                </div>
              ) : !customerHistoryQuery.data?.content || customerHistoryQuery.data.content.length === 0 ? (
                <div className="py-10 text-center">
                  <HistoryIcon className="w-8 h-8 text-[#9aa6b9] mx-auto mb-2 opacity-50" />
                  <p className="text-xs font-medium text-[#7c8ba4]">
                    No previous tickets found for this customer.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {customerHistoryQuery.data.content.map((t: CustomerHistoryTicket) => (
                      <div
                        key={t.ticketId || t.ticketNumber}
                        onClick={() => handleOpenPreviousTicket(t.ticketNumber)}
                        className="cursor-pointer border border-slate-200 rounded-xl p-4 bg-white shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-blue-600 hover:underline">{t.ticketNumber}</span>
                              <StatusBadge status={t.status} />
                              {t.priority && (
                                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {humanize(t.priority)}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-slate-900 mt-1">{t.subject}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-medium text-[#7c8ba4]">
                              {formatDate(t.createdAt)}
                            </span>
                            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-600">
                              View Details →
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5c6b85]">
                          <span><strong className="text-slate-900">Department:</strong> {t.departmentName || '—'}</span>
                          <span><strong className="text-slate-900">Assigned To:</strong> {t.assignedToName || t.assignedTo || 'Unassigned'}</span>
                          {t.businessName && <span><strong className="text-slate-900">Business:</strong> {t.businessName}</span>}
                        </div>

                        {t.description && (
                          <p className="mt-2 p-2.5 rounded-lg bg-[#f8faff] border border-[#e9edf5] text-xs text-[#475873] whitespace-pre-wrap">
                            {t.description}
                          </p>
                        )}

                        {t.attachments && t.attachments.length > 0 && (
                          <div className="mt-2.5">
                            <TicketAttachmentsView attachments={t.attachments} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {customerHistoryQuery.data.totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-xs text-[#5c6b85]">
                      <span>
                        Page {customerHistoryQuery.data.currentPage + 1} of {customerHistoryQuery.data.totalPages}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!customerHistoryQuery.data.hasPrevious}
                          onClick={() => setCustomerHistoryPage((p) => Math.max(0, p - 1))}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-[#f2f5fb] disabled:opacity-50"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={!customerHistoryQuery.data.hasNext}
                          onClick={() => setCustomerHistoryPage((p) => p + 1)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-[#f2f5fb] disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 px-6 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] text-[#8996a9] font-medium">
            <Shield className="w-3.5 h-3.5 text-[#8996a9]" />
            <span>View-only administrative access. Ticket operations are handled by the assigned department.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#dce4f1] bg-white text-xs font-bold text-[#41526e] hover:bg-[#f5f7fc] transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

interface AdminHelpSupportPageProps {
  initialTab?: Tab
}

export function AdminHelpSupportPage({ initialTab = 'departments' }: AdminHelpSupportPageProps = {}) {
  const email = getSession()?.user?.email || ''

  const [tab, setTab] = useState<Tab>(initialTab)
  const [selectedDeptId, setSelectedDeptId] = useState<number | null>(null)
  const [selectedMember, setSelectedMember] = useState<(Counts & { email: string; name: string }) | null>(null)
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null)
  const [isCallsHistoryOpen, setIsCallsHistoryOpen] = useState(false)
  const [timeFilter, setTimeFilter] = useState<TimeRangeFilterValue>({ preset: 'all' })

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab)
    }
  }, [initialTab])

  const analyticsQuery = useQuery({
    queryKey: ['admin-help-analytics', email, timeFilter],
    queryFn: () =>
      fetchHelpCenterAnalytics(email, 'SUPERADMIN', {
        days: timeFilter.days,
        months: timeFilter.months,
        period: timeFilter.period,
        startDate: timeFilter.startDate,
        endDate: timeFilter.endDate,
      }),
  })

  const departments = useMemo(
    () => summarizeDepartments(analyticsQuery.data?.users ?? []),
    [analyticsQuery.data],
  )

  const overall = useMemo<Counts>(() => {
    const a = analyticsQuery.data
    if (!a) return EMPTY_COUNTS
    return {
      total: a.overallTotalTickets ?? 0,
      open: a.overallOpen ?? 0,
      inProgress: a.overallInProgress ?? 0,
      waiting: a.overallWaitingOnCustomer ?? 0,
      escalated: a.overallEscalated ?? 0,
      resolved: a.overallResolved ?? 0,
      closed: a.overallClosed ?? 0,
    }
  }, [analyticsQuery.data])

  const attentionDeptId = useMemo(() => {
    const worst = [...departments].sort((a, b) => unresolvedOf(b) - unresolvedOf(a))[0]
    return worst && unresolvedOf(worst) > 0 ? worst.id : undefined
  }, [departments])

  const selectedDept = departments.find((d) => d.id === selectedDeptId) ?? null
  const isRefreshingAnalytics = analyticsQuery.isFetching && !analyticsQuery.isLoading

  const pageTitle = useMemo(() => {
    if (tab === 'departments') {
      if (selectedDept && selectedMember) {
        return `${selectedMember.name || selectedMember.email} — User Performance`
      }
      if (selectedDept) {
        return `${selectedDept.name} — Department Users`
      }
      return 'Help & Support — All Departments'
    }
    return 'Help & Support — All Tickets'
  }, [tab, selectedDept, selectedMember])

  const pageDescription = useMemo(() => {
    if (tab === 'departments') {
      if (selectedDept && selectedMember) {
        return `Assigned ticket metrics and customer tickets for ${selectedMember.name || selectedMember.email}.`
      }
      if (selectedDept) {
        return `Team members, ticket workload, and tickets for ${selectedDept.name}.`
      }
      return 'All registered departments with team workload and ticket performance.'
    }
    return 'Search and inspect customer tickets across all departments.'
  }, [tab, selectedDept, selectedMember])

  const headerActions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setIsCallsHistoryOpen(true)}
        title="Calls made from tickets (all departments), with recordings"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
      >
        <PhoneCall className="h-3.5 w-3.5 text-emerald-600" />
        Calls View
      </button>
      <RefreshButton
        onRefresh={() => analyticsQuery.refetch()}
        isRefreshing={analyticsQuery.isFetching}
        label="overview"
      />
    </div>
  )

  return (
    <PageLayout>
      {tab !== 'tickets' && tab !== 'calls' && (
        <PageHeader
          title={pageTitle}
          description={pageDescription}
          actions={headerActions}
        />
      )}

      <CallsHistoryModal
        open={isCallsHistoryOpen}
        onClose={() => setIsCallsHistoryOpen(false)}
        title="Calls View"
        defaultSource="TICKET"
        lockSource
      />

      {/* Time Range Filter Bar (hidden on Tickets Calls tab which has its own date range picker) */}
      {tab !== 'calls' && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <TimeRangeFilter
            value={timeFilter}
            onChange={setTimeFilter}
            disabled={analyticsQuery.isFetching}
          />
          {tab === 'tickets' && headerActions}
        </div>
      )}

      {tab === 'calls' ? (
        <TicketsCallsView onViewTicket={setSelectedTicket} />
      ) : analyticsQuery.isLoading ? (
        <div className="py-12">
          <LoadingState message="Loading Help & Support data..." />
        </div>
      ) : analyticsQuery.isError || !analyticsQuery.data ? (
        <Card>
          <div className="py-10 text-center text-[#3730a3]">
            <p className="text-sm font-semibold mb-3">Could not load the Help Center data.</p>
            <Button variant="secondary" onClick={() => analyticsQuery.refetch()}>
              Try again
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* TAB 1: All Departments (3-Level Drilldown) */}
          {tab === 'departments' && (
            <div
              className={`transition-opacity ${isRefreshingAnalytics ? 'opacity-60 pointer-events-none' : ''}`}
              aria-busy={isRefreshingAnalytics}
            >
              {selectedDept && selectedMember ? (
                // Level 3: Department User Details & Tickets
                <UserDetailsSection
                  member={selectedMember}
                  departmentName={selectedDept.name}
                  onBack={() => setSelectedMember(null)}
                  onViewTicket={setSelectedTicket}
                  timeFilter={timeFilter}
                />
              ) : selectedDept ? (
                // Level 2: Department Users & Workload
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <button
                      onClick={() => {
                        setSelectedDeptId(null)
                        setSelectedMember(null)
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#3f4f6d] hover:bg-[#f8fafe] transition-colors shadow-sm"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> All Departments
                    </button>
                    <span className="text-[#9aa6b9] text-xs">/</span>
                    <span className="text-xs font-bold text-slate-900">{selectedDept.name}</span>
                  </div>

                  <StatKPISection counts={selectedDept} />

                  <TeamWorkloadSection
                    dept={selectedDept}
                    onViewMember={(m) => setSelectedMember(m)}
                  />

                  <TicketsListSection
                    departmentId={selectedDept.id}
                    departments={departments}
                    onViewTicket={setSelectedTicket}
                  />
                </div>
              ) : (
                // Level 1: List of all departments (always show full analytics UI even when counts are 0)
                <div>
                  <AllDepartmentsTicketAnalytics
                    departments={departments}
                    overall={overall}
                    rawUsers={analyticsQuery.data?.users ?? []}
                    animSeed={analyticsQuery.dataUpdatedAt}
                    onViewDepartment={(id) => {
                      setSelectedDeptId(id)
                      setSelectedMember(null)
                    }}
                  />
                  <DelayedTicketsSection
                    scope="admin"
                    timeFilter={timeFilter}
                    onViewTicket={setSelectedTicket}
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB 2: All Tickets */}
          {tab === 'tickets' && (
            <TicketsListSection
              departments={departments}
              overall={overall}
              allDeptSummaries={departments}
              onViewTicket={setSelectedTicket}
            />
          )}
        </>
      )}

      {/* Modern Ticket Details & Status History Modal */}
      <TicketDetailsModal
        ticketNumber={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />
    </PageLayout>
  )
}
