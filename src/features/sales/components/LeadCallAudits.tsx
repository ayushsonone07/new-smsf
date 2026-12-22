import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ChevronDown, Loader2 } from 'lucide-react'
import { fetchLeadAudits, submitTranscript, type SalesAuditRow } from '../../../api/sales-audit.api'
import { formatAuditTime } from '../utils/salesAudit'
import { AuditStatusBadge, SalesAuditResult } from './SalesAuditResult'

const MIN_LENGTH = 100
const MAX_LENGTH = 60_000

function TranscriptForm({ leadId }: { leadId: string }) {
  const queryClient = useQueryClient()
  const [transcript, setTranscript] = useState('')
  const length = transcript.trim().length
  const submit = useMutation({
    mutationFn: () => submitTranscript(leadId, transcript.trim()),
    onSuccess: (audit) => {
      setTranscript('')
      queryClient.setQueryData<SalesAuditRow[]>(['sales-audit', 'lead', leadId], (rows) => [audit, ...(rows ?? [])])
      void queryClient.invalidateQueries({ queryKey: ['sales-audit'] })
      void queryClient.invalidateQueries({ queryKey: ['my-leads'] })
    },
  })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit.mutate()
      }}
    >
      <label htmlFor="sales-audit-transcript" className="text-xs font-semibold text-slate-700">
        Paste the full conversation with the customer
      </label>
      <textarea
        id="sales-audit-transcript"
        value={transcript}
        maxLength={MAX_LENGTH}
        onChange={(event) => setTranscript(event.target.value)}
        rows={8}
        placeholder={'Agent: Good morning, main MBG Card se bol raha hoon...\nCustomer: Haan, boliye...'}
        className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          {length < MIN_LENGTH
            ? `At least ${MIN_LENGTH} characters (${length} now)`
            : `${length.toLocaleString('en-IN')} characters`}
        </span>
        <button
          type="submit"
          disabled={length < MIN_LENGTH || submit.isPending}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submit.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Submit
        </button>
      </div>
      {submit.error && (
        <p role="alert" className="mt-2 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {(submit.error as Error).message}
        </p>
      )}
    </form>
  )
}

/** One call of several: a line that opens to the full result. */
function CallRow({ audit, startOpen }: { audit: SalesAuditRow; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  return (
    <li className="rounded-xl border border-slate-200">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs text-slate-700"
      >
        <span>
          <b>{audit.fromRecording ? 'Phone call' : 'Added transcript'}</b> · {formatAuditTime(audit.createdAt)}
        </span>
        <span className="flex items-center gap-2">
          <AuditStatusBadge audit={audit} />
          <ChevronDown className={`h-4 w-4 text-slate-400 ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && <div className="border-t border-slate-100 p-3.5"><SalesAuditResult auditId={audit.id} /></div>}
    </li>
  )
}

/**
 * The calls of one lead. A transcript can be added by hand once; after that only its result is shown.
 * Calls written down from a recording do not use up that one.
 */
export function LeadCallAudits({ leadId }: { leadId: string }) {
  const [adding, setAdding] = useState(false)
  const { data: audits, error } = useQuery({
    queryKey: ['sales-audit', 'lead', leadId],
    queryFn: () => fetchLeadAudits(leadId),
  })

  if (!audits) {
    return error ? (
      <p role="alert" className="text-xs text-rose-600">{(error as Error).message}</p>
    ) : (
      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
      </p>
    )
  }
  if (audits.length === 0) return <TranscriptForm leadId={leadId} />

  const canAdd = audits.every((audit) => audit.fromRecording)
  return (
    <div className="space-y-3">
      {audits.length === 1 ? (
        <SalesAuditResult auditId={audits[0].id} />
      ) : (
        <ul className="space-y-2">
          {audits.map((audit, index) => <CallRow key={audit.id} audit={audit} startOpen={index === 0} />)}
        </ul>
      )}
      {canAdd && (adding ? (
        <TranscriptForm leadId={leadId} />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline"
        >
          Add meeting transcript
        </button>
      ))}
    </div>
  )
}
