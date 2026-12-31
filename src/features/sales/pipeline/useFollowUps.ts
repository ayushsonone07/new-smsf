import { useQuery } from '@tanstack/react-query'
import { fetchFollowUps, type FollowUpPerson } from '../../../api/sales-reports.api'
import { atSalesStart } from '../../../api/sales-start.api'
import { usePoll } from '../../../app/realtime/usePoll'

/** Today's follow-ups by person. `enabled` is false for people outside sales. */
export function useFollowUps(enabled = true) {
  return useQuery({
    queryKey: ['sales-reports', 'follow-ups'],
    queryFn: () => atSalesStart('followUps', fetchFollowUps),
    enabled,
    retry: false,
    // Another person, or a checked call, can move a lead while the page is open.
    refetchInterval: usePoll(60_000),
  })
}

export const followUpTotals = (people: FollowUpPerson[]) =>
  people.reduce((sum, row) => ({ left: sum.left + row.left, done: sum.done + row.done, late: sum.late + row.late }), { left: 0, done: 0, late: 0 })
