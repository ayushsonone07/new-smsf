import { authedApiRequest } from './client'
import type { LeadTimeUnit } from './lead-time.api'

/** TASK: a service of a customer. TICKET: from the Help Center. */
export type WorkKind = 'TASK' | 'TICKET'
/** CUSTOMER: it waits for an answer of the customer. */
export type WorkState = 'NEW' | 'WORKING' | 'CUSTOMER'
export type WorkShow = 'ALL' | WorkState | 'LATE' | 'BACK'
export type WorkRule = 'TASK_START' | 'TASK_DONE' | 'TICKET_START' | 'TICKET_DONE'

export interface WorkRow {
  id: number
  kind: WorkKind
  /** Of a ticket: its number. */
  ref: string
  customerId?: number | null
  title?: string | null
  service?: string | null
  agentEmail: string
  agent: string
  office?: string | null
  department: string
  state: WorkState
  givenAt: string
  /** Until when it must be started or finished. */
  dueAt?: string | null
  late: WorkRule[]
  cameBack: boolean
  /** The leaders who know about it. */
  told: string[]
}

export interface WorkPerson {
  email: string
  name: string
  office?: string | null
  department: string
  head: boolean
  open: number
}

export interface TeamWork {
  /** The admin has turned the time limits on. */
  on: boolean
  scope: 'ALL' | 'TEAM' | 'OWN' | 'NONE'
  mayGive: boolean
  /** When the tickets were read. Nothing: the Help Center has not answered yet. */
  ticketsAt?: string | null
  people: WorkPerson[]
  counts: Record<WorkShow, number>
  total: number
  rows: WorkRow[]
}

export interface WorkFilter {
  kind: WorkKind | ''
  show: WorkShow
  department: string
  person: string
  office: string
  search: string
  page: number
  size: number
}

export interface WorkCounts {
  given: number
  started: number
  startLate: number
  finished: number
  doneLate: number
  takenBack: number
  /** As of now. */
  open: number
  lateNow: number
}

export interface WorkReportPerson {
  email: string
  name: string
  office?: string | null
  department: string
  /** Names by the code of the level. A leader is in the own team. */
  leaders: Record<string, string>
  tasks: WorkCounts
  tickets: WorkCounts
}

export interface WorkReport {
  on: boolean
  since?: string | null
  scope: TeamWork['scope']
  /** The levels that lead a team, the lowest first. */
  levels: Array<{ code: string; name: string }>
  people: WorkReportPerson[]
}

/** SAME: the limits for all. OWN: its own. OFF: nobody is told. */
export type WorkMode = 'SAME' | 'OWN' | 'OFF'

/** department: empty for all without their own. */
export interface WorkLimit {
  department: string
  rule: WorkRule
  level: string
  amount: number
  unit: LeadTimeUnit
}

export interface WorkTimeConfig {
  enabled: boolean
  /** Only work given after this moment is watched. */
  startedAt?: string | null
  byEmail: boolean
  departments: Array<{ code: string; mode: WorkMode }>
  limits: WorkLimit[]
  /** The lowest first. Only for reading. */
  levels: Array<{ code: string; name: string }>
}

const request = async <T>(path: string, init?: RequestInit) => (await authedApiRequest<{ data: T }>(`/api/team-work${path}`, init)).data
const query = (params: object) =>
  new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value !== undefined).map(([key, value]) => [key, String(value)]))

export const fetchTeamWork = (filter: WorkFilter) => request<TeamWork>(`?${query(filter)}`)
export const giveWork = (ids: number[], to: string) => request<number>('/give', { method: 'POST', body: JSON.stringify({ ids, to }) })
export const fetchWorkReport = (dates: { from?: string; to?: string }) => request<WorkReport>(`/report?${query(dates)}`)
export const fetchWorkTime = () => request<WorkTimeConfig>('/settings')
export const saveWorkTime = (config: WorkTimeConfig) => request<WorkTimeConfig>('/settings', { method: 'PUT', body: JSON.stringify(config) })
