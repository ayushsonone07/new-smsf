import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Loader2, Plus, UserPlus } from 'lucide-react'
import {
  ORG_KEY, fetchOrg, placePeople, saveLevels, saveOffices,
  type LevelSees, type OrgLevel, type OrgOffice, type OrgPerson, type OrgPlacement, type OrgStructure,
} from '../../../api/org.api'
import { leadersFor, levelOf, levelsFor, placeOf, seesText, teamName, teamOf, teamTree } from '../teamTree'
import { AddPersonDialog } from './AddPersonDialog'
import { RemovePeopleDialog } from './RemovePeopleDialog'
import { TablePagination } from '../../../components/ui/TablePagination'

type Notify = (msg: string, type?: 'success' | 'error') => void
type Section = 'PEOPLE' | 'LEVELS' | 'OFFICES'

const SECTIONS: Array<{ id: Section; label: string; note: string }> = [
  { id: 'PEOPLE', label: 'People', note: 'Add the city head of an office first, then managers, team leaders and members. Tick people to change their place or to remove them.' },
  { id: 'LEVELS', label: 'Levels', note: 'The highest first. A leader sees the work of everyone below, and nothing of another leader’s team.' },
  { id: 'OFFICES', label: 'Offices', note: 'A new name also changes the people of that office. One that is off cannot be chosen.' },
]
const SEES: Array<{ id: LevelSees; label: string }> = [
  { id: 'OFFICE', label: 'Whole office' },
  { id: 'TEAM', label: 'Own team' },
  { id: 'OWN', label: 'Only own work' },
]
const FIRST_LEVEL = 'AGENT'

const MOVE = 'cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40'
const PRIMARY = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50'
const PLAIN = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50'
const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
const CHECK = 'flex cursor-pointer items-center gap-2 text-xs text-slate-600'

function useSave<T>(save: (value: T) => Promise<OrgStructure>, message: string, onNotify: Notify, onSaved: (saved: OrgStructure) => void) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: (saved) => {
      client.setQueryData(ORG_KEY, saved)
      void client.invalidateQueries({ queryKey: ['sales-reports'] })
      onSaved(saved)
      onNotify(message)
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
}

