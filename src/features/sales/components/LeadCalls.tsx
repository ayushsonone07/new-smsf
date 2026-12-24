import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Play } from 'lucide-react'
import { getLeadCalls, initiateAirtelClickToCall, useAirtelCallCooldown } from '../../../api/airtel.api'
import type { MyLead } from '../../../api/my-leads.api'
import { CallCheck, CallScore, isWaiting } from '../../departments/pages/airtel/CallCheck'
import { Badge } from '../pipeline/parts'
import { formatDue, leadCall, leadTitle } from '../utils/myLeads'
import './Proposal.css'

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

const STEP = 10

/** Every Airtel call with this lead, newest first: incoming and outgoing, with the result, the recording and the check. */
export function LeadCalls({ leadId, contact }: { leadId: string; contact: string }) {
  const [size, setSize] = useState(STEP)
  const [open, setOpen] = useState<number | null>(null)
  const { data, error } = useQuery({
    queryKey: ['my-leads', 'calls', contact, leadId, size],
    queryFn: () => getLeadCalls(leadId, size),
    placeholderData: (previous) => previous,
    retry: false,
    // Airtel tells how a call went only after it has ended.
    refetchInterval: 30_000,
  })
  if (error) return <p role="alert" className="text-xs text-rose-600">The calls could not be loaded.</p>
  if (!data) return <p className="text-xs text-slate-500">Loading...</p>
  const calls = data.data
  if (calls.length === 0) return <p className="text-xs text-slate-500">No Airtel calls yet.</p>
  return (
    <>
      <ul className="calls">
        {calls.map((call) => {
          const { incoming, result, tone, talked, person, at } = leadCall(call, contact)
          const missed = result === 'Missed call'
          const Way = missed ? PhoneMissed : incoming ? PhoneIncoming : PhoneOutgoing
          const hasReport = Boolean(call.analysisStatus || call.hasRecording)
          return (
            <li key={call.id}>
              <div className="calls-line">
                <span className={`calls-way${missed ? ' is-missed' : ''}`}><Way size={15} aria-hidden="true" /> {incoming ? 'Inbound' : 'Outbound'}</span>
                <Badge tone={tone}>{result}</Badge>
                {talked && <span>{talked}</span>}
                {call.analysisStatus === 'DONE' || isWaiting(call.analysisStatus) ? <CallScore call={call} />
                  : result === 'Connected' && call.hasRecording && <span className="calls-none">No score yet</span>}
                <span className="calls-end">
                  {call.hasRecording && call.recordingUrl && (
                    <a href={call.recordingUrl} target="_blank" rel="noreferrer" className="lt-link"><Play size={14} /> Recording</a>
                  )}
                  {hasReport && (
                    <button type="button" className="lt-link" aria-expanded={open === call.id} onClick={() => setOpen(open === call.id ? null : call.id)}>
                      {open === call.id ? 'Hide report' : 'Report'}
                    </button>
                  )}
                </span>
                <small>{[at && formatDue(at), person].filter(Boolean).join(' · ')}</small>
              </div>
              {open === call.id && <CallCheck callId={call.id} hasRecording={Boolean(call.hasRecording)} leadId={leadId} />}
            </li>
          )
        })}
      </ul>
      {data.totalElements > calls.length && (
        <button type="button" className="lt-link" onClick={() => setSize(size + STEP)}>Show more ({data.totalElements - calls.length} older)</button>
      )}
    </>
  )
}
