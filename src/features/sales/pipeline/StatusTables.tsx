import { useMemo } from 'react'
import { getSession } from '../../../app/auth/session'
import type { PipelineCell, PipelinePerson } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { STATUS_LABEL } from '../utils/myLeads'
import { add, byStatus, callsOf, inTeamOf, known, knownTalk } from '../utils/pipeline'
import { Card, Table, type Col } from './parts'

interface Row {
  key: string
  name: string
  about: string
  came: number
  late: number
  status: ReturnType<typeof byStatus>
  calls?: number
  talkMs?: number
}

function rowOf(person: PipelinePerson, cells: PipelineCell[], people: PipelinePerson[], about: string): Row {
  const all = add(cells)
  const calls = callsOf(people)
  return { key: person.email, name: person.name, about, came: all.came, late: all.late, status: byStatus(cells), calls: calls?.calls, talkMs: calls?.talkMs }
}

const columns = (first: string, title: string, onOpen: (email: string) => void): Array<Col<Row>> => [
  {
    key: 'name', label: first, sort: (row) => row.name,
    cell: (row) => <><button type="button" className="sp-link sp-name" title={`${title} ${row.name}`} onClick={() => onOpen(row.key)}><b>{row.name}</b></button><small>{row.about}</small></>,
  },
  { key: 'came', label: 'Leads', num: true, sort: (row) => row.came, cell: (row) => <b>{fmt(row.came)}</b> },
  // The names, and their order, are the ones the super admin has set.
  ...Object.entries(STATUS_LABEL).map(([status, label]): Col<Row> => ({
    key: status, label, num: true, sort: (row) => row.status[status] ?? 0, cell: (row) => fmt(row.status[status] ?? 0),
  })),
  { key: 'late', label: 'Late now', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
  { key: 'calls', label: 'Calls', num: true, sort: (row) => row.calls, cell: (row) => known(row.calls) },
  { key: 'talk', label: 'Talk time', num: true, sort: (row) => row.talkMs, cell: (row) => <b>{knownTalk(row.talkMs)}</b> },
]

/** Every status of each leader's team and of each person, also of those who have no leads yet. */
export function StatusTables({ cells, people, search, onPerson, onTeam }: {
  cells: PipelineCell[]
  people: PipelinePerson[]
  search: string
  onPerson: (email: string) => void
  onTeam: (email: string) => void
}) {
  const { persons, teams } = useMemo(() => {
    const words = search.trim().toLowerCase()
    const shown = people.filter((person) => person.email && [person.name, person.email, person.office].some((text) => text?.toLowerCase().includes(words)))
    const me = getSession()?.user.email?.trim().toLowerCase()
    const leading = new Set(people.flatMap((person) => person.leaders ?? []))
    const about = (person: PipelinePerson) => [person.level, person.office].filter(Boolean).join(' · ')
    return {
      persons: shown.map((person) => rowOf(person, cells.filter((cell) => cell.agent === person.email), [person], about(person)))
        .filter((row) => row.came || row.late || row.calls || people.find((person) => person.email === row.key)?.active),
      teams: shown.filter((person) => leading.has(person.email) && person.email !== me).map((leader) => {
        const team = people.filter((person) => inTeamOf(person, leader.email))
        const emails = new Set(team.map((person) => person.email))
        return rowOf(leader, cells.filter((cell) => emails.has(cell.agent)), team, [about(leader), `${fmt(team.length)} people`].filter(Boolean).join(' · '))
      }),
    }
  }, [cells, people, search])
  return (
    <div className="sp-stack">
      {teams.length > 0 && (
        <Card title="By team" note="Each leader with everyone below them, so one person can be in more than one line. Click a name to see only that team.">
          <Table rows={teams} cols={columns('Leader', 'Team of', onTeam)} rowKey={(row) => row.key} first="came" />
        </Card>
      )}
      <Card title="By person" note="Leads that came in these dates, by the status they have now. Choose All in the dates for every lead. Click a name to see the leads.">
        <Table rows={persons} cols={columns('Person', 'All leads of', onPerson)} rowKey={(row) => row.key} first="came" pageSize={25} empty="Nobody to show"
          hint={search ? undefined : 'Put people under their leader in Settings > Team structure.'} />
      </Card>
    </div>
  )
}
