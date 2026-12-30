import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clock, Mic, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOutgoing, PhoneForwarded } from 'lucide-react'
import { fetchSalesCalls } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { MyAirtelCallsPage } from '../../departments/head/pages/MyAirtelCallsPage'
import { add, averageTalk, known, knownTalk, type PersonRow, personRows, talkTime } from '../utils/pipeline'
import { percent, share } from '../utils/salesReports'
import { useSalesPages, usePipeline } from './data'
import { Filters } from './Filters'
import { Card, KpiTile, Page, RangePicker, Table, Waiting, useRange, type Col } from './parts'

const pendingOf = (cells: Parameters<typeof add>[0]) => {
  const all = add(cells)
  return add(cells.filter((cell) => cell.status === 'PENDING')).now + all.late + all.today
}

type Row = PersonRow & { pending: number }

const COLS: Array<Col<Row>> = [
  { key: 'name', label: 'Person', sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.office}</small></> },
  { key: 'calls', label: 'All calls', num: true, sort: (row) => row.calls, cell: (row) => <b>{known(row.calls)}</b> },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => <b>{knownTalk(row.talkMs)}</b> },
  { key: 'out', label: 'Outgoing', num: true, sort: (row) => row.calls === undefined ? undefined : row.calls - (row.incoming ?? 0), cell: (row) => known(row.calls === undefined ? undefined : row.calls - (row.incoming ?? 0)) },
  { key: 'in', label: 'Incoming', num: true, sort: (row) => row.incoming, cell: (row) => known(row.incoming) },
  { key: 'answered', label: 'Answered', num: true, sort: (row) => row.answered, cell: (row) => <>{known(row.answered)}<small>{row.calls ? percent(share(row.answered ?? 0, row.calls)) : ''}</small></> },
  { key: 'missed', label: 'Missed', num: true, sort: (row) => row.missed, cell: (row) => known(row.missed) },
  { key: 'average', label: 'Average talk', num: true, sort: (row) => (row.answered ? (row.talkMs ?? 0) / row.answered : null), cell: (row) => (row.answered ? averageTalk(row.talkMs, row.answered) : '–') },
  { key: 'recorded', label: 'Recordings', num: true, sort: (row) => row.recorded, cell: (row) => known(row.recorded) },
  { key: 'pending', label: 'To call', num: true, sort: (row) => row.pending, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.pending)}</span> },
]

/** The calls of the team in numbers, of each person, and one by one. */
export function SalesCallsPage() {
  const range = useRange('30D')
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData } = usePipeline(range, { steps: false })
  const { isHead } = useSalesPages()
  // The same answer as in usePipeline, for the part that says whether all people could be read.
  const calls = useQuery({
    queryKey: ['sales-reports', 'person-calls', range.dates], queryFn: () => fetchSalesCalls(range.dates), enabled: range.ready, staleTime: 60_000,
  })
  const rows = useMemo<Row[]>(() => (view
    ? personRows(view.cells, view.people).map((row) => ({ ...row, pending: pendingOf(view.cells.filter((cell) => cell.agent === row.email)) }))
    : []), [view])
  const choose = useCallback((agent: string) => setFilter((current) => ({ ...current, agent })), [setFilter])
  const cols = useMemo<Array<Col<Row>>>(() => COLS.map((col) => (col.key !== 'name' ? col : {
    ...col,
    cell: (row) => <><button type="button" className="sp-link sp-name" title={`Calls of ${row.name}`} onClick={() => choose(row.email)}><b>{row.name}</b></button><small>{row.office}</small></>,
  })), [choose])
  if (!data || !view) return <Page actions={<RangePicker value={range} />}><Card><Waiting error={error} onRetry={() => void refetch()} /></Card></Page>

  const people = view.people.filter((person) => person.calls !== undefined)
  const hasCalls = Boolean(calls.data) && people.length > 0
  const sum = (field: 'calls' | 'answered' | 'talkMs' | 'missed' | 'recorded' | 'incoming') => people.reduce((total, person) => total + (person[field] ?? 0), 0)
  const number = (value: number) => (hasCalls ? fmt(value) : '–')
  const part = (value: number) => (hasCalls && sum('calls') ? percent(share(value, sum('calls'))) : 'In this period')
  const late = add(view.cells).late
  const chosen = data.scope !== 'OWN' && filter.agent ? data.people.find((person) => person.email === filter.agent) : undefined
  return (
    <Page loading={isPlaceholderData || calls.isFetching} actions={<RangePicker value={range} />}
      filters={data.scope !== 'OWN' && <Filters people data={data} filter={filter} onChange={setFilter} />}>
      <div className="sp-kpis" style={{ ['--n' as string]: 7 }}>
        <KpiTile icon={<PhoneCall size={18} />} tone="blue" label="All calls" value={number(sum('calls'))} note={hasCalls ? `${fmt(sum('answered'))} answered` : 'Through Airtel'} />
        <KpiTile icon={<Clock size={18} />} tone="green" label="Talk time" value={hasCalls ? talkTime(sum('talkMs')) : '–'} note={hasCalls ? `${averageTalk(sum('talkMs'), sum('answered'))} for a call` : 'Time on answered calls'} />
        <KpiTile icon={<PhoneOutgoing size={18} />} tone="blue" label="Outgoing" value={number(sum('calls') - sum('incoming'))} note={part(sum('calls') - sum('incoming'))} />
        <KpiTile icon={<PhoneIncoming size={18} />} tone="green" label="Incoming" value={number(sum('incoming'))} note={part(sum('incoming'))} />
        <KpiTile icon={<PhoneMissed size={18} />} tone="red" label="Missed" value={number(sum('missed'))} note={part(sum('missed'))} />
        <KpiTile icon={<Mic size={18} />} tone="green" label="Recordings" value={number(sum('recorded'))} note="Listen in the list below" />
        <KpiTile icon={<PhoneForwarded size={18} />} tone="amber" label="To call" value={fmt(pendingOf(view.cells))} note={`${fmt(late)} are late`} red={late > 0} />
      </div>
      {calls.data?.complete === false && <p role="status" className="sp-banner">{people.length ? 'The calls of some people could not be read, so they are missing here.' : 'The call service does not answer, so the call numbers are missing.'}</p>}
      {calls.error && <p role="alert" className="sp-banner">The call service does not answer, so the call numbers are missing.</p>}
      {data.scope !== 'OWN' && (
        <div className="sp-grid">
          <Card title="By person" note="Click a name to see and hear that person's calls below. To call: new leads, late follow-ups and the ones due today, as of now.">
            <Table rows={rows} cols={cols} rowKey={(row) => row.email} first="calls" empty="Nobody has calls in these dates" hint="Calls come here by themselves when a lead is called with the call button." />
          </Card>
        </div>
      )}
      <Card title={chosen ? `Calls of ${chosen.name}` : isHead ? 'All calls' : 'My calls'}
        aside={chosen && <button type="button" className="sp-btn" onClick={() => choose('')}>{isHead ? 'All calls' : 'My calls'}</button>}
        note={!chosen && data.scope === 'TEAM' ? 'Choose a person above to see and hear their calls.'
          : !chosen && (filter.office || filter.leader) ? 'This list has the calls of all people. Choose one person to see only theirs.' : 'Open a call to hear its recording.'}>
        <MyAirtelCallsPage dates={range.dates} person={chosen?.email} />
      </Card>
    </Page>
  )
}
