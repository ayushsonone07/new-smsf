import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchLeadAgents, type LeadAgent } from '../../../api/lead-import.api'
import { fetchSalesCalls } from '../../../api/sales-reports.api'
import type { DepartmentUserColumn } from '../../../components/head/users/DepartmentUsersTable'
import { Button } from '../../../components/ui/Button'
import { knownTalk, rangeDates } from '../utils/pipeline'
import { AutoLeads, AutoLeadsDialog, RecentImports } from './AutoLeads'
import { OldSheetModal } from './OldSheetModal'

const key = (email?: string | null) => (email ?? '').trim().toLowerCase()

/** Airtel calls of the last 30 days by email. Empty while the call service has not answered. */
export function useTalkTimes(enabled = true) {
  const dates = useMemo(() => rangeDates('30D'), [])
  const { data } = useQuery({
    queryKey: ['sales-reports', 'person-calls', dates], queryFn: () => fetchSalesCalls(dates), enabled, staleTime: 60_000, retry: false,
  })
  return useMemo(() => new Map((data?.people ?? []).map((person) => [key(person.email), person])), [data])
}

export function TalkTime({ calls }: { calls?: { talkMs?: number; calls?: number } }) {
  return <span className="whitespace-nowrap tabular-nums"><b>{knownTalk(calls?.talkMs)}</b>{calls && <small className="block text-xs text-slate-500">{calls.calls} calls</small>}</span>
}

/** What the Sales team page has more than the people page of other departments. */
export function useSalesTeamColumns(enabled: boolean): { columns?: DepartmentUserColumn[]; hint?: string; importButton?: ReactNode; below?: ReactNode } {
  const { data: agents } = useQuery({ queryKey: ['lead-import', 'agents'], queryFn: fetchLeadAgents, enabled, retry: false })
  const talk = useTalkTimes(enabled)
  const [editing, setEditing] = useState<LeadAgent | null>(null)
  const [oldSheet, setOldSheet] = useState(false)
  const columns = useMemo<DepartmentUserColumn[]>(() => {
    const byEmail = new Map((agents ?? []).map((agent) => [key(agent.email), agent]))
    return [
      { key: 'talk-time', label: 'Talk time', cell: (user) => <TalkTime calls={talk.get(key(user.email))} /> },
      {
        key: 'auto-leads', label: 'Automatic leads',
        cell: (user) => {
          const agent = byEmail.get(key(user.email))
          return agent ? <AutoLeads agent={agent} onEdit={() => setEditing(agent)} /> : '–'
        },
      },
    ]
  }, [agents, talk])
  if (!enabled) return {}
  const on = agents?.filter((agent) => agent.autoAssign).length
  return {
    columns,
    hint: ['Talk time: last 30 days', on === undefined ? '' : on === 0 ? 'nobody gets leads automatically yet' : `${on} of ${agents!.length} get leads automatically`].filter(Boolean).join(' · '),
    importButton: <Button type="button" variant="secondary" onClick={() => setOldSheet(true)}>Import old sheet</Button>,
    below: (
      <>
        <div className="mt-4 empty:hidden"><RecentImports /></div>
        {oldSheet && <OldSheetModal agents={agents ?? []} onClose={() => setOldSheet(false)} />}
        {editing && <AutoLeadsDialog agent={editing} onClose={() => setEditing(null)} />}
      </>
    ),
  }
}
