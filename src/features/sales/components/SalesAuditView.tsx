import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { getSession } from '../../../app/auth/session'
import {
  fetchAuditAgents,
  fetchAuditAlerts,
  fetchAudits,
  fetchAuditSetup,
  isAuditRunning,
  type SalesAuditAlert,
} from '../../../api/sales-audit.api'
import { formatAuditTime } from '../utils/salesAudit'
import { AuditDialog } from './AuditDialog'
import { AuditStatusBadge, SalesAuditResult, ScoreBadge } from './SalesAuditResult'
import { SalesAuditHealthPanel } from './SalesAuditHealthPanel'
import { SalesAuditMemoryPanel } from './SalesAuditMemoryPanel'
import { AgentAuditDetailPanel } from './AgentAuditDetailPanel'
import { useReportSetup } from '../pipeline/useReportSetup'
import { usePoll } from '../../../app/realtime/usePoll'

type Section = 'agents' | 'calls' | 'meetings' | 'alerts' | 'memory' | 'health'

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

const departmentName = (value?: string | null) =>
  value
    ? value.replace(/_DEPARTMENT$/, '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
    : '—'

function Notice({ loading, error, empty }: { loading: boolean; error: unknown; empty: string }) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 p-6 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
      </p>
    )
  }
  if (error) {
    return (
      <p role="alert" className="p-6 text-xs text-rose-600">
        {error instanceof Error ? error.message : 'Could not load.'}
      </p>
    )
  }
  return <p className="p-6 text-xs text-slate-500">{empty}</p>
}

function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return null
  const button =
    'cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-3 text-xs text-slate-600">
      <button type="button" className={button} disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</button>
      <span>Page {page + 1} of {totalPages}</span>
      <button type="button" className={button} disabled={page + 1 >= totalPages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  )
}

