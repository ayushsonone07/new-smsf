import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchPipelineLeads, type LeadView, type PipelineLead } from '../../../api/sales-reports.api'
import { formatDue } from '../utils/myLeads'
import { lateText, type PipelineFilter } from '../utils/pipeline'
import { LeadCallButton } from '../components/LeadCalls'
import { useSalesPages } from './data'
import { Card, Pager, SearchBox, Seg, StatusBadge, Table, Waiting, type Col } from './parts'
import { usePoll } from '../../../app/realtime/usePoll'

type List = Extract<LeadView, 'TODO' | 'NEW' | 'LATE' | 'TODAY'>

const callable = (lead: PipelineLead) => ({ ownerName: lead.name, businessName: lead.business, contact: lead.contact })

function columns(own: boolean, myPhone?: string | null): Array<Col<PipelineLead>> {
  return [
    {
      key: 'lead', label: 'Lead',
      cell: (lead) => <><b>{lead.business || lead.name || 'No name'}</b><small>{[lead.business && lead.name, lead.city].filter(Boolean).join(' · ')}</small></>,
    },
    { key: 'type', label: 'Lead type', cell: (lead) => <>{lead.type}<small>{lead.funnel}</small></> },
    own
      ? { key: 'status', label: 'Status', cell: (lead) => <StatusBadge status={lead.status} /> }
      : { key: 'agent', label: 'Our person', cell: (lead) => <>{lead.agent}<small>{lead.office}</small></> },
    {
      key: 'due', label: 'Follow-up',
      cell: (lead) =>
        lead.late ? <span className="is-late">{lateText(lead.followUpAt)}</span>
          : lead.followUpAt ? formatDue(lead.followUpAt)
            : <>Not called<small>{lead.days < 1 ? 'Came today' : `Waiting ${lead.days} ${lead.days === 1 ? 'day' : 'days'}`}</small></>,
    },
    { key: 'call', label: 'Call', cell: (lead) => lead.contact ? <LeadCallButton lead={callable(lead)} myPhone={myPhone} /> : 'No number' },
  ]
}

/** What to call now: late first, then new leads. */
export function CallNow({ filter, counts, own, myPhone, className }: {
  filter: PipelineFilter
  counts: { fresh: number; late: number; today: number }
  /** An agent sees the status in place of the person. */
  own?: boolean
  myPhone?: string | null
  className?: string
}) {
  const { go } = useSalesPages()
  const [view, setView] = useState<List>('TODO')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(6)
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(typed.trim()); setPage(0) }, 350)
    return () => window.clearTimeout(timer)
  }, [typed])
  const list = { view, search, type: filter.type, funnel: filter.funnel, office: filter.office, leader: filter.leader, agent: filter.agent, group: filter.group, category: filter.category, page, size }
  const { data, error, refetch } = useQuery({
    queryKey: ['sales-reports', 'leads', list],
    queryFn: () => fetchPipelineLeads(list),
    placeholderData: keepPreviousData,
    refetchInterval: usePoll(60_000),
  })
  return (
    <Card
      title="Call now" className={className}
      note={`From the leads given to ${own ? 'you' : 'the team'}: new ones nobody has called, and those whose follow-up or meeting date has come. Longest late first.`}
      aside={<button type="button" className="sp-btn" onClick={() => go('follow-ups')}>Today's follow-ups</button>}
    >
      <div className="sp-tools">
        <SearchBox label="Search lead" value={typed} onChange={setTyped} />
        <Seg<List>
          label="Leads to call"
          value={view}
          onChange={(next) => { setView(next); setPage(0) }}
          options={[
            { value: 'TODO', label: 'All', count: counts.fresh + counts.late + counts.today },
            { value: 'NEW', label: 'New, not called', count: counts.fresh },
            { value: 'LATE', label: 'Late follow-ups', count: counts.late },
            { value: 'TODAY', label: 'Follow-ups today', count: counts.today },
          ]}
        />
      </div>
      {!data ? <Waiting error={error} onRetry={() => void refetch()} /> : (
        <>
          <Table rows={data.leads} cols={columns(Boolean(own), myPhone)} rowKey={(lead) => lead.leadId} pageSize={100}
            empty={search ? 'No lead matches this search' : 'Nothing to call here'} />
          <Pager page={page} size={size} total={data.total} sizes={[6, 10, 25, 50]} onPage={setPage} onSize={(next) => { setSize(next); setPage(0) }} />
        </>
      )}
    </Card>
  )
}
