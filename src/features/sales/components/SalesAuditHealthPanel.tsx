import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  fetchAuditHealth,
  retryAudit,
  retryRecording,
  type SalesAuditHealth,
  type SalesAuditProblem,
} from '../../../api/sales-audit.api'
import { formatAuditTime } from '../utils/salesAudit'

const sum = (counts: Record<string, number>, ...names: string[]) =>
  names.reduce((total, name) => total + (counts[name] ?? 0), 0)

function recordingState(health: SalesAuditHealth): { ok: boolean; text: string } {
  if (!health.recordingsEnabled) {
    return { ok: false, text: 'Phone calls are not checked by themselves. This is switched off in the server settings.' }
  }
  if (!health.speechServiceSet) {
    return { ok: false, text: 'Switched on, but the speech-to-text address or key is missing in the server settings.' }
  }
  return {
    ok: true,
    text: `Airtel calls of ${health.minSeconds} seconds or more with an agent’s own lead are checked by themselves.`,
  }
}

function Figures({ items }: { items: Array<[string, string | number]> }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt className="text-slate-500">{name}</dt>
          <dd className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Problem({ problem }: { problem: SalesAuditProblem }) {
  const queryClient = useQueryClient()
  const retry = useMutation({
    mutationFn: async () => {
      if (problem.kind === 'AUDIT') await retryAudit(problem.id)
      else await retryRecording(problem.id)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sales-audit'] }),
  })
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
      <div className="min-w-0">
        <p className="font-semibold text-slate-900">
          {problem.leadName || 'Lead'}{' '}
          <span className="font-normal text-slate-500">
            {problem.kind === 'AUDIT' ? 'AI check' : 'Call recording'} · {problem.agentEmail} · {formatAuditTime(problem.createdAt)}
          </span>
        </p>
        <p className="mt-0.5 text-slate-700">{problem.message}</p>
        {retry.error && <p role="alert" className="mt-0.5 text-rose-600">{(retry.error as Error).message}</p>}
      </div>
      {problem.retrying ? (
        <span className="text-slate-500">Will be tried again by itself</span>
      ) : (
        <button
          type="button"
          disabled={retry.isPending}
          onClick={() => retry.mutate()}
          className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Try again
        </button>
      )}
    </li>
  )
}

/** Admin only: are calls being checked, and what is stuck? */
export function SalesAuditHealthPanel() {
  const { data, error } = useQuery({
    queryKey: ['sales-audit', 'health'],
    queryFn: fetchAuditHealth,
    refetchInterval: 30_000,
  })
  if (!data) {
    return error ? (
      <p role="alert" className="text-xs text-rose-600">{(error as Error).message}</p>
    ) : (
      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
      </p>
    )
  }
  const state = recordingState(data)
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">Phone calls to text</h3>
        <p className={`mt-0.5 text-xs ${state.ok ? 'text-emerald-700' : 'text-amber-800'}`}>{state.text}</p>
        <Figures
          items={[
            [`Done, last ${data.days} days`, sum(data.recordings, 'DONE')],
            ['Waiting', sum(data.recordings, 'PENDING', 'PROCESSING')],
            ['Sent today', `${data.usedToday} of ${data.dailyLimit}`],
            ['Last one done', formatAuditTime(data.lastTranscriptAt)],
          ]}
        />
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-slate-900">AI checks</h3>
        <Figures
          items={[
            [`Done, last ${data.days} days`, sum(data.audits, 'DONE', 'NOT_A_CALL')],
            ['Waiting', sum(data.audits, 'PENDING', 'PROCESSING')],
            ['Failed', sum(data.audits, 'FAILED')],
            ['Last one done', formatAuditTime(data.lastAuditAt)],
          ]}
        />
        <p className="mt-3 text-xs text-slate-500">
          Coaching emails today: {data.coachingSentToday} sent
          {data.coachingFailedToday > 0 && `, ${data.coachingFailedToday} could not be sent`}
        </p>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white">
        <h3 className="border-b border-slate-100 p-4 text-sm font-bold text-slate-900">Problems</h3>
        {data.problems.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Nothing is stuck.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.problems.map((problem) => <Problem key={`${problem.kind}-${problem.id}`} problem={problem} />)}
          </ul>
        )}
      </section>
    </div>
  )
}
