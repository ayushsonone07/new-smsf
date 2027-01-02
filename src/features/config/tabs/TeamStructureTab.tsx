import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Loader2, LogIn, Plus, UserPlus } from 'lucide-react'
import {
  ORG_KEY, fetchOrg, placePeople, saveLevels, saveOffices,
  type LevelSees, type OrgLevel, type OrgOffice, type OrgPerson, type OrgPlacement, type OrgStructure,
} from '../../../api/org.api'
import { TablePagination } from '../../../components/ui/TablePagination'
import { useLoginAs } from '../../auth/hooks/useLoginAs'
import { leadersFor, levelOf, levelsFor, placeOf, seesText, teamName, teamOf } from '../teamTree'
import { AddPersonDialog } from './AddPersonDialog'
import { RemovePeopleDialog } from './RemovePeopleDialog'
import { FiguresCells, FiguresHead, useTeamFigures } from './TeamFigures'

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
                Adds people and logs in as them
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
const PAGE_SIZES = [10, 20, 50, 100]

const emailKey = (email?: string | null) => (email ?? '').trim().toLowerCase()

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase() || '?'

function levelStyle(person: OrgPerson, levels: OrgLevel[]) {
  if (person.head) {
    return {
      label: 'Department head',
      access: 'Sees the whole department',
      tone: 'bg-blue-600 text-white',
    }
  }
  const lvl = levelOf(levels, person.level)
  const tone =
    lvl?.sees === 'OFFICE'
      ? 'bg-indigo-100 text-indigo-800'
      : lvl?.sees === 'TEAM'
        ? 'bg-teal-100 text-teal-800'
        : 'bg-slate-100 text-slate-600'
  return {
    label: lvl?.name || 'Team member',
    access: lvl ? seesText(lvl) : 'Sees only their own work',
    tone,
  }
}

