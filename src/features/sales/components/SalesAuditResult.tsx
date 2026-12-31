import { useState } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { AlertCircle, Loader2, RotateCcw, Trash2 } from 'lucide-react'
import { getSession } from '../../../app/auth/session'
import {
  fetchAudit,
  isAuditRunning,
  removeAudit,
  retryAudit,
  translateAudit,
  type CheckResult,
  type SalesAuditDetail,
  type SalesAuditRow,
  type SalesAuditTopic,
} from '../../../api/sales-audit.api'
import { formatAuditTime } from '../utils/salesAudit'
import { usePoll } from '../../../app/realtime/usePoll'

const POLL_MS = 5000
/** The server says when a check or a translation is ready; this is for a signal that got lost. */
const POLL_LIVE_MS = 60_000

/** Everything except the open results themselves. */
const refreshAuditLists = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({
    queryKey: ['sales-audit'],
    predicate: (query) => query.queryKey[1] !== 'detail',
  })

const scoreTone = (score: number) =>
  score >= 75
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : score >= 50
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-rose-50 text-rose-700 border-rose-200'

export function ScoreBadge({ score }: { score?: number | null }) {
  if (score == null) return <span className="text-slate-400">—</span>
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${scoreTone(score)}`}>
      {score}/100
    </span>
  )
}

/** "2 mistakes, 60% told": what the score alone does not say. */
export function AuditNote({ audit }: { audit: Pick<SalesAuditRow, 'status' | 'mistakeCount' | 'coverage'> }) {
  if (audit.status !== 'DONE') return null
  return (
    <span className="text-[11px] text-slate-500">
      {audit.mistakeCount} {audit.mistakeCount === 1 ? 'mistake' : 'mistakes'}
      {audit.coverage != null && `, ${audit.coverage}% info told`}
    </span>
  )
}

export function AuditStatusBadge({ audit }: { audit: Pick<SalesAuditRow, 'status' | 'score'> }) {
  if (audit.status === 'DONE') return <ScoreBadge score={audit.score} />
  if (audit.status === 'FAILED') return <span className="text-xs font-semibold text-rose-600">Failed</span>
  if (audit.status === 'NOT_A_CALL') return <span className="text-xs font-semibold text-amber-700">Not a sales call</span>
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
      <Loader2 className="h-3 w-3 animate-spin" /> Checking
    </span>
  )
}

const RESULT_LABEL: Record<CheckResult, { text: string; className: string }> = {
  MISSED: { text: 'Mistake', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  PARTIAL: { text: 'Partly done', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  FOLLOWED: { text: 'Good', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  NOT_APPLICABLE: { text: 'Not needed', className: 'bg-slate-50 text-slate-500 border-slate-200' },
}
const RESULT_ORDER: CheckResult[] = ['MISSED', 'PARTIAL', 'FOLLOWED', 'NOT_APPLICABLE']

function PointList({ title, points }: { title: string; points: string[] }) {
  if (points.length === 0) return null
  return (
    <div className="rounded-xl border border-slate-200 p-3.5">
      <h4 className="text-xs font-bold text-slate-900">{title}</h4>
      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
        {points.map((point) => <li key={point}>{point}</li>)}
      </ul>
    </div>
  )
}

const TOPIC_LABEL: Record<SalesAuditTopic['result'], { text: string; className: string }> = {
  NOT_TOLD: { text: 'Not told', className: RESULT_LABEL.MISSED.className },
  WRONG: { text: 'Told wrong', className: RESULT_LABEL.MISSED.className },
  PARTIAL: { text: 'Partly told', className: RESULT_LABEL.PARTIAL.className },
  TOLD: { text: 'Told', className: RESULT_LABEL.FOLLOWED.className },
}
const TOPIC_ORDER = Object.keys(TOPIC_LABEL)

/** What the customer was told about the company and its packages, and what should have been said. */
function CompanyInfo({ topics, coverage }: { topics: SalesAuditTopic[]; coverage?: number | null }) {
  if (topics.length === 0) return null
  return (
    <section className="rounded-xl border border-slate-200">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-3">
        <h4 className="text-xs font-bold text-slate-900">Company and package information</h4>
        {coverage != null && <span className="shrink-0 text-xs font-semibold text-slate-900">{coverage}% told</span>}
      </div>
      <ul className="divide-y divide-slate-100">
        {[...topics].sort((a, b) => TOPIC_ORDER.indexOf(a.result) - TOPIC_ORDER.indexOf(b.result)).map((topic) => (
          <li key={topic.topic} className="p-3 text-xs">
            <div className="flex items-start justify-between gap-3">
              <span className="font-semibold text-slate-900">{topic.topic}</span>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TOPIC_LABEL[topic.result].className}`}>
                {TOPIC_LABEL[topic.result].text}
              </span>
            </div>
            {topic.said && <p className="mt-1 text-slate-500">Said: “{topic.said}”</p>}
            {topic.shouldSay && topic.result !== 'TOLD' && <p className="mt-1 text-slate-700"><b>Say:</b> {topic.shouldSay}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Admin only. Asks once more, because the agent's score and mistakes for this call go away with it. */
function RemoveTranscript({ auditId, onRemoved }: { auditId: number; onRemoved?: () => void }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const remove = useMutation({
    mutationFn: () => removeAudit(auditId),
    onSuccess: () => {
      onRemoved?.()
      // Not the removed audit itself: asking for it again would only flash "not found" before this closes.
      void refreshAuditLists(queryClient)
    },
  })
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
      >
        <Trash2 className="h-3.5 w-3.5" /> Remove transcript
      </button>
    )
  }
  return (
    <div className="w-full rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
      <p>Remove this transcript? Its score and mistakes will no longer count, and the agent can add a new one.</p>
      <div className="mt-2 flex items-center gap-2 font-semibold">
        <button
          type="button"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
          className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-white hover:bg-rose-700 disabled:opacity-60"
        >
          Yes, remove
        </button>
        <button
          type="button"
          disabled={remove.isPending}
          onClick={() => setConfirming(false)}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
      {remove.error && <p role="alert" className="mt-2">{(remove.error as Error).message}</p>}
    </div>
  )
}

