import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { getSession } from '../../../app/auth/session'
import { fetchPipeline, fetchSalesCalls } from '../../../api/sales-reports.api'
import { buildDepartmentRoute } from '../../departments/head/utils/routeUtils'
import { NO_FILTER, applyFilter, monthsIn, type Dates, type PipelineFilter } from '../utils/pipeline'

/** The sales numbers of the dates, with the filters of the page on them. */
export function usePipeline({ dates, ready }: { dates: Dates; ready: boolean }) {
  const [filter, setFilter] = useState<PipelineFilter>(NO_FILTER)
  const query = useQuery({
    queryKey: ['sales-reports', 'pipeline', dates],
    queryFn: () => fetchPipeline(dates),
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  // Another service keeps the calls. The page does not wait for it; without an answer the calls show "–".
  const calls = useQuery({
    queryKey: ['sales-reports', 'person-calls', dates],
    queryFn: () => fetchSalesCalls(dates),
    enabled: ready,
    staleTime: 60_000,
  }).data
  const data = useMemo(() => query.data && {
    ...query.data,
    people: query.data.people.map((person) => ({ ...person, ...calls?.people.find((row) => row.email === person.email) })),
  }, [query.data, calls])
  const view = useMemo(() => (data ? applyFilter(data, filter) : undefined), [data, filter])
  return { ...query, data, view, filter, setFilter, months: monthsIn(dates) }
}

/** The person who is logged in, and the way to their other pages. */
export function useSalesPages() {
  const user = getSession()?.user
  const navigate = useNavigate()
  const go = (slug: string) => void navigate({ to: buildDepartmentRoute(slug, user?.departmentType, user?.role) as never })
  return { user, isHead: user?.role !== 'USER', go }
}
