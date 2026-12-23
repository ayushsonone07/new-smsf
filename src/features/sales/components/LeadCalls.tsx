import { CallScore } from '../../departments/pages/airtel/CallCheck'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Phone, Play } from 'lucide-react'
import { getDepartmentAirtelCalls, getMyAirtelCalls, initiateAirtelClickToCall, useAirtelCallCooldown } from '../../../api/airtel.api'
import type { MyLead } from '../../../api/my-leads.api'
import { callResult, leadTitle } from '../utils/myLeads'
import { formatAuditTime } from '../utils/salesAudit'

type Callable = Pick<MyLead, 'ownerName' | 'businessName' | 'contact'>

/** Calls through Airtel: the agent's phone rings first, then the customer's. Recorded, unlike a call from the phone itself. */
export function useLeadCall(myPhone?: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (lead: Callable) => {
      const result = await initiateAirtelClickToCall(lead.contact ?? '', {
        contextType: 'DEPARTMENT',
        customerName: leadTitle(lead),
        fromNumberOverride: myPhone ?? undefined,
      })
      if (result?.success === false) throw new Error(result.message || 'The call could not be started.')
    },
    onSuccess: (_, lead) => queryClient.invalidateQueries({ queryKey: ['my-leads', 'calls', lead.contact] }),
  })
}

export function LeadCallButton({ lead, myPhone }: { lead: Callable; myPhone?: string | null }) {
  const wait = useAirtelCallCooldown()
  const call = useLeadCall(myPhone)
  return (
    <div className="space-y-1 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          disabled={call.isPending || wait > 0}
          onClick={() => call.mutate(lead)}
          aria-label={`Call ${leadTitle(lead)}`}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {call.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Phone className="h-3.5 w-3.5" />}
          {call.isPending ? 'Calling…' : wait > 0 ? `Wait ${wait}s` : 'Call'}
        </button>
        <a href={`tel:${lead.contact}`} className="font-semibold text-slate-700 hover:text-blue-700">{lead.contact}</a>
      </div>
      {call.isSuccess && wait > 0 && <p role="status" className="text-emerald-700">Your phone will ring first.</p>}
      {call.error && <p role="alert" className="text-rose-600">{call.error.message}</p>}
    </div>
  )
}

/** The Airtel calls with this customer, newest first: an agent's own, or those of a whole department. */
export function LeadCalls({ contact, department }: { contact: string; department?: string }) {
  const { data, error } = useQuery({
    queryKey: ['my-leads', 'calls', contact, department],
    queryFn: () => {
      const query = { search: contact.replace(/\D/g, '').slice(-10), size: 10, sortDir: 'desc' }
      return department ? getDepartmentAirtelCalls(query, department) : getMyAirtelCalls(query)
    },
    retry: false,
    // Airtel tells how a call went only after it has ended.
    refetchInterval: 30_000,
  })
  if (error) return <p role="alert" className="text-xs text-rose-600">The calls could not be loaded.</p>
  if (!data) return <p className="text-xs text-slate-500">Loading...</p>
  const calls = data.data ?? []
  if (calls.length === 0) return <p className="text-xs text-slate-500">No Airtel calls yet.</p>
  return (
    <ul className="space-y-1.5 text-xs">
      {calls.map((call) => (
        <li key={call.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="mr-auto">
            <b className="text-slate-800">{callResult(call)}</b>
            {department && call.callerName && <span className="text-slate-500"> · {call.callerName}</span>}
          </span>
          <span className="text-slate-500">{call.callTimestamp || call.createdAt ? formatAuditTime(call.callTimestamp ?? call.createdAt!) : ''}</span>
          {call.analysisStatus && <CallScore call={call} />}
          {call.hasRecording && call.recordingUrl && (
            <a href={call.recordingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">
              <Play className="h-3.5 w-3.5" /> Recording
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}
