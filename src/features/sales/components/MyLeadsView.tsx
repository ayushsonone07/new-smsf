import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { isAuditRunning } from '../../../api/sales-audit.api'
import { fetchMyLeads, type MyLead, type MyLeadsList } from '../../../api/my-leads.api'
import { fetchMyMonth } from '../../../api/sales-reports.api'
import { Kpi, KpiRow } from '../../../components/dash/Dash'
import { fmt } from '../../../components/dash/format'
import { LISTS, daysSince, formatDue, leadTitle } from '../utils/myLeads'
import { average, percent, rupees, share } from '../utils/salesReports'
import { lateText } from '../utils/pipeline'
import { Choice, Empty, Page, Pager, SearchBox, Seg, StatusBadge, Waiting } from '../pipeline/parts'
import { LeadDetail, MyLeadPanel, type LeadActions } from './MyLeadPanel'
import { AuditStatusBadge } from './SalesAuditResult'
import { UpdateLeadStatusModal } from './UpdateLeadStatusModal'
import { usePoll } from '../../../app/realtime/usePoll'

const EMPTY: Partial<Record<MyLeadsList, string>> = {
  TODAY: 'Nothing left for today.',
  LATE: 'No late calls or meetings.',
  STUCK: 'No lead is stuck.',
}

/** The lists with a button of their own; the others are in the menu beside them. */
const MAIN: MyLeadsList[] = ['TODAY', 'PENDING', 'LATE', 'ALL']
const MAIN_LABEL: Partial<Record<MyLeadsList, string>> = { TODAY: 'Call today' }

const WIDE = '(min-width: 1024px)'

/** Room for the list and one lead side by side. */
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE).matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.(WIDE)
    if (!query) return
    const change = () => setWide(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return wide
}

function LeadLine({ lead, active, onOpen }: { lead: MyLead; active: boolean; onOpen: () => void }) {
  const title = leadTitle(lead)
  return (
    <li>
      <button type="button" className={`sp-lead${active ? ' is-on' : ''}`} aria-current={active || undefined} aria-label={title} onClick={onOpen}>
        <b>{title}</b>
        <span><StatusBadge status={lead.status} /></span>
        <small>{[lead.businessName !== title && lead.businessName, lead.city].filter(Boolean).join(', ') || lead.leadType || ' '}</small>
        <small className={lead.late ? 'is-late' : undefined}>
          {lead.late ? lateText(lead.followUpAt) : lead.followUpAt ? formatDue(lead.followUpAt) : lead.stuck ? `Stuck for ${daysSince(lead.statusSince)}` : daysSince(lead.statusSince)}
        </small>
        {lead.audit && <small><AuditStatusBadge audit={lead.audit} /></small>}
      </button>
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

/** An agent's own leads: what to do today first, with everything about one lead beside the list. */
export function MyLeadsView({ onAddLead, ...actions }: LeadActions & { onAddLead?: () => void } = {}) {
  const wide = useWide()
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

  const runningMs = usePoll(10_000, 60_000)
  const idleMs = usePoll(60_000)
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['my-leads', 'list', view, search, page],
    queryFn: () => fetchMyLeads({ view, search, page }),
    placeholderData: keepPreviousData,
    // A call becomes late while the page is open.
    refetchInterval: (query) => (query.state.data?.leads.some((lead) => isAuditRunning(lead.audit)) ? runningMs : idleMs),
  })
  const show = (next: MyLeadsList) => {
    setView(next)
    setPage(0)
    setOpen(null)
  }
  // The rest of the list stays in use while a lead is open, also after a save moves that lead out of it.
  const current = open ?? (wide ? data?.leads[0] : undefined)
  const detail = current && {
    lead: current, myPhone: data?.myPhone, onSaved: setOpen, onSaleWon: () => setWinning(current), ...actions,
  }

  return (
    <Page
      loading={isFetching && Boolean(data)}
      actions={onAddLead && <button type="button" className="sp-btn is-primary" onClick={onAddLead}><Plus size={16} /> Add Lead</button>}
    >
      <div className="mb-4"><MonthRow /></div>
      <div className="sp-tools">
        <Seg<MyLeadsList>
          label="Lists" value={view} onChange={show}
          options={MAIN.map((id) => ({ value: id, label: MAIN_LABEL[id] ?? LISTS.find((list) => list.id === id)!.label, count: data?.counts[id] }))}
        />
        <Choice
          label="Other lists" all="Other lists" value={MAIN.includes(view) ? '' : view} onChange={(next) => show((next || 'TODAY') as MyLeadsList)}
          options={LISTS.filter(({ id }) => !MAIN.includes(id)).map(({ id, label }) => ({ value: id, label: data ? `${label} (${fmt(data.counts[id])})` : label }))}
        />
        <SearchBox label="Name, business, phone or city" value={typed} onChange={setTyped} />
      </div>

      <div className="sp-split">
        <div className="sp-leads">
          {!data ? <Waiting error={error} onRetry={() => void refetch()} />
            : data.leads.length === 0 ? <Empty title={search ? 'No lead matches this search in this list.' : EMPTY[view] ?? 'No leads here.'} />
              : <ul>{data.leads.map((lead) => <LeadLine key={lead.leadId} lead={lead} active={wide && lead.leadId === current?.leadId} onOpen={() => setOpen(lead)} />)}</ul>}
          {data && data.total > data.size && <Pager page={page} size={data.size} total={data.total} onPage={(next) => { setPage(next); setOpen(null) }} />}
        </div>
        {wide && detail && (
          <article className="sp-detail" key={detail.lead.leadId} aria-label={leadTitle(detail.lead)}>
            <h2 style={{ fontSize: 20 }}>{leadTitle(detail.lead)}</h2>
            <p style={{ color: 'var(--sp-soft)', marginBottom: 12 }}>{[detail.lead.businessName, detail.lead.city].filter(Boolean).join(', ')}</p>
            <LeadDetail {...detail} />
          </article>
        )}
      </div>

      {/* Its own copy of the lead: after a save the lead can leave the list behind it. */}
      {!wide && detail && !winning && <MyLeadPanel key={detail.lead.leadId} {...detail} onClose={() => setOpen(null)} />}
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
    </Page>
  )
}
