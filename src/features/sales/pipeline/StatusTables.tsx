import { useMemo } from 'react'
import { ArrowRight } from 'lucide-react'
import type { PipelineCell, PipelinePerson } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { STATUS_LABEL } from '../utils/myLeads'
import { add, byStatus, callsOf, known, knownTalk } from '../utils/pipeline'
import { Card, Table, type Col } from './parts'

interface Row {
  key: string
  name: string
  about: string
  came: number
  late: number
  status: ReturnType<typeof byStatus>
  today: number
  calls?: number
  talkMs?: number
}

const emailKey = (email?: string | null) => (email ?? '').trim().toLowerCase()

function rowOf(key: string, name: string, cells: PipelineCell[], people: PipelinePerson[], about: string): Row {
  const all = add(cells)
  const calls = callsOf(people)
  return { key, name, about, came: all.came, late: all.late, today: all.today, status: byStatus(cells), calls: calls?.calls, talkMs: calls?.talkMs }
}

const metricColumns = (): Array<Col<Row>> => [
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => <b>{fmt(row.came)}</b> },
  // The names, and their order, are the ones the super admin has set.
  ...Object.entries(STATUS_LABEL).map(([status, label]): Col<Row> => ({
    key: status, label, num: true, sort: (row) => row.status[status] ?? 0, cell: (row) => fmt(row.status[status] ?? 0),
  })),
  { key: 'late', label: 'Late now', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
  { key: 'calls', label: 'Calls', num: true, sort: (row) => row.calls, cell: (row) => known(row.calls) },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => <b>{knownTalk(row.talkMs)}</b> },
]

const columns = (first: string, title: string, onOpen: (email: string) => void): Array<Col<Row>> => [
  {
    key: 'name', label: first, sort: (row) => row.name,
    cell: (row) => <><button type="button" className="sp-link sp-name" title={`${title} ${row.name}`} onClick={() => onOpen(row.key)}><b>{row.name}</b></button><small>{row.about}</small></>,
  },
  ...metricColumns(),
]

/** The counts of everything in view, one small box for each column of the tables, and the way to the follow-ups. */
function Totals({ row, onFollowUps }: { row: Row; onFollowUps: () => void }) {
  return (
    <div className="sp-totals" role="group" aria-label="Overall counts">
      {metricColumns().map((col) => (
        <div key={col.key}><span>{col.label}</span><b>{col.cell(row)}</b></div>
      ))}
      <button type="button" onClick={onFollowUps}>
        <span>Follow-ups <ArrowRight size={12} aria-hidden="true" /></span><b>{fmt(row.today)} <small>due today</small></b>
      </button>
    </div>
  )
}

/** The counts of everything in view, then every status of each person. */
export function StatusTables({ cells, people, search, onPerson, onFollowUps }: {
  cells: PipelineCell[]
  people: PipelinePerson[]
  search: string
  onPerson: (email: string) => void
  onFollowUps: () => void
}) {
  const { total, persons } = useMemo(() => {
    const words = search.trim().toLowerCase()
    const matchesText = (...values: Array<string | null | undefined>) =>
      !words || values.some((text) => text?.toLowerCase().includes(words))

    const peopleByEmail = new Map(people.map((person) => [emailKey(person.email), person]))
    const cellsByAgent = new Map<string, PipelineCell[]>()
    for (const cell of cells) {
      const key = emailKey(cell.agent)
      cellsByAgent.set(key, [...(cellsByAgent.get(key) ?? []), cell])
    }

    const about = (person: PipelinePerson) => [person.level, person.office].filter(Boolean).join(' · ')
    const shown = people.filter((person) => person.email && matchesText(person.name, person.email, person.office))
    // A search narrows the boxes to the people found; without one they also count leads nobody has.
    const found = new Set(shown.map((person) => emailKey(person.email)))
    const total = rowOf('total', 'Total', words ? cells.filter((cell) => found.has(emailKey(cell.agent))) : cells, words ? shown : people, '')
    const personRows = shown
      .map((person) => rowOf(person.email, person.name, cellsByAgent.get(emailKey(person.email)) ?? [], [person], about(person)))
      .filter((row) => row.came || row.late || row.calls || peopleByEmail.get(emailKey(row.key))?.active)

    return { total, persons: personRows }
  }, [cells, people, search])

  return (
    <div className="sp-stack">
      <Totals row={total} onFollowUps={onFollowUps} />
      <Card title="By person" note="Leads that came in these dates, by the status they have now. Choose All in the dates for every lead. Click a name to see the leads.">
        <Table rows={persons} cols={columns('Person', 'All leads of', onPerson)} rowKey={(row) => row.key} first="came" pageSize={25} empty="Nobody to show"
          hint={search ? undefined : 'Put people under their leader in Settings > Team structure.'} />
      </Card>
    </div>
  )
}
