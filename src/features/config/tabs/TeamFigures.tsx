import { useMemo, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchLeadAgents, type LeadAgent } from '../../../api/lead-import.api'
import { AchievedPill, AttendancePills } from '../../../components/head/users/MetricPill'
import { AutoLeads } from '../../sales/components/AutoLeads'
import { TalkTime, useTalkTimes } from '../../sales/components/salesTeamColumns'

const key = (email?: string | null) => (email ?? '').trim().toLowerCase()
const COLUMNS = [
  ['Number', 'md:w-[88px]'], ['Role', 'md:w-[104px]'], ['Target', 'md:w-12 md:text-center'], ['Achieved', 'md:w-16 md:text-center'],
  ['P / A days', 'md:w-[104px] md:text-center'], ['Talk time', 'md:w-[72px]'], ['Automatic leads', 'md:w-28'],
] as const

export interface Figures {
  agent?: LeadAgent
  talk: ReactNode
}

/** The same numbers as on the Sales team page, for a leader and the own team. */
export function useTeamFigures(enabled: boolean): ((email: string) => Figures) | undefined {
  // Not the key of the whole list: the Leads page reads that one to know who may set up agents.
  const { data: agents } = useQuery({ queryKey: ['lead-import', 'agents', 'my-team'], queryFn: fetchLeadAgents, enabled, retry: false })
  const talk = useTalkTimes(enabled)
  return useMemo(() => {
    if (!enabled) return undefined
    const byEmail = new Map((agents ?? []).map((agent) => [key(agent.email), agent]))
    return (email) => ({ agent: byEmail.get(key(email)), talk: <TalkTime calls={talk.get(key(email))} /> })
  }, [enabled, agents, talk])
}

/** Stands above the rows. On a phone each value has its name next to it instead. */
export function FiguresHead() {
  return (
    <div className="hidden items-center gap-3 border border-transparent px-3 pt-1 text-[11px] font-semibold text-slate-500 md:flex">
      <span className="flex-1">Name</span>
      {COLUMNS.map(([label, width]) => <span key={label} className={`shrink-0 whitespace-nowrap ${width}`}>{label}</span>)}
    </div>
  )
}

export function FiguresCells({ figures: { agent, talk }, role }: { figures: Figures; role: ReactNode }) {
  const values: ReactNode[] = [
    agent ? agent.phone || <span className="text-rose-600">No number</span> : '–',
    role,
    agent ? <b>{agent.target ?? 0}</b> : '–',
    agent ? <AchievedPill percent={agent.achieved ?? 0} /> : '–',
    agent ? <AttendancePills present={agent.available ? 1 : 0} absent={agent.available ? 0 : 1} /> : '–',
    talk,
    agent ? <AutoLeads agent={agent} /> : '–',
  ]
  return (
    <div className="grid w-full grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-2 text-xs tabular-nums text-slate-700 md:flex md:w-auto md:shrink-0 md:items-center md:gap-3 md:border-0 md:pt-0">
      {COLUMNS.map(([label, width], index) => (
        <div key={label} className={`min-w-0 shrink-0 ${width}`}>
          <span className="mb-0.5 block text-[11px] text-slate-500 md:hidden">{label}</span>
          {values[index]}
        </div>
      ))}
    </div>
  )
}
