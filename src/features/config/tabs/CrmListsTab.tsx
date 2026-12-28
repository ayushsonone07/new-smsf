import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, Undo2 } from 'lucide-react'
import { fetchCrmLists, saveCrmList, type CrmListKind, type CrmListOption } from '../../../api/crm-lists.api'
import { fetchPlanAmounts } from '../../../api/plan.api'
import { CRM_LISTS_KEY } from '../../sales/utils/crmLists'

type Notify = (msg: string, type?: 'success' | 'error') => void
type Section = 'PACKAGE' | CrmListKind
/** `moveTo`: the key of the row that gets the leads and agents of a deleted one. */
type Row = CrmListOption & { key: string; picked?: boolean; deleted?: boolean; moveTo?: string }

const SECTIONS: Array<{ id: Section; label: string; note: string }> = [
  { id: 'PACKAGE', label: 'Packages', note: 'Packages are the plans. A plan that is on can be sold.' },
  { id: 'LEAD_TYPE', label: 'Lead types', note: 'Chosen when a lead is added or imported, and in the filters. A deleted type also loses its monthly target.' },
  { id: 'FUNNEL', label: 'Lead funnels', note: 'Where the lead came from, for example one webinar. Turn off the old ones: they stay on their leads and in the filters.' },
  { id: 'LEAD_GROUP', label: 'Lead groups', note: 'Decides which agent a new lead goes to. Without a group, the lead price counts as the group.' },
  { id: 'CATEGORY', label: 'Business categories', note: 'The kind of business of the customer.' },
]

const MOVE = 'cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40'
const PRIMARY = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50'
const PLAIN = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50'

