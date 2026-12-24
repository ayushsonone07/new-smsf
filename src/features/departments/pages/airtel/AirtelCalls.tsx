import type { ReactNode } from 'react'
import { Eye, PhoneIncoming, PhoneOutgoing, Play, RotateCcw, Search } from 'lucide-react'
import type { AirtelAnalytics, AirtelCallDetail, AirtelCallSummary } from '../../../../api/airtel.api'
import { Chip, DashCard, Kpi, KpiRow, SplitBar, type DashTone } from '../../../../components/dash/Dash'
import { fmt, pct } from '../../../../components/dash/format'
import { Button } from '../../../../components/ui/Button'
import { IconButton } from '../../../../components/ui/IconButton'
import { Modal } from '../../../../components/ui/Modal'
import { RefreshButton } from '../../../../components/ui/RefreshButton'
import { TablePagination } from '../../../../components/ui/TablePagination'
import { DepartmentDateRangePicker } from '../components/DepartmentDateRangePicker'
import { formatDateTime, formatMs } from './airtelFormat'
import { CallCheck, CallScore } from './CallCheck'
import './AirtelCalls.css'

/*
 * Presentation pieces shared by the two Airtel call pages
 * (admin "Airtel Service" and the head/user "My Airtel calls").
 * Data fetching stays in each page; these only draw what they are given.
 */

// ── Status / type ────────────────────────────────────────────────────────────

export function CallStatus({ status }: { status?: string | null }) {
  const s = (status || '').toLowerCase()
  if (s === 'answered') return <Chip tone="done">Answered</Chip>
  if (s === 'missed') return <Chip tone="late">Missed</Chip>
  return <Chip tone="muted">{status || '—'}</Chip>
}

function CallType({ type }: { type?: string | null }) {
  const t = (type || '').toUpperCase()
  if (t === 'INBOUND')
    return (
      <span className="airtel-type">
        <PhoneIncoming size={14} aria-hidden="true" /> Inbound
      </span>
    )
  if (t === 'OUTBOUND')
    return (
      <span className="airtel-type">
        <PhoneOutgoing size={14} aria-hidden="true" /> Outbound
      </span>
    )
  return <span className="airtel-type">{type || '—'}</span>
}

// ── KPI row + outcome bar ────────────────────────────────────────────────────

export function AirtelKpis({
  analytics,
  loading,
  totalLabel = 'Calls',
}: {
  analytics: AirtelAnalytics | null
  loading?: boolean
  totalLabel?: string
}) {
  const total = analytics?.totalCalls ?? 0
  const answered = analytics?.answeredCalls ?? 0
  const missed = analytics?.missedCalls ?? 0
  const recorded = analytics?.recordedCalls ?? 0
  const talkMs = analytics?.totalConversationMs ?? 0

  // Same base as the backend answerRate: answered / all calls in the filter.
  const answeredPct = pct(answered, total)
  const missedPct = pct(missed, total)

  // avgDurationMs is the average of the whole call (ring time included) over ALL calls, missed ones too,
  // so it is not "talk time". Talk time only happens on answered calls: total talk ÷ answered calls.
  const avgTalkMs = answered > 0 ? talkMs / answered : 0

  // Only answered calls can carry audio, so "recorded" reads best as a share of answered calls.
  // If the backend ever reports more recordings than answered calls, fall back to all calls.
  const recordedBase = recorded <= answered ? answered : total
  const recordedPct = pct(recorded, recordedBase)

  return (
    <KpiRow min={160}>
      <Kpi
        label={totalLabel}
        value={fmt(total)}
        note={
          <>
            <b>{fmt(analytics?.uniqueCallers)}</b> unique callers
          </>
        }
        loading={loading}
      />
      <Kpi
        label="Answered"
        value={`${answeredPct}%`}
        percent={answeredPct}
        tone="done"
        note={
          <>
            <b>{fmt(answered)}</b> calls
          </>
        }
        loading={loading}
      />
      <Kpi
        label="Missed"
        value={`${missedPct}%`}
        percent={missedPct}
        tone="late"
        note={
          <>
            <b>{fmt(missed)}</b> calls
          </>
        }
        loading={loading}
      />
      <Kpi
        label="Avg talk"
        value={formatMs(avgTalkMs)}
        note={
          <>
            <b>{formatMs(talkMs)}</b> total · <b>{formatMs(analytics?.avgDurationMs)}</b> avg call
          </>
        }
        loading={loading}
      />
      <Kpi
        label="Recorded"
        value={`${recordedPct}%`}
        percent={recordedPct}
        tone="brand"
        note={
          <>
            <b>{fmt(recorded)}</b> of {fmt(recordedBase)} {recordedBase === answered ? 'answered' : 'calls'}
          </>
        }
        loading={loading}
      />
    </KpiRow>
  )
}

