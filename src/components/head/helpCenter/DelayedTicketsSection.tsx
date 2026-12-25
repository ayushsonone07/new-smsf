import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  PhoneOff,
  UserX,
  Hourglass,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
} from 'lucide-react'
import { fetchAllTickets, fetchDepartmentTickets } from '../../../api/help-center.api'
import type { TimeRangeFilterValue } from './TimeRangeFilter'

export interface DelayedTicketItem {
  ticketNumber: string
  subject: string
  status: string
  priority: string
  createdAt: string
  updatedAt?: string | null
  departmentName?: string | null
  customerName?: string | null
  assigneeName?: string | null
  isUnassigned?: boolean
  ackStatus?: string | null
}

type DelaySeverity = 'critical' | 'warning' | 'info'

interface AnalyzedDelayedTicket extends DelayedTicketItem {
  ageHours: number
  idleHours: number
  reasonLabel: string
  reasonDetail: string
  severity: DelaySeverity
  category: 'critical' | 'waiting'
}

interface DelayedTicketsSectionProps {
  scope: 'department' | 'admin'
  timeFilter?: TimeRangeFilterValue
  onViewTicket?: (ticketNumber: string) => void
}

const SLA_HOURS_BY_PRIORITY: Record<string, { followup: number; resolve: number }> = {
  CRITICAL: { followup: 4, resolve: 12 },
  HIGH: { followup: 8, resolve: 24 },
  MEDIUM: { followup: 24, resolve: 48 },
  LOW: { followup: 24, resolve: 72 },
}

