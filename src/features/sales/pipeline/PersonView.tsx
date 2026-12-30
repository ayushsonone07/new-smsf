import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, CalendarCheck, Check, Clock, Hourglass, IndianRupee, Percent, PhoneCall, PhoneOutgoing, Repeat, Trophy, Users } from 'lucide-react'
import type { AuditPoint, AuditPoints } from '../../../api/sales-audit.api'
import { fetchPipelineLeads, type LeadView, type PipelineCell, type PipelineLead } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { SalesAuditModal } from '../components/SalesAuditModal'
import { known, leadNames, phoneText } from '../utils/leadRow'
import { formatDue, STATUS_LABEL } from '../utils/myLeads'
import { add, averageTalk, type Dates, knownTalk, lateText, type PersonRow, type PipelineFilter, scoreOf, workOf } from '../utils/pipeline'
import { percent, rupees, share } from '../utils/salesReports'
import { Card, Empty, KpiTile, Pager, SearchBox, Seg, StatusBadge, Table, Waiting, type Col } from './parts'
import { Ring } from './Ring'

function Points({ title, points, good }: { title: string; points: AuditPoint[]; good?: boolean }) {
  return (
    <div>
      <h3 className={good ? 'is-good' : 'is-late'}>{title}</h3>
      {points.length === 0 ? <small>Nothing found</small> : (
        <ul>
          {points.map((point) => (
            <li key={point.title}>
              {good ? <Check size={16} className="is-good" aria-hidden="true" /> : <AlertTriangle size={16} className="is-late" aria-hidden="true" />}
              <span>{point.title}{point.advice && <small>Say instead: {point.advice}</small>}</span>
              <b>{fmt(point.count)}×</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface Line extends ReturnType<typeof add>, ReturnType<typeof workOf> {
  key: string
  type: string
  funnel: string
}

const LINES: Array<Col<Line>> = [
  { key: 'type', label: 'Lead type', sort: (row) => row.type, cell: (row) => <><b>{row.type}</b><small>{row.funnel}</small></> },
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => fmt(row.came) },
  { key: 'pending', label: 'Pending', num: true, sort: (row) => row.pending, cell: (row) => fmt(row.pending) },
  { key: 'working', label: 'In progress', num: true, sort: (row) => row.working, cell: (row) => fmt(row.working) },
  { key: 'closed', label: 'Won', num: true, sort: (row) => row.closed, cell: (row) => <>{fmt(row.closed)}<small>{row.came ? percent(share(row.closed, row.came)) : ''}</small></> },
  { key: 'meetings', label: 'Meetings', num: true, sort: (row) => row.meetings, cell: (row) => fmt(row.meetings) },
  { key: 'received', label: 'Payment came', num: true, sort: (row) => row.received, cell: (row) => <>{rupees(row.received)}<small>{fmt(row.paid)} sales</small></> },
  { key: 'due', label: 'Still to come', num: true, sort: (row) => row.due, cell: (row) => <span className={row.due ? 'is-late' : undefined}>{rupees(row.due)}</span> },
]

const named = (lead: PipelineLead) => leadNames({ ownerName: lead.name ?? '', businessName: lead.business ?? '', contact: lead.contact ?? undefined })
const leadName = (lead: PipelineLead) => named(lead).title

/** One person: what became of the leads that came in the dates, the leads themselves, and the audits. */
export function PersonView({ row, cells, points, dates, ready, filter, onBack }: {
  row: PersonRow
  cells: PipelineCell[]
  points?: AuditPoints
  dates: Dates
  ready: boolean
  filter: PipelineFilter
  onBack: () => void
}) {
  const [view, setView] = useState<LeadView>('ALL')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [audit, setAudit] = useState<PipelineLead | null>(null)
  const question = `${row.email} ${JSON.stringify([dates, filter])}`
  const [asked, setAsked] = useState(question)
  // Other dates or filters: start on the first page again.
  if (asked !== question) {
    setAsked(question)
    setPage(0)
  }
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(typed.trim()); setPage(0) }, 350)
    return () => window.clearTimeout(timer)
  }, [typed])
  const list = { ...dates, view, search, type: filter.type, funnel: filter.funnel, group: filter.group, category: filter.category, agent: row.email, page, size, numbers: true }
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['sales-reports', 'leads', list],
    queryFn: () => fetchPipelineLeads(list),
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  const lines = useMemo(() => {
    const groups = new Map<string, PipelineCell[]>()
    cells.filter((cell) => cell.agent === row.email).forEach((cell) => {
      const key = `${cell.type}\n${cell.funnel}`
      groups.set(key, [...(groups.get(key) ?? []), cell])
    })
    return [...groups]
      .map(([key, group]): Line => ({ key, type: group[0].type, funnel: group[0].funnel, ...add(group), ...workOf(group) }))
      .filter((line) => line.came || line.sales || line.meetings)
  }, [cells, row.email])

  const cols = useMemo<Array<Col<PipelineLead>>>(() => {
    const score = (value: number | null | undefined, lead: PipelineLead, what: string) => value == null
      ? '–'
      : <button type="button" className="sp-link" aria-label={`${what} audit of ${leadName(lead)}: ${value} of 100`} onClick={() => setAudit(lead)}>{value}</button>
    return [
      { key: 'lead', label: 'Lead', cell: (lead) => <><b>{leadName(lead)}</b><small>{[named(lead).business, !named(lead).unnamed && phoneText(lead.contact)].filter(Boolean).join(' · ')}</small></> },
      { key: 'type', label: 'Lead type', cell: (lead) => <>{lead.type}<small>{[lead.group !== 'No group' && lead.group, known(lead.category)].filter(Boolean).join(' · ')}</small></> },
      { key: 'status', label: 'Status', cell: (lead) => <StatusBadge status={lead.status} /> },
      { key: 'due', label: 'Next follow-up', cell: (lead) => lead.late ? <span className="is-late">{lateText(lead.followUpAt)}</span> : lead.followUpAt ? formatDue(lead.followUpAt) : '–' },
      { key: 'call', label: 'Call score', num: true, cell: (lead) => score(lead.callScore, lead, 'Call') },
      { key: 'meeting', label: 'Meeting score', num: true, cell: (lead) => score(lead.meetingScore, lead, 'Meeting') },
      { key: 'paid', label: 'Payment came', num: true, cell: (lead) => (lead.received ? rupees(lead.received) : '–') },
    ]
  }, [])

  const numbers = data?.numbers
  const count = (name: LeadView) => numbers?.views[name] ?? 0
  const shown = (name: LeadView) => (numbers ? fmt(count(name)) : '–')
  const open = (next: LeadView) => { setView(next); setPage(0) }
  const total = scoreOf(row).total
  return (
    <div className={isPlaceholderData ? 'sp-wait' : undefined}>
      <div className="sp-person">
        <button type="button" className="sp-btn" onClick={onBack}><ArrowLeft size={16} />All people</button>
        <div><h2>{row.name}</h2><small>{[row.level, row.office, row.email !== row.name && row.email].filter(Boolean).join(' · ')}</small></div>
        {total != null && <Ring value={total} />}
      </div>
      <div className="sp-kpis" style={{ '--n': 5 } as React.CSSProperties}>
        <KpiTile icon={<Users size={19} />} tone="blue" label="Total leads" value={shown('ALL')} note="Came in these dates" onClick={() => open('ALL')} />
        <KpiTile icon={<Trophy size={19} />} tone="green" label="Sales won" value={shown('WON')} note="Of these leads" onClick={() => open('WON')} />
        <KpiTile icon={<Percent size={19} />} tone="green" label="Conversion" value={count('ALL') ? percent(share(count('WON'), count('ALL'))) : '–'} note={numbers ? `${fmt(count('WON'))} won of ${fmt(count('ALL'))} leads` : ''} />
        <KpiTile icon={<IndianRupee size={19} />} tone="green" label="Payment came" value={numbers ? rupees(numbers.received) : '–'} note={numbers?.due ? `${rupees(numbers.due)} still to come` : 'From these sales'} />
        <KpiTile icon={<PhoneOutgoing size={19} />} tone="blue" label="Calls" value={row.calls === undefined ? '–' : fmt(row.calls)} note={row.calls === undefined ? 'Through Airtel' : `${fmt(row.answered)} answered, ${fmt(row.missed)} missed`} />
        <KpiTile icon={<Clock size={19} />} tone="blue" label="Talk time" value={knownTalk(row.talkMs)} note={row.answered ? `${averageTalk(row.talkMs, row.answered)} for a call` : 'Time on answered calls'} />
        <KpiTile icon={<Repeat size={19} />} tone="blue" label={STATUS_LABEL.FOLLOW_UP} value={shown('FOLLOW_UP')} note="Waiting for a next call" onClick={() => open('FOLLOW_UP')} />
        <KpiTile icon={<Hourglass size={19} />} tone="red" label="Late" value={shown('LATE')} note="Call or meeting time passed" red={count('LATE') > 0} onClick={() => open('LATE')} />
        <KpiTile icon={<PhoneCall size={19} />} tone="amber" label="Call score" value={points?.callScore ?? '–'}
          note={points?.calls ? `${fmt(points.calls)} ${points.calls === 1 ? 'call' : 'calls'} checked, of 100` : 'No call checked yet'} />
        <KpiTile icon={<CalendarCheck size={19} />} tone="amber" label="Meeting score" value={points?.meetingScore ?? '–'}
          note={points?.meetings ? `${fmt(points.meetings)} ${points.meetings === 1 ? 'meeting' : 'meetings'} checked, of 100` : 'No meeting checked yet'} />
      </div>
      <Card title="Leads" note="That came in the chosen dates, with their status now">
        <div className="sp-tools">
          <SearchBox label="Search name, business or phone" value={typed} onChange={setTyped} />
          <Seg<LeadView>
            label="Status"
            value={view}
            onChange={open}
            options={([
              ['ALL', 'All'], ['NEW', STATUS_LABEL.PENDING], ['TALKING', `${STATUS_LABEL.CONNECTED} / ${STATUS_LABEL.NOT_CONNECTED.toLowerCase()}`], ['FOLLOW_UP', STATUS_LABEL.FOLLOW_UP],
              ['MEETING', STATUS_LABEL.MEETING_SCHEDULED_AT], ['LATE', 'Late'], ['WON', STATUS_LABEL.DONE], ['LOST', STATUS_LABEL.NOT_INTERESTED],
            ] as Array<[LeadView, string]>).map(([value, label]) => ({ value, label, count: numbers?.views[value] }))}
          />
        </div>
        {!data ? <Waiting error={error} onRetry={() => void refetch()} /> : (
          <>
            <Table rows={data.leads} cols={cols} rowKey={(lead) => lead.leadId} pageSize={100} empty={search ? 'No lead matches this search' : 'No leads here'} />
            <Pager page={page} size={size} total={data.total} onPage={setPage} onSize={(next) => { setSize(next); setPage(0) }} />
          </>
        )}
      </Card>
      <Card title="Lead types" note="Leads, meetings and payments of the chosen dates">
        <Table rows={lines} cols={LINES} rowKey={(line) => line.key} first="came" empty="No leads in these dates" hint="Choose longer dates to see more." />
      </Card>
      <Card title="What the audit says" note="Calls and meetings checked in the chosen dates">
        {!points ? <Empty title="No audit yet">Add the transcript of a call or meeting to a lead.</Empty> : (
          <>
            <div className="sp-boxes sp-boxes--audit">
              <div>Company info told<b>{points.coverage == null ? '–' : percent(points.coverage)}</b>of what was needed</div>
              <div>Mistakes<b className={points.mistakes ? 'is-red' : undefined}>{fmt(points.mistakes)}</b>{fmt(points.warnings)} reported by mail</div>
            </div>
            <div className="sp-points">
              <Points good title="Good points" points={points.good} />
              <Points title="To improve" points={points.bad} />
            </div>
          </>
        )}
      </Card>
      {audit && <SalesAuditModal leadId={audit.leadId} leadName={leadName(audit)} onClose={() => setAudit(null)} />}
    </div>
  )
}
