import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchMeetingReport, type MeetingState, type PipelinePerson, type ReportMeeting } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { formatDue } from '../utils/myLeads'
import { rupees } from '../utils/salesReports'
import { pitchBands, meetingRows, type PitchBand, type PersonMeetings } from '../utils/meetingReport'
import { talkTime, type Dates, type PipelineFilter } from '../utils/pipeline'
import { Badge, Card, Empty, StatusBadge, Table, Waiting, scoreTone, type Col, type Tone } from './parts'

const STATE: Record<MeetingState, { label: string; tone: Tone }> = {
  COMING: { label: 'Coming up', tone: 'blue' },
  NOW: { label: 'Now', tone: 'green' },
  CHECKING: { label: 'Waiting for Zoho', tone: 'amber' },
  HELD: { label: 'Held', tone: 'green' },
  ALONE: { label: 'Only one person came', tone: 'red' },
  NOT_KNOWN: { label: 'Not known', tone: 'grey' },
  CANCELLED: { label: 'Cancelled', tone: 'grey' },
}
const score = (value?: number | null) => (value == null ? '–' : <Badge tone={scoreTone(value)}>{value}</Badge>)
const percent = (value?: number | null) => (value == null ? '–' : `${value}%`)

const PEOPLE: Array<Col<PersonMeetings>> = [
  { key: 'name', label: 'Person', sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.office}</small></> },
  { key: 'planned', label: 'Meetings', num: true, sort: (row) => row.planned, cell: (row) => <b>{fmt(row.planned)}</b> },
  { key: 'held', label: 'Held', num: true, sort: (row) => row.held, cell: (row) => fmt(row.held) },
  { key: 'time', label: 'Time', num: true, sort: (row) => row.seconds, cell: (row) => (row.held ? talkTime(row.seconds * 1000) : '–') },
  { key: 'cancelled', label: 'Cancelled', num: true, sort: (row) => row.cancelled, cell: (row) => fmt(row.cancelled) },
  { key: 'won', label: 'Sale', num: true, sort: (row) => row.won, cell: (row) => <><b>{fmt(row.won)}</b>{row.revenue > 0 && <small>{rupees(row.revenue)}</small>}</> },
  { key: 'going', label: 'Still talking', num: true, sort: (row) => row.going, cell: (row) => fmt(row.going) },
  { key: 'lost', label: 'Not interested', num: true, sort: (row) => row.lost, cell: (row) => fmt(row.lost) },
  { key: 'open', label: 'No result written', num: true, sort: (row) => row.noResult, cell: (row) => <span className={row.noResult ? 'is-late' : undefined}>{fmt(row.noResult)}</span> },
  { key: 'score', label: 'Pitch score', num: true, sort: (row) => row.score, cell: (row) => score(row.score) },
  { key: 'told', label: 'Company info told', num: true, sort: (row) => row.coverage, cell: (row) => percent(row.coverage) },
]

const BANDS: Array<Col<PitchBand>> = [
  { key: 'band', label: 'Pitch score', cell: (row) => <b>{row.label}</b> },
  { key: 'meetings', label: 'Meetings', num: true, cell: (row) => fmt(row.meetings) },
  { key: 'won', label: 'Sale', num: true, cell: (row) => (row.meetings ? `${fmt(row.won)} (${Math.round((row.won * 100) / row.meetings)}%)` : '–') },
  { key: 'lost', label: 'Not interested', num: true, cell: (row) => fmt(row.lost) },
  { key: 'revenue', label: 'Sale value', num: true, cell: (row) => (row.revenue ? rupees(row.revenue) : '–') },
]

