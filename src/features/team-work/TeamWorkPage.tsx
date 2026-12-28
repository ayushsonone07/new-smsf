import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CirclePlay, ClipboardList, Hourglass, UserRoundCheck } from 'lucide-react'
import { fetchTeamWork, giveWork, type TeamWork, type WorkKind, type WorkRow, type WorkRule, type WorkShow, type WorkState } from '../../api/team-work.api'
import { fmt } from '../../components/dash/format'
import { departmentName, teamOf } from '../config/teamTree'
import { Badge, Card, Choice, KpiTile, Page, Pager, SearchBox, Seg, Table, Tabs, Waiting, type Col, type Tone } from '../sales/pipeline/parts'
import { formatDue } from '../sales/utils/myLeads'
import { WorkReportCard } from './WorkReportCard'

const STATE: Record<WorkState, { label: string; tone: Tone }> = {
  NEW: { label: 'Not started', tone: 'grey' },
  WORKING: { label: 'In progress', tone: 'blue' },
  CUSTOMER: { label: 'Waits for customer', tone: 'amber' },
}
const LATE: Record<WorkRule, string> = {
  TASK_START: 'Not started in time', TICKET_START: 'Not started in time', TASK_DONE: 'Not finished in time', TICKET_DONE: 'Not finished in time',
}
const EMPTY: Record<WorkShow, string> = {
  ALL: 'No open work', NEW: 'All work is started', WORKING: 'No work is in progress', CUSTOMER: 'No work waits for a customer',
  LATE: 'No work is late', BACK: 'No work has come back',
}
/** The bell opens the page with ?show=late. */
const FROM_BELL: Record<string, WorkShow> = { late: 'LATE', back: 'BACK' }
const SIZE = 25
const NO_FILTER = { kind: '' as WorkKind | '', department: '', office: '', person: '', search: '' }

const names = (values: Array<string | null | undefined>) => [...new Set(values.filter((value): value is string => Boolean(value)))].sort()

/** Gives the chosen rows to someone of the same team. */
function GiveBar({ rows, people, onDone }: { rows: WorkRow[]; people: TeamWork['people']; onDone: () => void }) {
  const [to, setTo] = useState('')
  const give = useMutation({ mutationFn: () => giveWork(rows.map((row) => row.id), to), onSettled: (_, error) => { if (!error) onDone() } })
  const teams = names(rows.map((row) => teamOf(row.department)))
  const holders = names(rows.map((row) => row.agentEmail.toLowerCase()))
  const choices = people.filter((one) => teamOf(one.department) === teams[0] && !(holders.length === 1 && holders[0] === one.email.toLowerCase()))
  return (
    <div className="sp-tools" role="group" aria-label="Give to someone else">
      <b>{fmt(rows.length)} chosen</b>
      {teams.length > 1 ? <span className="is-late">Choose work of one department only.</span> : (
        <>
          <select aria-label="Give to" value={to} onChange={(event) => setTo(event.target.value)}>
            <option value="">Give to...</option>
            {choices.map((one) => <option key={one.email} value={one.email}>{one.name} ({fmt(one.open)} open)</option>)}
          </select>
          <button type="button" className="sp-btn" disabled={!to || give.isPending} onClick={() => give.mutate()}>Give</button>
        </>
      )}
      <button type="button" className="sp-link" onClick={onDone}>Clear</button>
      {give.error && <span role="alert" className="is-late">{give.error.message}</span>}
    </div>
  )
}

