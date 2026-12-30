import { useMemo, useState } from 'react'
import { fmt } from '../../../components/dash/format'
import { known, knownTalk, type PersonRow } from '../utils/pipeline'
import { percent, rupees, share } from '../utils/salesReports'
import { Card, Meter, SearchBox, Table, type Col } from './parts'

const COLS: Array<Col<PersonRow>> = [
  { key: 'name', label: 'Person', sort: (row) => row.name, cell: (row) => <><b>{row.name}</b><small>{row.office}{!row.active && ' Left the team'}</small></> },
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => fmt(row.came) },
  { key: 'calls', label: 'Calls', num: true, sort: (row) => row.calls, cell: (row) => <>{known(row.calls)}<small>{row.calls ? `${known(row.answered)} answered` : ''}</small></> },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => <b>{knownTalk(row.talkMs)}</b> },
  { key: 'meetings', label: 'Meetings', num: true, sort: (row) => row.meetings, cell: (row) => fmt(row.meetings) },
  { key: 'sales', label: 'Sales', num: true, sort: (row) => row.sales, cell: (row) => <b>{fmt(row.sales)}</b> },
  { key: 'revenue', label: 'Sale value', num: true, sort: (row) => row.revenue, cell: (row) => rupees(row.revenue) },
  {
    key: 'goal', label: 'Target', sort: (row) => (row.goal ? share(row.revenue, row.goal) : null),
    cell: (row) => row.goal ? <><Meter label="Target" value={share(row.revenue, row.goal)} /> {percent(share(row.revenue, row.goal))}<small>of {rupees(row.goal)}</small></> : 'Not set',
  },
  { key: 'late', label: 'Late follow-ups', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
]

export function TeamTable({ rows, onPerson }: { rows: PersonRow[]; onPerson: (email: string) => void }) {
  const [search, setSearch] = useState('')
  const words = search.trim().toLowerCase()
  const shown = useMemo(() => rows.filter((row) => row.name.toLowerCase().includes(words)), [rows, words])
  const cols = useMemo(() => COLS.map((col) => col.key !== 'name' ? col : {
    ...col,
    cell: (row: PersonRow) => (
      <><button type="button" onClick={() => onPerson(row.email)}><b>{row.name}</b></button><small>{row.office}{!row.active && ' Left the team'}</small></>
    ),
  }), [onPerson])
  return (
    <Card title="Sales team performance" note="Click a name to see only that person's numbers on this page.">
      <div className="sp-tools"><SearchBox label="Search a person" value={search} onChange={setSearch} /></div>
      <Table rows={shown} cols={cols} rowKey={(row) => row.email} first="came" empty="Nobody to show" hint={search ? undefined : 'Add people in Settings > Team structure.'} />
    </Card>
  )
}