/** What was said, and the same in English once someone asks for it. */
function Transcript({ auditId, text, english }: { auditId: number; text: string; english?: string | null }) {
  const queryClient = useQueryClient()
  const [wanted, setWanted] = useState(false)
  const pollMs = usePoll(POLL_MS, POLL_LIVE_MS)
  const translation = useQuery({
    queryKey: ['sales-audit', 'english', auditId],
    queryFn: async () => {
      const made = await translateAudit(auditId)
      if (made) {
        queryClient.setQueryData<SalesAuditDetail>(['sales-audit', 'detail', auditId], (detail) =>
          detail && { ...detail, transcriptEnglish: made })
      }
      return made
    },
    enabled: wanted && !english,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (query.state.data === null && !query.state.error ? pollMs : false),
  })
  const waiting = wanted && !english && !translation.error
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={waiting}
        onClick={() => {
          if (wanted && translation.error) void translation.refetch()
          else setWanted((value) => !value)
        }}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-default disabled:opacity-60"
      >
        {waiting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {waiting ? 'Translating, this can take a minute' : wanted && english ? 'Show original' : 'Show in English'}
      </button>
      {wanted && translation.error && !english && (
        <p role="alert" className="text-xs text-rose-600">{(translation.error as Error).message}</p>
      )}
      <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 font-sans text-xs text-slate-700">
        {wanted && english ? english : text}
      </pre>
    </div>
  )
}