/** Who held how many Zoho meetings, what came of them, and whether a good pitch sells more. */
export function MeetingReport({ dates, ready, filter, people, search, onOpen }: {
  dates: Dates
  ready: boolean
  filter: Pick<PipelineFilter, 'office' | 'leader' | 'agent'>
  /** The people of the team; those without a meeting are listed too. Not given for a person who sees only the own work. */
  people?: PipelinePerson[]
  search: string
  onOpen: (meeting: ReportMeeting) => void
}) {
  const asked = { ...dates, office: filter.office, leader: filter.leader, agent: filter.agent }
  const { data, error, refetch } = useQuery({
    queryKey: ['sales-reports', 'meeting-report', asked], queryFn: () => fetchMeetingReport(asked), enabled: ready,
  })
  const words = search.trim().toLowerCase()
  const rows = useMemo(() => (data?.meetings ?? []).filter((row) => !words
    || [row.customer, row.contact, row.agent].some((text) => text?.toLowerCase().includes(words))), [data, words])
  const byPerson = useMemo(() => meetingRows(data?.meetings ?? [], people ?? [])
    .filter((row) => !words || row.name.toLowerCase().includes(words)), [data, people, words])
  const bands = useMemo(() => pitchBands(data?.meetings ?? []), [data])
  if (!data) return <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>

  const cols: Array<Col<ReportMeeting>> = [
    { key: 'who', label: 'Customer', sort: (row) => row.customer, cell: (row) => <><b>{row.customer || row.contact || 'Lead'}</b><small>{row.customer && row.contact}</small></> },
    ...(people ? [{ key: 'agent', label: 'Our person', sort: (row: ReportMeeting) => row.agent, cell: (row: ReportMeeting) => <>{row.agent}<small>{row.office}</small></> }] : []),
    { key: 'at', label: 'When', sort: (row) => row.startsAt, cell: (row) => formatDue(row.startsAt) },
    { key: 'state', label: 'Meeting', sort: (row) => STATE[row.state].label, cell: (row) => <><Badge tone={STATE[row.state].tone}>{STATE[row.state].label}</Badge>{row.seconds > 0 && <small>{talkTime(row.seconds * 1000)}</small>}</> },
    { key: 'result', label: 'Result', cell: (row) => (row.result ? <StatusBadge status={row.result} /> : ['COMING', 'NOW', 'CANCELLED'].includes(row.state) ? '–' : <span className="is-late">Not written</span>) },
    { key: 'score', label: 'Pitch score', num: true, sort: (row) => row.score, cell: (row) => score(row.score) },
    { key: 'told', label: 'Company info told', num: true, sort: (row) => row.coverage, cell: (row) => percent(row.coverage) },
    { key: 'do', label: 'Actions', cell: (row) => <button type="button" className="sp-btn" onClick={() => onOpen(row)}>Recording and audit</button> },
  ]
  const active = byPerson.filter((row) => row.planned).length
  return (
    <div className="sp-stack">
      {!data.complete && <p className="sp-pager">There are more meetings than fit here. Choose shorter dates or one office.</p>}
      {people && (
        <Card title="By person" note={`${fmt(active)} of ${fmt(byPerson.length)} people had a Zoho meeting in these dates. Held means that Zoho has a recording, or that two people joined.`}>
          <Table rows={byPerson} cols={PEOPLE} rowKey={(row) => row.email} first="planned" empty="Nobody matches" />
        </Card>
      )}
      <Card title="Meetings" note="Made with the Create Zoho meeting button of a lead.">
        <Table rows={rows} cols={cols} rowKey={(row) => String(row.id)} first="at" empty={words ? 'No meeting matches this search' : 'No Zoho meeting in these dates'} hint={words ? undefined : 'Open a lead and press Create Zoho meeting. It then comes here.'} />
      </Card>
      <Card title="Does a good pitch sell more?" note="The pitch score comes from the AI memory: which rules were followed. Only meetings with a transcript are checked.">
        {bands.some((band) => band.meetings)
          ? <Table rows={bands} cols={BANDS} rowKey={(row) => row.label} />
          : <Empty title="Waiting for checked meetings">Record the meeting in Zoho. Its transcript is checked by itself afterwards.</Empty>}
      </Card>
    </div>
  )
}
