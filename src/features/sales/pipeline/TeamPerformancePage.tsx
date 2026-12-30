import { useCallback, useMemo, useState } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import type { AuditPoints } from '../../../api/sales-audit.api'
import { fmt } from '../../../components/dash/format'
import { WideOnly } from '../../../components/ui/WideOnly'
import { add, known, knownTalk, NO_OFFICE, officesOf, type PersonRow, personRows, type Score, scoreOf, shortRupees, topNames, workOf } from '../utils/pipeline'
import { percent, rupees, share } from '../utils/salesReports'
import { Ring } from './Ring'
import { useAuditPoints, usePipeline, useSalesPages } from './data'
import { Filters } from './Filters'
import { PersonView } from './PersonView'
import { StatusTables } from './StatusTables'
import { withStatusNames } from '../components/StatusNames'
import { Card, Empty, Meter, Page, RangePicker, SearchBox, Table, Tabs, Waiting, scoreTone, useRange, type Col } from './parts'

type Tab = 'scores' | 'statuses' | 'table' | 'effort' | 'followups'
type Row = PersonRow & ReturnType<typeof workOf> & { score: Score; types: string; funnels: string; points?: AuditPoints }

const PAGE = 12

const PERSON: Col<Row> = { key: 'name', label: 'Person', sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.office}</small></> }

/** Leads that came in the dates and where they stand, meetings and money of the dates. */
const TABLE: Array<Col<Row>> = [
  { key: 'came', label: 'Leads given', num: true, sort: (row) => row.came, cell: (row) => <b>{fmt(row.came)}</b> },
  { key: 'pending', label: 'Pending', num: true, sort: (row) => row.pending, cell: (row) => <span className={row.pending ? 'is-late' : undefined}>{fmt(row.pending)}</span> },
  { key: 'working', label: 'In progress', num: true, sort: (row) => row.working, cell: (row) => fmt(row.working) },
  { key: 'talked', label: 'Talked', num: true, sort: (row) => row.talked, cell: (row) => fmt(row.talked) },
  { key: 'lost', label: 'Not interested', num: true, sort: (row) => row.lost, cell: (row) => fmt(row.lost) },
  { key: 'meetings', label: 'Meetings', num: true, sort: (row) => row.meetings, cell: (row) => fmt(row.meetings) },
  { key: 'received', label: 'Payment came', num: true, sort: (row) => row.received, cell: (row) => <><b>{rupees(row.received)}</b><small>from {fmt(row.paid)}</small></> },
  { key: 'due', label: 'Still to come', num: true, sort: (row) => row.due, cell: (row) => <><span className={row.due ? 'is-late' : undefined}>{rupees(row.due)}</span><small>from {fmt(row.unpaid)}</small></> },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => <><b>{knownTalk(row.talkMs)}</b><small>{row.calls ? `${fmt(row.calls)} calls` : ''}</small></> },
  { key: 'types', label: 'Lead types, funnel types', cell: (row) => <div className="sp-text">{row.types || '–'}<small>{row.funnels}</small></div> },
  { key: 'info', label: 'Company info told', num: true, sort: (row) => row.points?.coverage, cell: (row) => <>{row.points?.coverage == null ? '–' : percent(row.points.coverage)}<small>{row.points && `Mistakes: ${fmt(row.points.mistakes)}`}</small></> },
]

const EFFORT: Array<Col<Row>> = [
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => fmt(row.came) },
  { key: 'called', label: 'Leads called', num: true, sort: (row) => (row.came ? share(row.called, row.came) : null), cell: (row) => <>{fmt(row.called)}<small>{row.came ? percent(share(row.called, row.came)) : ''}</small></> },
  { key: 'calls', label: 'Airtel calls', num: true, sort: (row) => row.calls, cell: (row) => known(row.calls) },
  { key: 'answered', label: 'Answered', num: true, sort: (row) => row.answered, cell: (row) => <>{known(row.answered)}<small>{row.calls ? percent(share(row.answered ?? 0, row.calls)) : ''}</small></> },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => <b>{knownTalk(row.talkMs)}</b> },
  { key: 'meetings', label: 'Meetings', num: true, sort: (row) => row.meetings, cell: (row) => fmt(row.meetings) },
  { key: 'audit', label: 'Call audit', num: true, sort: (row) => row.auditScore, cell: (row) => (row.auditScore == null ? 'No audit' : `${row.auditScore} of 100`) },
]

