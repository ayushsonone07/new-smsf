import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Sparkles } from 'lucide-react'
import {
  getCallAnalysis,
  requestCallAnalysis,
  type AirtelCallSummary,
  type CallAnalysis,
} from '../../../../api/airtel.api'
import { Chip, Meter, type DashTone } from '../../../../components/dash/Dash'
import { Button } from '../../../../components/ui/Button'
import { usePoll } from '../../../../app/realtime/usePoll'
import './CallCheck.css'

/* How a connected call went: outcome, score, how the agent talked and what to improve. */

const OUTCOME: Record<string, string> = {
  RESOLVED: 'Resolved',
  FOLLOW_UP: 'Follow-up needed',
  INTERESTED: 'Interested',
  NOT_INTERESTED: 'Not interested',
  CUSTOMER_BUSY: 'Customer busy',
  COMPLAINT: 'Complaint',
  WRONG_NUMBER: 'Wrong number',
  NO_CONVERSATION: 'No conversation',
}
const MOOD: Record<string, string> = { HAPPY: 'Happy', NEUTRAL: 'Neutral', UNHAPPY: 'Unhappy' }
const RESULT: Record<string, { label: string; tone: DashTone }> = {
  GOOD: { label: 'Good', tone: 'done' },
  PARTIAL: { label: 'Partly', tone: 'waiting' },
  MISSED: { label: 'Missed', tone: 'late' },
  NOT_APPLICABLE: { label: 'Not needed', tone: 'muted' },
}
const SPEAKER: Record<string, string> = { AGENT: 'Agent', CUSTOMER: 'Customer', OTHER: 'Speaker' }

export const outcomeLabel = (outcome?: string | null) => (outcome ? (OUTCOME[outcome] ?? outcome) : '')
export const scoreTone = (score: number): DashTone => (score >= 75 ? 'done' : score >= 50 ? 'waiting' : 'late')
export const isWaiting = (status?: string | null) => status === 'PENDING' || status === 'PROCESSING'
const clock = (second: number) => `${Math.floor(second / 60)}:${String(Math.floor(second % 60)).padStart(2, '0')}`

/** Score and outcome of one call, for a table cell or a list line. */
export function CallScore({ call }: { call: AirtelCallSummary }) {
  if (call.analysisStatus === 'DONE') {
    return (
      <span className="call-score">
        {call.analysisScore != null && <Chip tone={scoreTone(call.analysisScore)}>{call.analysisScore}/100</Chip>}
        <span className="call-score__outcome">{outcomeLabel(call.analysisOutcome)}</span>
      </span>
    )
  }
  if (isWaiting(call.analysisStatus)) return <span className="call-score__outcome">Checking…</span>
  return <span className="call-score__outcome" aria-label="Not checked">—</span>
}

export function CallCheck({ callId, hasRecording, leadId, person }: { callId: number | string; hasRecording: boolean; leadId?: string; person?: string }) {
  const client = useQueryClient()
  const key = ['call-analysis', String(callId)]
  const pollMs = usePoll(10_000, 30_000)
  const query = useQuery({
    queryKey: key,
    queryFn: () => getCallAnalysis(callId, leadId, person),
    refetchInterval: (q) => (isWaiting(q.state.data?.status) ? pollMs : false),
  })
  const check = useMutation({
    mutationFn: () => requestCallAnalysis(callId, person),
    onSuccess: (analysis) => client.setQueryData(key, analysis),
  })
  const analysis = query.data

  let body
  if (query.isLoading) body = <p className="call-check__note" role="status">Loading…</p>
  else if (query.isError || !analysis || analysis.status === 'NOT_CHECKED') {
    body = (
      <div className="call-check__start">
        <p className="call-check__note">
          {analysis?.message || "You don't currently have any call audit."}
        </p>
        {hasRecording && !query.isError && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Sparkles size={14} aria-hidden="true" />}
            onClick={() => check.mutate()}
            disabled={check.isPending}
          >
            Check this call
          </Button>
        )}
        {check.isError && (
          <p className="call-check__error" role="alert">
            {check.error instanceof Error && check.error.message ? check.error.message : 'The check could not be started.'}
          </p>
        )}
      </div>
    )
  }
  else if (analysis?.status === 'DONE') body = <CallReport analysis={analysis} />
  else if (isWaiting(analysis?.status)) {
    body = (
      <p className="call-check__note" role="status">
        {analysis?.message ? `Waiting: ${analysis.message}.` : 'The call is being checked. This can take a few minutes.'}
      </p>
    )
  } else {
    body = (
      <div className="call-check__start">
        <p className="call-check__note">
          {analysis?.message || "You don't currently have any call audit."}
        </p>
        {hasRecording && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Sparkles size={14} aria-hidden="true" />}
            onClick={() => check.mutate()}
            disabled={check.isPending}
          >
            Check again
          </Button>
        )}
        {check.isError && (
          <p className="call-check__error" role="alert">
            {check.error instanceof Error && check.error.message ? check.error.message : 'The check could not be started.'}
          </p>
        )}
      </div>
    )
  }

  return (
    <section className="call-check" aria-label="Call check">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>Call check</h3>
        {analysis?.status === 'DONE' && hasRecording && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw size={14} aria-hidden="true" />}
            onClick={() => check.mutate()}
            disabled={check.isPending}
          >
            {check.isPending ? 'Re-auditing…' : 'Re-audit call'}
          </Button>
        )}
      </div>
      {analysis?.status === 'DONE' && check.isError && (
        <p className="call-check__error" role="alert">
          {check.error instanceof Error && check.error.message ? check.error.message : 'The check could not be started.'}
        </p>
      )}
      {body}
    </section>
  )
}

