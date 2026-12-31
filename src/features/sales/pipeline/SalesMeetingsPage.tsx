import { useMemo, useState } from 'react'
import { CalendarCheck, CalendarClock, CalendarDays, CalendarX, FileText, Trophy } from 'lucide-react'
import type { AuditPoints } from '../../../api/sales-audit.api'
import type { SalesMeeting } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { formatDue } from '../utils/myLeads'
import { add, type PersonRow, personRows } from '../utils/pipeline'
import { AuditDialog } from '../components/AuditDialog'
import { LeadCallAudits } from '../components/LeadCallAudits'
import { LeadCallButton } from '../components/LeadCalls'
import { LeadMeetings } from '../components/LeadMeetings'
import { withStatusNames } from '../components/StatusNames'
import { useAuditPoints, useSalesPages, usePipeline } from './data'
import { Filters } from './Filters'
import { meetingName, useMeetings } from './MeetingList'
import { MeetingReport } from './MeetingReport'
import { Card, KpiTile, Page, RangePicker, SearchBox, StatusBadge, Table, Tabs, Waiting, useRange, type Col } from './parts'

type Tab = 'done' | 'next' | 'waiting' | 'report'

type Row = PersonRow & { next: number; waiting: number; points?: AuditPoints }

const PEOPLE: Array<Col<Row>> = [
  { key: 'name', label: 'Person', sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.office}</small></> },
  { key: 'meetings', label: 'Done', num: true, sort: (row) => row.meetings, cell: (row) => <b>{fmt(row.meetings)}</b> },
  { key: 'next', label: 'Coming up', num: true, sort: (row) => row.next, cell: (row) => fmt(row.next) },
  { key: 'waiting', label: 'No result written', num: true, sort: (row) => row.waiting, cell: (row) => <span className={row.waiting ? 'is-late' : undefined}>{fmt(row.waiting)}</span> },
  { key: 'audited', label: 'Audited', num: true, sort: (row) => row.points?.meetings, cell: (row) => fmt(row.points?.meetings ?? 0) },
  { key: 'score', label: 'Audit score', num: true, sort: (row) => row.points?.score, cell: (row) => row.points?.score ?? '–' },
]

