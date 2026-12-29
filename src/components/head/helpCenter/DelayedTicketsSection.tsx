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
  Timer,
  FileText,
} from 'lucide-react'
import { fetchAllTickets, fetchDepartmentTickets } from '../../../api/help-center.api'
import type { TimeRangeFilterValue } from './TimeRangeFilter'
import { DailyExecutiveSummaryModal } from './DailyExecutiveSummaryModal'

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

type DelayCategory = 'at_risk' | 'critical' | 'waiting'

interface AnalyzedDelayedTicket extends DelayedTicketItem {
  ageHours: number
  idleHours: number
  remainingMs: number | null
  slaTargetLabel: string
  reasonLabel: string
  reasonDetail: string
  severity: DelaySeverity
  category: DelayCategory
}

interface DelayedTicketsSectionProps {
  scope: 'department' | 'admin'
  userEmail?: string
  timeFilter?: TimeRangeFilterValue
  onViewTicket?: (ticketNumber: string) => void
}

const SLA_HOURS_BY_PRIORITY: Record<string, { followup: number; resolve: number }> = {
  CRITICAL: { followup: 4, resolve: 12 },
  HIGH: { followup: 8, resolve: 24 },
  MEDIUM: { followup: 24, resolve: 48 },
  LOW: { followup: 24, resolve: 72 },
}

const AT_RISK_WINDOW_MS = 2 * 3_600_000