function Points({ title, items, kind }: { title: string; items?: string[] | null; kind?: 'good' | 'bad' | 'next' }) {
  if (!items?.length) return null
  return (
    <div className={kind === 'good' || kind === 'bad' ? `is-box is-${kind}` : undefined}>
      <h4>{title}</h4>
      <ul className={`call-report__points${kind ? ` is-${kind}` : ''}`}>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
    </div>
  )
}

export function CallReport({ analysis }: { analysis: CallAnalysis }) {
  const { score, agentTalkPercent } = analysis
  const mood = analysis.customerMood ? MOOD[analysis.customerMood] : ''
  return (
    <div className="call-report">
      <div className="call-report__top">
        <span className={`call-report__score is-${score != null ? scoreTone(score) : 'muted'}`}>
          {score != null ? <><b>{score}</b>/100</> : <b className="is-none">No score</b>}
        </span>
        <div>
          <Chip tone={score != null ? scoreTone(score) : 'muted'}>{outcomeLabel(analysis.outcome) || 'Checked'}</Chip>
          {mood && <span className="call-report__mood">Customer: {mood}</span>}
        </div>
      </div>
      <Points title="Summary" items={analysis.summary?.split('\n').filter(Boolean)} />
      <Points title="What went well" items={analysis.goodPoints} kind="good" />
      <Points title="Said wrong or not said" items={analysis.notDone} kind="bad" />

      {(analysis.improvements?.length ?? 0) > 0 && (
        <div>
          <h4>Mistakes and how to improve</h4>
          <ul className="call-report__improve">
            {analysis.improvements?.map((item, i) => (
              <li key={i}>
                <b>{item.point}</b>
                {item.sayInstead && <span>Fix: {item.sayInstead}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Points title="Focus next time" items={analysis.focusNext} kind="next" />

      {(analysis.howTheyTalked || agentTalkPercent != null) && (
        <div>
          <h4>How the agent talked</h4>
          {analysis.howTheyTalked && <p>{analysis.howTheyTalked}</p>}
          {agentTalkPercent != null && (
            <div className="call-report__talk">
              <Meter value={agentTalkPercent} label="Share of the talk by the agent" />
              <span>Agent {agentTalkPercent}% · Customer {100 - agentTalkPercent}%</span>
            </div>
          )}
        </div>
      )}

      {analysis.nextStep && (
        <div>
          <h4>Next step</h4>
          <p>{analysis.nextStep}</p>
        </div>
      )}

      {(analysis.checks?.length ?? 0) > 0 && (
        <details className="call-report__more">
          <summary>How the score was made</summary>
          <ul className="call-report__checks">
            {analysis.checks?.map((item) => {
              const result = RESULT[item.result] ?? RESULT.NOT_APPLICABLE
              return (
                <li key={item.key}>
                  <span>
                    {item.title}
                    {item.evidence && <em>{item.evidence}</em>}
                  </span>
                  <Chip tone={result.tone}>{result.label}</Chip>
                </li>
              )
            })}
          </ul>
        </details>
      )}

      {(analysis.transcript?.length ?? 0) > 0 && (
        <details className="call-report__more call-report__transcript">
          <summary>Transcript</summary>
          <ol>
            {analysis.transcript?.map((line, i) => (
              <li key={i}>
                <span>{clock(line.second)} {SPEAKER[line.speaker] ?? 'Speaker'}</span>
                {line.text}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  )
}
