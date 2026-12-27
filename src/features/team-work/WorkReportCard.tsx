import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { fetchWorkReport, type WorkCounts, type WorkKind, type WorkReport } from '../../api/team-work.api'
import { fmt } from '../../components/dash/format'
import { WideOnly } from '../../components/ui/WideOnly'
import { departmentName } from '../config/teamTree'
import { Card, RangePicker, Seg, Table, Tabs, Waiting, useRange, type Col } from '../sales/pipeline/parts'
import { downloadCsv } from '../sales/utils/leadImport'
import { formatDue } from '../sales/utils/myLeads'
import { NO_OFFICE } from '../sales/utils/pipeline'
import { percent, share } from '../sales/utils/salesReports'

interface Row {
  key: string
  name: string
  note: string
  counts: WorkCounts
}

type Kind = WorkKind | 'ALL'

const ZERO: WorkCounts = { given: 0, started: 0, startLate: 0, finished: 0, doneLate: 0, takenBack: 0, open: 0, lateNow: 0 }
const KEYS = Object.keys(ZERO) as Array<keyof WorkCounts>

const sum = (all: WorkCounts[]) => all.reduce((total, one) => Object.fromEntries(KEYS.map((key) => [key, total[key] + one[key]])) as unknown as WorkCounts, ZERO)

/** Part of the work that was started in time. Nothing while none is started or missed. */
const inTime = ({ started, startLate }: WorkCounts) => (started + startLate ? share(started, started + startLate) : null)

/** One row for each person, office, department, or leader of one level. */
function rowsOf({ people }: WorkReport, by: string, kind: Kind): Row[] {
  const counted = people
    .map((one) => ({ one, counts: kind === 'ALL' ? sum([one.tasks, one.tickets]) : kind === 'TASK' ? one.tasks : one.tickets }))
    .filter(({ counts }) => KEYS.some((key) => counts[key]))
  if (by === 'person') return counted.map(({ one, counts }) => ({ key: one.email, name: one.name, note: [one.office, departmentName(one.department)].filter(Boolean).join(' · '), counts }))
  const groups = new Map<string, WorkCounts[]>()
  counted.forEach(({ one, counts }) => {
    const name = by === 'office' ? one.office || NO_OFFICE : by === 'department' ? departmentName(one.department) : one.leaders[by] || 'Nobody'
    groups.set(name, [...(groups.get(name) ?? []), counts])
  })
  return [...groups].map(([name, all]) => ({ key: name, name, note: `${fmt(all.length)} ${all.length === 1 ? 'person' : 'people'}`, counts: sum(all) }))
}

const count = (key: keyof WorkCounts, label: string, bad = false): Col<Row> => ({
  key, label, num: true, sort: (row) => row.counts[key],
  cell: (row) => <span className={bad && row.counts[key] ? 'is-late' : undefined}>{fmt(row.counts[key])}</span>,
})

const COUNTS: Array<Col<Row>> = [
  count('given', 'Given'),
  {
    ...count('started', 'Started in time'),
    cell: (row) => { const part = inTime(row.counts); return <>{fmt(row.counts.started)}<small>{part === null ? '' : percent(part)}</small></> },
  },
  count('startLate', 'Started late', true),
  count('finished', 'Finished'),
  count('doneLate', 'Finished late', true),
  count('takenBack', 'Taken back', true),
  count('open', 'Open now'),
  count('lateNow', 'Late now', true),
]

/** What each person, team, department and office was given and finished, and whether it was in time. */
export function WorkReportCard() {
  const range = useRange('30D')
  const [by, setBy] = useState('person')
  const [kind, setKind] = useState<Kind>('ALL')
  const { data, error, refetch } = useQuery({
    queryKey: ['team-work', 'report', range.dates], queryFn: () => fetchWorkReport(range.dates), enabled: range.ready, placeholderData: keepPreviousData,
  })
  const rows = useMemo(() => (data ? rowsOf(data, by, kind) : []), [data, by, kind])
  const tabs = [
    { value: 'person', label: 'By person' }, ...(data?.levels ?? []).map((level) => ({ value: level.code, label: `By ${level.name.toLowerCase()}` })),
    { value: 'department', label: 'By department' }, { value: 'office', label: 'By office' },
  ]
  const first = tabs.find((tab) => tab.value === by)?.label.slice(3) ?? 'person'
  const cols: Array<Col<Row>> = [
    { key: 'name', label: first[0].toUpperCase() + first.slice(1), sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.note}</small></> }, ...COUNTS,
  ]
  const download = () => downloadCsv(`team-work-${range.dates.from ?? 'all'}${range.dates.to ? `-to-${range.dates.to}` : ''}.csv`, [
    [cols[0].label, by === 'person' ? 'Office and department' : 'People', ...COUNTS.map((col) => col.label), 'Started in time %'],
    ...rows.map((row) => [row.name, row.note, ...COUNTS.map((col) => row.counts[col.key as keyof WorkCounts]), Math.round(inTime(row.counts) ?? 0)]),
  ])
  if (!data) return <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
  return (
    <>
      <div className="sp-bar">
        <Seg<Kind> label="Kind of work" value={kind} onChange={setKind} options={[{ value: 'ALL', label: 'All' }, { value: 'TASK', label: 'Services' }, { value: 'TICKET', label: 'Tickets' }]} />
        <div className="sp-row sp-bar__end">
          <RangePicker value={range} />
          <button type="button" className="sp-btn" title="Download" aria-label="Download" disabled={!rows.length} onClick={download}><Download size={15} /><span>Download</span></button>
        </div>
      </div>
      {data.scope !== 'OWN' && <Tabs label="Report" value={by} onChange={setBy} tabs={tabs} />}
      <WideOnly><Card>
        <Table key={by} rows={rows} cols={cols} rowKey={(row) => row.key} first="open" pageSize={25} empty="No work in these dates" />
        <p className="sp-pager">
          {data.since ? `In time or late is counted for work given since ${formatDue(data.since)}${data.on ? '' : '. The time limits are off now'}.` : 'In time or late is counted once the admin turns the time limits on.'}
        </p>
      </Card></WideOnly>
    </>
  )
}
