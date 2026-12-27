import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, X } from 'lucide-react'
import { fetchLeadTime, LEAD_BACK, saveLeadTime, type LeadTimeConfig, type LeadTimeLimit, type LeadTimeRule } from '../../../api/lead-time.api'

type Notify = (msg: string, type?: 'success' | 'error') => void
/** Hours are only another way to write minutes. */
type Choice = 'OFF' | 'MINUTES' | 'HOURS' | 'EVENING' | 'DAYS'

const KEY = ['lead-time', 'config']
const RULES: Array<{ id: LeadTimeRule; name: string; note: string }> = [
  { id: 'NEW_LEAD', name: 'New lead not called', note: 'Since the lead was given' },
  { id: 'FOLLOW_UP', name: 'Follow-up not done', note: 'Since its planned time' },
  { id: 'MEETING_RESULT', name: 'Meeting result missing', note: 'Since the meeting was over' },
  { id: 'NEXT_DATE', name: 'Next date missing', note: 'Since the last call or status' },
]
const CHOICES: Array<{ id: Choice; label: string }> = [
  { id: 'OFF', label: 'Not told' },
  { id: 'MINUTES', label: 'minutes' },
  { id: 'HOURS', label: 'hours' },
  { id: 'EVENING', label: 'Same evening' },
  { id: 'DAYS', label: 'working days' },
]
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const OWNER = 'AGENT'
const BACK = { code: LEAD_BACK, name: 'Lead goes back' }

const PRIMARY = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50'
const PLAIN = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50'
const INPUT = 'rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
const CHECK = 'flex cursor-pointer items-center gap-2 text-xs text-slate-700'
const BLOCK = 'space-y-3 border-b border-slate-100 p-4'

function LimitCell({ name, off = 'Not told', limit, onChange }: { name: string; off?: string; limit?: LeadTimeLimit; onChange: (limit: { amount: number; unit: LeadTimeLimit['unit'] } | null) => void }) {
  const [inHours, setInHours] = useState(limit?.unit === 'MINUTES' && limit.amount >= 60 && limit.amount % 30 === 0)
  const choice: Choice = !limit ? 'OFF' : limit.unit === 'MINUTES' && inHours ? 'HOURS' : limit.unit
  const choose = (next: Choice) => {
    setInHours(next === 'HOURS')
    if (next === 'OFF') onChange(null)
    else if (next === 'HOURS') onChange({ amount: 60, unit: 'MINUTES' })
    else onChange({ amount: next === 'MINUTES' ? 30 : next === 'DAYS' ? 1 : 0, unit: next })
  }
  return (
    <span className="flex gap-1">
      {limit && choice !== 'EVENING' && (
        <input
          type="number" required aria-label={`${name}: how long`} className={`${INPUT} w-16`} min={choice === 'HOURS' ? 0.5 : 1} step={choice === 'HOURS' ? 0.5 : 1}
          value={limit.amount ? (choice === 'HOURS' ? limit.amount / 60 : limit.amount) : ''}
          onChange={(event) => onChange({ unit: limit.unit, amount: Math.round(Number(event.target.value) * (choice === 'HOURS' ? 60 : 1)) })}
        />
      )}
      <select aria-label={`${name}: when`} className={`${INPUT} min-w-28 flex-1`} value={choice} onChange={(event) => choose(event.target.value as Choice)}>
        {CHOICES.map(({ id, label }) => <option key={id} value={id}>{id === 'OFF' ? off : label}</option>)}
      </select>
    </span>
  )
}

function LeadTimeForm({ saved, onNotify }: { saved: LeadTimeConfig; onNotify: Notify }) {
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
  const setLimit = (rule: LeadTimeRule, level: string, limit: { amount: number; unit: LeadTimeLimit['unit'] } | null) =>
    change({ limits: [...form.limits.filter((row) => row.rule !== rule || row.level !== level), ...(limit ? [{ rule, level, ...limit }] : [])] })
  const time = (key: 'dayStart' | 'dayEnd' | 'evening', label: string) => (
    <label className="text-xs text-slate-600">{label}
      <input type="time" required className={`${INPUT} mt-1 block w-40`} value={form[key]} onChange={(event) => change({ [key]: event.target.value })} />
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

      <div className="overflow-x-auto border-b border-slate-100">
        <table className="w-full min-w-[860px] text-left text-xs">
          <thead className="border-b border-slate-100 text-slate-500">
            <tr>
              <th className="px-4 py-2 font-semibold">Who is told</th>
              {RULES.map((rule) => (
                <th key={rule.id} className="px-2 py-2 font-semibold text-slate-700">{rule.name}<span className="block font-normal text-slate-500">{rule.note}</span></th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[...form.levels.map((level) => ({ ...level, name: level.code === OWNER ? 'Who has the lead' : level.name })), BACK].map((level) => (
              <tr key={level.code} className={level.code === LEAD_BACK ? 'bg-slate-50' : undefined}>
                <th scope="row" className="px-4 py-2 font-semibold text-slate-800">{level.name}</th>
                {RULES.map((rule) => (
                  <td key={rule.id} className="px-2 py-2">
                    <LimitCell
                      name={`${rule.name}, ${level.name}`} off={level.code === LEAD_BACK ? 'Never' : undefined}
                      limit={form.limits.find((row) => row.rule === rule.id && row.level === level.code)}
                      onChange={(limit) => setLimit(rule.id, level.code, limit)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={BLOCK}>
        <h3 className="text-xs font-semibold text-slate-800">Office time</h3>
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
              <button type="button" className={PLAIN} aria-label={`Remove holiday ${index + 1}`} onClick={() => change({ holidays: form.holidays.filter((_, at) => at !== index) })}><X className="h-3.5 w-3.5" /></button>
            </div>
          )
        })}
        <button type="button" className={PLAIN} onClick={() => change({ holidays: [...form.holidays, { day: '', name: '' }] })}><Plus className="h-3.5 w-3.5" /> Add holiday</button>
      </div>
    </form>
  )
}

/** Super admin only: how long a lead may wait, and which level is told when. */
export function LeadTimeTab({ onNotify }: { onNotify: Notify }) {
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: fetchLeadTime, refetchOnWindowFocus: false })
  return (
    <section className="max-w-6xl rounded-2xl border border-slate-200 bg-white shadow-sm">
      <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-500">
        When a lead waits too long, the person who has it is told first, then each leader above. Only office time counts.
        If nobody is at the highest level, the department head is told. A lead that goes back is moved to the next leader above,
        and the same limits start again for them. The highest leader keeps it.
      </p>
      {data ? <LeadTimeForm saved={data} onNotify={onNotify} />
        : error ? (
          <p role="alert" className="p-4 text-xs text-rose-600">
            {error.message} <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void refetch()}>Try again</button>
          </p>
        ) : <p className="p-4 text-xs text-slate-500">Loading...</p>}
    </section>
  )
}
