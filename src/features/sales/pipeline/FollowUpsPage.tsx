import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, CalendarClock, Hourglass } from 'lucide-react'
import { fetchLateLeads, type LateLead } from '../../../api/lead-time.api'
import { fetchMyLeads, type MyLead } from '../../../api/my-leads.api'
import { fetchPipelineLeads, type FollowUpDone, type FollowUpPerson, type PipelineLead } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { MyLeadPanel } from '../components/MyLeadPanel'
import { LeadCallButton } from '../components/LeadCalls'
import { withStatusNames } from '../components/StatusNames'
import { UpdateLeadStatusModal } from '../components/UpdateLeadStatusModal'
import { formatDue, leadTitle } from '../utils/myLeads'
import { FollowUpMeter } from './FollowUps'
import { CameBackTable, LateLeadTable } from './LateLeadTable'
import { Card, Choice, KpiTile, Page, Pager, SearchBox, StatusBadge, Table, Tabs, Waiting, type Col } from './parts'
import { followUpTotals, useFollowUps } from './useFollowUps'
import { usePoll } from '../../../app/realtime/usePoll'

type Tab = 'DUE_TODAY' | 'FROM_BEFORE' | 'LATER' | 'DONE' | 'NOT_IN_TIME' | 'CAME_BACK'

/** The bell opens the page with ?show=late or ?show=back. */
const FROM_BELL: Record<string, Tab> = { late: 'NOT_IN_TIME', back: 'CAME_BACK' }

const EMPTY: Record<Tab, string> = {
  DUE_TODAY: 'No follow-up is left for today',
  FROM_BEFORE: 'Nothing is late from the days before',
  LATER: 'No follow-up is planned for a later day',
  DONE: 'No follow-up has a result yet today',
  NOT_IN_TIME: 'Every lead is worked on in time',
  CAME_BACK: 'No lead has come back',
}

const toMyLead = (lead: PipelineLead | (LateLead & { late: boolean })): MyLead => ({
  leadId: lead.leadId, ownerName: lead.name, businessName: lead.business, contact: lead.contact, city: lead.city,
  category: lead.category, leadType: lead.type, leadGroup: lead.group, funnelType: lead.funnel, status: lead.status,
  followUpAt: lead.followUpAt, statusSince: '', createdAt: '', late: lead.late, stuck: false,
})

const lead = (row: { name?: string | null; business?: string | null; contact?: string | null }) => (
  <><b>{row.business || row.name || row.contact || 'No name'}</b><small>{row.business && row.name}</small></>
)