function People({ data, onNotify }: { data: OrgStructure; onNotify: Notify }) {
  const teams = [...new Set(data.people.map((person) => teamOf(person.department)))].sort((one, other) => teamName(one).localeCompare(teamName(other)))
  const [team, setTeam] = useState(teams.includes('SALES_DEPARTMENT') ? 'SALES_DEPARTMENT' : teams[0] ?? '')
  const figuresOf = useTeamFigures(Boolean(data.leader) && team === 'SALES_DEPARTMENT')
  const { loginAs, busy } = useLoginAs()
  const [office, setOffice] = useState('')
  const [search, setSearch] = useState('')
  const [closed, setClosed] = useState<Set<string>>(() => new Set())
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])
  const [picked, setPicked] = useState<string[]>([])
  const [dialog, setDialog] = useState<'ADD' | 'REMOVE'>()
  const [change, setChange] = useState({ office: KEEP, level: KEEP, reportsTo: KEEP })
  const clear = () => { setPicked([]); setChange({ office: KEEP, level: KEEP, reportsTo: KEEP }) }
  const save = useSave((placement: OrgPlacement) => placePeople(placement), 'Team saved.', onNotify, clear)

  const inTeam = useMemo(
    () => data.people.filter((person) => teamOf(person.department) === team),
    [data.people, team],
  )

  const { roots, unassigned, children } = useMemo(() => {
    const ids = new Set(inTeam.map((person) => emailKey(person.email)))
    const map = new Map<string, OrgPerson[]>()
    const rootList: OrgPerson[] = []
    const looseList: OrgPerson[] = []

    const rank = (person: OrgPerson) => (person.head ? 0 : levelOf(data.levels, person.level)?.order ?? 999)
    const sortPeople = (list: OrgPerson[]) =>
      [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))

    for (const person of inTeam) {
      const parentKey = emailKey(person.reportsTo)
      const selfKey = emailKey(person.email)
      if (parentKey && parentKey !== selfKey && ids.has(parentKey)) {
        map.set(parentKey, [...(map.get(parentKey) ?? []), person])
      } else if (person.head || person.email === data.leader) {
        rootList.push(person)
      } else {
        looseList.push(person)
      }
    }

    map.forEach((list, k) => map.set(k, sortPeople(list)))
    return {
      roots: sortPeople(rootList),
      unassigned: sortPeople(looseList),
      children: map,
    }
  }, [inTeam, data.levels, data.leader])

  const term = search.trim().toLowerCase()
  const filtering = Boolean(term || office)
  const matches = (person: OrgPerson) =>
    (!office || (office === 'NONE' ? !person.office : person.office === office)) &&
    (!term || `${person.name} ${person.email}`.toLowerCase().includes(term))

  // Keep a leader visible when anyone below them matches (guard against cycles).
  const isVisible = (person: OrgPerson, seen = new Set<string>()): boolean => {
    const k = emailKey(person.email)
    if (seen.has(k)) return false
    if (matches(person)) return true
    const nextSeen = new Set(seen).add(k)
    return (children.get(k) ?? []).some((child) => isVisible(child, nextSeen))
  }

  // A leader changes the people below, not the own place.
  const fixed = (person: OrgPerson) => person.head || person.email === data.leader
  const choosable = inTeam.filter((person) => !fixed(person) && matches(person)).map((person) => person.email)
  const allSelected = choosable.length > 0 && choosable.every((email) => picked.includes(email))
  const unset = inTeam.filter((person) => !fixed(person) && (!person.office || !person.reportsTo)).length

  const toggleClosed = (id: string) => {
    setClosed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const togglePicked = (email: string) => {
    setPicked((prev) => (prev.includes(email) ? prev.filter((item) => item !== email) : [...prev, email]))
  }

  const submit = () => {
    const sent = (value: string) => (value === KEEP ? undefined : value)
    save.mutate({ emails: picked, office: sent(change.office), level: sent(change.level), reportsTo: sent(change.reportsTo) })
  }

  const renderCard = (person: OrgPerson, allKids: OrgPerson[]) => {
    const style = levelStyle(person, data.levels)
    const key = emailKey(person.email)
    const open = filtering || !closed.has(key)
    const isPicked = picked.includes(person.email)
    const isFixed = fixed(person)
    const pill = <span title={style.access} className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${style.tone}`}>{style.label}</span>

    return (
      <div
        className={`flex items-center ${figuresOf ? 'flex-wrap gap-2 md:flex-nowrap' : 'gap-3'} rounded-lg border px-3 py-2 transition-colors ${
          isPicked ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'
        } ${filtering && !matches(person) ? 'opacity-50' : ''}`}
      >
        <input
          type="checkbox"
          aria-label={`Select ${person.name}`}
          checked={isPicked}
          disabled={isFixed}
          onChange={() => togglePicked(person.email)}
          className={`h-4 w-4 shrink-0 cursor-pointer accent-blue-600 ${isFixed ? 'invisible' : ''}`}
        />
        <button
          type="button"
          onClick={() => toggleClosed(key)}
          disabled={!allKids.length || filtering}
          aria-expanded={allKids.length ? open : undefined}
          aria-label={`${open ? 'Collapse' : 'Expand'} ${person.name}'s team`}
          className={`flex w-5 shrink-0 cursor-pointer items-center justify-center text-slate-500 hover:text-slate-800 disabled:cursor-default ${
            allKids.length ? '' : 'invisible'
          }`}
        >
          {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </button>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${style.tone}`}>
          {initialsOf(person.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-900">{person.name}</span>
            {!figuresOf && pill}
            {allKids.length > 0 && <span className="text-xs text-slate-500">{allKids.length} direct</span>}
          </div>
          <div className="truncate text-xs text-slate-500">{person.email}</div>
        </div>
        {/* The server allows a leader only the people below. Heads and admins have this on their own pages. */}
        {data.leader && (
          <button
            type="button"
            className={`login-as-button${figuresOf?.(person.email).agent?.available ? ' is-online' : ''} ${isFixed ? 'invisible max-md:hidden' : ''} disabled:cursor-not-allowed disabled:opacity-60`}
            title={`Login as ${person.name}`}
            aria-label={`Login as ${person.name}`}
            aria-busy={busy === person.email}
            disabled={isFixed || busy !== null}
            onClick={() => void loginAs(person, person.email)}
          >
            {busy === person.email ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          </button>
        )}
        {figuresOf ? <FiguresCells figures={figuresOf(person.email)} role={pill} /> : (
          <>
            <div className="hidden w-64 shrink-0 text-xs text-slate-500 md:block">{style.access}</div>
            <div className="w-24 shrink-0 text-right text-sm text-slate-600">{person.office || (person.head ? 'All' : '—')}</div>
          </>
        )}
      </div>
    )
  }

  const renderNode = (person: OrgPerson, isLast: boolean, isRoot: boolean, seen = new Set<string>()): ReactNode => {
    const key = emailKey(person.email)
    if (seen.has(key)) return null
    const allKids = children.get(key) ?? []
    const nextSeen = new Set(seen).add(key)
    const visibleKids = allKids.filter((child) => shown.has(emailKey(child.email)))
    const open = filtering || !closed.has(key)

    return (
      <li key={person.email} className="relative" style={{ paddingLeft: isRoot ? 0 : 32, paddingTop: 8 }}>
        {!isRoot && (
          <>
            <span className="absolute bg-slate-300" style={{ left: 14, top: 0, width: 2, height: isLast ? 36 : '100%' }} />
            <span className="absolute bg-slate-300" style={{ left: 14, top: 35, width: 18, height: 2 }} />
          </>
        )}
        {renderCard(person, allKids)}
        {open && visibleKids.length > 0 && (
          <ul>{visibleKids.map((child, idx) => renderNode(child, idx === visibleKids.length - 1, false, nextSeen))}</ul>
        )}
      </li>
    )
  }

  // One row per person, in the order of the screen. The leaders above a row stay visible, so a page never hides whose team it is.
  const rows: string[][] = []
  const addRows = (person: OrgPerson, above: string[]) => {
    const key = emailKey(person.email)
    if (above.includes(key)) return
    const path = [...above, key]
    if (matches(person)) rows.push(path)
    if (filtering || !closed.has(key)) children.get(key)?.forEach((child) => addRows(child, path))
  }
  for (const person of [...roots, ...unassigned]) addRows(person, [])
  // Folding a team or saving can leave fewer pages than before.
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1))
  const shown = new Set(rows.slice(at * pageSize, (at + 1) * pageSize).flat())
  const shownRoots = roots.filter((person) => shown.has(emailKey(person.email)))
  const loose = unassigned.filter((person) => shown.has(emailKey(person.email)))
  const looseTotal = unassigned.filter((person) => isVisible(person)).length
  const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
        {teams.length > 1 && (
          <select aria-label="Department" className={`${control} sm:w-44`} value={team} onChange={(event) => { setTeam(event.target.value); setPage(0); clear(); setClosed(new Set()) }}>
            {teams.map((id) => <option key={id} value={id}>{teamName(id)}</option>)}
          </select>
        )}
        {!data.leader && (
          <select aria-label="Office" className={`${control} sm:w-40`} value={office} onChange={(event) => { setOffice(event.target.value); setPage(0) }}>
            <option value="">All offices</option>
            {data.offices.map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
            <option value="NONE">No office yet</option>
          </select>
        )}
        <input type="search" aria-label="Search people" placeholder="Search name or email" className={`${control} sm:w-56`} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} />
        <button type="button" className={`${control} cursor-pointer hover:bg-slate-50`} onClick={() => setClosed(new Set())}>Expand all</button>
        <button type="button" className={`${control} cursor-pointer hover:bg-slate-50`} onClick={() => setClosed(new Set(children.keys()))}>Collapse all</button>
        {choosable.length > 0 && (
          <button type="button" className={`${control} cursor-pointer hover:bg-slate-50`} onClick={() => setPicked(allSelected ? [] : choosable)}>
            {allSelected ? 'Clear selection' : `Select all ${choosable.length}`}
          </button>
        )}
        <span className="text-xs text-slate-500">{unset > 0 ? `${unset} without an office or a leader` : 'Everyone has a place'}</span>
        <button type="button" className={`${PRIMARY} sm:ml-auto`} onClick={() => setDialog('ADD')}>
          <UserPlus className="h-3.5 w-3.5" /> Add person
        </button>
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

      <div className="overflow-x-auto bg-slate-50/70 p-4">
      <div className={figuresOf ? 'md:min-w-[940px]' : undefined}>
        {figuresOf && shownRoots.length > 0 && <FiguresHead />}
        {shownRoots.length > 0 && (
          <ul className="space-y-1">{shownRoots.map((root) => renderNode(root, true, true))}</ul>
        )}

        {loose.length > 0 && (
          <section className={`${shownRoots.length > 0 ? 'mt-6' : ''} rounded-xl border border-dashed border-amber-400 bg-amber-50 p-3`}>
            <h2 className="mb-1 text-sm font-semibold text-amber-900">
              Not assigned to a leader ({looseTotal})
            </h2>
            {figuresOf && <FiguresHead />}
            <ul>{loose.map((person) => renderNode(person, true, true))}</ul>
          </section>
        )}

        {!shownRoots.length && !loose.length && (
          <p className="py-8 text-center text-sm text-slate-500">
            No one matches. Clear the search or pick another office.
          </p>
        )}
      </div>
      </div>
      {rows.length > PAGE_SIZES[0] && (
        <TablePagination
          page={at} pageSize={pageSize} totalResults={rows.length} pageSizeOptions={PAGE_SIZES}
          onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(0) }}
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
  const unsetCount = data?.people.filter((p) => !p.head && p.email !== data.leader && (!p.office || !p.reportsTo)).length ?? 0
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
        {data?.leader ? 'Add people to your office and choose their level and leader. Tick people to change them. The arrow button opens the panel of a person in a new tab.' : SECTIONS.find(({ id }) => id === section)!.note}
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
