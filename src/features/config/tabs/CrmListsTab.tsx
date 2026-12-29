import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, Undo2 } from 'lucide-react'
import { fetchCrmLists, saveCrmList, type CrmListChange, type CrmListKind, type CrmListOption } from '../../../api/crm-lists.api'
import { fetchPlans } from '../../../api/plan.api'
import { getSession } from '../../../app/auth/session'
import { CRM_LISTS_KEY } from '../../sales/utils/crmLists'

type Notify = (msg: string, type?: 'success' | 'error') => void
type Section = 'PACKAGE' | CrmListKind
/** `moveTo`: the key of the row that gets the leads and agents of a deleted one. `was`: a name that only leads have, before it was changed here. */
type Row = CrmListOption & { key: string; was?: string; picked?: boolean; deleted?: boolean; moveTo?: string }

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

const toRows = (options: CrmListOption[]): Row[] => options.map((option) => ({ ...option, key: String(option.id ?? `lead-${option.name}`), was: option.id == null ? option.name : undefined }))

/** What Save sends. A name that only leads have stays out until it is changed: an import may have any text there, which the list does not take. */
function changesOf(rows: Row[]): CrmListChange[] {
  const lastSaved = rows.map((row) => row.id != null && !row.deleted).lastIndexOf(true)
  return rows.flatMap(({ id, name, active, was, deleted, moveTo }, index): CrmListChange[] => {
    if (deleted) return [{ id, name: was ?? name, active, delete: true, moveTo: rows.find((row) => row.key === moveTo)?.name }]
    if (was === undefined) return [{ id, name, active }]
    // Its leads get the new name too.
    if (name.trim() !== was.trim()) return [{ id, name, active }, { id, name: was, active, delete: true, moveTo: name }]
    return active || index < lastSaved ? [{ id, name, active }] : []
  })
}

function ListForm({ kind, saved, onNotify }: { kind: CrmListKind; saved: CrmListOption[]; onNotify: Notify }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(() => toRows(saved))
  const [added, setAdded] = useState(0)
  const save = useMutation({
    mutationFn: () => {
      const changes = changesOf(rows)
      return changes.length ? saveCrmList(kind, changes) : fetchCrmLists()
    },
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

function Packages({ locked }: { locked: boolean }) {
  const session = getSession()
  const username = session?.user?.email || session?.user?.username || ''
  const { data, error } = useQuery({
    queryKey: ['admin-plans-packages', username],
    queryFn: () => fetchPlans({ username, page: 0, size: 100 }),
    enabled: Boolean(username),
  })
  const plans = data?.data ?? []

  return (
    <>
      {!data ? (
        <p role={error ? 'alert' : undefined} className="p-4 text-xs text-slate-500">
          {error ? (error instanceof Error ? error.message : 'Unable to load plans.') : 'Loading...'}
        </p>
      ) : plans.length === 0 ? (
        <p className="p-4 text-xs text-slate-500">No plans found in Plan Management.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {plans.map((plan) => {
            const price = plan.finalPrice ?? plan.amount
            const duration = plan.durationMonths
            return (
              <li key={plan.planTypeId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-48 flex-1">
                  <div className="font-semibold text-slate-900">{plan.planName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    {price !== null && price !== undefined ? (
                      <span className="font-medium text-slate-700">₹{price.toLocaleString('en-IN')}</span>
                    ) : (
                      <span className="italic text-slate-400">No base price</span>
                    )}
                    {duration ? (
                      <span className="inline-flex items-center rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                        {duration} {duration === 1 ? 'month' : 'months'}
                      </span>
                    ) : null}
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                    plan.enabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${plan.enabled ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  />
                  {plan.enabled ? 'Active' : 'Deactivated'}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="border-t border-slate-100 p-4">
        {locked ? <p className="text-xs text-slate-500">Only an admin adds plans or changes their prices.</p>
          : <Link to="/admin/plans" className={`${PRIMARY} text-white!`}>Add or change plans</Link>}
      </div>
    </>
  )
}

/** Admin and sales head: the choices the sales team has for a lead. */
export function CrmListsTab({ onNotify, plansLocked = false }: { onNotify: Notify; plansLocked?: boolean }) {
  const [section, setSection] = useState<Section>('PACKAGE')
  // The form starts from what the database has now, never from what an earlier page still remembers. Later reads would not reach it.
  const { data, error, refetch, isFetchedAfterMount } = useQuery({
    queryKey: CRM_LISTS_KEY, queryFn: fetchCrmLists, refetchOnMount: 'always', refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  const shown = SECTIONS.find((item) => item.id === section)!
  return (
    <div className="w-full space-y-4">
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Lead Types</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">{data.LEAD_TYPE.length}</div>
            <span className="text-[11px] text-emerald-600 font-medium">
              {data.LEAD_TYPE.filter((i) => i.active).length} active
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Lead Funnels</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">{data.FUNNEL.length}</div>
            <span className="text-[11px] text-emerald-600 font-medium">
              {data.FUNNEL.filter((i) => i.active).length} active
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Lead Groups</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">{data.LEAD_GROUP.length}</div>
            <span className="text-[11px] text-emerald-600 font-medium">
              {data.LEAD_GROUP.filter((i) => i.active).length} active
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Categories</span>
            <div className="mt-1 text-2xl font-bold text-slate-900">{data.CATEGORY.length}</div>
            <span className="text-[11px] text-emerald-600 font-medium">
              {data.CATEGORY.filter((i) => i.active).length} active
            </span>
          </div>
        </div>
      )}
    <section className="w-full rounded-2xl border border-slate-200 bg-white shadow-sm">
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
      {section === 'PACKAGE' ? <Packages locked={plansLocked} />
        : data && isFetchedAfterMount && !error ? <ListForm key={section} kind={section} saved={data[section]} onNotify={onNotify} />
          : error ? (
            <p role="alert" className="p-4 text-xs text-rose-600">
              {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
            </p>
          ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
    </div>
  )
}