export function AirtelOutcome({ analytics, loading }: { analytics: AirtelAnalytics | null; loading?: boolean }) {
  const answered = analytics?.answeredCalls ?? 0
  const missed = analytics?.missedCalls ?? 0
  const other = analytics?.otherCalls ?? Math.max(0, (analytics?.totalCalls ?? 0) - answered - missed)
  return (
    <DashCard title="Call outcome" aside={loading ? null : <span>{fmt(analytics?.totalCalls)} calls</span>}>
      <SplitBar
        size="lg"
        parts={[
          { key: 'answered', label: 'Answered', value: loading ? 0 : answered, tone: 'done' },
          { key: 'missed', label: 'Missed', value: loading ? 0 : missed, tone: 'late' },
          { key: 'other', label: 'Other', value: loading ? 0 : other, tone: 'muted' },
        ]}
      />
    </DashCard>
  )
}

// ── Filters ──────────────────────────────────────────────────────────────────

export function AirtelFilters({
  search,
  onSearch,
  status,
  onStatus,
  callType,
  onCallType,
  startDate,
  endDate,
  onDates,
  onReset,
}: {
  search: string
  onSearch: (value: string) => void
  status: string
  onStatus: (value: string) => void
  callType: string
  onCallType: (value: string) => void
  startDate?: Date
  endDate?: Date
  /** Left out when the page has its own dates. */
  onDates?: (start?: Date, end?: Date) => void
  onReset: () => void
}) {
  return (
    <div className="airtel-filters" role="search">
      <label className="airtel-filters__search">
        <Search size={16} aria-hidden="true" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Number, customer or session id"
          aria-label="Search calls"
        />
      </label>
      <select
        className="airtel-filters__select"
        value={status}
        onChange={(e) => onStatus(e.target.value)}
        aria-label="Status"
      >
        <option value="ALL">All statuses</option>
        <option value="Answered">Answered</option>
        <option value="Missed">Missed</option>
      </select>
      <select
        className="airtel-filters__select"
        value={callType}
        onChange={(e) => onCallType(e.target.value)}
        aria-label="Type"
      >
        <option value="ALL">All types</option>
        <option value="INBOUND">Inbound</option>
        <option value="OUTBOUND">Outbound</option>
      </select>
      {onDates && (
        <div className="airtel-filters__dates">
          <DepartmentDateRangePicker
            startDate={startDate}
            endDate={endDate}
            onDateChange={(s, e) => onDates(s, e)}
            onReset={() => onDates(undefined, undefined)}
          />
        </div>
      )}
      <Button variant="ghost" size="md" leftIcon={<RotateCcw size={15} aria-hidden="true" />} onClick={onReset}>
        Reset
      </Button>
    </div>
  )
}

// ── Calls table ──────────────────────────────────────────────────────────────

function NumberCell({ number, sub }: { number?: string | null; sub?: string | null }) {
  return (
    <span className="airtel-num">
      <span className="airtel-num__main">{number || '—'}</span>
      {sub ? <span className="airtel-num__sub">{sub}</span> : null}
    </span>
  )
}

export function AirtelCallsTable({
  calls,
  loading,
  error,
  page,
  pageSize,
  totalElements,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  onView,
}: {
  calls: AirtelCallSummary[]
  loading: boolean
  error: string | null
  page: number
  pageSize: number
  totalElements: number | null
  pageSizeOptions: number[]
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onView: (id: number) => void
}) {
  let body: ReactNode
  if (loading) {
    body = Array.from({ length: Math.min(pageSize, 10) }, (_, i) => (
      <tr key={i}>
        <td colSpan={8}>
          <span className="dash-skel airtel-table__skel" />
        </td>
      </tr>
    ))
  } else if (error) {
    body = (
      <tr>
        <td colSpan={8} className="airtel-table__message airtel-table__message--error" role="alert">
          {error}
        </td>
      </tr>
    )
  } else if (calls.length === 0) {
    body = (
      <tr>
        <td colSpan={8} className="airtel-table__message">
          <b>No calls found</b>
          <span>Change the filters or dates.</span>
        </td>
      </tr>
    )
  } else {
    body = calls.map((c) => (
      <tr key={c.id}>
        <td>
          <CallStatus status={c.overallCallStatus} />
        </td>
        <td>
          <CallType type={c.callType} />
        </td>
        <td>
          <NumberCell number={c.callerNumber} sub={c.callerCircleName} />
        </td>
        <td>
          <NumberCell number={c.destinationNumber} sub={c.destinationName} />
        </td>
        <td className="is-center">
          {c.hasRecording && c.recordingUrl ? (
            <a
              href={c.recordingUrl}
              target="_blank"
              rel="noreferrer"
              className="dash-icon-btn airtel-play"
              title="Play recording"
              aria-label="Play recording"
            >
              <Play size={14} aria-hidden="true" />
            </a>
          ) : (
            <span className="airtel-none" aria-label="No recording">
              —
            </span>
          )}
        </td>
        <td>
          <CallScore call={c} />
        </td>
        <td className="is-center airtel-legs">{c.participantCount ?? 0}</td>
        <td className="is-center">
          <IconButton label="View call details" icon={<Eye size={16} aria-hidden="true" />} onClick={() => onView(c.id)} />
        </td>
      </tr>
    ))
  }

  return (
    <section className="dash-card airtel-table-card">
      <div className="airtel-table-wrap">
        <table className="airtel-table">
          <thead>
            <tr>
              <th scope="col">Status</th>
              <th scope="col">Type</th>
              <th scope="col">Caller</th>
              <th scope="col">Destination</th>
              <th scope="col" className="is-center">
                Rec
              </th>
              <th scope="col">Score</th>
              <th scope="col" className="is-center">
                Legs
              </th>
              <th scope="col" className="is-center">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>{body}</tbody>
        </table>
      </div>
      {totalElements != null && totalElements > 0 ? (
        <TablePagination
          page={page}
          pageSize={pageSize}
          totalResults={totalElements}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          pageSizeOptions={pageSizeOptions}
        />
      ) : null}
    </section>
  )
}

