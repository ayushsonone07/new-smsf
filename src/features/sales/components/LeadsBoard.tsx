import { useQueries } from '@tanstack/react-query'
import { getLeads, type FetchLeadsParams, type LeadInfo } from '../../../api/leads.api'
import { fmt } from '../../../components/dash/format'
import { known, shortDate } from '../utils/leadRow'
import { statusChoices } from '../utils/myLeads'
import { Customer, NextCall, openOnClick, RowActions, StatusSelect, useRowCalls, useRowMenu, type LeadRowActions } from './LeadsTable'

const ON_BOARD = 20

/** The same leads and filters as the list, one column for each status. */
export function LeadsBoard({ filters, status, version, myPhone, person, onOpen, ...actions }: LeadRowActions & {
  filters: FetchLeadsParams
  /** Only this column. */
  status?: string
  /** Changes after a lead was saved. */
  version: number
  myPhone?: string | null
  person: (lead: LeadInfo) => string
  /** Opens the list of one status. */
  onOpen: (status: string) => void
}) {
  const columns = statusChoices(status).filter(([value]) => !status || value === status)
  const lists = useQueries({
    queries: columns.map(([value]) => {
      const params = { ...filters, leadStatus: value, page: 0, size: ON_BOARD, counts: false }
      return { queryKey: ['leads-board', params, version], queryFn: () => getLeads(params) }
    }),
  })
  // In a quick list only the columns with leads are of use: "Late" has none in "Sale won".
  const filled = lists.some((list) => list.data?.leads.length)
  const hideEmpty = Boolean(filters.view) && filters.view !== 'ALL' && filled
  const calls = useRowCalls(myPhone, actions.onMessage)
  const menu = useRowMenu(actions)
  return (
    <div className="lt-board" tabIndex={0} role="region" aria-label="Board of leads by status">
      {columns.map(([value, label], index) => {
        const { data, error, refetch } = lists[index]
        if (hideEmpty && data?.leads.length === 0) return null
        const more = data ? data.totalElements - data.leads.length : 0
        return (
          <section key={value} aria-label={label}>
            <h3>{label}<span>{data ? fmt(data.totalElements) : ''}</span></h3>
            {error && <p role="alert">Could not be loaded. <button type="button" className="lt-link" onClick={() => void refetch()}>Try again</button></p>}
            {!data && !error && <p>Loading...</p>}
            {data?.leads.length === 0 && <p>No leads</p>}
            {data?.leads.map((lead) => (
              <article key={lead.leadId} onClick={openOnClick(lead, actions.onDetails)}>
                <div className="lt-top"><Customer lead={lead} {...actions} /><RowActions lead={lead} calls={calls} onMenu={menu.open} /></div>
                <small>{[known(lead.funnelType), shortDate(lead.addedAt), known(lead.city)].filter(Boolean).join(' · ')}</small>
                <div className="lt-top"><NextCall lead={lead} /><small>{person(lead)}</small></div>
                <StatusSelect lead={lead} {...actions} />
              </article>
            ))}
            {more > 0 && <button type="button" className="lt-link" onClick={() => onOpen(value)}>{fmt(more)} more in the list</button>}
          </section>
        )
      })}
      {menu.menu}
      {calls.dialog}
    </div>
  )
}
