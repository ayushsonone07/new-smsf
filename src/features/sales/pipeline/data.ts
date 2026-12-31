import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { getSession } from '../../../app/auth/session'
import { fetchAuditPoints } from '../../../api/sales-audit.api'
import { fetchFurther, fetchPipeline, fetchSalesCalls, fetchTrend } from '../../../api/sales-reports.api'
import { buildDepartmentRoute } from '../../departments/head/utils/routeUtils'
import { NO_FILTER, applyFilter, assemble, monthsIn, type Dates, type PipelineFilter } from '../utils/pipeline'

let carried: PipelineFilter | undefined

/** The filters the next sales page starts with, when one page sends the reader to another. */
export const carryFilter = (filter: PipelineFilter) => { carried = filter }

/** Whether a part of the numbers that comes on its own is here. */
export interface PartState {
  ready: boolean
  error: Error | null
  retry: () => void
}

/**
 * The sales numbers of the dates, with the filters of the page on them. The counts come first. How far the leads
 * got (`steps`) and the numbers by day (`trend`, only when asked for) come on their own, so the page does not wait.
 */
export function usePipeline({ dates, ready }: { dates: Dates; ready: boolean }, parts: { steps?: boolean; trend?: boolean } = {}) {
  const [filter, setFilter] = useState<PipelineFilter>(() => carried ?? NO_FILTER)
  useEffect(() => { carried = undefined }, [])
  const asked = { ...dates, group: filter.group, category: filter.category }
  const query = useQuery({
    queryKey: ['sales-reports', 'pipeline', asked],
    queryFn: () => fetchPipeline(asked),
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  const further = useQuery({
    queryKey: ['sales-reports', 'further', asked],
    queryFn: () => fetchFurther(asked),
    enabled: ready && parts.steps !== false,
  })
  const byDay = useQuery({
    queryKey: ['sales-reports', 'trend', asked],
    queryFn: () => fetchTrend(asked),
    enabled: ready && Boolean(parts.trend),
  })
  // Another service keeps the calls. The page does not wait for it; without an answer the calls show "–".
  const calls = useQuery({
    queryKey: ['sales-reports', 'person-calls', dates],
    queryFn: () => fetchSalesCalls(dates),
    enabled: ready,
    staleTime: 60_000,
  }).data
  // While the counts on screen are still those of the dates before, nothing of the new dates is added to them.
  const current = !query.isPlaceholderData
  const data = useMemo(() => {
    if (!query.data) return undefined
    const all = assemble(query.data, current ? further.data : [], byDay.data)
    return { ...all, people: all.people.map((person) => ({ ...person, ...calls?.people.find((row) => row.email === person.email) })) }
  }, [query.data, current, further.data, byDay.data, calls])
  const view = useMemo(() => (data ? applyFilter(data, filter) : undefined), [data, filter])
  const steps: PartState = { ready: current && Boolean(further.data), error: further.error, retry: () => void further.refetch() }
  const trend: PartState = { ready: Boolean(byDay.data), error: byDay.error, retry: () => void byDay.refetch() }
  return { ...query, data, view, filter, setFilter, months: monthsIn(dates), steps, trend }
}

/** Good and bad points of the audits, by the email of the person. The page does not wait for them. */
export function useAuditPoints({ dates, ready }: { dates: Dates; ready: boolean }) {
  const query = useQuery({
    queryKey: ['sales-audit', 'points', dates],
    queryFn: () => fetchAuditPoints(dates),
    enabled: ready,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const byPerson = useMemo(() => new Map((query.data ?? []).map((row) => [row.agentEmail, row])), [query.data])
  return { ...query, byPerson }
}

/** The person who is logged in, and the way to their other pages. */
export function useSalesPages() {
  const user = getSession()?.user
  const navigate = useNavigate()
  const go = (slug: string) => void navigate({ to: buildDepartmentRoute(slug, user?.departmentType, user?.role) as never })
  return { user, isHead: user?.role !== 'USER', go }
}
