import { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react'
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  ExternalLink,
  PhoneCall,
  PhoneOutgoing,
  Clock,
  GitCommitHorizontal,
} from 'lucide-react'
import type {
  TicketHistoryEntry,
  CustomerHistoryTicket,
} from '../../../features/departments/types/help-center.types'
import {
  fetchTicketHistory,
  fetchCustomerTicketHistory,
} from '../../../api/help-center.api'
import { getCallsHistory, type AirtelCallSummary } from '../../../api/airtel.api'
import { getHelpCenterObdResponses, type AirtelObdResponseItem } from '../../../api/voice-campaign.api'

export type TicketActivityFilter = 'overview' | 'all' | 'status' | 'calls' | 'tickets'

interface TicketInlineHistoryPanelProps {
  ticketNumber: string
  creatorId?: number | null
  previousTicketCount?: number | null
  hasOtherTickets?: boolean
  canViewStatusHistory?: boolean
  overviewNode?: ReactNode
}

function formatWhen(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function formatDurationMs(ms?: number | null) {
  if (!ms || ms <= 0) return ''
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`
}

function formatDurationSec(sec?: number | null) {
  if (!sec || sec <= 0) return ''
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`
}

function prettyStatus(value?: string | null) {
  if (!value) return 'Updated'
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function initials(name?: string | null) {
  const s = (name || 'SY').trim()
  const parts = s.split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return s.slice(0, 2).toUpperCase()
}

function ticketStatusPillClass(status?: string | null) {
  switch (String(status || '').toUpperCase()) {
    case 'OPEN':
      return 'bg-amber-50 text-amber-700 border-amber-200'
    case 'IN_PROGRESS':
      return 'bg-blue-50 text-blue-700 border-blue-200'
    case 'WAITING_ON_CUSTOMER':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200'
    case 'ESCALATED':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'RESOLVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'CLOSED':
      return 'bg-slate-100 text-slate-700 border-slate-200'
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200'
  }
}

function callStatusPillClass(status?: string | null) {
  const s = String(status || '').toUpperCase()
  if (s.includes('ANSWER') || s.includes('COMPLETE') || s.includes('CONNECT')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
  if (s.includes('MISS') || s.includes('FAIL') || s.includes('BUSY') || s.includes('REJECT')) {
    return 'bg-rose-50 text-rose-700 border-rose-200'
  }
  return 'bg-blue-50 text-blue-700 border-blue-200'
}

function getStatusEntryTitle(entry: TicketHistoryEntry) {
  const remark = (entry.remark || '').trim()
  if (/waiting for customer acknowledgement/i.test(remark)) {
    return 'Resolution approval requested'
  }
  const prev = entry.previousStatus ? prettyStatus(entry.previousStatus) : ''
  const next = entry.status ? prettyStatus(entry.status) : ''
  if (prev && next && prev !== next) {
    return `${prev} → ${next}`
  }
  return next || 'Status updated'
}

type UnifiedActivityItem =
  | {
      kind: 'status'
      id: string
      timestamp: number
      title: string
      statusCode: string
      rightLabel: string
      remark?: string
      updatedBy: string
      assignedTo?: string | null
    }
  | {
      kind: 'click-to-call'
      id: string
      timestamp: number
      title: string
      statusLabel: string
      durationLabel: string
      whenLabel: string
      callerLabel: string
      recordingUrl?: string | null
    }
  | {
      kind: 'voice-call'
      id: string
      timestamp: number
      title: string
      statusLabel: string
      durationLabel: string
      whenLabel: string
      details: string
    }

export function TicketInlineHistoryPanel({
  ticketNumber,
  creatorId,
  previousTicketCount,
  hasOtherTickets = false,
  canViewStatusHistory = true,
  overviewNode,
}: TicketInlineHistoryPanelProps) {
  const defaultTab: TicketActivityFilter = overviewNode ? 'overview' : canViewStatusHistory ? 'all' : 'calls'
  const [filter, setFilter] = useState<TicketActivityFilter>(defaultTab)
  const [statusEntries, setStatusEntries] = useState<TicketHistoryEntry[]>([])
  const [clickCalls, setClickCalls] = useState<AirtelCallSummary[]>([])
  const [voiceCalls, setVoiceCalls] = useState<AirtelObdResponseItem[]>([])
  const [otherTickets, setOtherTickets] = useState<CustomerHistoryTicket[]>([])
  const [loading, setLoading] = useState(false)
  const [ticketsLoading, setTicketsLoading] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [callsError, setCallsError] = useState<string | null>(null)
  const [ticketsError, setTicketsError] = useState<string | null>(null)

  const showTicketsPill = Boolean(hasOtherTickets && creatorId)

  const loadAll = useCallback(async () => {
    if (!ticketNumber) return
    setLoading(true)
    setStatusError(null)
    setCallsError(null)

    const [statusRes, clickRes, obdRes] = await Promise.allSettled([
      canViewStatusHistory ? fetchTicketHistory(ticketNumber, 0, 50) : Promise.resolve({ entries: [] as TicketHistoryEntry[] }),
      getCallsHistory({ ticketNumber, page: 0, size: 30, contextType: 'TICKET' }),
      getHelpCenterObdResponses({ ticketNumber, page: 0, size: 30 }),
    ])

    if (statusRes.status === 'fulfilled') {
      setStatusEntries(statusRes.value.entries || [])
    } else {
      setStatusEntries([])
      setStatusError(statusRes.reason instanceof Error ? statusRes.reason.message : 'Failed to load status history')
    }

    if (clickRes.status === 'fulfilled') {
      setClickCalls(clickRes.value.data || [])
    } else {
      setClickCalls([])
    }

    if (obdRes.status === 'fulfilled') {
      setVoiceCalls(obdRes.value.data || obdRes.value.content || [])
    } else {
      setVoiceCalls([])
    }

    if (clickRes.status === 'rejected' && obdRes.status === 'rejected') {
      setCallsError('Call history is unavailable right now.')
    }

    setLoading(false)
  }, [ticketNumber, canViewStatusHistory])

  const loadOtherTickets = useCallback(async () => {
    if (!creatorId) return
    setTicketsLoading(true)
    setTicketsError(null)
    try {
      const res = await fetchCustomerTicketHistory(creatorId, {
        excludeTicket: ticketNumber,
        page: 0,
        size: 25,
      })
      setOtherTickets(res.content || [])
    } catch (err) {
      setOtherTickets([])
      setTicketsError(err instanceof Error ? err.message : 'Could not load customer tickets.')
    } finally {
      setTicketsLoading(false)
    }
  }, [creatorId, ticketNumber])

  useEffect(() => {
    setFilter(overviewNode ? 'overview' : canViewStatusHistory ? 'all' : 'calls')
    setOtherTickets([])
    setTicketsError(null)
    loadAll()
  }, [ticketNumber, canViewStatusHistory, loadAll, overviewNode])

  useEffect(() => {
    if (filter === 'tickets' && showTicketsPill && otherTickets.length === 0 && !ticketsLoading) {
      loadOtherTickets()
    }
  }, [filter, showTicketsPill, otherTickets.length, ticketsLoading, loadOtherTickets])

  const items = useMemo<UnifiedActivityItem[]>(() => {
    if (filter === 'tickets') return []
    const list: UnifiedActivityItem[] = []

    if (filter === 'all' || filter === 'status') {
      statusEntries.forEach((entry, i) => {
        const ts = entry.updatedAt ? new Date(entry.updatedAt).getTime() : 0
        list.push({
          kind: 'status',
          id: `st-${entry.id ?? i}-${entry.updatedAt ?? i}`,
          timestamp: Number.isNaN(ts) ? 0 : ts,
          title: getStatusEntryTitle(entry),
          statusCode: entry.status,
          rightLabel: formatWhen(entry.updatedAt),
          remark: entry.remark?.trim() || undefined,
          updatedBy: entry.updatedBy?.trim() || 'System',
          assignedTo: entry.assignedTo,
        })
      })
    }

    if (filter === 'all' || filter === 'calls') {
      for (const c of clickCalls) {
        const ts = c.callTimestamp ? new Date(c.callTimestamp).getTime() : 0
        list.push({
          kind: 'click-to-call',
          id: `cc-${c.id}`,
          timestamp: Number.isNaN(ts) ? 0 : ts,
          title: 'Click to call',
          statusLabel: c.overallCallStatus ? prettyStatus(c.overallCallStatus) : 'Call',
          durationLabel: formatDurationMs(c.durationMs),
          whenLabel: formatWhen(c.callTimestamp),
          callerLabel: c.callerName || c.callerNumber || 'Agent',
          recordingUrl: c.recordingUrl,
        })
      }

      for (const v of voiceCalls) {
        const ts = v.receivedAt ? new Date(v.receivedAt).getTime() : 0
        const details = [
          v.callPurpose ? prettyStatus(v.callPurpose) : null,
          v.dtmfResponse ? `DTMF: ${v.dtmfResponse}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
        list.push({
          kind: 'voice-call',
          id: `vc-${v.id}`,
          timestamp: Number.isNaN(ts) ? 0 : ts,
          title: 'Voice call (OBD)',
          statusLabel: v.callStatus ? prettyStatus(v.callStatus) : 'Voice call',
          durationLabel: formatDurationSec(v.durationSeconds),
          whenLabel: formatWhen(v.receivedAt),
          details: details || v.phoneNumber || 'Automated call',
        })
      }
    }

    return list.sort((a, b) => b.timestamp - a.timestamp)
  }, [filter, statusEntries, clickCalls, voiceCalls])

  const totalActivityCount =
    (canViewStatusHistory ? statusEntries.length : 0) + clickCalls.length + voiceCalls.length
  const totalCallsCount = clickCalls.length + voiceCalls.length

  const pills: { key: TicketActivityFilter; label: string; count?: number; hidden?: boolean }[] = [
    { key: 'overview', label: 'Overview', hidden: !overviewNode },
    { key: 'all', label: 'All activity', count: totalActivityCount, hidden: !canViewStatusHistory },
    { key: 'status', label: 'Status', count: statusEntries.length, hidden: !canViewStatusHistory },
    { key: 'calls', label: 'Calls', count: totalCallsCount },
    {
      key: 'tickets',
      label: 'View tickets',
      count: previousTicketCount || otherTickets.length || undefined,
      hidden: !showTicketsPill,
    },
  ]

  const isBusy = filter === 'tickets' ? ticketsLoading : loading

  return (
    <div className="space-y-4">
      {/* White Rounded Tab Bar (Customer Drawer Style) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_1px_2px_rgba(15,27,45,0.03)]">
        <div className="flex flex-wrap items-center gap-1">
          {pills
            .filter((p) => !p.hidden)
            .map((pill) => {
              const active = filter === pill.key
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setFilter(pill.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-semibold transition ${
                    active
                      ? 'bg-[#2563eb] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{pill.label}</span>
                  {typeof pill.count === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {pill.count}
                    </span>
                  )}
                </button>
              )
            })}
        </div>
        <button
          type="button"
          onClick={() => (filter === 'tickets' ? loadOtherTickets() : loadAll())}
          disabled={isBusy}
          title="Refresh"
          className="mr-1 grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Overview Tab Content */}
      {filter === 'overview' && overviewNode ? (
        <>{overviewNode}</>
      ) : filter === 'tickets' ? (
        ticketsError ? (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{ticketsError}</span>
          </div>
        ) : ticketsLoading && otherTickets.length === 0 ? (
          <div className="flex items-center justify-center rounded-xl border border-[#e3e9f2] bg-white py-10 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2563eb]" />
            Loading customer tickets...
          </div>
        ) : otherTickets.length === 0 ? (
          <div className="rounded-xl border border-[#e3e9f2] bg-white px-4 py-8 text-center text-xs text-slate-500">
            No other tickets found for this customer.
          </div>
        ) : (
          <div className="space-y-2.5">
            {otherTickets.map((t) => (
              <div
                key={t.ticketId ?? t.ticketNumber}
                className="rounded-xl border border-[#e3e9f2] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,27,45,0.03)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#2563eb]">{t.ticketNumber}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ticketStatusPillClass(t.status)}`}>
                      {prettyStatus(t.status)}
                    </span>
                    {t.priority && (
                      <span className="text-[11px] font-medium text-slate-500">
                        {prettyStatus(t.priority)} priority
                      </span>
                    )}
                  </div>
                  <span className="flex items-center gap-1 text-[11.5px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    {formatWhen(t.createdAt)}
                  </span>
                </div>

                <p className="mt-1.5 text-[14px] font-bold text-slate-900">{t.subject || 'No Subject'}</p>

                {t.description && (
                  <p className="mt-1.5 line-clamp-2 rounded-lg bg-slate-50 px-3 py-2 text-[12.5px] leading-relaxed text-slate-600">
                    {t.description}
                  </p>
                )}

                <div className="mt-2 text-[12px] text-slate-400">
                  {t.departmentName ? prettyStatus(t.departmentName) : 'Department'}
                  {(t.assignedToName || t.assignedTo) ? ` · Assigned to ${t.assignedToName || t.assignedTo}` : ''}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          {/* Non-blocking errors */}
          {statusError && (filter === 'all' || filter === 'status') && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{statusError}</span>
            </div>
          )}
          {callsError && filter === 'calls' && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{callsError}</span>
            </div>
          )}

          {/* Activity Feed List */}
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center rounded-xl border border-[#e3e9f2] bg-white py-10 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2563eb]" />
              Loading activity...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-[#e3e9f2] bg-white px-4 py-8 text-center text-xs text-slate-500">
              No activity recorded for this ticket yet.
            </div>
          ) : (
            <div className="relative space-y-3 pl-5 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-[2px] before:bg-slate-200/80">
              {items.map((item, idx) => {
                const isLatest = idx === 0
                const dotColor =
                  item.kind === 'click-to-call'
                    ? 'bg-emerald-500 ring-emerald-100'
                    : item.kind === 'voice-call'
                      ? 'bg-indigo-500 ring-indigo-100'
                      : isLatest
                        ? 'bg-[#2563eb] ring-blue-100'
                        : 'bg-slate-400 ring-slate-100'

                return (
                <div
                  key={item.id}
                  className={`relative rounded-xl border bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,27,45,0.03)] transition ${
                    isLatest ? 'border-blue-200/90 ring-1 ring-blue-100/70' : 'border-[#e3e9f2]'
                  }`}
                >
                  <span
                    className={`absolute -left-[18px] top-4 h-2.5 w-2.5 rounded-full ring-4 ${dotColor}`}
                  />
                  {item.kind === 'status' && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="grid h-6 w-6 place-items-center rounded-lg bg-[#eaf1fe] text-[#2563eb]">
                            <GitCommitHorizontal className="h-3.5 w-3.5" />
                          </span>
                          <p className="text-[13.5px] font-bold text-slate-900">{item.title}</p>
                          <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${ticketStatusPillClass(item.statusCode)}`}>
                            {prettyStatus(item.statusCode)}
                          </span>
                          {idx === 0 && (
                            <span className="rounded-full bg-[#2563eb]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2563eb]">
                              Latest
                            </span>
                          )}
                        </div>
                        <span className="text-[11.5px] text-slate-400">{item.rightLabel}</span>
                      </div>

                      {item.remark && (
                        <div className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-slate-100 bg-slate-50/90 px-3 py-2 text-[13px] leading-relaxed text-slate-700">
                          {item.remark}
                        </div>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-200 text-[9.5px] font-bold text-slate-700">
                            {initials(item.updatedBy)}
                          </span>
                          <span>
                            Updated by <span className="font-semibold text-slate-700">{item.updatedBy}</span>
                          </span>
                        </span>
                        {item.assignedTo && (
                          <span className="text-slate-400">
                            Assigned to: <span className="font-medium text-slate-600">{item.assignedTo}</span>
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  {item.kind === 'click-to-call' && (
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                          <PhoneCall className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13.5px] font-bold text-slate-900">{item.title}</p>
                            <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${callStatusPillClass(item.statusLabel)}`}>
                              {item.statusLabel}
                            </span>
                            {item.durationLabel && (
                              <span className="text-[11.5px] font-semibold text-slate-600">{item.durationLabel}</span>
                            )}
                          </div>
                          <p className="mt-1 text-[12px] text-slate-500">
                            {item.callerLabel} · {item.whenLabel}
                          </p>
                        </div>
                      </div>
                      {item.recordingUrl && (
                        <a
                          href={item.recordingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#c7d6fb] bg-[#eaf1fe] px-2 py-1 text-[11px] font-semibold text-[#2563eb] hover:bg-[#dbe6ff]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Recording
                        </a>
                      )}
                    </div>
                  )}

                  {item.kind === 'voice-call' && (
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-700">
                          <PhoneOutgoing className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13.5px] font-bold text-slate-900">{item.title}</p>
                            <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${callStatusPillClass(item.statusLabel)}`}>
                              {item.statusLabel}
                            </span>
                            {item.durationLabel && (
                              <span className="text-[11.5px] font-semibold text-slate-600">{item.durationLabel}</span>
                            )}
                          </div>
                          <p className="mt-1 text-[12px] text-slate-500">
                            {item.details} · {item.whenLabel}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
