import { useMemo, useState } from 'react'
import { CalendarCheck, CalendarClock, CalendarX, Trophy } from 'lucide-react'
import type { SalesMeeting } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { formatDue } from '../utils/myLeads'
import { rangeText } from '../utils/pipeline'
import { AuditDialog } from '../components/AuditDialog'
import { LeadCallAudits } from '../components/LeadCallAudits'
import { LeadCallButton } from '../components/LeadCalls'
import { useSalesPages, usePipeline } from './data'
import { Filters } from './Filters'
import { meetingName, useMeetings } from './MeetingList'
import { Card, KpiTile, Page, RangePicker, SearchBox, StatusBadge, Table, Tabs, Waiting, useRange, type Col } from './parts'

type Tab = 'done' | 'next' | 'waiting'

/** Only web addresses open; the link is typed by hand. */
const webLink = (link?: string | null) => (link && /^https?:\/\//i.test(link.trim()) ? link.trim() : null)

/** Meetings held, coming up, and the ones nobody has written a result for. */
export function SalesMeetingsPage() {
  const range = useRange()
  const [tab, setTab] = useState<Tab>('next')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<SalesMeeting | null>(null)
  const { data: team, filter, setFilter } = usePipeline(range)
  const { isHead, go } = useSalesPages()
  const { data, error, refetch, isFetching } = useMeetings(range.dates, range.ready, filter)

  const rows = useMemo(() => {
    const words = search.trim().toLowerCase()
    const list = !data ? [] : tab === 'done' ? data.done : tab === 'next' ? data.comingUp : data.waiting
    return words ? list.filter((row) => [row.name, row.business, row.contact, row.agent].some((text) => text?.toLowerCase().includes(words))) : list
  }, [data, tab, search])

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
          {tab === 'next' && webLink(row.link) && <a className="sp-btn" href={webLink(row.link)!} target="_blank" rel="noopener noreferrer">Join</a>}
          <button type="button" className="sp-btn" onClick={() => setOpen(row)}>Call and transcript</button>
        </div>
      ),
    },
  ]
  const won = data?.done.filter((row) => row.result === 'DONE').length ?? 0

  return (
    <Page title="Meetings" meta={rangeText(range.range, range.dates)} loading={isFetching && Boolean(data)}
      actions={<><RangePicker value={range} />{!isHead && <button type="button" className="sp-btn is-primary" onClick={() => go('manage-leads')}>Plan a meeting</button>}</>}>
      {team && team.scope !== 'OWN' && <Filters people data={team} filter={filter} onChange={setFilter} />}
      <div className="sp-kpis" style={{ ['--n' as string]: 4 }}>
        <KpiTile icon={<CalendarCheck size={19} />} tone="blue" label="Meetings done" value={fmt(data?.doneTotal)} note="In this period" onClick={() => setTab('done')} />
        <KpiTile icon={<Trophy size={19} />} tone="green" label="Became a sale" value={fmt(won)} note="Right after the meeting" onClick={() => setTab('done')} />
        <KpiTile icon={<CalendarClock size={19} />} tone="blue" label="Coming up" value={fmt(data?.comingUp.length)} note="As of now" onClick={() => setTab('next')} />
        <KpiTile icon={<CalendarX size={19} />} tone="red" label="No result written" value={fmt(data?.waiting.length)} note="The time has passed" onClick={() => setTab('waiting')} />
      </div>
      <Tabs<Tab> label="Meetings" value={tab} onChange={setTab}
        tabs={[{ value: 'next', label: 'Coming up' }, { value: 'waiting', label: 'No result written' }, { value: 'done', label: 'Done' }]} />
      <Card>
        <div className="sp-tools"><SearchBox label="Search customer or person" value={search} onChange={setSearch} /></div>
        {!data ? <Waiting error={error} onRetry={() => void refetch()} /> : (
          <Table key={tab} rows={rows} cols={cols} rowKey={(row) => `${row.leadId}-${row.at}`} empty={
            search ? 'No meeting matches this search' : tab === 'done' ? 'No meeting was held in these dates' : tab === 'next' ? 'No meeting is planned' : 'Every meeting has a result'
          } />
        )}
        {tab === 'done' && data && data.doneTotal > data.done.length && (
          <p className="sp-pager">Only the last {fmt(data.done.length)} of {fmt(data.doneTotal)} are listed. Choose shorter dates for the others.</p>
        )}
      </Card>
      {open && (
        <AuditDialog title={meetingName(open)} subtitle={[open.agent, open.at && formatDue(open.at)].filter(Boolean).join(' · ')} onClose={() => setOpen(null)}>
          {open.contact && <LeadCallButton lead={{ ownerName: open.name, businessName: open.business, contact: open.contact }} />}
          {open.remark && <p className="whitespace-pre-line break-words text-sm text-slate-700">{open.remark}</p>}
          <LeadCallAudits leadId={open.leadId} />
        </AuditDialog>
      )}
    </Page>
  )
}
