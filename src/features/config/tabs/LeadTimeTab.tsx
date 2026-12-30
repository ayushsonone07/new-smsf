import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, X } from 'lucide-react'
import { fetchLeadTime, saveLeadTime, type LeadTimeConfig, type LeadTimeRule } from '../../../api/lead-time.api'
import { CHECK, INPUT, PLAIN, PRIMARY } from './limitStyles'
import { LimitTable, type Amount } from './LimitTable'

type Notify = (msg: string, type?: 'success' | 'error') => void
const KEY = ['lead-time', 'config']
const RULES: Array<{ id: LeadTimeRule; name: string; note: string }> = [
  { id: 'NEW_LEAD', name: 'New lead not called', note: 'Since the lead was given' },
  { id: 'FOLLOW_UP', name: 'Follow-up not done', note: 'Since its planned time' },
  { id: 'MEETING_RESULT', name: 'Meeting result missing', note: 'Since the meeting was over' },
  { id: 'NEXT_DATE', name: 'Next date missing', note: 'Since the last call or status' },
]
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const BLOCK = 'space-y-3 border-b border-slate-100 p-4'

function LeadTimeForm({ saved, onNotify, officeLocked }: { saved: LeadTimeConfig; onNotify: Notify; officeLocked: boolean }) {
  const client = useQueryClient()
  const [form, setForm] = useState(saved)
  const change = (part: Partial<LeadTimeConfig>) => setForm({ ...form, ...part })
  const save = useMutation({
    mutationFn: saveLeadTime,
    onSuccess: (next) => {
      client.setQueryData(KEY, next)
      void client.invalidateQueries({ queryKey: ['lead-time', 'late'] })
      setForm(next)
      onNotify(next.enabled ? 'Time limits saved.' : 'Saved. The time limits are off.')
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
  const setLimit = (rule: LeadTimeRule, level: string, limit: Amount | null) =>
    change({ limits: [...form.limits.filter((row) => row.rule !== rule || row.level !== level), ...(limit ? [{ rule, level, ...limit }] : [])] })
  const time = (key: 'dayStart' | 'dayEnd' | 'evening', label: string) => (
    <label className="text-xs text-slate-600">{label}
      <input type="time" required className={`${INPUT} mt-1 block w-[160px]`} value={form[key]} onChange={(event) => change({ [key]: event.target.value })} />
    </label>
  )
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
          {saved.enabled && saved.startedAt ? `For leads given since ${new Date(saved.startedAt).toLocaleString()}` : 'Only leads given after you turn it on are watched.'}
        </span>
      </div>

      <LimitTable
        rules={RULES} levels={form.levels} owner="Who has the lead" back="Lead goes back" limits={form.limits} onChange={setLimit}
      />

      <fieldset disabled={officeLocked} className="min-w-0">
      <div className={BLOCK}>
        <h3 className="text-xs font-semibold text-slate-800">Office time</h3>
        {officeLocked && <p className="text-xs text-slate-500">Office time and holidays count for all departments, so only an admin changes them.</p>}
        <div className="flex flex-wrap items-end gap-3">
          {time('dayStart', 'Opens')}
          {time('dayEnd', 'Closes')}
          {time('evening', 'Evening check')}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2" role="group" aria-label="Working days">
          {DAYS.map((label, index) => {
            const day = index + 1
            return (
              <label key={label} className={CHECK}>
                <input
                  type="checkbox" className="h-4 w-4" checked={form.workDays.includes(day)}
                  onChange={() => change({ workDays: form.workDays.includes(day) ? form.workDays.filter((other) => other !== day) : [...form.workDays, day] })}
                />
                {label}
              </label>
            )
          })}
        </div>
      </div>

      <div className="space-y-3 p-4">
        <h3 className="text-xs font-semibold text-slate-800">Holidays</h3>
        {form.holidays.map((holiday, index) => {
          const edit = (part: Partial<typeof holiday>) => change({ holidays: form.holidays.map((row, at) => (at === index ? { ...row, ...part } : row)) })
          return (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <input type="date" required aria-label={`Holiday ${index + 1}: day`} className={INPUT} value={holiday.day} onChange={(event) => edit({ day: event.target.value })} />
              <input required maxLength={100} aria-label={`Holiday ${index + 1}: name`} placeholder="Name" className={`${INPUT} w-52`} value={holiday.name} onChange={(event) => edit({ name: event.target.value })} />
              {!officeLocked && <button type="button" className={PLAIN} aria-label={`Remove holiday ${index + 1}`} onClick={() => change({ holidays: form.holidays.filter((_, at) => at !== index) })}><X className="h-3.5 w-3.5" /></button>}
            </div>
          )
        })}
        {officeLocked ? form.holidays.length === 0 && <p className="text-xs text-slate-500">No holidays are set.</p>
          : <button type="button" className={PLAIN} onClick={() => change({ holidays: [...form.holidays, { day: '', name: '' }] })}><Plus className="h-3.5 w-3.5" /> Add holiday</button>}
      </div>
      </fieldset>
    </form>
  )
}

/** Admin and sales head: how long a lead may wait, and which level is told when. */
export function LeadTimeTab({ onNotify, officeLocked = false }: { onNotify: Notify; officeLocked?: boolean }) {
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: fetchLeadTime, refetchOnWindowFocus: false })
  return (
    <section className="max-w-[1152px] rounded-2xl border border-slate-200 bg-white shadow-sm">
      <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-500">
        When a lead waits too long, the person who has it is told first, then each leader above. Only office time counts.
        If nobody is at the highest level, the department head is told. A lead that goes back is moved to the next leader above,
        and the same limits start again for them. The highest leader keeps it.
      </p>
      {data ? <LeadTimeForm saved={data} onNotify={onNotify} officeLocked={officeLocked} />
        : error ? (
          <p role="alert" className="p-4 text-xs text-rose-600">
            {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
          </p>
        ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
  )
}