const FOLLOW_UPS: Array<Col<Row>> = [
  { key: 'now', label: 'All leads now', num: true, sort: (row) => row.now, cell: (row) => fmt(row.now) },
  { key: 'today', label: 'Due today', num: true, sort: (row) => row.today, cell: (row) => fmt(row.today) },
  { key: 'late', label: 'Late', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
  { key: 'share', label: 'Part that is late', sort: (row) => (row.now ? share(row.late, row.now) : null), cell: (row) => <><Meter tone="red" label="Late" value={share(row.late, row.now)} /> {percent(share(row.late, row.now))}</> },
]

const HEAD = {
  table: { title: 'Leads, meetings and payments', note: 'Leads that came in this period and where they stand now, meetings and payments of this period. Click a name to see all their leads.' },
  effort: { title: 'Calls and meetings', note: 'In this period' },
  followups: { title: 'Load now', note: 'As of now, not only for these dates' },
}

const initials = (name: string) => name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()

function ScoreCard({ row, rank, onOpen }: { row: Row; rank: number; onOpen: () => void }) {
  return (
    <section className="sp-card sp-score">
      <div className="sp-score__head">
        <span className="sp-avatar" aria-hidden="true">{initials(row.name)}</span>
        <div><h2 title={row.name}>{row.name}</h2><small>{row.score.total == null ? 'No score yet' : rank === 1 ? 'Best in the team' : `Rank ${rank}`}{row.office && ` · ${row.office}`}</small></div>
        {row.score.total != null && <Ring value={row.score.total} />}
      </div>
      <ul>
        {row.score.parts.map((part) => (
          <li key={part.label}><span>{part.label}</span><Meter label={part.label} value={part.value} tone={scoreTone(part.value)} /><b>{Math.round(part.value)}%</b></li>
        ))}
      </ul>
      <div className="sp-boxes">
        <div>Sales<b>{fmt(row.sales)}</b>{row.goal ? `${rupees(row.revenue)} of ${rupees(row.goal)}` : rupees(row.revenue)}</div>
        <div>Calls<b>{known(row.calls)}</b>{known(row.answered)} answered</div>
        <div>Talk time<b>{knownTalk(row.talkMs)}</b>in these dates</div>
        <div>Leads<b>{fmt(row.now)}</b>now</div>
        <div>Late<b className={row.late ? 'is-red' : undefined}>{fmt(row.late)}</b>now</div>
        <div>Payment came<b>{shortRupees(row.received)}</b>from {fmt(row.paid)}</div>
        <div>To come<b className={row.due ? 'is-red' : undefined}>{shortRupees(row.due)}</b>from {fmt(row.unpaid)}</div>
        <div>Meetings<b>{fmt(row.meetings)}</b>done</div>
        <div>Info told<b>{row.points?.coverage == null ? '–' : percent(row.points.coverage)}</b>of company</div>
      </div>
      {row.points && (
        <ul className="sp-said">
          {row.points.good[0] && <li><Check size={15} className="is-good" aria-label="Good" />{row.points.good[0].title}</li>}
          {row.points.bad[0] && <li><AlertTriangle size={15} className="is-late" aria-label="To improve" />{row.points.bad[0].title}</li>}
        </ul>
      )}
      <button type="button" className="sp-toggle sp-link" style={{ margin: 'auto auto 0' }} onClick={onOpen}>See all leads</button>
    </section>
  )
}

/** Everyone with their score. A click on a person, or choosing one in the filter, shows all about them. */
export const TeamPerformancePage = withStatusNames(function TeamPerformancePage() {
  const range = useRange()
  const [tab, setTab] = useState<Tab>('scores')
  const [shown, setShown] = useState(PAGE)
  const [search, setSearch] = useState('')
  const { user, go } = useSalesPages()
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData, months, steps } = usePipeline(range)
  const { byPerson } = useAuditPoints(range)
  const rows = useMemo<Row[]>(() => {
    if (!view) return []
    return personRows(view.cells, view.people, months)
      .map((row) => {
        const own = view.cells.filter((cell) => cell.agent === row.email)
        return { ...row, ...workOf(own), types: topNames(own, 'type'), funnels: topNames(own, 'funnel'), score: scoreOf(row), points: byPerson.get(row.email) }
      })
      .sort((a, b) => (b.score.total ?? -1) - (a.score.total ?? -1) || b.came - a.came)
  }, [view, months, byPerson])
  const setOpen = useCallback((agent: string) => {
    setFilter((current) => ({ ...current, agent }))
    window.scrollTo({ top: 0 })
  }, [setFilter])
  const cols = useMemo(() => {
    const person: Col<Row> = {
      ...PERSON,
      cell: (row) => <><button type="button" className="sp-link sp-name" title={row.name} onClick={() => setOpen(row.email)}><b>{row.name}</b></button><small>{row.office}</small></>,
    }
    return { table: [person, ...TABLE], effort: [person, ...EFFORT], followups: [person, ...FOLLOW_UPS] }
  }, [setOpen])
  // Someone without numbers in this view can still be opened, for example to choose other dates.
  const person = data?.people.find((one) => one.email && one.email === filter.agent)
  const opened = person && (rows.find((row) => row.email === person.email) ?? { ...person, ...add([]) })
  const words = search.trim().toLowerCase()
  const found = words ? rows.filter((row) => [row.name, row.email, row.office].some((text) => text?.toLowerCase().includes(words))) : rows
  const noCities = data && user?.role === 'HEAD' && officesOf(data.people).every((office) => office.name === NO_OFFICE)

  return (
    <Page loading={isPlaceholderData} filters={data && <Filters data={data} filter={filter} onChange={setFilter} />} actions={<RangePicker value={range} />}>
      {opened && view ? (
        <PersonView key={opened.email} row={opened} cells={view.cells} points={byPerson.get(opened.email)} dates={range.dates} ready={range.ready} filter={filter} onBack={() => setOpen('')} />
      ) : (
        <>
          <Tabs<Tab> label="Team performance" value={tab} onChange={setTab}
            tabs={[{ value: 'scores', label: 'Score cards' }, { value: 'statuses', label: 'All statuses' }, { value: 'table', label: 'Table' }, { value: 'effort', label: 'Effort' }, { value: 'followups', label: 'Follow-ups' }]} />
          <div className="sp-tools">
            <SearchBox label="Search sales person or city" value={search} onChange={setSearch} />
            {noCities && <span>No one has a city yet. <button type="button" className="sp-link" onClick={() => go('sales-setup')}>Set the cities</button> to filter by city.</span>}
          </div>
          {!data ? <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
            : !steps.ready && tab !== 'followups' ? <Card><Waiting error={steps.error} onRetry={steps.retry} /></Card>
            : tab === 'statuses' && view ? (
              <WideOnly>
                <StatusTables cells={view.cells} people={view.people} search={search} onPerson={setOpen}
                  onTeam={(leader) => setFilter((current) => ({ ...current, leader, agent: '' }))} />
              </WideOnly>
            )
            : found.length === 0 ? <Card><Empty title={words ? 'Nobody matches this search' : 'Nobody has numbers in this view'}>{!words && 'Give leads to the team, or clear the filters.'}</Empty></Card>
              : tab === 'scores' ? (
                <>
                  <div className="sp-scores">{found.slice(0, shown).map((row) => <ScoreCard key={row.email} row={row} rank={rows.indexOf(row) + 1} onOpen={() => setOpen(row.email)} />)}</div>
                  {found.length > shown && <button type="button" className="sp-btn" onClick={() => setShown(shown + PAGE)}>Show more ({fmt(found.length - shown)} left)</button>}
                  <p className="sp-pager">The score is the average of the lines on the card. A line is left out when there is nothing to count, for example without a target.</p>
                </>
              ) : tab !== 'statuses' && (
                <WideOnly>
                  <Card {...HEAD[tab]}>
                    <Table key={tab} rows={found} cols={cols[tab]} rowKey={(row) => row.email} first={tab === 'followups' ? 'late' : 'came'} pageSize={25} />
                  </Card>
                </WideOnly>
              )}
        </>
      )}
    </Page>
  )
})