const count = (n: number, word: string) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`
/** Who has it, for example "12 leads, 2 agents"; empty when nobody does. */
const usedBy = ({ used, leads, agents }: Row) =>
  leads === undefined ? (used ? 'On leads' : '') : [leads && count(leads, 'lead'), agents && count(agents, 'agent')].filter(Boolean).join(', ')

const toRows = (options: CrmListOption[]): Row[] => options.map((option) => ({ ...option, key: String(option.id ?? `lead-${option.name}`) }))

function ListForm({ kind, saved, onNotify }: { kind: CrmListKind; saved: CrmListOption[]; onNotify: Notify }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(() => toRows(saved))
  const [added, setAdded] = useState(0)
  const save = useMutation({
    mutationFn: () => saveCrmList(kind, rows.map(({ id, name, active, deleted, moveTo }) =>
      (deleted ? { id, name, active, delete: true, moveTo: rows.find((row) => row.key === moveTo)?.name } : { id, name, active }))),
    onSuccess: (lists) => {
      setRows(toRows(lists[kind]))
      queryClient.setQueryData(CRM_LISTS_KEY, lists)
      // A new name is on the leads and in the reports too.
      ;['sales-reports', 'my-leads', 'lead-import'].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }))
      onNotify(`List saved${deleted ? `, ${count(deleted, 'name')} deleted` : ''}. The team sees it after opening a page again.`)
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
  const deleted = rows.filter((row) => row.deleted).length
  const kept = rows.filter((row) => !row.deleted && row.active && row.name.trim())
  const change = (index: number, part: Partial<Row>) => setRows(rows.map((row, at) => (at === index ? { ...row, ...part } : row)))
  const swap = (index: number, other: number) => {
    const next = [...rows]
    ;[next[index], next[other]] = [next[other], next[index]]
    setRows(next)
  }
  const add = () => {
    setRows([{ key: `new-${added}`, id: null, name: '', active: true, used: false }, ...rows])
    setAdded(added + 1)
  }
  // One that was never saved just goes; the others go with Save.
  const remove = (row: Row, index: number) =>
    row.id == null && !row.used ? setRows(rows.filter((other) => other !== row)) : change(index, { deleted: true, moveTo: undefined })
  // Names the server knows and can delete. New ones that were not saved yet are never picked.
  const canPick = (row: Row) => !row.deleted && row.leads !== undefined
  const pickable = rows.filter(canPick)
  const unused = pickable.filter((row) => !usedBy(row))
  const picked = pickable.filter((row) => row.picked)
  const pick = (chosen: Row[]) => setRows(rows.map((row) => ({ ...row, picked: chosen.includes(row) })))
  const moving = rows.filter((row) => row.deleted && usedBy(row))
  const buttons = (
    <>
      <button type="submit" disabled={save.isPending} className={PRIMARY}>{save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {deleted ? `Save and delete ${deleted}` : 'Save'}</button>
      <button type="button" className={PLAIN} onClick={add}><Plus className="h-3.5 w-3.5" /> Add</button>
    </>
  )
  return (
    <form onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
      <div className="flex gap-2 border-b border-slate-100 p-4">{buttons}</div>
      {(pickable.length > 0 || moving.length > 1) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-2 text-xs text-slate-600">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={pickable.length > 0 && picked.length === pickable.length} onChange={(event) => pick(event.target.checked ? pickable : [])} />
            Select all
          </label>
          {unused.length > 0 && <button type="button" className="cursor-pointer font-semibold text-blue-700 hover:underline" onClick={() => pick(unused)}>Select not used ({unused.length})</button>}
          {picked.length > 0 && (
            <button type="button" className={`${PLAIN} text-rose-600!`} onClick={() => setRows(rows.map((row) => (picked.includes(row) ? { ...row, picked: false, deleted: true, moveTo: undefined } : row)))}>
              <Trash2 className="h-3.5 w-3.5" /> Delete selected ({picked.length})
            </button>
          )}
          {moving.length > 1 && (
            <label className="flex flex-wrap items-center gap-2 text-slate-700">
              Move all {moving.length} to
              <select
                value={kept.find(({ key }) => moving.every((row) => row.moveTo === key))?.key ?? ''}
                onChange={(event) => setRows(rows.map((row) => (moving.includes(row) ? { ...row, moveTo: event.target.value } : row)))}
                className="max-w-56 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">{kept.length ? 'Choose' : 'Add another name first'}</option>
                {kept.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {rows.map((row, index) => row.deleted ? (
          <li key={row.key} className="flex flex-wrap items-center gap-3 bg-rose-50 px-4 py-2 text-sm">
            <span className="min-w-40 flex-1 text-slate-500 line-through">{row.name}</span>
            {usedBy(row) ? (
              <label className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                Move {usedBy(row)} to
                <select
                  required value={kept.some(({ key }) => key === row.moveTo) ? row.moveTo : ''} onChange={(event) => change(index, { moveTo: event.target.value })}
                  className="max-w-56 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">{kept.length ? 'Choose' : 'Add another name first'}</option>
                  {kept.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
                </select>
              </label>
            ) : <span className="text-xs text-rose-700">Deleted when you save</span>}
            <button type="button" className={PLAIN} aria-label={`Keep ${row.name}`} onClick={() => change(index, { deleted: false })}><Undo2 className="h-3.5 w-3.5" /> Keep</button>
          </li>
        ) : (
          <li key={row.key} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
            {canPick(row) && <input type="checkbox" className="h-4 w-4 cursor-pointer" aria-label={`Select ${row.name}`} checked={Boolean(row.picked)} onChange={(event) => change(index, { picked: event.target.checked })} />}
            <span className="flex gap-1">
              <button type="button" className={MOVE} aria-label={`Move ${row.name} up`} disabled={index === 0} onClick={() => swap(index, index - 1)}><ArrowUp className="h-3.5 w-3.5" /></button>
              <button type="button" className={MOVE} aria-label={`Move ${row.name} down`} disabled={index === rows.length - 1} onClick={() => swap(index, index + 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
            </span>
            <label className="min-w-40 flex-1">
              <span className="sr-only">Name</span>
              <input
                required
                autoFocus={row.key === `new-${added - 1}`}
                maxLength={100}
                value={row.name}
                onChange={(event) => change(index, { name: event.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="flex w-32 cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" className="h-4 w-4" checked={row.active} onChange={(event) => change(index, { active: event.target.checked })} />
              Can be chosen
            </label>
            <span className="w-24 text-xs text-slate-500">{usedBy(row) || 'Not used yet'}</span>
            {(row.leads !== undefined || row.id == null) && (
              <button type="button" className={`${MOVE} text-rose-600!`} title="Delete" aria-label={`Delete ${row.name || 'the new name'}`} onClick={() => remove(row, index)}><Trash2 className="h-3.5 w-3.5" /></button>
            )}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 border-t border-slate-100 p-4">{buttons}</div>
    </form>
  )
}

function Packages() {
  const { data, error } = useQuery({ queryKey: ['plan-amounts'], queryFn: fetchPlanAmounts })
  return (
    <>
      {!data ? <p role={error ? 'alert' : undefined} className="p-4 text-xs text-slate-500">{error ? error.message : 'Loading...'}</p> : (
        <ul className="divide-y divide-slate-100">
          {data.map((plan) => {
            const price = plan.finalPrice || plan.amount
            return (
              <li key={plan.planTypeId} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-40 flex-1 text-slate-800">{plan.planName}</span>
                <span className="w-28 text-xs text-slate-600">{price ? `₹${price.toLocaleString('en-IN')}` : 'No price set'}</span>
                <span className="w-20 text-xs text-slate-500">{plan.enabled ? 'On' : 'Off'}</span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="border-t border-slate-100 p-4"><Link to="/admin/plans" className={`${PRIMARY} text-white!`}>Add or change plans</Link></div>
    </>
  )
}

/** Super admin only: the choices the sales team has for a lead. */
export function CrmListsTab({ onNotify }: { onNotify: Notify }) {
  const [section, setSection] = useState<Section>('PACKAGE')
  // The form starts from what the database has now, never from what an earlier page still remembers. Later reads would not reach it.
  const { data, error, refetch, isFetchedAfterMount } = useQuery({
    queryKey: CRM_LISTS_KEY, queryFn: fetchCrmLists, refetchOnMount: 'always', refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  const shown = SECTIONS.find((item) => item.id === section)!
  return (
    <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex gap-1 overflow-x-auto border-b border-slate-100 p-2" role="tablist" aria-label="CRM lists">
        {SECTIONS.map(({ id, label }) => (
          <button
            key={id} type="button" role="tab" aria-selected={id === section} onClick={() => setSection(id)}
            className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${id === section ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-500">
        {shown.note}{section !== 'PACKAGE' && ' A new name also changes the leads that have it. One that is off cannot be chosen; leads that have it keep it. Deleting one that is in use first asks where its leads go.'}
      </p>
      {section === 'PACKAGE' ? <Packages />
        : data && isFetchedAfterMount && !error ? <ListForm key={section} kind={section} saved={data[section]} onNotify={onNotify} />
          : error ? (
            <p role="alert" className="p-4 text-xs text-rose-600">
              {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
            </p>
          ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
  )
}
