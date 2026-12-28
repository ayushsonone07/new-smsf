import { ChevronRight, ListTodo } from 'lucide-react'
import type { FollowUpPerson } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { useSalesPages } from './data'
import { Card, Empty, Meter, Waiting } from './parts'
import { followUpTotals, useFollowUps } from './useFollowUps'

const SHOWN = 8

/** One line on top of the agent's dashboard. */
export function FollowUpLine() {
  const { go } = useSalesPages()
  const { data } = useFollowUps()
  if (!data) return null
  const { left, done, late } = followUpTotals(data.people)
  if (left + done + late === 0) return null
  return (
    <button type="button" className={`follow-line${left ? '' : ' is-done'}`} onClick={() => go('follow-ups')}>
      <ListTodo size={20} aria-hidden="true" />
      <span>
        <b>{left ? `${fmt(left)} follow-up${left === 1 ? '' : 's'} to do today` : 'No follow-up left for today'}</b>
        <small>{[`${fmt(done)} done today`, late ? `${fmt(late)} late from the days before` : ''].filter(Boolean).join(' · ')}</small>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  )
}

/** For a manager: how many each person has today, and how many are done. */
export function FollowUpCard({ className }: { className?: string }) {
  const { go } = useSalesPages()
  const { data, error, refetch } = useFollowUps()
  const people = data?.people.filter((row) => row.left + row.done > 0) ?? []
  const { left, done, late } = followUpTotals(data?.people ?? [])
  return (
    <Card title="Follow-ups today" className={className}
      note={data && `${fmt(left)} to do, ${fmt(done)} done, ${fmt(late)} late from the days before`}
      aside={<button type="button" className="sp-btn" onClick={() => go('follow-ups')}>See all</button>}>
      {!data ? <Waiting error={error} onRetry={() => void refetch()} />
        : people.length === 0 ? <Empty title="Nobody has a follow-up today" /> : (
          <ul className="follow-people">
            {people.slice(0, SHOWN).map((row) => (
              <li key={row.email}>
                <b>{row.name}</b>
                <FollowUpMeter row={row} />
              </li>
            ))}
          </ul>
        )}
    </Card>
  )
}

export function FollowUpMeter({ row }: { row: FollowUpPerson }) {
  const all = row.left + row.done
  return (
    <span className="follow-meter">
      <Meter label="Follow-ups done today" value={all ? (row.done / all) * 100 : 0} tone={row.left ? undefined : 'green'} />
      <span>{fmt(row.done)} of {fmt(all)} done</span>
    </span>
  )
}
