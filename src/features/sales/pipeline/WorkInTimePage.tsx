import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, Hourglass, PhoneCall, Undo2, UsersRound } from 'lucide-react'
import { fetchLeadTimeReport, type LeadTimeCounts, type LeadTimeReport } from '../../../api/lead-time.api'
import { fmt } from '../../../components/dash/format'
import { WideOnly } from '../../../components/ui/WideOnly'
import { downloadCsv } from '../utils/leadImport'
import { NO_OFFICE } from '../utils/pipeline'
import { formatDue } from '../utils/myLeads'
import { percent, share } from '../utils/salesReports'
import { Card, KpiTile, Page, RangePicker, Table, Tabs, Waiting, useRange, type Col } from './parts'

interface Row {
  key: string
  name: string
  note?: string | null
  counts: LeadTimeCounts
}

const PERSON = 'person'
const OFFICE = 'office'
const NOBODY = 'Nobody'
const ZERO: LeadTimeCounts = { given: 0, inTime: 0, late: 0, waiting: 0, followUp: 0, meeting: 0, nextDate: 0, takenBack: 0, open: 0 }

const sum = (all: LeadTimeCounts[]) => all.reduce(
  (total, one) => Object.fromEntries(Object.entries(total).map(([key, value]) => [key, value + one[key as keyof LeadTimeCounts]])) as unknown as LeadTimeCounts, ZERO)

/** Part of the first calls that were made in time. Nothing while none is made or missed. */
const inTime = ({ inTime: good, late }: LeadTimeCounts) => (good + late ? share(good, good + late) : null)

/** One row for each person, office, or leader of one level. */
function rowsOf({ people }: LeadTimeReport, by: string): Row[] {
  if (by === PERSON) return people.map((one) => ({ key: one.email, name: one.name, note: one.office, counts: one.counts }))
  const groups = new Map<string, LeadTimeCounts[]>()
  people.forEach((one) => {
    const name = (by === OFFICE ? one.office : one.leaders[by]) || (by === OFFICE ? NO_OFFICE : NOBODY)
    groups.set(name, [...(groups.get(name) ?? []), one.counts])
  })
  return [...groups].map(([name, counts]) => ({ key: name, name, note: `${fmt(counts.length)} ${counts.length === 1 ? 'person' : 'people'}`, counts: sum(counts) }))
}

const count = (key: keyof LeadTimeCounts, label: string, bad = true): Col<Row> => ({
  key, label, num: true, sort: (row) => row.counts[key],
  cell: (row) => <span className={bad && row.counts[key] ? 'is-late' : undefined}>{fmt(row.counts[key])}</span>,
})

const COUNTS: Array<Col<Row>> = [
  { ...count('given', 'Leads given', false), cell: (row) => <b>{fmt(row.counts.given)}</b> },
  {
    key: 'inTime', label: 'First call in time', num: true, sort: (row) => inTime(row.counts),
    cell: (row) => { const part = inTime(row.counts); return <>{fmt(row.counts.inTime)}<small>{part === null ? '' : percent(part)}</small></> },
  },
  count('late', 'First call missed'),
  count('waiting', 'Still in time', false),
  count('followUp', 'Follow-up missed'),
  count('meeting', 'Meeting result missed'),
  count('nextDate', 'Next date missed'),
  count('takenBack', 'Taken back'),
  count('open', 'Not done now'),
]

const useLeadTimeReport = ({ dates, ready }: ReturnType<typeof useRange>) => useQuery({
  queryKey: ['lead-time', 'report', dates], queryFn: () => fetchLeadTimeReport(dates), enabled: ready, placeholderData: keepPreviousData,
})

/**
 * Who works on the leads in the time the admin allows: each person, team and office.
 * `keep` leaves out the people the page around it has filtered away.
 */
export function WorkInTime({ range, keep }: { range: ReturnType<typeof useRange>; keep?: (person: LeadTimeReport['people'][number]) => boolean }) {
  const [by, setBy] = useState(PERSON)
  const query = useLeadTimeReport(range)
  const { error, refetch } = query
  const data = useMemo(() => (query.data && keep ? { ...query.data, people: query.data.people.filter(keep) } : query.data), [query.data, keep])
  const rows = useMemo(() => (data ? rowsOf(data, by) : []), [data, by])
  const all = useMemo(() => sum((data?.people ?? []).map((one) => one.counts)), [data])
  const own = data?.scope === 'OWN'
  const tabs = [
    { value: PERSON, label: 'By person' }, ...(data?.levels ?? []).map((level) => ({ value: level.code, label: `By ${level.name.toLowerCase()}` })), { value: OFFICE, label: 'By office' },
  ]
  const first = tabs.find((tab) => tab.value === by)?.label.slice(3) ?? 'person'
  const cols: Array<Col<Row>> = [
    { key: 'name', label: first[0].toUpperCase() + first.slice(1), sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.note}</small></> }, ...COUNTS,
  ]
  const download = () => downloadCsv(`work-in-time-${range.dates.from ?? 'all'}${range.dates.to ? `-to-${range.dates.to}` : ''}.csv`, [
    [cols[0].label, by === PERSON ? 'Office' : 'People', ...COUNTS.map((col) => col.label), 'First call in time %'],
    ...rows.map((row) => [row.name, row.note ?? '', ...COUNTS.map((col) => row.counts[col.key as keyof LeadTimeCounts]), Math.round(inTime(row.counts) ?? 0)]),
  ])
  if (!data) return <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
  const part = inTime(all)
  return (
    <>
      <div className="sp-kpis" style={{ ['--n' as string]: 4 }}>
        <KpiTile icon={<UsersRound size={19} />} tone="blue" label="Leads given" value={fmt(all.given)} note={all.waiting ? `${fmt(all.waiting)} still have time` : 'In these dates'} />
        <KpiTile icon={<PhoneCall size={19} />} tone="green" label="First call in time" value={part === null ? '–' : percent(part)} note={`${fmt(all.late)} not in time`} red={all.late > 0} />
        <KpiTile icon={<Hourglass size={19} />} tone="amber" label="Not done now" value={fmt(all.open)} note="As of now, all dates" />
        <KpiTile icon={<Undo2 size={19} />} tone="red" label="Taken back" value={fmt(all.takenBack)} note="Moved to the leader" />
      </div>
      <div className="sp-tools">
        {!own && <Tabs label="Work in time" value={by} onChange={setBy} tabs={tabs} />}
        <button type="button" className="sp-btn" title="Download" aria-label="Download" disabled={!rows.length} onClick={download}><Download size={15} /><span>Download</span></button>
      </div>
      <WideOnly><Card>
        <Table key={by} rows={rows} cols={cols} rowKey={(row) => row.key} first="given" pageSize={25}
          empty={data.on || data.since ? 'Nobody was given a lead in these dates' : 'The admin has not turned the time limits on'}
          hint={data.on || data.since ? 'Give leads to a person in All leads; they are counted from then on.' : 'An admin turns them on in Settings > Lead Time Limits, the sales head in Sales settings. Leads given after that are counted here.'} />
        {data.since && <p className="sp-pager">Counted since {formatDue(data.since)}{data.on ? '' : '. The time limits are off now'}. A lead that came back to a leader is not counted as given to them.</p>}
      </Card></WideOnly>
    </>
  )
}

export function WorkInTimePage() {
  const range = useRange('30D')
  const { isPlaceholderData } = useLeadTimeReport(range)
  return <Page loading={isPlaceholderData} actions={<RangePicker value={range} />}><WorkInTime range={range} /></Page>
}