// ── Detail modal ─────────────────────────────────────────────────────────────

function Field({ label, value, wide }: { label: string; value?: string | null; wide?: boolean }) {
  return (
    <div className={`airtel-detail__field${wide ? ' is-wide' : ''}`}>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  )
}

const participantTone = (status?: string | null): DashTone => {
  const s = (status || '').toLowerCase()
  if (s === 'answered') return 'done'
  if (s === 'missed') return 'late'
  return 'muted'
}

export function AirtelCallDetailModal({
  open,
  onClose,
  detail,
  loading,
  onRefresh,
}: {
  open: boolean
  onClose: () => void
  detail: AirtelCallDetail | null
  loading: boolean
  /** Shown only when a call is selected. */
  onRefresh?: () => unknown
}) {
  return (
    <Modal open={open} onClose={onClose} title="Call details" size="md">
      <div className="airtel-detail">
        <div className="airtel-detail__top">
          {detail && !loading ? (
            <>
              <CallStatus status={detail.overallCallStatus} />
              <CallType type={detail.callType} />
              <span className="airtel-detail__time">{formatDateTime(detail.callTimestamp)}</span>
            </>
          ) : (
            <span />
          )}
          {onRefresh ? (
            <span className="airtel-detail__refresh">
              <RefreshButton onRefresh={onRefresh} isRefreshing={loading} label="call details" className="airtel-refresh" />
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="airtel-detail__loading" aria-busy="true">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="dash-skel airtel-table__skel" />
            ))}
          </div>
        ) : !detail ? (
          <p className="dash-empty">Could not load this call.</p>
        ) : (
          <>
            <dl className="airtel-detail__grid">
              <Field label="Caller" value={detail.callerNumber} />
              <Field label="Destination" value={detail.destinationNumber} />
              <Field label="Customer" value={detail.customerName} />
              <Field label="Caller ID" value={detail.airtelCallerId} />
              <Field label="Caller circle" value={detail.callerCircleName} />
              <Field label="Dest. circle" value={detail.destinationCircleName} />
              <Field label="Operator" value={detail.callerOperatorName} />
              <Field label="Hangup cause" value={detail.hangupCause} />
              <Field label="Duration" value={detail.overallCallDuration || formatMs(detail.durationMs)} />
              <Field label="Talk time" value={formatMs(detail.conversationDurationMs)} />
              <Field label="Session ID" value={detail.sessionId} wide />
            </dl>

            {detail.recordingUrl ? (
              <div className="airtel-detail__rec">
                <span>Recording</span>
                <a href={detail.recordingUrl} target="_blank" rel="noreferrer" className="secondary-button ui-btn--sm">
                  <Play size={14} aria-hidden="true" /> Play
                </a>
              </div>
            ) : null}

            {(detail.overallCallStatus || '').toLowerCase() === 'answered' ? (
              <CallCheck key={detail.id} callId={detail.id} hasRecording={Boolean(detail.recordingUrl)} />
            ) : null}

            {(detail.participants?.length ?? 0) > 0 ? (
              <div className="airtel-detail__legs">
                <h3>Participants ({detail.participants?.length ?? 0})</h3>
                <div className="airtel-table-wrap airtel-table-wrap--bordered">
                  <table className="airtel-table airtel-table--compact">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">Address</th>
                        <th scope="col">Type</th>
                        <th scope="col">Status</th>
                        <th scope="col">Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.participants ?? []).map((p) => (
                        <tr key={p.id}>
                          <td className="airtel-legs">{p.participantIndex ?? '—'}</td>
                          <td>
                            {p.participantAddress || '—'}
                            {p.participantName ? ` (${p.participantName})` : ''}
                          </td>
                          <td>{p.participantType || '—'}</td>
                          <td>
                            <Chip tone={participantTone(p.status)}>{p.status || '—'}</Chip>
                          </td>
                          <td className="airtel-legs">{formatMs(p.durationMs)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  )
}