/** One audited call: score, what went wrong, and how to improve. Looks again by itself while the AI works. */
export function SalesAuditResult({ auditId, onRemoved }: { auditId: number; onRemoved?: () => void }) {
  const queryClient = useQueryClient()
  const [showTranscript, setShowTranscript] = useState(false)
  const pollMs = usePoll(POLL_MS, POLL_LIVE_MS)
  const { data, error, isLoading } = useQuery({
    queryKey: ['sales-audit', 'detail', auditId],
    queryFn: async () => {
      const previous = queryClient.getQueryData<SalesAuditDetail>(['sales-audit', 'detail', auditId])
      const latest = await fetchAudit(auditId)
      // The result just came in: show it in the tables behind this too.
      if (isAuditRunning(previous?.audit) && !isAuditRunning(latest.audit)) void refreshAuditLists(queryClient)
      return latest
    },
    refetchInterval: (query) => (isAuditRunning(query.state.data?.audit) ? pollMs : false),
  })
  const retry = useMutation({
    mutationFn: () => retryAudit(auditId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sales-audit'] }),
  })

  if (isLoading) {
    return (
      <p className="flex items-center gap-2 p-4 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading result...
      </p>
    )
  }
  if (!data) {
    return (
      <p role="alert" className="p-4 text-xs text-rose-600">
        {error instanceof Error ? error.message : 'Could not load the result.'}
      </p>
    )
  }

  const { audit, analysis, transcript } = data
  const checks = [...(analysis?.checks ?? [])].sort(
    (a, b) => RESULT_ORDER.indexOf(a.result) - RESULT_ORDER.indexOf(b.result),
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <AuditStatusBadge audit={audit} />
        {audit.status === 'DONE' && analysis?.disposition && (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
            {analysis.disposition.replace(/_/g, ' ')}
          </span>
        )}
        {audit.status === 'DONE' && analysis?.onDataset != null && (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              analysis.onDataset
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {analysis.onDataset ? '✓ On dataset' : '✗ Off dataset'}
          </span>
        )}
        {audit.status === 'DONE' && analysis?.language && (
          <span className="text-[11px] font-medium text-slate-500">{analysis.language}</span>
        )}
        {audit.status === 'DONE' && (
          <span className="text-xs font-semibold text-slate-700">
            {audit.mistakeCount === 0
              ? 'No mistakes'
              : `${audit.mistakeCount} mistake${audit.mistakeCount > 1 ? 's' : ''}`}
          </span>
        )}
        <span className="text-xs text-slate-500">
          {audit.agentName || audit.agentEmail} · {formatAuditTime(audit.createdAt)}
          {audit.fromRecording ? ' · From the phone recording' : audit.meeting ? ' · Meeting' : ' · Phone call'}
        </span>
        {audit.status === 'DONE' && (
          <button
            type="button"
            disabled={retry.isPending}
            onClick={() => retry.mutate()}
            className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RotateCcw className="h-3 w-3" /> {retry.isPending ? 'Re-auditing...' : 'Re-audit'}
          </button>
        )}
      </div>
      {audit.status === 'DONE' && retry.error && (
        <p role="alert" className="text-xs text-rose-600">{(retry.error as Error).message}</p>
      )}

      {isAuditRunning(audit) && audit.errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {audit.errorMessage.replace(/\.$/, '')}. It is tried again by itself in a few minutes.
          </span>
          {audit.status === 'PENDING' && (
            <button
              type="button"
              disabled={retry.isPending}
              onClick={() => retry.mutate()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100 disabled:opacity-60"
            >
              <RotateCcw className="h-3 w-3" /> Try now
            </button>
          )}
          {retry.error && <span role="alert" className="w-full">{(retry.error as Error).message}</span>}
        </div>
      )}
      {isAuditRunning(audit) && !audit.errorMessage && (
        <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800">
          The AI is checking this {audit.meeting ? 'meeting' : 'call'}. It usually takes a minute or two. You can close this window; the result is saved.
        </p>
      )}
      {audit.status === 'FAILED' && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {audit.errorMessage}
          </span>
          <button
            type="button"
            disabled={retry.isPending}
            onClick={() => retry.mutate()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 font-semibold hover:bg-rose-100 disabled:opacity-60"
          >
            <RotateCcw className="h-3 w-3" /> Try again
          </button>
          {retry.error && <span className="w-full">{(retry.error as Error).message}</span>}
        </div>
      )}
      {audit.status === 'NOT_A_CALL' && (
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          This text does not look like a conversation with a customer, so it was not scored.
        </p>
      )}

      {analysis?.summary && <p className="text-xs leading-relaxed text-slate-700">{analysis.summary}</p>}

      {analysis && (
        <div className="grid gap-3 sm:grid-cols-2">
          <PointList title="What to improve" points={analysis.improvements} />
          <PointList title="What went well" points={analysis.strengths} />
        </div>
      )}

      <CompanyInfo topics={analysis?.topics ?? []} coverage={audit.coverage} />

      {checks.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {checks.map((check) => (
            <li key={check.ruleId} className="p-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold text-slate-900">{check.title}</span>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${RESULT_LABEL[check.result].className}`}>
                  {RESULT_LABEL[check.result].text}
                </span>
              </div>
              {check.evidence && <p className="mt-1 text-slate-500">Said: “{check.evidence}”</p>}
              {check.suggestion && check.result !== 'FOLLOWED' && (
                <p className="mt-1 text-slate-700"><b>Better:</b> {check.suggestion}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          aria-expanded={showTranscript}
          onClick={() => setShowTranscript((open) => !open)}
          className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline"
        >
          {showTranscript ? 'Hide transcript' : 'Show transcript'}
        </button>
        {getSession()?.user.role === 'ADMIN' && <RemoveTranscript auditId={auditId} onRemoved={onRemoved} />}
      </div>
      {showTranscript && (
        <Transcript auditId={auditId} text={transcript} english={data.transcriptEnglish} />
      )}
    </div>
  )
}
