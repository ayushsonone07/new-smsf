import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ChevronDown, Loader2, Upload } from 'lucide-react'
import { fetchAuditSetup, fetchLeadAudits, submitTranscript, writeDownVoice, type SalesAuditRow } from '../../../api/sales-audit.api'
import { cleanTranscript, formatAuditTime } from '../utils/salesAudit'
import { AuditStatusBadge, SalesAuditResult } from './SalesAuditResult'

const MIN_LENGTH = 100
const MAX_LENGTH = 60_000

const TEXT_FILE = /\.(txt|vtt|srt)$/i

function TranscriptForm({ leadId }: { leadId: string }) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [transcript, setTranscript] = useState('')
  const length = transcript.trim().length
  const { data: setup } = useQuery({ queryKey: ['sales-audit', 'setup'], queryFn: fetchAuditSetup, retry: false })
  const read = useMutation({
    mutationFn: async (file: File) =>
      cleanTranscript(TEXT_FILE.test(file.name) ? await file.text() : await writeDownVoice(leadId, file)).slice(0, MAX_LENGTH),
    onSuccess: setTranscript,
  })
  const submit = useMutation({
    mutationFn: () => submitTranscript(leadId, transcript.trim(), true),
    onSuccess: (audit) => {
      setTranscript('')
      queryClient.setQueryData<SalesAuditRow[]>(['sales-audit', 'lead', leadId], (rows) => [audit, ...(rows ?? [])])
      void queryClient.invalidateQueries({ queryKey: ['sales-audit'] })
      void queryClient.invalidateQueries({ queryKey: ['my-leads'] })
    },
  })
  const busy = submit.isPending || read.isPending
  const error = (submit.error ?? read.error) as Error | null

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit.mutate()
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="sales-audit-transcript" className="text-xs font-semibold text-slate-700">
          Everything that was said in the meeting
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          {read.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {read.isPending ? 'Reading, this can take a minute' : setup?.voice ? 'Voice or text file' : 'Text file'}
        </button>
        <input
          ref={input}
          type="file"
          aria-label="Voice or text file"
          accept={`.txt,.vtt,.srt${setup?.voice ? ',.mp3,.m4a,.wav,.ogg,.webm,.mp4,.flac' : ''}`}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            submit.reset()
            read.mutate(file)
          }}
        />
      </div>
      <textarea
        id="sales-audit-transcript"
        value={transcript}
        maxLength={MAX_LENGTH}
        onChange={(event) => setTranscript(event.target.value)}
        rows={8}
        placeholder={'Agent: Good morning, main MBG Card se bol raha hoon...\nCustomer: Haan, boliye...'}
        className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          {length < MIN_LENGTH
            ? `At least ${MIN_LENGTH} characters (${length} now)`
            : `${length.toLocaleString('en-IN')} characters. Read it once, then submit.`}
        </span>
        <button
          type="submit"
          disabled={length < MIN_LENGTH || busy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submit.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Submit
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error.message}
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
          <b>{audit.fromRecording ? 'Phone recording' : audit.meeting ? 'Meeting' : 'Phone call'}</b> · {formatAuditTime(audit.createdAt)}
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
 * The meeting of one lead, and calls checked earlier. Only the text of one meeting is added by hand: phone calls are
 * checked from their recording.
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

  return (
    <div className="space-y-3">
      {audits.length === 1 ? (
        <SalesAuditResult auditId={audits[0].id} />
      ) : (
        <ul className="space-y-2">
          {audits.map((audit, index) => <CallRow key={audit.id} audit={audit} startOpen={index === 0} />)}
        </ul>
      )}
      {!audits.some((audit) => audit.meeting) && (adding ? (
        <TranscriptForm leadId={leadId} />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline"
        >
          Add the meeting transcript
        </button>
      ))}
    </div>
  )
}