/** Only web addresses open; the link is typed by hand. */
const webLink = (link?: string | null) => (link && /^https?:\/\//i.test(link.trim()) ? link.trim() : null)

/** Its host must open a Zoho meeting with the Start button of the lead; the link is the customer's. */
const isZoho = (link?: string | null) => /^https:\/\/meet(ing)?\.zoho\./i.test(link?.trim() ?? '')

/** Meetings held, coming up, and the ones nobody has written a result for. */
export const SalesMeetingsPage = withStatusNames(function SalesMeetingsPage() {
  const range = useRange()
  const [tab, setTab] = useState<Tab>('next')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<SalesMeeting | null>(null)
  const { data: team, view, filter, setFilter } = usePipeline(range, { steps: false })
  const { byPerson } = useAuditPoints(range)
  const { isHead, go } = useSalesPages()
  const { data, error, refetch, isFetching } = useMeetings(range.dates, range.ready, filter)

  const rows = useMemo(() => {
    const words = search.trim().toLowerCase()
    const list = !data ? [] : tab === 'done' ? data.done : tab === 'next' ? data.comingUp : data.waiting
    return words ? list.filter((row) => [row.name, row.business, row.contact, row.agent].some((text) => text?.toLowerCase().includes(words))) : list
  }, [data, tab, search])

  const people = useMemo<Row[]>(() => (!view ? [] : personRows(view.cells, view.people).map((row) => {
    const planned = add(view.cells.filter((cell) => cell.agent === row.email && cell.status === 'MEETING_SCHEDULED_AT'))
    return { ...row, next: planned.now - planned.late, waiting: planned.late, points: byPerson.get(row.email) }
  }).filter((row) => row.meetings || row.next || row.waiting || row.points?.meetings)), [view, byPerson])
  const audited = people.reduce((sum, row) => sum + (row.points?.meetings ?? 0), 0)

  const cols: Array<Col<SalesMeeting>> = [
    { key: 'who', label: 'Customer', sort: meetingName, cell: (row) => <><b>{meetingName(row)}</b><small>{row.business && row.name}</small></> },
    { key: 'agent', label: 'Our person', sort: (row) => row.agent, cell: (row) => <>{row.agent}<small>{row.office}</small></> },
    {
      key: 'at', label: 'When', sort: (row) => row.at,
      cell: (row) => <span className={tab === 'waiting' ? 'is-late' : undefined}>{row.at ? formatDue(row.at) : 'No time set'}</span>,
    },
    ...(tab === 'done' ? [{ key: 'result', label: 'Result', cell: (row: SalesMeeting) => row.result ? <StatusBadge status={row.result} /> : 'Not known' }] : []),
    { key: 'remark', label: 'Remark', cell: (row) => <span className="line-clamp-2">{row.remark || '–'}</span> },
    {
      key: 'do', label: 'Actions',
      cell: (row) => (
        <div className="sp-row">
          {tab === 'next' && team?.scope === 'OWN' && isZoho(row.link)
            ? <button type="button" className="sp-btn is-primary" onClick={() => setOpen(row)}>Start</button>
            : tab === 'next' && webLink(row.link) && <a className="sp-btn" href={webLink(row.link)!} target="_blank" rel="noopener noreferrer">Join</a>}
          <button type="button" className="sp-btn" onClick={() => setOpen(row)}>Recording and audit</button>
        </div>
      ),
    },
  ]
  const total = !data ? 0 : tab === 'done' ? data.doneTotal : tab === 'next' ? data.comingUpTotal : data.waitingTotal
  const listed = !data ? 0 : (tab === 'done' ? data.done : tab === 'next' ? data.comingUp : data.waiting).length

  return (
    <Page filters={team && team.scope !== 'OWN' && <Filters people data={team} filter={filter} onChange={setFilter} />} loading={isFetching && Boolean(data)}
      actions={<><RangePicker value={range} today /><button type="button" className="sp-btn" onClick={() => go('follow-ups')}>Today's follow-ups</button>{!isHead && <button type="button" className="sp-btn is-primary" onClick={() => go('manage-leads')}>Plan a meeting</button>}</>}>
      <div className="sp-kpis" style={{ ['--n' as string]: 6 }}>
        <KpiTile icon={<CalendarDays size={19} />} tone="blue" label="All meetings" value={fmt(data && data.doneTotal + data.comingUpTotal + data.waitingTotal)} note="Done, planned and open" />
        <KpiTile icon={<CalendarCheck size={19} />} tone="blue" label="Meetings done" value={fmt(data?.doneTotal)} note="In this period" onClick={() => setTab('done')} />
        <KpiTile icon={<Trophy size={19} />} tone="green" label="Became a sale" value={fmt(data?.wonTotal)} note="Right after the meeting" onClick={() => setTab('done')} />
        <KpiTile icon={<CalendarClock size={19} />} tone="blue" label="Coming up" value={fmt(data?.comingUpTotal)} note="As of now" onClick={() => setTab('next')} />
        <KpiTile icon={<CalendarX size={19} />} tone="red" label="No result written" value={fmt(data?.waitingTotal)} note="The time has passed" onClick={() => setTab('waiting')} />
        <KpiTile icon={<FileText size={19} />} tone="amber" label="Transcripts audited" value={fmt(audited)} note="In this period" />
      </div>
      <Tabs<Tab> label="Meetings" value={tab} onChange={setTab}
        tabs={[{ value: 'next', label: 'Coming up' }, { value: 'waiting', label: 'No result written' }, { value: 'done', label: 'Done' }, { value: 'report', label: 'Zoho meeting report' }]} />
      {tab === 'report' && (
        <>
          <div className="sp-tools"><SearchBox label="Search customer or person" value={search} onChange={setSearch} /></div>
          <MeetingReport dates={range.dates} ready={range.ready} filter={filter} search={search}
            people={team && team.scope !== 'OWN' ? view?.people : undefined}
            onOpen={(row) => setOpen({ leadId: row.leadId, name: row.customer, contact: row.contact, agentEmail: row.agentEmail, agent: row.agent, at: row.startsAt, result: row.result })} />
        </>
      )}
      {tab !== 'report' && <Card>
        <div className="sp-tools"><SearchBox label="Search customer or person" value={search} onChange={setSearch} /></div>
        {!data ? <Waiting error={error} onRetry={() => void refetch()} /> : (
          <Table key={tab} rows={rows} cols={cols} rowKey={(row) => `${row.leadId}-${row.at}`} empty={
            search ? 'No meeting matches this search' : tab === 'done' ? 'No meeting was held in these dates' : tab === 'next' ? 'No meeting is planned' : 'Every meeting has a result'
          } hint={search || tab === 'waiting' ? undefined : 'Set a lead to Meeting and choose the time. It then comes here.'} />
        )}
        {total > listed && (
          <p className="sp-pager">Only {tab === 'done' ? 'the last' : 'the first'} {fmt(listed)} of {fmt(total)} are listed. {tab === 'done' ? 'Choose shorter dates' : 'Choose one person'} for the others.</p>
        )}
      </Card>}
      {tab !== 'report' && team && team.scope !== 'OWN' && (
        <div className="sp-grid" style={{ marginTop: 12 }}>
          <Card title="By person" note="Done and audited in this period; the others as of now.">
            <Table rows={people} cols={PEOPLE} rowKey={(row) => row.email} first="meetings" empty="Nobody has a meeting in these dates" hint="Set a lead to Meeting and choose the time." />
          </Card>
        </div>
      )}
      {open && (
        <AuditDialog title={meetingName(open)} subtitle={[open.agent, open.at && formatDue(open.at)].filter(Boolean).join(' · ')} onClose={() => setOpen(null)}>
          {open.contact && <LeadCallButton lead={{ ownerName: open.name, businessName: open.business, contact: open.contact }} />}
          {open.remark && <p className="whitespace-pre-line break-words text-sm text-slate-700">{open.remark}</p>}
          <div className="sp" style={{ padding: 0 }}><LeadMeetings leadId={open.leadId} contact={open.contact} name={open.name} closed={open.result === 'DONE'} /></div>
          <LeadCallAudits leadId={open.leadId} />
        </AuditDialog>
      )}
    </Page>
  )
})