function OpenWork() {
  const client = useQueryClient()
  const [show, setShow] = useState<WorkShow>(() => FROM_BELL[new URLSearchParams(window.location.search).get('show') ?? ''] ?? 'ALL')
  const [filter, setFilter] = useState(NO_FILTER)
  const [typed, setTyped] = useState('')
  const [page, setPage] = useState(0)
  const [chosen, setChosen] = useState<WorkRow[]>([])
  const change = (part: Partial<typeof NO_FILTER>) => { setFilter((now) => ({ ...now, ...part })); setPage(0); setChosen([]) }
  useEffect(() => {
    const timer = window.setTimeout(() => change({ search: typed.trim() }), 350)
    return () => window.clearTimeout(timer)
  }, [typed])

  const asked = { ...filter, show, page, size: SIZE }
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['team-work', 'list', asked], queryFn: () => fetchTeamWork(asked), placeholderData: keepPreviousData, refetchInterval: 60_000,
  })
  if (!data) return <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>

  const own = data.scope === 'OWN'
  const open = (next: WorkShow) => { setShow(next); setPage(0); setChosen([]) }
  const toggle = (row: WorkRow) => setChosen((now) => (now.some((one) => one.id === row.id) ? now.filter((one) => one.id !== row.id) : [...now, row]))
  const all = data.rows.length > 0 && data.rows.every((row) => chosen.some((one) => one.id === row.id))
  const departments = names(data.people.map((one) => one.department))
  const offices = names(data.people.map((one) => one.office))
  const people = data.people.filter((one) => (!filter.department || one.department === filter.department) && (!filter.office || one.office === filter.office))
  const cols: Array<Col<WorkRow>> = [
    ...(data.mayGive ? [{
      key: 'pick', label: '',
      cell: (row: WorkRow) => <input type="checkbox" aria-label={`Choose ${row.title || row.ref}`} checked={chosen.some((one) => one.id === row.id)} onChange={() => toggle(row)} />,
    }] : []),
    { key: 'work', label: 'Work', cell: (row) => <><b>{row.title || row.ref}</b><small>{row.service}</small></> },
    { key: 'kind', label: 'Kind', cell: (row) => <>{row.kind === 'TICKET' ? 'Ticket' : 'Service'}<small>{row.kind === 'TICKET' && row.ref}</small></> },
    { key: 'state', label: 'Status', cell: (row) => <Badge tone={STATE[row.state].tone}>{STATE[row.state].label}</Badge> },
    { key: 'given', label: 'Given', cell: (row) => <><span className="whitespace-nowrap">{formatDue(row.givenAt)}</span><small>{row.cameBack && 'Came back to the leader'}</small></> },
    ...(data.on ? [{
      key: 'due', label: 'Do until',
      cell: (row: WorkRow) => (
        <>
          <span className={`whitespace-nowrap${row.late.length ? ' is-late' : ''}`}>{row.dueAt ? formatDue(row.dueAt) : '–'}</span>
          {row.late.length > 0 && <small className="is-late">{LATE[row.late[0]]}</small>}
        </>
      ),
    }] : []),
    ...(own ? [] : [
      { key: 'agent', label: 'Our person', cell: (row: WorkRow) => <>{row.agent}<small>{[row.office, departments.length > 1 && departmentName(row.department)].filter(Boolean).join(' · ')}</small></> },
      ...(show === 'LATE' ? [{ key: 'told', label: 'Told', cell: (row: WorkRow) => row.told.join(', ') || 'Nobody yet' }] : []),
    ]),
  ]
  return (
    <div className={isPlaceholderData ? 'is-loading' : undefined} aria-busy={isPlaceholderData}>
      <div className="sp-kpis" style={{ ['--n' as string]: 4 }}>
        <KpiTile icon={<ClipboardList size={19} />} tone="blue" label="Open work" value={fmt(data.counts.ALL)} note="Services and tickets" onClick={() => open('ALL')} />
        <KpiTile icon={<CirclePlay size={19} />} tone="amber" label="Not started" value={fmt(data.counts.NEW)} note="Nobody has begun" onClick={() => open('NEW')} />
        <KpiTile icon={<Hourglass size={19} />} tone="red" label="Late" value={data.on ? fmt(data.counts.LATE) : '–'} red={data.counts.LATE > 0}
          note={data.on ? 'Not done in time' : 'Time limits are off'} onClick={() => open('LATE')} />
        <KpiTile icon={<UserRoundCheck size={19} />} tone="green" label="Waits for customer" value={fmt(data.counts.CUSTOMER)} note="Never counted as late" onClick={() => open('CUSTOMER')} />
      </div>
      <Card>
        <div className="sp-tools">
          <SearchBox label="Search customer or service" value={typed} onChange={setTyped} />
          <Choice label="Kind" all="All kinds" value={filter.kind} onChange={(kind) => change({ kind: kind as WorkKind | '' })} options={[{ value: 'TASK', label: 'Services' }, { value: 'TICKET', label: 'Tickets' }]} />
          {departments.length > 1 && <Choice label="Department" all="All departments" value={filter.department} onChange={(department) => change({ department, person: '' })} options={departments.map((value) => ({ value, label: departmentName(value) }))} />}
          {!own && offices.length > 1 && <Choice label="Office" all="All offices" value={filter.office} onChange={(office) => change({ office, person: '' })} options={offices.map((value) => ({ value, label: value }))} />}
          {!own && <Choice label="Person" all="All people" value={filter.person} onChange={(person) => change({ person })} options={people.map((one) => ({ value: one.email, label: one.name }))} />}
        </div>
        <div className="sp-tools">
          <Seg<WorkShow> label="Show" value={show} onChange={open} options={[
            { value: 'ALL', label: 'All', count: data.counts.ALL }, { value: 'NEW', label: 'Not started', count: data.counts.NEW },
            { value: 'WORKING', label: 'In progress', count: data.counts.WORKING }, { value: 'CUSTOMER', label: 'Waits for customer', count: data.counts.CUSTOMER },
            ...(data.on || show === 'LATE' ? [{ value: 'LATE' as const, label: 'Late', count: data.counts.LATE }] : []),
            ...(data.counts.BACK || show === 'BACK' ? [{ value: 'BACK' as const, label: 'Came back', count: data.counts.BACK }] : []),
          ]} />
          {data.mayGive && data.rows.length > 0 && <button type="button" className="sp-link" onClick={() => setChosen(all ? [] : data.rows)}>{all ? 'Clear all' : 'Choose all on this page'}</button>}
        </div>
        {chosen.length > 0 && <GiveBar rows={chosen} people={data.people} onDone={() => { setChosen([]); void client.invalidateQueries({ queryKey: ['team-work'] }) }} />}
        <Table rows={data.rows} cols={cols} rowKey={(row) => String(row.id)} pageSize={SIZE}
          empty={Object.values(filter).some(Boolean) ? 'No work matches' : EMPTY[show]} />
        <Pager page={page} size={SIZE} total={data.total} onPage={(next) => { setPage(next); setChosen([]) }} />
        {!data.ticketsAt && <p className="sp-pager">Tickets are not here yet: the Help Center has not answered.</p>}
      </Card>
    </div>
  )
}

/** The open services and tickets of the own team, and what each person got done. */
export function TeamWorkPage() {
  const [tab, setTab] = useState<'WORK' | 'REPORT'>('WORK')
  return (
    <Page>
      <Tabs<'WORK' | 'REPORT'> label="Team work" value={tab} onChange={setTab} tabs={[{ value: 'WORK', label: 'Open work' }, { value: 'REPORT', label: 'Report' }]} />
      {tab === 'WORK' ? <OpenWork /> : <WorkReportCard />}
    </Page>
  )
}
