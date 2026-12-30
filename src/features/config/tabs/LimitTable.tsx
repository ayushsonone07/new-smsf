import { useState } from 'react'
import { LEAD_BACK, type LeadTimeUnit } from '../../../api/lead-time.api'
import { INPUT } from './limitStyles'

export interface Amount {
  amount: number
  unit: LeadTimeUnit
}

/** Hours are only another way to write minutes. */
type Choice = 'OFF' | 'MINUTES' | 'HOURS' | 'EVENING' | 'DAYS'

const CHOICES: Array<{ id: Choice; label: string }> = [
  { id: 'OFF', label: 'Not told' },
  { id: 'MINUTES', label: 'minutes' },
  { id: 'HOURS', label: 'hours' },
  { id: 'EVENING', label: 'Same evening' },
  { id: 'DAYS', label: 'working days' },
]
const OWNER = 'AGENT'

function LimitCell({ name, off = 'Not told', limit, onChange }: { name: string; off?: string; limit?: Amount; onChange: (limit: Amount | null) => void }) {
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
          type="number" required aria-label={`${name}: how long`} className={`${INPUT} w-[72px] shrink-0 px-2!`} min={choice === 'HOURS' ? 0.5 : 1} step={choice === 'HOURS' ? 0.5 : 1}
          value={limit.amount ? (choice === 'HOURS' ? limit.amount / 60 : limit.amount) : ''}
          onChange={(event) => onChange({ unit: limit.unit, amount: Math.round(Number(event.target.value) * (choice === 'HOURS' ? 60 : 1)) })}
        />
      )}
      <select aria-label={`${name}: when`} className={`${INPUT} min-w-[112px] flex-1`} value={choice} onChange={(event) => choose(event.target.value as Choice)}>
        {CHOICES.map(({ id, label }) => <option key={id} value={id}>{id === 'OFF' ? off : label}</option>)}
      </select>
    </span>
  )
}

/** One column for each thing that can be late, one row for each level that is told, and the last for taking it back. */
export function LimitTable<R extends string>({ rules, levels, owner, back, limits, onChange }: {
  /** back: false when work of this rule never goes back to the leader. */
  rules: Array<{ id: R; name: string; note: string; back?: boolean }>
  levels: Array<{ code: string; name: string }>
  /** Names of the first and the last row. */
  owner: string
  back: string
  limits: Array<Amount & { rule: R; level: string }>
  onChange: (rule: R, level: string, limit: Amount | null) => void
}) {
  const rows = [...levels.map((level) => ({ ...level, name: level.code === OWNER ? owner : level.name })), { code: LEAD_BACK, name: back }]
  return (
    <div className="overflow-x-auto border-b border-slate-100">
      <table className="w-full min-w-[860px] text-left text-xs">
        <thead className="border-b border-slate-100 text-slate-500">
          <tr>
            <th className="px-4 py-2 font-semibold">Who is told</th>
            {rules.map((rule) => (
              <th key={rule.id} className="px-2 py-2 font-semibold text-slate-700">{rule.name}<span className="block font-normal text-slate-500">{rule.note}</span></th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((level) => (
            <tr key={level.code} className={level.code === LEAD_BACK ? 'bg-slate-50' : undefined}>
              <th scope="row" className="px-4 py-2 font-semibold text-slate-800">{level.name}</th>
              {rules.map((rule) => (
                <td key={rule.id} className="px-2 py-2">
                  {(level.code !== LEAD_BACK || rule.back !== false) && (
                    <LimitCell
                      name={`${rule.name}, ${level.name}`} off={level.code === LEAD_BACK ? 'Never' : undefined}
                      limit={limits.find((row) => row.rule === rule.id && row.level === level.code)}
                      onChange={(limit) => onChange(rule.id, level.code, limit)}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
