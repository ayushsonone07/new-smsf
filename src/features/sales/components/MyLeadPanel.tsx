import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Phone } from 'lucide-react'
import { updateLeadStatus } from '../../../api/leads.api'
import { fetchLeadHistory, type MyLead, type MyLeadStatus } from '../../../api/my-leads.api'
import { formatLeadPrice, webinarText } from '../utils/leadImport'
import { STATUS_LABEL, formatDue, leadTitle, needsDate, statusLabel, toServerTime } from '../utils/myLeads'
import { formatAuditTime } from '../utils/salesAudit'
import { AuditDialog } from './AuditDialog'
import { LeadCallAudits } from './LeadCallAudits'

const FIELD =
  'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-slate-100 pt-4">
      <h4 className="mb-3 text-sm font-bold text-slate-900">{title}</h4>
      {children}
    </section>
  )
}

function Facts({ lead }: { lead: MyLead }) {
  const facts: Array<[string, string | null | undefined]> = [
    ['Business', lead.businessName],
    ['City', lead.city],
    ['Email', lead.email],
    ['Category', lead.category],
    ['Lead type', lead.leadType],
    ['Funnel', lead.funnelType],
    ['Lead price', formatLeadPrice(lead.leadPrice)],
    ['Group', lead.leadGroup],
    ['Webinar', webinarText(lead)],
    ['Interested in', lead.interest],
  ]
  return (
    <div className="space-y-3">
      {lead.contact && (
        <a
          href={`tel:${lead.contact}`}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
        >
          <Phone className="h-3.5 w-3.5" /> {lead.contact}
        </a>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
        {facts.filter(([, value]) => value?.trim()).map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-slate-500">{name}</dt>
            <dd className="break-words font-semibold text-slate-800">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function UpdateForm({
  lead,
  onSaved,
  onSaleWon,
}: {
  lead: MyLead
  onSaved: (lead: MyLead) => void
  onSaleWon: () => void
}) {
  const queryClient = useQueryClient()
  const savedDate = lead.followUpAt?.slice(0, 16) ?? ''
  const [status, setStatus] = useState<MyLeadStatus>(lead.status)
  const [date, setDate] = useState(savedDate)
  const [remark, setRemark] = useState('')
  const dated = needsDate(status)
  const changed = status !== lead.status || remark.trim() !== '' || (dated && date !== savedDate)

  const save = useMutation({
    mutationFn: () =>
      updateLeadStatus({
        leadId: lead.leadId,
        oldStatus: lead.status,
        newLeadStatus: status,
        description: remark.trim() || undefined,
        nextDate: dated ? toServerTime(date) : undefined,
      }),
    onSuccess: () => {
      onSaved({
        ...lead,
        status,
        followUpAt: dated ? toServerTime(date) : null,
        remark: remark.trim() || lead.remark,
      })
      setRemark('')
      void queryClient.invalidateQueries({ queryKey: ['my-leads'] })
    },
  })

  // A won sale registers the customer, so saving it again from here could register them twice.
  if (lead.status === 'DONE') {
    return <p className="text-xs text-slate-600">This sale is won, and the customer is registered.</p>
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (status === 'DONE') onSaleWon()
        else save.mutate()
      }}
      className="space-y-3 text-xs font-semibold text-slate-700"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as MyLeadStatus)}
            className={FIELD}
          >
            {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {dated && (
          <label className="block">
            {status === 'FOLLOW_UP' ? 'Call again at' : 'Meeting at'}
            <input
              type="datetime-local"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={FIELD}
            />
          </label>
        )}
      </div>
      {status !== 'DONE' && (
        <label className="block">
          Remark
          <textarea
            rows={2}
            maxLength={2000}
            value={remark}
            onChange={(event) => setRemark(event.target.value)}
            placeholder="What did the customer say?"
            className={FIELD}
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!changed || save.isPending}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {status === 'DONE' ? 'Enter sale details' : 'Save'}
        </button>
        {save.isSuccess && !changed && <span role="status" className="font-normal text-emerald-700">Saved.</span>}
        {save.error && <span role="alert" className="font-normal text-rose-600">{(save.error as Error).message}</span>}
      </div>
    </form>
  )
}

function History({ leadId }: { leadId: string }) {
  const { data, error } = useQuery({
    queryKey: ['my-leads', 'history', leadId],
    queryFn: () => fetchLeadHistory(leadId),
  })
  if (error) return <p role="alert" className="text-xs text-rose-600">{(error as Error).message}</p>
  if (!data) return <p className="text-xs text-slate-500">Loading...</p>
  if (data.length === 0) return <p className="text-xs text-slate-500">Nothing has been recorded yet.</p>
  return (
    <ol className="space-y-3">
      {data.map((item) => (
        <li key={`${item.at}-${item.newStatus}`} className="border-l-2 border-slate-200 pl-3 text-xs">
          <p className="text-slate-500">
            <b className="text-slate-800">{statusLabel(item.newStatus)}</b> · {formatAuditTime(item.at)}
            {item.by && ` · ${item.by}`}
          </p>
          {item.remark && <p className="mt-0.5 whitespace-pre-line break-words text-slate-700">{item.remark}</p>}
        </li>
      ))}
    </ol>
  )
}

/** Everything an agent does with one lead, in one place. */
export function MyLeadPanel({
  lead,
  onSaved,
  onSaleWon,
  onClose,
}: {
  lead: MyLead
  onSaved: (lead: MyLead) => void
  onSaleWon: () => void
  onClose: () => void
}) {
  return (
    <AuditDialog
      title={leadTitle(lead)}
      subtitle={`${STATUS_LABEL[lead.status]}${lead.followUpAt ? ` · ${formatDue(lead.followUpAt)}` : ''}`}
      onClose={onClose}
    >
      <Facts lead={lead} />
      <Section title="Update">
        <UpdateForm lead={lead} onSaved={onSaved} onSaleWon={onSaleWon} />
      </Section>
      <Section title="Call audit"><LeadCallAudits leadId={lead.leadId} /></Section>
      <Section title="History"><History leadId={lead.leadId} /></Section>
    </AuditDialog>
  )
}
