import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Loader2 } from 'lucide-react'
import { fetchLeadStatuses, saveLeadStatuses, type LeadStatusSetting } from '../../../api/lead-statuses.api'

const KEY = ['lead-statuses', 'settings']
/** A new lead starts with the first, and the second registers the customer. */
const ALWAYS_ON = ['PENDING', 'DONE']
const move = 'cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40'

function StatusForm({ saved, onNotify }: { saved: LeadStatusSetting[]; onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(saved)
  const save = useMutation({
    mutationFn: () => saveLeadStatuses(rows),
    onSuccess: (next) => {
      setRows(next)
      queryClient.setQueryData(KEY, next)
      void queryClient.invalidateQueries({ queryKey: ['lead-statuses', 'names'] })
      onNotify('Lead statuses saved. The team sees them after opening a page again.')
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
  const change = (index: number, part: Partial<LeadStatusSetting>) => setRows(rows.map((row, at) => (at === index ? { ...row, ...part } : row)))
  const swap = (index: number, other: number) => {
    const next = [...rows]
    ;[next[index], next[other]] = [next[other], next[index]]
    setRows(next)
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
      <ul className="divide-y divide-slate-100">
        {rows.map((row, index) => (
          <li key={row.status} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span className="flex gap-1">
              <button type="button" className={move} aria-label={`Move ${row.label} up`} disabled={index === 0} onClick={() => swap(index, index - 1)}><ArrowUp className="h-3.5 w-3.5" /></button>
              <button type="button" className={move} aria-label={`Move ${row.label} down`} disabled={index === rows.length - 1} onClick={() => swap(index, index + 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
            </span>
            <label className="min-w-40 flex-1">
              <span className="sr-only">Name of {row.status}</span>
              <input
                required
                maxLength={40}
                value={row.label}
                onChange={(event) => change(index, { label: event.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="flex w-40 cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={row.active}
                disabled={ALWAYS_ON.includes(row.status)}
                onChange={(event) => change(index, { active: event.target.checked })}
              />
              {ALWAYS_ON.includes(row.status) ? 'Always in use' : 'Can be chosen'}
            </label>
          </li>
        ))}
      </ul>
      <div className="border-t border-slate-100 p-4">
        <button type="submit" disabled={save.isPending} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
        </button>
      </div>
    </form>
  )
}

/** Admin and sales head: what each lead status is called, its place in the lists, and whether the team can choose it. */
export function LeadStatusesTab({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: fetchLeadStatuses })
  return (
    <section className="max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4">
        <h2 className="text-sm font-bold text-slate-900">Lead statuses</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          The sales team sees these names in this order. A status that is off cannot be chosen; leads that already have it keep it.
        </p>
      </div>
      {data ? <StatusForm saved={data} onNotify={onNotify} />
        : error ? (
          <p role="alert" className="p-4 text-xs text-rose-600">
            {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
          </p>
        ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
  )
}