function AgentsTable({ onOpenAgent }: { onOpenAgent: (email: string) => void }) {
  const [days, setDays] = useState(30)
  const { data, isLoading, error } = useQuery({
    queryKey: ['sales-audit', 'agents', days],
    queryFn: () => fetchAuditAgents(days),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
        <p className="text-xs text-slate-500">Lowest average score first</p>
        <select
          aria-label="Period"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>
      {!data?.length ? (
        <Notice loading={isLoading} error={error} empty="No audited calls or meetings in this period." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-100">
                <th className={TH}>Agent</th>
                <th className={TH}>Average score</th>
                <th className={TH}>Calls</th>
                <th className={TH}>Mistakes</th>
                <th className={TH}>Most common mistakes</th>
                <th className={TH}>Last call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((agent) => (
                <tr
                  key={agent.agentEmail}
                  onClick={() => onOpenAgent(agent.agentEmail)}
                  className="cursor-pointer transition-colors hover:bg-slate-50"
                >
                  <td className={TD}>
                    <button
                      type="button"
                      className={LINK}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenAgent(agent.agentEmail)
                      }}
                    >
                      {agent.agentName || agent.agentEmail}
                    </button>
                    <span className="block text-slate-500">{departmentName(agent.department)}</span>
                  </td>
                  <td className={TD}><ScoreBadge score={agent.averageScore} /></td>
                  <td className={`${TD} tabular-nums`}>{agent.calls}</td>
                  <td className={`${TD} tabular-nums`}>{agent.mistakes}</td>
                  <td className={TD}>
                    {agent.topMistakes.length === 0
                      ? '—'
                      : agent.topMistakes.map((mistake) => (
                          <span key={mistake.title} className="block">{mistake.title} ({mistake.count})</span>
                        ))}
                  </td>
                  <td className={TD}>{formatAuditTime(agent.lastCallAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function CallsTable({
  agent,
  kind,
  onClearAgent,
  onOpen,
}: {
  agent?: string
  kind: 'calls' | 'meetings'
  onClearAgent: () => void
  onOpen: (id: number) => void
}) {
  const [page, setPage] = useState(0)
  const pollMs = usePoll(10_000, 60_000)
  const { data, isLoading, error } = useQuery({
    queryKey: ['sales-audit', 'calls', kind, agent ?? '', page],
    queryFn: () => fetchAudits({ agent, page, size: 100 }),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.content.some(isAuditRunning) ? pollMs : false),
  })
  const rows = (data?.content ?? []).filter((audit) =>
    kind === 'meetings' ? Boolean(audit.meeting) : !audit.meeting,
  )
  return (
    <>
      {agent && (
        <div className="flex items-center gap-3 border-b border-slate-100 p-4 text-xs text-slate-600">
          {kind === 'meetings' ? 'Meetings' : 'Calls'} of {agent}
          <button type="button" className={LINK} onClick={onClearAgent}>Show all</button>
        </div>
      )}
      {!rows.length ? (
        <Notice
          loading={isLoading}
          error={error}
          empty={kind === 'meetings' ? "You don't currently have any meeting audit." : "You don't currently have any call audit."}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-100">
                <th className={TH}>Lead</th>
                <th className={TH}>Agent</th>
                <th className={TH}>Score</th>
                <th className={TH}>Company info told</th>
                <th className={TH}>Mistakes</th>
                <th className={TH}>Added</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((audit) => (
                <tr key={audit.id}>
                  <td className={TD}>
                    <button type="button" className={LINK} onClick={() => onOpen(audit.id)}>
                      {audit.leadName || 'Lead'}
                    </button>
                    <span className="block text-slate-500">{audit.fromRecording ? 'Phone recording' : audit.meeting ? 'Meeting' : 'Phone call'}</span>
                  </td>
                  <td className={TD}>{audit.agentName || audit.agentEmail}</td>
                  <td className={TD}><AuditStatusBadge audit={audit} /></td>
                  <td className={`${TD} tabular-nums`}>{audit.coverage == null ? '—' : `${audit.coverage}%`}</td>
                  <td className={`${TD} tabular-nums`}>{audit.status === 'DONE' ? audit.mistakeCount : '—'}</td>
                  <td className={TD}>{formatAuditTime(audit.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} totalPages={data?.totalPages ?? 1} onChange={setPage} />
    </>
  )
}

function AlertsTable({ onOpen }: { onOpen: (id: number) => void }) {
  const [page, setPage] = useState(0)
  const { data, isLoading, error } = useQuery({
    queryKey: ['sales-audit', 'alerts', page],
    queryFn: () => fetchAuditAlerts(page),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      {!data?.content.length ? (
        <Notice loading={isLoading} error={error} empty="No mistake had to be reported yet." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-100">
                <th className={TH}>Agent</th>
                <th className={TH}>Mistake</th>
                <th className={TH}>Times</th>
                <th className={TH}>Manager</th>
                <th className={TH}>Email</th>
                <th className={TH}>Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.content.map((alert) => (
                <tr key={alert.id}>
                  <td className={TD}>
                    <span className="font-semibold text-slate-900">{alert.agentName || alert.agentEmail}</span>
                    <span className="block text-slate-500">{alert.agentEmail}</span>
                  </td>
                  <td className={TD}>
                    <button type="button" className={LINK} onClick={() => onOpen(alert.auditId)}>{alert.ruleTitle}</button>
                    {alert.leadName && <span className="block text-slate-500">{alert.leadName}</span>}
                  </td>
                  <td className={TD}>{alert.kind === 'LEAD' ? `${alert.mistakeCount} in one lead` : `${alert.mistakeCount} in ${alert.windowDays} days`}</td>
                  <td className={TD}>{alert.managerEmail || '—'}</td>
                  <td className={TD}>{EMAIL_STATUS[alert.emailStatus]}</td>
                  <td className={TD}>{formatAuditTime(alert.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} totalPages={data?.totalPages ?? 1} onChange={setPage} />
    </>
  )
}

/** Without this, an audit that was never set up looks like a team that made no calls. */
function SetupNotice({ isAdmin }: { isAdmin: boolean }) {
  const { data } = useQuery({ queryKey: ['sales-audit', 'setup'], queryFn: fetchAuditSetup, retry: false })
  if (!data || (data.ai && data.phoneCalls)) return null
  return (
    <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
      <p className="font-bold">{data.ai ? 'Phone calls are not checked by themselves yet' : 'The AI is not set up yet'}</p>
      <p className="mt-0.5">
        {data.ai
          ? 'Only transcripts added from a lead get a score. The service that turns phone calls into text is not set on the server.'
          : 'No call can get a score, because the ChatGPT key is not set.'}
        {!isAdmin && ' Please tell your admin.'}
      </p>
      {isAdmin && (
        <p className="mt-1">
          {[
            !data.ai && 'Add the ChatGPT key in Settings, Call recording.',
            !data.phoneCalls && 'To set on the server: sales.call-audit.enabled, sales.call-audit.stt.base-url and sales.call-audit.stt.api-key.',
          ].filter(Boolean).join(' ')}
        </p>
      )}
    </div>
  )
}

/** Agents see their own calls and what was reported about them, a leader or head the team, the super admin everyone and the AI memory. */
export function SalesAuditView() {
  const role = getSession()?.user.role
  const isAdmin = role === 'ADMIN'
  const { data: setup } = useReportSetup()
  const isManager = isAdmin || role === 'HEAD' || setup?.scope === 'TEAM'
  const [chosen, setSection] = useState<Section>()
  const section = chosen ?? (isManager ? 'agents' : 'calls')
  const [agent, setAgent] = useState<string>()
  const [openId, setOpenId] = useState<number | null>(null)

  const sections: Array<{ id: Section; label: string }> = [
    ...(isManager ? [{ id: 'agents' as const, label: 'Agents' }] : []),
    { id: 'calls', label: isManager ? 'All calls' : 'My calls' },
    { id: 'meetings', label: isManager ? 'All meetings' : 'My meetings' },
    { id: 'alerts', label: isManager ? 'Mistakes reported' : 'Reported to my manager' },
    ...(isAdmin
      ? [{ id: 'memory' as const, label: 'AI memory' }, { id: 'health' as const, label: 'Health' }]
      : []),
  ]

  return (
    <div className="space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Sales audit sections" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {sections.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={section === id}
              onClick={() => {
                setSection(id)
                setAgent(undefined)
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold ${
                section === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <SetupNotice isAdmin={isAdmin} />
      {section === 'memory' && <SalesAuditMemoryPanel />}
      {section === 'health' && <SalesAuditHealthPanel />}
      {section !== 'memory' && section !== 'health' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {section === 'agents' && (
            <AgentsTable
              onOpenAgent={(email) => {
                setAgent(email)
              }}
            />
          )}
          {(section === 'calls' || section === 'meetings') && (
            <CallsTable
              key={`${section}-${agent ?? 'all'}`}
              kind={section}
              agent={agent}
              onClearAgent={() => setAgent(undefined)}
              onOpen={setOpenId}
            />
          )}
          {section === 'alerts' && <AlertsTable onOpen={setOpenId} />}
        </div>
      )}

      {section === 'agents' && agent && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setAgent(undefined)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Agent audit details for ${agent}`}
            className="h-full w-full max-w-4xl overflow-y-auto bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AgentAuditDetailPanel
              agentEmail={agent}
              onBack={() => setAgent(undefined)}
              onOpenAudit={setOpenId}
            />
          </aside>
        </div>
      )}

      {openId !== null && (
        <AuditDialog title="Audit" onClose={() => setOpenId(null)}>
          <SalesAuditResult auditId={openId} onRemoved={() => setOpenId(null)} />
        </AuditDialog>
      )}
    </div>
  )
}
