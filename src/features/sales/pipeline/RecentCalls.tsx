import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getDepartmentAirtelCalls, getMyAirtelCalls, type AirtelCallSummary } from '../../../api/airtel.api'
import { callResult, formatDue } from '../utils/myLeads'
import type { Dates } from '../utils/pipeline'
import { useSalesPages } from './data'
import { Card, Pager, Table, Waiting, type Col } from './parts'

const incoming = (call: AirtelCallSummary) => /in/i.test(call.callType ?? '') && !/out/i.test(call.callType ?? '')

const COLS: Array<Col<AirtelCallSummary>> = [
  { key: 'who', label: 'Customer', cell: (call) => <><b>{call.customerName || (incoming(call) ? call.callerNumber : call.destinationNumber) || 'Unknown'}</b><small>{call.customerName && (incoming(call) ? call.callerNumber : call.destinationNumber)}</small></> },
  { key: 'what', label: 'What happened', cell: (call) => {
    const result = callResult(call)
    return incoming(call) && result === 'Not connected' ? <span className="is-late">Missed call</span> : `${incoming(call) ? 'They called' : 'We called'}, ${result.toLowerCase()}`
  } },
  { key: 'person', label: 'Our person', cell: (call) => (incoming(call) ? call.destinationName : call.callerName) || 'Not known' },
  { key: 'when', label: 'When', cell: (call) => { const at = call.callTimestamp ?? call.createdAt; return at ? formatDue(at) : '' } },
]

/** The Airtel calls of the dates. The calls page has search and recordings. */
export function RecentCalls({ dates, ready, onAll }: { dates: Dates; ready: boolean; onAll: () => void }) {
  const { user, isHead } = useSalesPages()
  const [page, setPage] = useState(0)
  const { data, error, refetch } = useQuery({
    queryKey: ['sales-reports', 'calls', isHead, user?.departmentType, dates, page],
    queryFn: () => {
      const query = { fromDate: dates.from, toDate: dates.to, page, size: 6, sortBy: 'callTimestamp', sortDir: 'desc' }
      return isHead ? getDepartmentAirtelCalls(query, user?.departmentType ?? 'SALES_DEPARTMENT') : getMyAirtelCalls(query)
    },
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  return (
    <Card title="Call log" note="Calls made through Airtel" aside={<button type="button" className="sp-toggle sp-link" onClick={onAll}>See all calls</button>}>
      {!data ? <Waiting error={error} onRetry={() => void refetch()} /> : (
        <>
          <Table rows={data.data ?? []} cols={COLS} rowKey={(call) => String(call.id)} empty="No Airtel calls in these dates" hint="Calls come here by themselves when a lead is called with the call button." />
          <Pager page={page} size={6} total={data.totalElements ?? 0} onPage={setPage} />
        </>
      )}
    </Card>
  )
}
