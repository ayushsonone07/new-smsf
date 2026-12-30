import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, LogIn } from 'lucide-react'
import { fetchLeadAgents, type LeadAgent } from '../../../api/lead-import.api'
import { fetchOrg, ORG_KEY } from '../../../api/org.api'
import { TablePagination } from '../../../components/ui/TablePagination'
import { useLoginAs } from '../../auth/hooks/useLoginAs'
import { teamLevels } from '../../config/teamTree'
import { LINK } from '../utils/formStyles'
import { AutoLeads, AutoLeadsDialog, RecentImports, TD, TH } from './AutoLeads'
import { OldSheetModal } from './OldSheetModal'
import { TalkTime, useTalkTimes } from './salesTeamColumns'

/** The sales people for the admin: who they are, their talk time, which leads they get, and the login as each of them. */
export function SalesTeamView() {
  const { data, isLoading, error } = useQuery({ queryKey: ['lead-import', 'agents'], queryFn: fetchLeadAgents })
  const { data: org } = useQuery({ queryKey: ORG_KEY, queryFn: fetchOrg, retry: false })
  const talk = useTalkTimes()
  const levelFor = useMemo(() => teamLevels(org, undefined), [org])
  const { loginAs, busy } = useLoginAs()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(20)
  const [editing, setEditing] = useState<LeadAgent | null>(null)
  const [oldSheet, setOldSheet] = useState(false)
  const term = search.trim().toLowerCase()
  const agents = (data ?? []).filter((agent) => {
    const level = levelFor(agent.email)
    return [agent.name, agent.email, agent.phone, level?.name, level?.office, ...agent.cities, ...agent.leadGroups].some((text) => text?.toLowerCase().includes(term))
  })
  const safePage = Math.min(page, Math.max(0, Math.ceil(agents.length / pageSize) - 1))
  const active = data?.filter((agent) => agent.autoAssign).length ?? 0

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-3">
          <p className="text-xs text-slate-500">
            {!data ? '' : active === 0 ? 'Nobody gets leads automatically yet.' : `${active} of ${data.length} people get leads automatically.`}
          </p>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <input
              type="search" aria-label="Search the sales team" placeholder="Search name, number, level or city" value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(0) }}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:w-64 sm:flex-none"
            />
            <button type="button" className={LINK} onClick={() => setOldSheet(true)}>Import old Google Sheet</button>
          </div>
        </div>
        {agents.length === 0 ? (
          <p className="p-6 text-xs text-slate-500" role={error ? 'alert' : undefined}>
            {isLoading ? 'Loading...' : error ? error.message || 'Could not load.' : term ? 'Nobody matches this search.' : 'No sales people yet. Add them in Team structure.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Person', 'Number', 'Level', 'Talk time, 30 days', 'Automatic leads', ''].map((name) => <th key={name} className={TH}>{name}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {agents.slice(safePage * pageSize, (safePage + 1) * pageSize).map((agent) => {
                  const level = levelFor(agent.email)
                  const name = agent.name || agent.email
                  return (
                    <tr key={agent.email}>
                      <td className={TD}><b className="block font-semibold text-slate-900">{name}</b><span className="block text-slate-500">{agent.email}</span></td>
                      <td className={`${TD} tabular-nums`}>{agent.phone || <span className="text-rose-600">No number</span>}</td>
                      <td className={TD}>{level?.name ?? '–'}<span className="block text-slate-500">{level?.office}</span></td>
                      <td className={TD}><TalkTime calls={talk.get(agent.email.trim().toLowerCase())} /></td>
                      <td className={TD}><AutoLeads agent={agent} onEdit={() => setEditing(agent)} /></td>
                      <td className={`${TD} sticky right-0 bg-white text-right`}>
                        <button type="button" className={LINK} disabled={busy !== null} aria-label={`Login as ${name}`} onClick={() => void loginAs(agent, agent.email)}>
                          {busy === agent.email ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />} Login
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {agents.length > 0 && (
          <TablePagination
            page={safePage} pageSize={pageSize} totalResults={agents.length} onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(0) }} pageSizeOptions={[10, 20, 50, 100]}
          />
        )}
      </section>
      <RecentImports />
      {oldSheet && <OldSheetModal agents={data ?? []} onClose={() => setOldSheet(false)} />}
      {editing && <AutoLeadsDialog agent={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