function formatAge(hours: number): string {
  if (!Number.isFinite(hours) || hours < 1) return '< 1h'
  if (hours < 24) return `${Math.floor(hours)}h`
  const days = Math.floor(hours / 24)
  const rem = Math.floor(hours % 24)
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`
}

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) {
    return `Breached ${formatAge(Math.abs(remainingMs) / 3_600_000)} ago`
  }
  const totalSeconds = Math.floor(remainingMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours >= 1) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m left`
  }
  return `${minutes}m ${String(seconds).padStart(2, '0')}s left`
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
  const targetHours = status === 'OPEN' ? sla.followup : sla.resolve
  const slaTargetLabel = status === 'OPEN' ? 'Pickup SLA' : 'Resolve SLA'
  const deadlineMs = createdMs + targetHours * 3_600_000
  const remainingMs = deadlineMs - nowMs
  const isAtRiskWindow = remainingMs > 0 && (remainingMs <= AT_RISK_WINDOW_MS || ageHours >= targetHours * 0.8)

  if (ack === 'REJECTED_BY_CUSTOMER') {
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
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
      remainingMs,
      slaTargetLabel,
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
      remainingMs,
      slaTargetLabel,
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
      remainingMs,
      slaTargetLabel,
      reasonLabel: 'Escalated',
      reasonDetail: `Escalated and unresolved for ${formatAge(ageHours)}`,
      severity: 'critical',
      category: 'critical',
    }
  }

  if (status === 'WAITING_ON_CUSTOMER' && (idleHours >= 12 || ageHours >= sla.resolve * 0.8)) {
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
      reasonLabel: 'Waiting on Customer',
      reasonDetail:
        ageHours >= sla.resolve
          ? `Customer reply pending (${formatAge(ageHours)} · SLA overdue)`
          : `Pending customer reply for ${formatAge(idleHours)}`,
      severity: ageHours >= sla.resolve ? 'critical' : 'warning',
      category: 'waiting',
    }
  }

  if (isAtRiskWindow) {
    const urgent = remainingMs <= 30 * 60_000
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
      reasonLabel: item.isUnassigned ? 'Unassigned · Expiring Soon' : 'Expiring Soon',
      reasonDetail: `${slaTargetLabel} (${targetHours}h) nearing breach`,
      severity: urgent ? 'critical' : 'warning',
      category: 'at_risk',
    }
  }

  if (item.isUnassigned) {
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
      reasonLabel: 'Unassigned',
      reasonDetail: `Waiting for agent assignment (${formatAge(ageHours)})`,
      severity: ageHours >= sla.followup ? 'critical' : 'warning',
      category: 'critical',
    }
  }

  if (status === 'OPEN' && remainingMs <= 0) {
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
      reasonLabel: 'Not Picked Up (Open)',
      reasonDetail:
        ageHours >= sla.resolve
          ? `Still OPEN for ${formatAge(ageHours)} (exceeded ${sla.resolve}h SLA)`
          : `Still OPEN after ${formatAge(ageHours)} (target ${sla.followup}h)`,
      severity: 'critical',
      category: 'critical',
    }
  }

  if (ageHours >= sla.resolve) {
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
      reasonLabel: 'In Progress Overdue',
      reasonDetail: `Exceeded ${sla.resolve}h resolve target`,
      severity: 'critical',
      category: 'critical',
    }
  }

  if (idleHours >= 24) {
    return {
      ...item,
      ageHours,
      idleHours,
      remainingMs,
      slaTargetLabel,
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
  if (label.includes('Expiring')) return <Timer className="h-3.5 w-3.5 shrink-0" />
  if (label.includes('OBD')) return <PhoneOff className="h-3.5 w-3.5 shrink-0" />
  if (label.includes('Unassigned')) return <UserX className="h-3.5 w-3.5 shrink-0" />
  if (label.includes('Waiting')) return <Hourglass className="h-3.5 w-3.5 shrink-0" />
  return <Clock className="h-3.5 w-3.5 shrink-0" />
}

function countdownBadgeClass(remainingMs: number): string {
  if (remainingMs <= 0) return 'bg-rose-50 text-rose-700 border-rose-200'
  if (remainingMs <= 30 * 60_000) return 'bg-rose-50 text-rose-700 border-rose-200'
  if (remainingMs <= AT_RISK_WINDOW_MS) return 'bg-amber-50 text-amber-800 border-amber-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

export function DelayedTicketsSection({
  scope,
  userEmail,
  timeFilter,
  onViewTicket,
}: DelayedTicketsSectionProps) {
  const [items, setItems] = useState<DelayedTicketItem[]>([])
  const [loading, setLoading] = useState(false)
  const [filterMode, setFilterMode] = useState<'all' | DelayCategory>('all')
  const [showAll, setShowAll] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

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
    const severityOrder: Record<DelaySeverity, number> = { critical: 0, warning: 1, info: 2 }
    return items
      .map((item) => analyzeTicket(item, nowMs))
      .filter((x): x is AnalyzedDelayedTicket => x !== null)
      .sort((a, b) => {
        if (a.category === 'at_risk' && b.category === 'at_risk') {
          return (a.remainingMs ?? Number.MAX_SAFE_INTEGER) - (b.remainingMs ?? Number.MAX_SAFE_INTEGER)
        }
        const sevDiff = severityOrder[a.severity] - severityOrder[b.severity]
        return sevDiff !== 0 ? sevDiff : b.ageHours - a.ageHours
      })
  }, [items, nowMs])

  const atRiskCount = useMemo(
    () => delayed.filter((d) => d.category === 'at_risk').length,
    [delayed]
  )

  useEffect(() => {
    if (items.length === 0) return undefined
    const intervalMs = atRiskCount > 0 ? 1000 : 30_000
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [items.length, atRiskCount])

  const reasonCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of delayed) {
      map.set(d.reasonLabel, (map.get(d.reasonLabel) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  }, [delayed])

  const filtered = useMemo(() => {
    const list = filterMode === 'all' ? delayed : delayed.filter((d) => d.category === filterMode)
    if (filterMode === 'at_risk') {
      return [...list].sort(
        (a, b) => (a.remainingMs ?? Number.MAX_SAFE_INTEGER) - (b.remainingMs ?? Number.MAX_SAFE_INTEGER)
      )
    }
    return list
  }, [delayed, filterMode])

  const visibleRows = showAll ? filtered : filtered.slice(0, 6)

  return (
    <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold text-slate-900">
                Attention Needed — SLA Risk Radar &amp; Delayed Tickets
              </h3>
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200">
                {delayed.length} stuck / at risk
              </span>
              {atRiskCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  {atRiskCount} expiring soon
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Live SLA countdown for tickets nearing breach alongside overdue, unassigned, and OBD-pending tickets.
            </p>
          </div>
        </div>

        {/* Filter Pills + Daily Summary */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-[11.5px] font-bold text-blue-700 transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            Daily Summary
          </button>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { key: 'all', label: `All (${delayed.length})` },
              {
                key: 'at_risk',
                label: `Expiring Soon (${atRiskCount})`,
              },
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
                  onClick={() => setFilterMode(tab.key as 'all' | DelayCategory)}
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
                  <th className="px-3.5 py-2.5">SLA Countdown</th>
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
                        <span className="font-mono font-bold text-blue-600">{row.ticketNumber}</span>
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
                    <td className="px-3.5 py-2.5">
                      {row.remainingMs !== null ? (
                        <div>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${countdownBadgeClass(
                              row.remainingMs
                            )}`}
                          >
                            {row.remainingMs > 0 && row.remainingMs <= 30 * 60_000 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                            )}
                            {formatCountdown(row.remainingMs)}
                          </span>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">{row.slaTargetLabel}</p>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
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
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                {showAll ? 'Show less' : `Show all ${filtered.length} delayed tickets`}
              </button>
            </div>
          )}
        </>
      )}

      <DailyExecutiveSummaryModal
        open={summaryOpen}
        scope={scope}
        userEmail={userEmail}
        onClose={() => setSummaryOpen(false)}
      />
    </div>
  )
}