function SaveButtons({ busy, onAdd }: { busy: boolean; onAdd: () => void }) {
  return (
    <div className="flex gap-2 border-b border-slate-100 p-4">
      <button type="submit" disabled={busy} className={PRIMARY}>{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save</button>
      <button type="button" className={PLAIN} onClick={onAdd}><Plus className="h-3.5 w-3.5" /> Add</button>
    </div>
  )
}

function Levels({ saved, onNotify }: { saved: OrgLevel[]; onNotify: Notify }) {
  const [rows, setRows] = useState(saved)
  const save = useSave(saveLevels, 'Levels saved.', onNotify, (next) => setRows(next.levels))
  const change = (index: number, part: Partial<OrgLevel>) => setRows(rows.map((row, at) => (at === index ? { ...row, ...part } : row)))
  const swap = (index: number, other: number) => {
    const next = [...rows]
    ;[next[index], next[other]] = [next[other], next[index]]
    setRows(next)
  }
  // Everyone starts in the last one, so a new level goes above it.
  const add = () => setRows([...rows.slice(0, -1), { name: '', order: 0, sees: 'TEAM', mayAssign: true, mayAdd: false, active: true }, ...rows.slice(-1)])
  return (
    <form onSubmit={(event) => { event.preventDefault(); save.mutate(rows) }}>
      <SaveButtons busy={save.isPending} onAdd={add} />
      <ul className="divide-y divide-slate-100">
        {rows.map((row, index) => {
          const first = row.code === FIRST_LEVEL
          const name = row.name || 'new level'
          return (
            <li key={row.code ?? `new-${index}`} className="flex flex-wrap items-center gap-3 px-4 py-2">
              <span className="flex gap-1">
                <button type="button" className={MOVE} aria-label={`Move ${name} up`} disabled={index === 0 || first} onClick={() => swap(index, index - 1)}><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" className={MOVE} aria-label={`Move ${name} down`} disabled={index >= rows.length - 2} onClick={() => swap(index, index + 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
              </span>
              <input required aria-label="Name of the level" maxLength={60} value={row.name} className={`${INPUT} min-w-36 flex-1`} onChange={(event) => change(index, { name: event.target.value })} />
              <select aria-label={`What ${name} sees`} value={row.sees} disabled={first} className={`${INPUT} sm:w-48`} onChange={(event) => change(index, { sees: event.target.value as LevelSees })}>
                {SEES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
              <label className={CHECK}>
                <input type="checkbox" className="h-4 w-4" checked={row.mayAssign && row.sees !== 'OWN'} disabled={row.sees === 'OWN'} onChange={(event) => change(index, { mayAssign: event.target.checked })} />
                Gives leads to the team
              </label>
              <label className={CHECK}>
                <input type="checkbox" className="h-4 w-4" checked={row.mayAdd && row.sees !== 'OWN'} disabled={row.sees === 'OWN'} onChange={(event) => change(index, { mayAdd: event.target.checked })} />
                Adds people to the team
              </label>
              <label className={CHECK}>
                <input type="checkbox" className="h-4 w-4" checked={row.active} disabled={first} onChange={(event) => change(index, { active: event.target.checked })} />
                Can be chosen
              </label>
            </li>
          )
        })}
      </ul>
    </form>
  )
}

function Offices({ data, onNotify }: { data: OrgStructure; onNotify: Notify }) {
  const [rows, setRows] = useState(data.offices)
  const save = useSave(saveOffices, 'Offices saved.', onNotify, (next) => setRows(next.offices))
  const change = (index: number, part: Partial<OrgOffice>) => setRows(rows.map((row, at) => (at === index ? { ...row, ...part } : row)))
  const people = (id?: number | null) => {
    const name = data.offices.find((office) => office.id === id)?.name
    return name ? data.people.filter((person) => person.office === name).length : 0
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); save.mutate(rows) }}>
      <SaveButtons busy={save.isPending} onAdd={() => setRows([...rows, { name: '', active: true }])} />
      <ul className="divide-y divide-slate-100">
        {rows.map((row, index) => (
          <li key={row.id ?? `new-${index}`} className="flex flex-wrap items-center gap-3 px-4 py-2">
            <input required aria-label="Name of the office" maxLength={100} value={row.name} className={`${INPUT} min-w-36 flex-1`} onChange={(event) => change(index, { name: event.target.value })} />
            <label className={CHECK}>
              <input type="checkbox" className="h-4 w-4" checked={row.active} onChange={(event) => change(index, { active: event.target.checked })} />
              Can be chosen
            </label>
            <span className="w-20 text-xs text-slate-500">{people(row.id)} people</span>
          </li>
        ))}
      </ul>
    </form>
  )
}

const KEEP = '__keep'