function formatAge(hours: number): string {
  if (!Number.isFinite(hours) || hours < 1) return '< 1h'
  if (hours < 24) return `${Math.floor(hours)}h`
  const days = Math.floor(hours / 24)
  const rem = Math.floor(hours % 24)
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`
}

function cleanLabel(value?: string | null): string {
  if (!value) return '—'
  return value
    .replace(/_DEPARTMENT$/i, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function analyzeTicket(item: DelayedTicketItem, nowMs: number): AnalyzedDelayedTicket | null {
  const status = String(item.status || '').toUpperCase()
  if (status === 'RESOLVED' || status === 'CLOSED') return null

  const createdMs = item.createdAt ? new Date(item.createdAt).getTime() : NaN
  if (Number.isNaN(createdMs)) return null

  const updatedMs = item.updatedAt ? new Date(item.updatedAt).getTime() : createdMs
  const ageHours = Math.max(0, (nowMs - createdMs) / 3_600_000)
  const idleHours = Math.max(0, (nowMs - (Number.isNaN(updatedMs) ? createdMs : updatedMs)) / 3_600_000)

  const priorityKey = String(item.priority || 'MEDIUM').toUpperCase()
  const sla = SLA_HOURS_BY_PRIORITY[priorityKey] ?? SLA_HOURS_BY_PRIORITY.MEDIUM
  const ack = String(item.ackStatus || '').toUpperCase()

  if (ack === 'REJECTED_BY_CUSTOMER') {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'OBD Rejected (DTMF 2)',
      reasonDetail: 'Customer rejected closure on OBD call',
      severity: 'critical',
      category: 'waiting',
    }
  }

  if (ack === 'EXHAUSTED') {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'No OBD Response',
      reasonDetail: 'All OBD attempts exhausted; manual call needed',
      severity: 'critical',
      category: 'waiting',
    }
  }

  if (ack === 'WAITING_FOR_CUSTOMER_ACK') {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'Waiting for OBD Reply',
      reasonDetail: 'Awaiting customer DTMF confirmation',
      severity: 'info',
      category: 'waiting',
    }
  }

  if (status === 'ESCALATED') {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'Escalated',
      reasonDetail: `Escalated and unresolved for ${formatAge(ageHours)}`,
      severity: 'critical',
      category: 'critical',
    }
  }

  if (item.isUnassigned) {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'Unassigned',
      reasonDetail: `Waiting for agent assignment (${formatAge(ageHours)})`,
      severity: ageHours >= sla.followup ? 'critical' : 'warning',
      category: 'critical',
    }
  }

  if (status === 'WAITING_ON_CUSTOMER' && (idleHours >= 12 || ageHours >= sla.resolve * 0.8)) {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'Waiting on Customer',
      reasonDetail:
        ageHours >= sla.resolve
          ? `Customer reply pending (${formatAge(ageHours)} · SLA overdue)`
          : `Pending customer reply for ${formatAge(idleHours)}`,
      severity: ageHours >= sla.resolve ? 'critical' : 'warning',
      category: 'waiting',
    }
  }

  if (status === 'OPEN' && ageHours >= sla.followup * 0.8) {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'Not Picked Up (Open)',
      reasonDetail:
        ageHours >= sla.resolve
          ? `Still OPEN for ${formatAge(ageHours)} (exceeded ${sla.resolve}h SLA)`
          : `Still OPEN after ${formatAge(ageHours)} (target ${sla.followup}h)`,
      severity: ageHours >= sla.resolve ? 'critical' : 'warning',
      category: 'critical',
    }
  }

  if (ageHours >= sla.resolve) {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'In Progress Overdue',
      reasonDetail: `Exceeded ${sla.resolve}h resolve target`,
      severity: 'critical',
      category: 'critical',
    }
  }

  if (ageHours >= sla.resolve * 0.8) {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'SLA 80%+ Risk',
      reasonDetail: `Nearing ${sla.resolve}h resolve deadline`,
      severity: 'warning',
      category: 'critical',
    }
  }

  if (idleHours >= 24) {
    return {
      ...item,
      ageHours,
      idleHours,
      reasonLabel: 'No Recent Update',
      reasonDetail: `No status update in ${formatAge(idleHours)}`,
      severity: 'warning',
      category: 'critical',
    }
  }

  return null
}

function severityBadgeClass(severity: DelaySeverity): string {
  if (severity === 'critical') return 'bg-rose-50 text-rose-700 border-rose-200'
  if (severity === 'warning') return 'bg-amber-50 text-amber-800 border-amber-200'
  return 'bg-blue-50 text-blue-700 border-blue-200'
}

function ReasonIcon({ label }: { label: string }) {
  if (label.includes('OBD')) return <PhoneOff className="h-3.5 w-3.5 shrink-0" />
  if (label.includes('Unassigned')) return <UserX className="h-3.5 w-3.5 shrink-0" />
  if (label.includes('Waiting')) return <Hourglass className="h-3.5 w-3.5 shrink-0" />
  return <Clock className="h-3.5 w-3.5 shrink-0" />
}

export function DelayedTicketsSection({
  scope,
  timeFilter,
  onViewTicket,
}: DelayedTicketsSectionProps) {
  const [items, setItems] = useState<DelayedTicketItem[]>([])
  const [loading, setLoading] = useState(false)
  const [filterMode, setFilterMode] = useState<'all' | 'critical' | 'waiting'>('all')
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)

    const load = async () => {
      try {
        if (scope === 'department') {
          const res = await fetchDepartmentTickets({
            page: 0,
            size: 150,
            days: timeFilter?.days,
            months: timeFilter?.months,
            period: timeFilter?.period,
            startDate: timeFilter?.startDate,
            endDate: timeFilter?.endDate,
            signal: controller.signal,
          })
          if (controller.signal.aborted) return
          setItems(
            (res.content || []).map((t) => ({
              ticketNumber: t.ticketNumber,
              subject: t.subject || 'No Subject',
              status: t.ticketStatus,
              priority: t.priority,
              createdAt: t.ticketCreatedAt,
              updatedAt: t.ticketUpdatedAt,
              departmentName: t.departmentName,
              customerName: t.creatorName || t.businessName,
              assigneeName: t.unassigned ? null : t.assignedToName || t.assignedToEmail,
              isUnassigned: t.unassigned,
              ackStatus: t.ackStatus,
            }))
          )
        } else {
          const res = await fetchAllTickets({ page: 0, size: 150 })
          if (controller.signal.aborted) return
          setItems(
            (res.rows || []).map((t) => ({
              ticketNumber: t.ticketNumber,
              subject: t.subject || 'No Subject',
              status: t.status || 'OPEN',
              priority: t.priority || 'MEDIUM',
              createdAt: t.createdAt || '',
              departmentName: t.department,
              customerName: t.customerName || t.businessName,
            }))
          )
        }
      } catch {
        if (!controller.signal.aborted) setItems([])
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    load()
    return () => controller.abort()
  }, [
    scope,
    timeFilter?.days,
    timeFilter?.months,
    timeFilter?.period,
    timeFilter?.startDate,
    timeFilter?.endDate,
  ])

  const delayed = useMemo(() => {
    const nowMs = Date.now()
    const severityOrder: Record<DelaySeverity, number> = { critical: 0, warning: 1, info: 2 }
    return items
      .map((item) => analyzeTicket(item, nowMs))
      .filter((x): x is AnalyzedDelayedTicket => x !== null)
      .sort((a, b) => {
        const sevDiff = severityOrder[a.severity] - severityOrder[b.severity]
        return sevDiff !== 0 ? sevDiff : b.ageHours - a.ageHours
      })
  }, [items])

  const reasonCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of delayed) {
      map.set(d.reasonLabel, (map.get(d.reasonLabel) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  }, [delayed])

  const filtered = useMemo(() => {
    if (filterMode === 'all') return delayed
    return delayed.filter((d) => d.category === filterMode)
  }, [delayed, filterMode])

  const visibleRows = showAll ? filtered : filtered.slice(0, 6)

  return (
    <div className="mt-5 rounded-2xl border border-[#e3e9f2] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold text-slate-900">
                Attention Needed — Why Tickets Are Delayed
              </h3>
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200">
                {delayed.length} stuck / at risk
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Auto-detected from ticket status, OBD response, and priority SLA targets.
            </p>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          {[
            { key: 'all', label: `All (${delayed.length})` },
            {
              key: 'critical',
              label: `SLA / Action (${delayed.filter((d) => d.category === 'critical').length})`,
            },
            {
              key: 'waiting',
              label: `Customer / OBD (${delayed.filter((d) => d.category === 'waiting').length})`,
            },
          ].map((tab) => {
            const active = filterMode === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key as 'all' | 'critical' | 'waiting')}
                className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Top Reason Summary Chips */}
      {reasonCounts.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {reasonCounts.map(([reason, count]) => (
            <span
              key={reason}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-semibold text-slate-700"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span>{reason}:</span>
              <span className="font-bold text-slate-900">{count}</span>
            </span>
          ))}
        </div>
      )}

      {/* List / Empty State */}
      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center py-8 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Checking active tickets for delays...
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 py-6 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>No delayed or stuck tickets right now. Everything is within SLA.</span>
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">Ticket</th>
                  <th className="px-3.5 py-2.5">Status &amp; Age</th>
                  {scope === 'department' && <th className="px-3.5 py-2.5">Assigned To</th>}
                  {scope === 'admin' && <th className="px-3.5 py-2.5">Department</th>}
                  <th className="px-3.5 py-2.5">Delay Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleRows.map((row) => (
                  <tr
                    key={row.ticketNumber}
                    onClick={() => onViewTicket?.(row.ticketNumber)}
                    className={onViewTicket ? 'cursor-pointer transition hover:bg-slate-50/80' : ''}
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#2563eb]">{row.ticketNumber}</span>
                        {onViewTicket && <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />}
                      </div>
                      <p className="mt-0.5 max-w-[260px] truncate font-semibold text-slate-800">
                        {row.subject}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="font-semibold text-slate-800">{cleanLabel(row.status)}</span>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Age: <strong className="text-slate-700">{formatAge(row.ageHours)}</strong> · {cleanLabel(row.priority)}
                      </p>
                    </td>
                    {scope === 'department' && (
                      <td className="px-3.5 py-2.5">
                        {row.isUnassigned ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                            Unassigned
                          </span>
                        ) : (
                          <span className="font-medium text-slate-700">{row.assigneeName || '—'}</span>
                        )}
                      </td>
                    )}
                    {scope === 'admin' && (
                      <td className="px-3.5 py-2.5 font-medium text-slate-700">
                        {cleanLabel(row.departmentName)}
                      </td>
                    )}
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${severityBadgeClass(
                          row.severity
                        )}`}
                      >
                        <ReasonIcon label={row.reasonLabel} />
                        {row.reasonLabel}
                      </span>
                      <p className="mt-0.5 text-[11px] text-slate-500">{row.reasonDetail}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filtered.length > 6 && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="text-xs font-semibold text-[#2563eb] hover:underline"
              >
                {showAll ? 'Show less' : `Show all ${filtered.length} delayed tickets`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
