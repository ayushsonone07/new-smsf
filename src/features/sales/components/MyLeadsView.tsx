import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Phone, Search } from 'lucide-react'
import { isAuditRunning } from '../../../api/sales-audit.api'
import { fetchMyLeads, type MyLead, type MyLeadsList } from '../../../api/my-leads.api'
import { fetchMyMonth } from '../../../api/sales-reports.api'
import { Kpi, KpiRow } from '../../../components/dash/Dash'
import { fmt } from '../../../components/dash/format'
import { formatLeadPrice } from '../utils/leadImport'
import { LISTS, STATUS_LABEL, daysSince, formatDue, leadTitle } from '../utils/myLeads'
import { average, percent, rupees, share } from '../utils/salesReports'
import { MyLeadPanel } from './MyLeadPanel'
import { AuditStatusBadge } from './SalesAuditResult'
import { UpdateLeadStatusModal } from './UpdateLeadStatusModal'

const EMPTY: Partial<Record<MyLeadsList, string>> = {
  TODAY: 'Nothing left for today.',
  LATE: 'No late calls or meetings.',
  STUCK: 'No lead is stuck.',
}

function LeadCard({ lead, onOpen }: { lead: MyLead; onOpen: () => void }) {
  const details = [lead.city, lead.leadType, formatLeadPrice(lead.leadPrice), lead.leadGroup].filter(Boolean)
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4 text-xs sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="max-w-full cursor-pointer truncate text-left text-sm font-semibold text-blue-700 hover:underline"
        >
          {leadTitle(lead)}
        </button>
        {details.length > 0 && <p className="mt-0.5 text-slate-500">{details.join(' · ')}</p>}
        {lead.remark && <p className="mt-1 line-clamp-2 break-words text-slate-700">{lead.remark}</p>}
      </div>
      <div className="w-full sm:w-44">
        <p className="font-semibold text-slate-800">{STATUS_LABEL[lead.status]}</p>
        {lead.followUpAt ? (
          <p className={lead.late ? 'font-semibold text-rose-600' : 'text-slate-600'}>
            {lead.late && 'Late: '}{formatDue(lead.followUpAt)}
          </p>
        ) : (
          <p className={lead.stuck ? 'font-semibold text-amber-700' : 'text-slate-500'}>
            {lead.stuck ? 'Stuck for' : 'Since:'} {daysSince(lead.statusSince)}
          </p>
        )}
      </div>
      <div className="w-24">
        {lead.audit ? <AuditStatusBadge audit={lead.audit} /> : <span className="text-slate-400">No audit</span>}
      </div>
      {lead.contact && (
        <a
          href={`tel:${lead.contact}`}
          aria-label={`Call ${leadTitle(lead)}`}
          className="ml-auto inline-flex w-32 items-center gap-1.5 font-semibold text-slate-700 hover:text-blue-700"
        >
          <Phone className="h-3.5 w-3.5 shrink-0" /> {lead.contact}
        </a>
      )}
    </li>
  )
}

function MonthRow() {
  // Extra information: when it cannot be loaded, the leads below still work.
  const { data } = useQuery({ queryKey: ['my-leads', 'month'], queryFn: fetchMyMonth })
  if (!data) return null
  const done = share(data.revenue, data.target)
  return (
    <KpiRow>
      <Kpi
        label="Revenue this month"
        value={rupees(data.revenue)}
        tone="done"
        percent={data.target ? done : undefined}
        note={data.target ? <><b>{percent(done)}</b> of {rupees(data.target)}</> : 'No target set'}
      />
      <Kpi label="Sales this month" value={fmt(data.sales)} note={<>Average {rupees(average(data.revenue, data.priced))}</>} />
      <Kpi
        label="Conversion"
        value={percent(share(data.totalWon, data.totalLeads))}
        note={<><b>{fmt(data.totalWon)}</b> won of {fmt(data.totalLeads)} leads</>}
      />
    </KpiRow>
  )
}

/** An agent's own leads: what to do today first, and everything about one lead behind its name. */
export function MyLeadsView() {
  const queryClient = useQueryClient()
  const [view, setView] = useState<MyLeadsList>('TODAY')
  const [page, setPage] = useState(0)
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<MyLead | null>(null)
  const [winning, setWinning] = useState<MyLead | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(typed.trim())
      setPage(0)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [typed])

  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['my-leads', 'list', view, search, page],
    queryFn: () => fetchMyLeads({ view, search, page }),
    placeholderData: keepPreviousData,
    // A call becomes late while the page is open.
    refetchInterval: (query) => (query.state.data?.leads.some((lead) => isAuditRunning(lead.audit)) ? 10_000 : 60_000),
  })
  const pages = data ? Math.ceil(data.total / data.size) : 0

  return (
    <div className="space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          My leads {isFetching && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        </h2>
        <div className="relative w-72 max-w-full">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search my leads"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Name, business, phone or city"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <MonthRow />

      <div role="group" aria-label="Lists" className="flex flex-wrap gap-2">
        {LISTS.map(({ id, label }) => {
          const count = data?.counts[id]
          return (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => {
                setView(id)
                setPage(0)
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                view === id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : id === 'LATE' && count
                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label} {count !== undefined && <span className="tabular-nums">({count})</span>}
            </button>
          )
        })}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {error ? (
          <p role="alert" className="flex flex-wrap items-center gap-3 p-6 text-xs text-rose-600">
            {(error as Error).message}
            <button type="button" onClick={() => void refetch()} className="cursor-pointer font-semibold text-blue-600 hover:underline">
              Try again
            </button>
          </p>
        ) : !data ? (
          <p className="p-6 text-xs text-slate-500">Loading...</p>
        ) : data.leads.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">
            {search ? 'No lead matches this search in this list.' : EMPTY[view] ?? 'No leads here.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.leads.map((lead) => <LeadCard key={lead.leadId} lead={lead} onOpen={() => setOpen(lead)} />)}
          </ul>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-3 text-xs text-slate-600">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
              className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <span>Page {page + 1} of {pages}</span>
            <button
              type="button"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
              className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Its own copy of the lead: after a save the lead can leave the list behind it. */}
      {open && !winning && (
        <MyLeadPanel lead={open} onSaved={setOpen} onSaleWon={() => setWinning(open)} onClose={() => setOpen(null)} />
      )}
      {winning && (
        <UpdateLeadStatusModal
          isOpen
          leadId={winning.leadId}
          leadName={leadTitle(winning)}
          currentStatus={winning.status}
          newStatus="DONE"
          onClose={() => setWinning(null)}
          onSuccess={() => {
            setOpen(null)
            void queryClient.invalidateQueries({ queryKey: ['my-leads'] })
          }}
        />
      )}
    </div>
  )
}