function People({ data, onNotify }: { data: OrgStructure; onNotify: Notify }) {
  const teams = [...new Set(data.people.map((person) => teamOf(person.department)))].sort((one, other) => teamName(one).localeCompare(teamName(other)))
  const [team, setTeam] = useState(teams.includes('SALES_DEPARTMENT') ? 'SALES_DEPARTMENT' : teams[0] ?? '')
  const [office, setOffice] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(15)
  const [picked, setPicked] = useState<string[]>([])
  const [dialog, setDialog] = useState<'ADD' | 'REMOVE'>()
  const [change, setChange] = useState({ office: KEEP, level: KEEP, reportsTo: KEEP })
  const clear = () => { setPicked([]); setPage(0); setChange({ office: KEEP, level: KEEP, reportsTo: KEEP }) }
  const save = useSave((placement: OrgPlacement) => placePeople(placement), 'Team saved.', onNotify, clear)

  const inTeam = data.people.filter((person) => teamOf(person.department) === team)
  const names = new Map(data.people.map((person) => [person.email.toLowerCase(), person.name]))
  const term = search.trim().toLowerCase()
  const shown = teamTree(inTeam, data.levels).filter(({ person }) =>
    (!office || (office === 'NONE' ? !person.office : person.office === office))
    && (!term || `${person.name} ${person.email}`.toLowerCase().includes(term)))
  const safePage = Math.min(page, Math.max(0, Math.ceil(shown.length / pageSize) - 1))
  const pagedShown = shown.slice(safePage * pageSize, (safePage + 1) * pageSize)
  // A leader changes the people below, not the own place.
  const fixed = (person: OrgPerson) => person.head || person.email === data.leader
  const choosable = shown.filter(({ person }) => !fixed(person)).map(({ person }) => person.email)
  const all = choosable.length > 0 && choosable.every((email) => picked.includes(email))
  const unset = inTeam.filter((person) => !fixed(person) && (!person.office || !person.reportsTo)).length
  const submit = () => {
    const sent = (value: string) => (value === KEEP ? undefined : value)
    save.mutate({ emails: picked, office: sent(change.office), level: sent(change.level), reportsTo: sent(change.reportsTo) })
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
        {teams.length > 1 && <select aria-label="Department" className={`${INPUT} sm:w-44`} value={team} onChange={(event) => { setTeam(event.target.value); clear() }}>
          {teams.map((id) => <option key={id} value={id}> {teamName(id)}</option>)}
        </select>}
        {!data.leader && <select aria-label="Office" className={`${INPUT} sm:w-40`} value={office} onChange={(event) => { setOffice(event.target.value); setPage(0) }}>
          <option value="">All offices</option>
          {data.offices.map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
          <option value="NONE">No office yet</option>
        </select>}
        <input type="search" aria-label="Search people" placeholder="Search name or email" className={`${INPUT} sm:w-56`} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} />
        <span className="text-xs text-slate-500">{unset > 0 ? `${unset} without an office or a leader` : 'Everyone has a place'}</span>
        <button type="button" className={`${PRIMARY} sm:ml-auto`} onClick={() => setDialog('ADD')}><UserPlus className="h-3.5 w-3.5" /> Add person</button>
      </div>
      {picked.length > 0 && (
        <form className="flex flex-wrap items-end gap-2 border-b border-blue-100 bg-blue-50 p-4" onSubmit={(event) => { event.preventDefault(); submit() }}>
          <b className="w-full text-xs text-slate-800">{picked.length} selected</b>
          {!data.leader && <label className="text-xs text-slate-600">Office
            <select className={INPUT} value={change.office} onChange={(event) => setChange({ ...change, office: event.target.value })}>
              <option value={KEEP}>No change</option>
              <option value="">No office</option>
              {data.offices.filter((row) => row.active).map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
            </select>
          </label>}
          <label className="text-xs text-slate-600">Level
            <select className={INPUT} value={change.level} onChange={(event) => setChange({ ...change, level: event.target.value, reportsTo: KEEP })}>
              <option value={KEEP}>No change</option>
              {levelsFor(data).map((level) => <option key={level.code} value={level.code!}>{level.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600">Reports to
            <select className={`${INPUT} sm:w-56`} value={change.reportsTo} onChange={(event) => setChange({ ...change, reportsTo: event.target.value })}>
              <option value={KEEP}>No change</option>
              {!data.leader && <option value="">Nobody</option>}
              {leadersFor(inTeam, data.levels, team, change.level === KEEP ? undefined : change.level)
                .filter((person) => !picked.includes(person.email))
                .map((person) => (
                  <option key={person.email} value={person.email}>
                    {person.name} ({placeOf(person, data.levels)})
                  </option>
                ))}
            </select>
          </label>
          <button type="submit" className={PRIMARY} disabled={save.isPending || Object.values(change).every((value) => value === KEEP)}>
            {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
          </button>
          <button type="button" className={PLAIN} onClick={clear}>Cancel</button>
          {!data.leader && <button type="button" className="cursor-pointer rounded-lg border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 sm:ml-auto" onClick={() => setDialog('REMOVE')}>Remove</button>}
        </form>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="border-b border-slate-100 text-slate-500">
            <tr>
              <th className="w-10 px-4 py-2"><input type="checkbox" aria-label="Select everyone shown" className="h-4 w-4" checked={all} onChange={() => setPicked(all ? [] : choosable)} /></th>
              <th className="px-2 py-2 font-semibold">Name</th>
              <th className="px-2 py-2 font-semibold">Level</th>
              <th className="px-2 py-2 font-semibold">Office</th>
              <th className="px-2 py-2 font-semibold">Reports to</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pagedShown.map(({ person, depth, below }) => (
              <tr key={person.email} className={picked.includes(person.email) ? 'bg-blue-50/60' : undefined}>
                <td className="px-4 py-2">
                  {!fixed(person) && (
                    <input
                      type="checkbox" aria-label={`Select ${person.name}`} className="h-4 w-4" checked={picked.includes(person.email)}
                      onChange={() => setPicked(picked.includes(person.email) ? picked.filter((email) => email !== person.email) : [...picked, person.email])}
                    />
                  )}
                </td>
                <td className="px-2 py-2">
                  <div className={depth > 0 ? 'border-l-2 border-slate-200 pl-2' : undefined} style={{ marginLeft: `${Math.max(0, depth - 1) * 20}px` }}>
                    <span className="font-semibold text-slate-800">{person.name}</span>
                    {below > 0 && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{below} below</span>}
                    <span className="block text-slate-500">{person.email}</span>
                  </div>
                </td>
                <td className="px-2 py-2 text-slate-700">
                  {person.head ? 'Department head' : levelOf(data.levels, person.level)?.name}
                  <span className="block text-slate-500">{person.head ? 'Sees the whole department' : levelOf(data.levels, person.level) && seesText(levelOf(data.levels, person.level)!)}</span>
                </td>
                <td className="px-2 py-2 text-slate-700">{person.office || '—'}</td>
                <td className="px-2 py-2 text-slate-700">{person.reportsTo ? names.get(person.reportsTo.toLowerCase()) ?? `${person.reportsTo} (left)` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-4 text-xs text-slate-500">Nobody found.</p>}
      </div>
      {shown.length > pageSize && (
        <TablePagination
          page={safePage}
          pageSize={pageSize}
          totalResults={shown.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(0) }}
          pageSizeOptions={[10, 15, 25, 50]}
        />
      )}
      {dialog === 'ADD' && (
        <AddPersonDialog
          org={data} team={inTeam.find((person) => person.department === team)?.department ?? inTeam[0]?.department ?? team}
          onClose={() => setDialog(undefined)} onAdded={(name) => { setDialog(undefined); onNotify(`${name} added.`) }}
        />
      )}
      {dialog === 'REMOVE' && (
        <RemovePeopleDialog
          org={data} emails={picked} onClose={() => setDialog(undefined)}
          onRemoved={(count) => { setDialog(undefined); clear(); onNotify(count === 1 ? 'Removed.' : `${count} people removed.`) }}
        />
      )}
    </>
  )
}

/** Who reports to whom. An admin also has the levels and offices; a leader has only the people below. */
export function TeamStructureTab({ onNotify }: { onNotify: Notify; wide?: boolean }) {
  const [section, setSection] = useState<Section>('PEOPLE')
  const { data, error, refetch } = useQuery({ queryKey: ORG_KEY, queryFn: fetchOrg })
  const totalPeople = data?.people.length ?? 0
  const activeOffices = data?.offices.filter((o) => o.active).length ?? 0
  const activeLevels = data?.levels.filter((l) => l.active).length ?? 0
  const unsetCount = data?.people.filter((p) => !p.head && (!p.office || !p.reportsTo)).length ?? 0
  return (
    <div className="w-full space-y-4">
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total People</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">{totalPeople}</div>
            <span className="text-[11px] text-slate-500">Across departments</span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Active Offices</span>
            <div className="mt-1 text-2xl font-bold text-blue-600">{activeOffices}</div>
            <span className="text-[11px] text-slate-500">{data.offices.length} total offices</span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Active Levels</span>
            <div className="mt-1 text-2xl font-bold text-indigo-600">{activeLevels}</div>
            <span className="text-[11px] text-slate-500">{data.levels.length} total levels</span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Needs Setup</span>
            <div className={`mt-1 text-2xl font-bold ${unsetCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {unsetCount}
            </div>
            <span className="text-[11px] text-slate-500">Missing office or leader</span>
          </div>
        </div>
      )}
    <section className="w-full rounded-2xl border border-slate-200 bg-white shadow-sm">
      {data?.admin !== false && <div className="flex gap-1 overflow-x-auto border-b border-slate-100 p-2" role="tablist" aria-label="Team structure">
        {SECTIONS.map(({ id, label }) => (
          <button
            key={id} type="button" role="tab" aria-selected={id === section} onClick={() => setSection(id)}
            className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${id === section ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            {label}
          </button>
        ))}
      </div>}
      <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-500">
        {data?.leader ? 'Add people to your office and choose their level and leader. Tick people to change them.' : SECTIONS.find(({ id }) => id === section)!.note}
      </p>
      {data ? (
        section === 'PEOPLE' ? <People data={data} onNotify={onNotify} />
          : section === 'LEVELS' ? <Levels saved={data.levels} onNotify={onNotify} />
            : <Offices data={data} onNotify={onNotify} />
      ) : error ? (
        <p role="alert" className="p-4 text-xs text-rose-600">
          {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
        </p>
      ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
    </div>
  )
}
