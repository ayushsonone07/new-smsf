import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { fetchWorkTime, saveWorkTime, type WorkMode, type WorkRule, type WorkTimeConfig } from '../../../api/team-work.api'
import { departmentName } from '../teamTree'
import { CHECK, INPUT, PRIMARY } from './limitStyles'
import { LimitTable, type Amount } from './LimitTable'

type Notify = (msg: string, type?: 'success' | 'error') => void

const KEY = ['team-work', 'settings']
const RULES: Array<{ id: WorkRule; name: string; note: string; back?: boolean }> = [
  { id: 'TASK_START', name: 'Service not started', note: 'Since it was given' },
  { id: 'TASK_DONE', name: 'Service not finished', note: 'Since it was given', back: false },
  { id: 'TICKET_START', name: 'Ticket not started', note: 'Since it was given' },
  { id: 'TICKET_DONE', name: 'Ticket not solved', note: 'Since it was given', back: false },
]
const MODES: Array<{ id: WorkMode; label: string }> = [
  { id: 'SAME', label: 'Same limits as all' }, { id: 'OWN', label: 'Its own limits' }, { id: 'OFF', label: 'No limits' },
]

function WorkTimeForm({ saved, onNotify }: { saved: WorkTimeConfig; onNotify: Notify }) {
  const client = useQueryClient()
  const [form, setForm] = useState(saved)
  /** Empty: the limits for all. */
  const [department, setDepartment] = useState('')
  const change = (part: Partial<WorkTimeConfig>) => setForm({ ...form, ...part })
  const save = useMutation({
    mutationFn: saveWorkTime,
    onSuccess: (next) => {
      client.setQueryData(KEY, next)
      void client.invalidateQueries({ queryKey: ['team-work', 'list'] })
      setForm(next)
      onNotify(next.enabled ? 'Time limits saved.' : 'Saved. The time limits are off.')
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
  const mode = form.departments.find((one) => one.code === department)?.mode ?? 'SAME'
  const setMode = (next: WorkMode) => {
    const others = form.limits.filter((limit) => limit.department !== department)
    change({
      departments: form.departments.map((one) => (one.code === department ? { ...one, mode: next } : one)),
      // Its own limits start as a copy of those for all.
      limits: next === 'OWN' ? [...others, ...others.filter((limit) => !limit.department).map((limit) => ({ ...limit, department }))] : others,
    })
  }
  const setLimit = (rule: WorkRule, level: string, limit: Amount | null) => change({
    limits: [
      ...form.limits.filter((row) => row.department !== department || row.rule !== rule || row.level !== level),
      ...(limit ? [{ department, rule, level, ...limit }] : []),
    ],
  })
  const label = (one: WorkTimeConfig['departments'][number]) => `${departmentName(one.code)}${one.mode === 'OWN' ? ' (its own)' : one.mode === 'OFF' ? ' (no limits)' : ''}`
  return (
    <form onSubmit={(event) => { event.preventDefault(); save.mutate(form) }}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-slate-100 p-4">
        <button type="submit" disabled={save.isPending} className={PRIMARY}>{save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save</button>
        <label className={`${CHECK} font-semibold`}>
          <input type="checkbox" className="h-4 w-4" checked={form.enabled} onChange={(event) => change({ enabled: event.target.checked })} />
          Time limits are on
        </label>
        <label className={CHECK}>
          <input type="checkbox" className="h-4 w-4" checked={form.byEmail} onChange={(event) => change({ byEmail: event.target.checked })} />
          Also send an email
        </label>
        <span className="text-xs text-slate-500">
          {saved.enabled && saved.startedAt ? `For work given since ${new Date(saved.startedAt).toLocaleString()}` : 'Only work given after you turn it on is watched.'}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <select aria-label="Department" className={INPUT} value={department} onChange={(event) => setDepartment(event.target.value)}>
          <option value="">All departments</option>
          {form.departments.map((one) => <option key={one.code} value={one.code}>{label(one)}</option>)}
        </select>
        {department && (
          <select aria-label="Limits of this department" className={INPUT} value={mode} onChange={(event) => setMode(event.target.value as WorkMode)}>
            {MODES.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
          </select>
        )}
        <span className="text-xs text-slate-500">
          {!department ? 'For every department without its own limits.'
            : mode === 'SAME' ? 'The limits of "All departments" are used.' : mode === 'OFF' ? 'Nobody of this department is told.' : 'Only for this department.'}
        </span>
      </div>
      {(!department || mode === 'OWN') && (
        <LimitTable
          key={department} rules={RULES} levels={form.levels} owner="Who has the work" back="Work goes back"
          limits={form.limits.filter((limit) => limit.department === department)} onChange={setLimit}
        />
      )}
    </form>
  )
}

/** Super admin only: how long a service or a ticket may wait in Operation and Service, and which level is told when. */
export function WorkTimeTab({ onNotify }: { onNotify: Notify }) {
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: fetchWorkTime, refetchOnWindowFocus: false })
  return (
    <section className="max-w-6xl rounded-2xl border border-slate-200 bg-white shadow-sm">
      <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-500">
        For the teams of Operation and Service. The person who has the work is told first, then each leader above. If nobody is at the
        highest level, the department head is told. Work that waits for the customer is never late. Office time and holidays are those
        of "Lead time limits".
      </p>
      {data ? <WorkTimeForm saved={data} onNotify={onNotify} />
        : error ? (
          <p role="alert" className="p-4 text-xs text-rose-600">
            {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
          </p>
        ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
  )
}