/** Whom to follow up today, and what is done: the own ones, and for a manager those of each person. */
export const FollowUpsPage = withStatusNames(function FollowUpsPage() {
  const client = useQueryClient()
  const [tab, setTab] = useState<Tab>(() => FROM_BELL[new URLSearchParams(window.location.search).get('show') ?? ''] ?? 'DUE_TODAY')
  const [agent, setAgent] = useState('')
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<MyLead | null>(null)
  const [winning, setWinning] = useState<MyLead | null>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(typed.trim()); setPage(0) }, 350)
    return () => window.clearTimeout(timer)
  }, [typed])

  const today = useFollowUps()
  const own = today.data?.scope === 'OWN'
  const { data: mine } = useQuery({
    queryKey: ['my-leads', 'list', 'TODAY', '', 0], queryFn: () => fetchMyLeads({ view: 'TODAY', search: '', page: 0 }), enabled: own,
  })
  const inTime = useQuery({ queryKey: ['lead-time', 'late'], queryFn: fetchLateLeads, retry: false, refetchInterval: usePoll(60_000) })
  const paged = tab === 'DUE_TODAY' || tab === 'FROM_BEFORE' || tab === 'LATER'
  const list = { view: paged ? tab : 'DUE_TODAY' as const, search, agent, page, size: 25 }
  const leads = useQuery({
    queryKey: ['sales-reports', 'leads', list],
    queryFn: () => fetchPipelineLeads(list),
    enabled: paged,
    placeholderData: keepPreviousData,
    refetchInterval: usePoll(60_000),
  })
  const again = () => {
    void client.invalidateQueries({ queryKey: ['sales-reports'] })
    void client.invalidateQueries({ queryKey: ['my-leads'] })
    void client.invalidateQueries({ queryKey: ['lead-time', 'late'] })
  }

  const people = useMemo(() => today.data?.people ?? [], [today.data])
  const totals = followUpTotals(agent ? people.filter((row) => row.email === agent) : people)
  const matches = (row: FollowUpDone | LateLead) => (!agent || row.agentEmail.toLowerCase() === agent.toLowerCase())
    && (!search || [row.name, row.business, row.contact].some((text) => text?.toLowerCase().includes(search.toLowerCase())))
  const done = (today.data?.done ?? []).filter(matches)
  const notInTime = (inTime.data?.rows ?? []).filter(matches)
  const cameBack = (inTime.data?.back ?? []).filter(matches)
  const known = new Set(people.map((row) => row.email.toLowerCase()))
  const choices = new Map([
    ...people.map((row) => [row.email, row.name] as const),
    ...[...(inTime.data?.rows ?? []), ...(inTime.data?.back ?? [])].filter((row) => !known.has(row.agentEmail.toLowerCase())).map((row) => [row.agentEmail, row.agent] as const),
  ])

  const show = (next: Tab) => { setTab(next); setPage(0) }
  const choose = (email: string) => { setAgent(email); setPage(0) }

  const personCols: Array<Col<FollowUpPerson>> = [
    {
      key: 'name', label: 'Person', sort: (row) => row.name,
      cell: (row) => <><button type="button" className="sp-link" onClick={() => choose(row.email)}>{row.name}</button><small>{row.office}</small></>,
    },
    { key: 'today', label: 'Today', num: true, sort: (row) => row.left + row.done, cell: (row) => <b>{fmt(row.left + row.done)}</b> },
    { key: 'done', label: 'Done', num: true, sort: (row) => row.done, cell: (row) => fmt(row.done) },
    { key: 'left', label: 'Still to do', num: true, sort: (row) => row.left, cell: (row) => fmt(row.left) },
    { key: 'late', label: 'Late from before', num: true, sort: (row) => row.late, cell: (row) => <span className={row.late ? 'is-late' : undefined}>{fmt(row.late)}</span> },
    { key: 'share', label: 'Progress', cell: (row) => <FollowUpMeter row={row} /> },
  ]
  const leadCols: Array<Col<PipelineLead>> = [
    { key: 'lead', label: 'Lead', cell: lead },
    {
      key: 'due', label: 'When',
      cell: (row) => <span className={row.late ? 'is-late' : undefined}>{row.followUpAt ? formatDue(row.followUpAt) : 'No date set'}</span>,
    },
    { key: 'status', label: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    ...(own ? [] : [{ key: 'agent', label: 'Our person', cell: (row: PipelineLead) => <>{row.agent}<small>{row.office}</small></> }]),
    {
      key: 'call', label: 'Call',
      cell: (row) => row.contact
        ? <LeadCallButton lead={{ ownerName: row.name, businessName: row.business, contact: row.contact }} myPhone={mine?.myPhone} /> : 'No number',
    },
    { key: 'open', label: 'Result', cell: (row) => <button type="button" className="sp-btn" onClick={() => setOpen(toMyLead(row))}>{own ? 'Write result' : 'Open'}</button> },
  ]
  const doneCols: Array<Col<FollowUpDone>> = [
    { key: 'lead', label: 'Lead', cell: lead },
    { key: 'at', label: 'Done at', sort: (row) => row.at, cell: (row) => formatDue(row.at) },
    { key: 'result', label: 'New status', cell: (row) => row.result && <StatusBadge status={row.result} /> },
    ...(own ? [] : [{ key: 'agent', label: 'Our person', sort: (row: FollowUpDone) => row.agent, cell: (row: FollowUpDone) => row.agent }]),
    { key: 'remark', label: 'Remark', cell: (row) => <span className="line-clamp-2">{row.remark || '–'}</span> },
  ]

  if (!today.data) return <Page><Card><Waiting error={today.error} onRetry={() => void today.refetch()} /></Card></Page>
  return (
    <Page loading={leads.isFetching && Boolean(leads.data)}>
      <div className="sp-kpis" style={{ ['--n' as string]: 3 }}>
        <KpiTile icon={<CalendarClock size={19} />} tone="blue" label="To do today" value={fmt(totals.left)}
          note={totals.left ? 'Follow-ups and meetings of today' : 'Nothing left for today'} onClick={() => show('DUE_TODAY')} />
        <KpiTile icon={<CalendarCheck size={19} />} tone="green" label="Done today" value={fmt(totals.done)}
          note={`of ${fmt(totals.left + totals.done)} for today`} onClick={() => show('DONE')} />
        <KpiTile icon={<Hourglass size={19} />} tone="amber" label="Late from before" value={fmt(totals.late)} red={totals.late > 0}
          note="Their date has passed" onClick={() => show('FROM_BEFORE')} />
      </div>
      {!own && (
        <Card title="By person" note="Choose a name to see only their follow-ups.">
          <Table rows={people} cols={personCols} rowKey={(row) => row.email} first="today" empty="Nobody has a follow-up" />
        </Card>
      )}
      <div style={{ height: own ? 0 : 12 }} />
      <Tabs<Tab> label="Follow-ups" value={tab} onChange={show}
        tabs={[
          { value: 'DUE_TODAY', label: 'Today' }, { value: 'FROM_BEFORE', label: 'Late from before' }, { value: 'DONE', label: 'Done today' }, { value: 'LATER', label: 'Later' },
          ...(inTime.data?.on || tab === 'NOT_IN_TIME' ? [{ value: 'NOT_IN_TIME' as const, label: `Not done in time${inTime.data?.total ? ` (${fmt(inTime.data.total)})` : ''}` }] : []),
          ...(inTime.data?.back.length || tab === 'CAME_BACK' ? [{ value: 'CAME_BACK' as const, label: `Came back (${fmt(inTime.data?.back.length ?? 0)})` }] : []),
        ]} />
      <Card>
        <div className="sp-tools">
          <SearchBox label="Search lead" value={typed} onChange={setTyped} />
          {!own && <Choice label="Person" all="All people" value={agent} onChange={choose} options={[...choices].map(([value, label]) => ({ value, label }))} />}
        </div>
        {tab === 'DONE'
          ? <Table key="done" rows={done} cols={doneCols} rowKey={(row) => row.leadId} empty={EMPTY.DONE} />
          : tab === 'NOT_IN_TIME' ? (inTime.data ? (
            <>
              <LateLeadTable rows={notInTime} own={own} myPhone={mine?.myPhone} onOpen={(row) => setOpen(toMyLead({ ...row, late: true }))}
                empty={!inTime.data.on ? 'The admin has not turned the time limits on' : search || agent ? 'No lead matches' : EMPTY.NOT_IN_TIME} />
              {inTime.data.total > inTime.data.rows.length && <p className="sp-pager">The {fmt(inTime.data.rows.length)} longest waiting of {fmt(inTime.data.total)} are shown.</p>}
            </>
          ) : <Waiting error={inTime.error} onRetry={() => void inTime.refetch()} />)
          : tab === 'CAME_BACK' ? (inTime.data
            ? <CameBackTable rows={cameBack} myPhone={mine?.myPhone} onOpen={(row) => setOpen(toMyLead({ ...row, late: true }))} onGiven={again}
              empty={search || agent ? 'No lead matches' : EMPTY.CAME_BACK} />
            : <Waiting error={inTime.error} onRetry={() => void inTime.refetch()} />)
          : !leads.data ? <Waiting error={leads.error} onRetry={() => void leads.refetch()} /> : (
            <>
              <Table key={tab} rows={leads.data.leads} cols={leadCols} rowKey={(row) => row.leadId} pageSize={100}
                empty={search ? 'No lead matches this search' : EMPTY[tab]} />
              <Pager page={page} size={25} total={leads.data.total} onPage={setPage} />
            </>
          )}
      </Card>
      {open && !winning && (
        <MyLeadPanel key={open.leadId} lead={open} myPhone={mine?.myPhone} onClose={() => setOpen(null)}
          onSaved={(next) => { setOpen(next); again() }} onSaleWon={own ? () => setWinning(open) : undefined} />
      )}
      {winning && (
        <UpdateLeadStatusModal isOpen leadId={winning.leadId} leadName={leadTitle(winning)} currentStatus={winning.status} newStatus="DONE"
          onClose={() => setWinning(null)} onSuccess={() => { setOpen(null); again() }} />
      )}
    </Page>
  )
})
