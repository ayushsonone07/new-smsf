import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { X, CheckCircle2, AlertTriangle, PhoneCall, Video, Bell, Loader2 } from 'lucide-react'
import {
  fetchAuditAlerts,
  fetchAuditPoints,
  fetchAudits,
  isAuditRunning,
  type SalesAuditAlert,
} from '../../../api/sales-audit.api'
import { formatAuditTime } from '../utils/salesAudit'
import { AuditStatusBadge, ScoreBadge } from './SalesAuditResult'

type AgentTab = 'points' | 'calls' | 'meetings' | 'alerts'

const TH = 'px-4 py-2.5 text-left text-xs font-semibold text-slate-500'
const TD = 'px-4 py-3 text-xs text-slate-700'
const LINK = 'cursor-pointer text-left font-semibold text-blue-600 hover:underline'

const EMAIL_STATUS: Record<SalesAuditAlert['emailStatus'], string> = {
  SENT: 'Sent',
  PENDING: 'Waiting to send',
  SENDING: 'Sending',
  FAILED: 'Could not send',
  NO_RECIPIENT: 'No email address set',
}

function isoDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export function AgentAuditDetailPanel({
  agentEmail,
  onBack,
  onOpenAudit,
}: {
  agentEmail: string
  onBack: () => void
  onOpenAudit: (id: number) => void
}) {
  const [tab, setTab] = useState<AgentTab>('points')
  const [days, setDays] = useState<number>(30)
  const [page, setPage] = useState(0)

  const range = useMemo(
    () => (days > 0 ? { from: isoDaysAgo(days), to: isoDaysAgo(0) } : {}),
    [days],
  )

  const pointsQuery = useQuery({
    queryKey: ['sales-audit', 'points', range.from ?? 'all', range.to ?? 'all'],
    queryFn: () => fetchAuditPoints(range),
    placeholderData: keepPreviousData,
  })

  const auditsQuery = useQuery({
    queryKey: ['sales-audit', 'agent-audits', agentEmail, page],
    queryFn: () => fetchAudits({ agent: agentEmail, page, size: 100 }),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.content.some(isAuditRunning) ? 10_000 : false),
  })

  const alertsQuery = useQuery({
    queryKey: ['sales-audit', 'alerts', 0],
    queryFn: () => fetchAuditAlerts(0),
    placeholderData: keepPreviousData,
  })

  const agentPoints = useMemo(
    () =>
      pointsQuery.data?.find(
        (p) => p.agentEmail.toLowerCase() === agentEmail.toLowerCase(),
      ),
    [pointsQuery.data, agentEmail],
  )

  const allRows = auditsQuery.data?.content ?? []
  const callRows = useMemo(() => allRows.filter((r) => !r.meeting), [allRows])
  const meetingRows = useMemo(() => allRows.filter((r) => Boolean(r.meeting)), [allRows])
  const agentAlerts = useMemo(
    () =>
      (alertsQuery.data?.content ?? []).filter(
        (a) => a.agentEmail.toLowerCase() === agentEmail.toLowerCase(),
      ),
    [alertsQuery.data, agentEmail],
  )

  const displayName = agentPoints?.agentName || allRows[0]?.agentName || agentEmail
  const showSubtitle = displayName.toLowerCase() !== agentEmail.toLowerCase()

  return (
    <div className="flex min-h-full flex-col divide-y divide-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 bg-white px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900">{displayName}</h2>
            {showSubtitle && <p className="truncate text-xs text-slate-500">{agentEmail}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <select
            aria-label="Points period"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={0}>All time</option>
          </select>
          <button
            type="button"
            onClick={onBack}
            aria-label="Close agent details"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* KPI Strip: 2 clean rows of 4 roomy cards */}
      <div className="grid grid-cols-2 gap-3 bg-slate-50/70 px-5 py-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Overall Score</span>
          <div className="mt-1.5"><ScoreBadge score={agentPoints?.score} /></div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Call Score</span>
          <div className="mt-1.5"><ScoreBadge score={agentPoints?.callScore} /></div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Meeting Score</span>
          <div className="mt-1.5"><ScoreBadge score={agentPoints?.meetingScore} /></div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Info Coverage</span>
          <span className="mt-1.5 block text-lg font-bold tabular-nums text-slate-900">
            {agentPoints?.coverage == null ? '—' : `${agentPoints.coverage}%`}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Audited Calls</span>
          <span className="mt-1.5 block text-lg font-bold tabular-nums text-slate-900">
            {agentPoints?.calls ?? callRows.length}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Audited Meetings</span>
          <span className="mt-1.5 block text-lg font-bold tabular-nums text-slate-900">
            {agentPoints?.meetings ?? meetingRows.length}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Mistakes</span>
          <span className="mt-1.5 block text-lg font-bold tabular-nums text-rose-600">
            {agentPoints?.mistakes ?? 0}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <span className="block text-[11px] font-medium text-slate-500">Warnings Sent</span>
          <span className="mt-1.5 block text-lg font-bold tabular-nums text-amber-600">
            {agentPoints?.warnings ?? agentAlerts.length}
          </span>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 bg-white px-5 py-3">
        {(
          [
            { id: 'points', label: 'Good & Bad Points' },
            { id: 'calls', label: `Calls (${callRows.length})`, icon: PhoneCall },
            { id: 'meetings', label: `Meetings (${meetingRows.length})`, icon: Video },
            { id: 'alerts', label: `Alerts (${agentAlerts.length})`, icon: Bell },
          ] as Array<{ id: AgentTab; label: string; icon?: typeof PhoneCall }>
        ).map((item) => {
          const TabIcon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none ${
                tab === item.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {TabIcon && <TabIcon className="h-3.5 w-3.5" />}
              {item.label}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      {tab === 'points' && (
        <div className="p-4">
          {pointsQuery.isLoading ? (
            <p className="flex items-center gap-2 p-4 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading good &amp; bad points...
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {/* Good Points */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Good Points ({agentPoints?.good.length ?? 0})
                </div>
                {!agentPoints?.good.length ? (
                  <p className="text-xs text-slate-500">No good points recorded in this period.</p>
                ) : (
                  <ul className="space-y-2">
                    {agentPoints.good.map((g) => (
                      <li
                        key={g.title}
                        className="flex items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-white px-3 py-2 text-xs text-slate-800"
                      >
                        <span>{g.title}</span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700">
                          {g.count}x
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Bad Points / Mistakes */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-rose-800">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  Bad Points &amp; Improvements ({agentPoints?.bad.length ?? 0})
                </div>
                {!agentPoints?.bad.length ? (
                  <p className="text-xs text-slate-500">No mistakes recorded in this period.</p>
                ) : (
                  <ul className="space-y-2">
                    {agentPoints.bad.map((b) => (
                      <li
                        key={b.title}
                        className="rounded-lg border border-rose-100 bg-white px-3 py-2 text-xs text-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{b.title}</span>
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-rose-700">
                            {b.count}x
                          </span>
                        </div>
                        {b.advice && (
                          <p className="mt-1 text-[11px] text-slate-600">
                            <span className="font-semibold text-amber-700">Advice:</span> {b.advice}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {(tab === 'calls' || tab === 'meetings') && (
        <div>
          {(() => {
            const rows = tab === 'meetings' ? meetingRows : callRows
            if (auditsQuery.isLoading) {
              return (
                <p className="flex items-center gap-2 p-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                </p>
              )
            }
            if (!rows.length) {
              return (
                <p className="p-6 text-xs text-slate-500">
                  {tab === 'meetings'
                    ? 'No meeting audits found for this agent.'
                    : 'No call audits found for this agent.'}
                </p>
              )
            }
            return (
              <div className="overflow-x-auto px-2">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className={TH}>Lead</th>
                      <th className={TH}>Score</th>
                      <th className={TH}>Info Told</th>
                      <th className={TH}>Mistakes</th>
                      <th className={TH}>Added</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((audit) => (
                      <tr key={audit.id} className="hover:bg-slate-50/70">
                        <td className={TD}>
                          <button type="button" className={LINK} onClick={() => onOpenAudit(audit.id)}>
                            {audit.leadName || 'Lead'}
                          </button>
                          <span className="block text-[11px] text-slate-500">
                            {audit.fromRecording ? 'Phone recording' : audit.meeting ? 'Meeting' : 'Phone call'}
                          </span>
                        </td>
                        <td className={`${TD} whitespace-nowrap`}><AuditStatusBadge audit={audit} /></td>
                        <td className={`${TD} whitespace-nowrap tabular-nums`}>
                          {audit.coverage == null ? '—' : `${audit.coverage}%`}
                        </td>
                        <td className={`${TD} whitespace-nowrap tabular-nums`}>
                          {audit.status === 'DONE' ? audit.mistakeCount : '—'}
                        </td>
                        <td className={`${TD} whitespace-nowrap text-slate-500`}>{formatAuditTime(audit.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })()}
          {(auditsQuery.data?.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-3 text-xs text-slate-600">
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>Page {page + 1} of {auditsQuery.data?.totalPages ?? 1}</span>
              <button
                type="button"
                className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                disabled={page + 1 >= (auditsQuery.data?.totalPages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'alerts' && (
        <div>
          {alertsQuery.isLoading ? (
            <p className="flex items-center gap-2 p-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading alerts...
            </p>
          ) : !agentAlerts.length ? (
            <p className="p-6 text-xs text-slate-500">No mistake alerts reported for this agent.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className={TH}>Mistake</th>
                    <th className={TH}>Times</th>
                    <th className={TH}>Manager</th>
                    <th className={TH}>Email</th>
                    <th className={TH}>Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {agentAlerts.map((alert) => (
                    <tr key={alert.id}>
                      <td className={TD}>
                        <button type="button" className={LINK} onClick={() => onOpenAudit(alert.auditId)}>
                          {alert.ruleTitle}
                        </button>
                        {alert.leadName && <span className="block text-slate-500">{alert.leadName}</span>}
                      </td>
                      <td className={TD}>
                        {alert.kind === 'LEAD'
                          ? `${alert.mistakeCount} in one lead`
                          : `${alert.mistakeCount} in ${alert.windowDays} days`}
                      </td>
                      <td className={TD}>{alert.managerEmail || '—'}</td>
                      <td className={TD}>{EMAIL_STATUS[alert.emailStatus]}</td>
                      <td className={TD}>{formatAuditTime(alert.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
