import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Loader2 } from 'lucide-react'
import { fetchLeadAudits, isAuditRunning, submitTranscript } from '../../../api/sales-audit.api'
import { formatAuditTime } from '../utils/salesAudit'
import { AuditDialog } from './AuditDialog'
import { AuditStatusBadge, SalesAuditResult } from './SalesAuditResult'

const MIN_LENGTH = 100
const MAX_LENGTH = 60_000

/** Add a call transcript to a lead, and read the results of the calls already added. */
export function SalesAuditModal({
  leadId,
  leadName,
  onClose,
}: {
  leadId: string
  leadName: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [transcript, setTranscript] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)
  const length = transcript.trim().length

  const { data: audits, error } = useQuery({
    queryKey: ['sales-audit', 'lead', leadId],
    queryFn: () => fetchLeadAudits(leadId),
    refetchInterval: (query) => (query.state.data?.some(isAuditRunning) ? 5000 : false),
  })
  const submit = useMutation({
    mutationFn: () => submitTranscript(leadId, transcript.trim()),
    onSuccess: (audit) => {
      setTranscript('')
      setOpenId(audit.id)
      void queryClient.invalidateQueries({ queryKey: ['sales-audit'] })
    },
  })

  return (
    <AuditDialog title="Call transcript" subtitle={leadName} onClose={onClose}>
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

      {error && <p role="alert" className="text-xs text-rose-600">{(error as Error).message}</p>}
      {audits && audits.length > 0 && (
        <section aria-label="Audited calls" className="space-y-2">
          <h4 className="text-sm font-bold text-slate-900">Audited calls</h4>
          {audits.map((audit) => {
            const open = openId === audit.id
            return (
              <div key={audit.id} className="rounded-xl border border-slate-200">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : audit.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-xs hover:bg-slate-50"
                >
                  <span className="text-slate-600">{formatAuditTime(audit.createdAt)}</span>
                  <AuditStatusBadge audit={audit} />
                </button>
                {open && (
                  <div className="border-t border-slate-100 p-4">
                    <SalesAuditResult auditId={audit.id} />
                  </div>
                )}
              </div>
            )
          })}
        </section>
      )}
    </AuditDialog>
  )
}
