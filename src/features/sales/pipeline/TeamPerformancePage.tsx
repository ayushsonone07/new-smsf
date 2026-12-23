import { useMemo, useState } from 'react'
import { fmt } from '../../../components/dash/format'
import { known, type PersonRow, personRows, rangeText, type Score, scoreOf, talkTime } from '../utils/pipeline'
import { percent, rupees, share } from '../utils/salesReports'
import { Ring } from './Ring'
import { usePipeline } from './data'
import { Filters } from './Filters'
import { Card, Empty, Meter, Page, RangePicker, Table, Tabs, Waiting, scoreTone, useRange, type Col } from './parts'

type Tab = 'scores' | 'effort' | 'followups'
type Row = PersonRow & { score: Score }

const PAGE = 12

const PERSON: Col<Row> = { key: 'name', label: 'Person', sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.office}</small></> }

const EFFORT: Array<Col<Row>> = [
  PERSON,
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => fmt(row.came) },
  { key: 'called', label: 'Leads called', num: true, sort: (row) => (row.came ? share(row.called, row.came) : null), cell: (row) => <>{fmt(row.called)}<small>{row.came ? percent(share(row.called, row.came)) : ''}</small></> },
  { key: 'calls', label: 'Airtel calls', num: true, sort: (row) => row.calls, cell: (row) => known(row.calls) },
  { key: 'answered', label: 'Answered', num: true, sort: (row) => row.answered, cell: (row) => <>{known(row.answered)}<small>{row.calls ? percent(share(row.answered ?? 0, row.calls)) : ''}</small></> },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => (row.talkMs === undefined ? '–' : talkTime(row.talkMs)) },
  { key: 'meetings', label: 'Meetings', num: true, sort: (row) => row.meetings, cell: (row) => fmt(row.meetings) },
  { key: 'audit', label: 'Call audit', num: true, sort: (row) => row.auditScore, cell: (row) => (row.auditScore == null ? 'No audit' : `${row.auditScore} of 100`) },
]

const FOLLOW_UPS: Array<Col<Row>> = [
  PERSON,
  { key: 'now', label: 'All leads now', num: true, sort: (row) => row.now, cell: (row) => fmt(row.now) },
  { key: 'today', label: 'Due today', num: true, sort: (row) => row.today, cell: (row) => fmt(row.today) },
  { key: 'late', label: 'Late', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
  { key: 'share', label: 'Part that is late', sort: (row) => (row.now ? share(row.late, row.now) : null), cell: (row) => <><Meter tone="red" label="Late" value={share(row.late, row.now)} /> {percent(share(row.late, row.now))}</> },
]

const initials = (name: string) => name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()

function ScoreCard({ row, rank }: { row: Row; rank: number }) {
  return (
    <section className="sp-card sp-score">
      <div className="sp-score__head">
        <span className="sp-avatar" aria-hidden="true">{initials(row.name)}</span>
        <div><h2>{row.name}</h2><small>{row.score.total == null ? 'No score yet' : rank === 1 ? 'Best in the team' : `Rank ${rank}`}{row.office && ` · ${row.office}`}</small></div>
        {row.score.total != null && <Ring value={row.score.total} />}
      </div>
      <ul>
        {row.score.parts.map((part) => (
          <li key={part.label}><span>{part.label}</span><Meter label={part.label} value={part.value} tone={scoreTone(part.value)} /><b>{Math.round(part.value)}%</b></li>
        ))}
      </ul>
      <div className="sp-boxes">
        <div>Sales<b>{fmt(row.sales)}</b>{row.goal ? `${rupees(row.revenue)} of ${rupees(row.goal)}` : rupees(row.revenue)}</div>
        <div>Leads<b>{fmt(row.now)}</b>now</div>
        <div>Late<b className={row.late ? 'is-red' : undefined}>{fmt(row.late)}</b>now</div>
      </div>
    </section>
  )
}

export function TeamPerformancePage() {
  const range = useRange()
  const [tab, setTab] = useState<Tab>('scores')
  const [shown, setShown] = useState(PAGE)
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData, months } = usePipeline(range)
  const rows = useMemo<Row[]>(() => {
    if (!view) return []
    return personRows(view.cells, view.people, months)
      .map((row) => ({ ...row, score: scoreOf(row) }))
      .sort((a, b) => (b.score.total ?? -1) - (a.score.total ?? -1) || b.came - a.came)
  }, [view, months])

  return (
    <Page title="Team performance" meta={rangeText(range.range, range.dates)} loading={isPlaceholderData} actions={<RangePicker value={range} />}>
      {data && <Filters data={data} filter={filter} onChange={setFilter} />}
      <Tabs<Tab> label="Team performance" value={tab} onChange={setTab}
        tabs={[{ value: 'scores', label: 'Score cards' }, { value: 'effort', label: 'Effort' }, { value: 'followups', label: 'Follow-ups' }]} />
      {!data ? <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
        : rows.length === 0 ? <Card><Empty title="Nobody has numbers in this view" /></Card>
          : tab === 'scores' ? (
            <>
              <div className="sp-scores">{rows.slice(0, shown).map((row, index) => <ScoreCard key={row.email} row={row} rank={index + 1} />)}</div>
              {rows.length > shown && <button type="button" className="sp-btn" onClick={() => setShown(shown + PAGE)}>Show more ({fmt(rows.length - shown)} left)</button>}
              <p className="sp-pager">The score is the average of the lines on the card. A line is left out when there is nothing to count, for example without a target.</p>
            </>
          ) : (
            <Card title={tab === 'effort' ? 'Calls and meetings' : 'Load now'} note={tab === 'effort' ? 'In this period' : 'As of now, not only for these dates'}>
              <Table key={tab} rows={rows} cols={tab === 'effort' ? EFFORT : FOLLOW_UPS} rowKey={(row) => row.email} first={tab === 'effort' ? 'came' : 'late'} pageSize={25} />
            </Card>
          )}
    </Page>
  )
}
