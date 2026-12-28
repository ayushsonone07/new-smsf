import { authedApiRequest } from './client'
import type { MyLeadStatus } from './my-leads.api'

/** What a lead waits for: the first call, a planned follow-up, the result of a meeting, or a next step. */
export type LeadTimeRule = 'NEW_LEAD' | 'FOLLOW_UP' | 'MEETING_RESULT' | 'NEXT_DATE'
/** MINUTES: of office time. EVENING: the check at the end of the day. DAYS: working days later, in the morning. */
export type LeadTimeUnit = 'MINUTES' | 'EVENING' | 'DAYS'

/** Not a level: when the lead goes back to the leader. */
export const LEAD_BACK = '#BACK'

/** When a level is told. AGENT is the person who has the lead. */
export interface LeadTimeLimit {
  rule: LeadTimeRule
  level: string
  amount: number
  unit: LeadTimeUnit
}

export interface Holiday {
  day: string
  name: string
}

export interface LeadTimeConfig {
  enabled: boolean
  /** Only leads given after this moment are watched. */
  startedAt?: string | null
  byEmail: boolean
  /** HH:mm */
  dayStart: string
  dayEnd: string
  evening: string
  /** 1 is Monday. */
  workDays: number[]
  holidays: Holiday[]
  limits: LeadTimeLimit[]
  /** The lowest first. Only for reading. */
  levels: Array<{ code: string; name: string }>
}

export interface LateLead {
  leadId: string
  name?: string | null
  business?: string | null
  contact?: string | null
  city?: string | null
  category?: string | null
  type?: string | null
  group?: string | null
  funnel?: string | null
  status: MyLeadStatus
  followUpAt?: string | null
  rule: LeadTimeRule
  /** Since when it waits. */
  dueAt: string
  /** Who did not work in time. */
  agentEmail: string
  agent: string
  office?: string | null
  /** The leaders who know about it. */
  told: string[]
  /** Only for a lead that was taken back: the leader who has it now. */
  holderEmail?: string | null
  holder?: string | null
  backAt?: string | null
}

export interface LateLeads {
  /** The admin has turned the time limits on. */
  on: boolean
  total: number
  rows: LateLead[]
  /** Leads a leader got back and has not given on or worked on yet. */
  back: LateLead[]
}

export interface LeadTimeCounts {
  /** All leads given in the dates. */
  given: number
  /** The first call of the new ones: made in time, not in time, or still to come. */
  inTime: number
  late: number
  waiting: number
  /** Missed in the dates. */
  followUp: number
  meeting: number
  nextDate: number
  takenBack: number
  /** Not done as of now. */
  open: number
}

export interface LeadTimePerson {
  email: string
  name: string
  office?: string | null
  /** Names by the code of the level. A leader is in the own team. */
  leaders: Record<string, string>
  counts: LeadTimeCounts
}

export interface LeadTimeReport {
  on: boolean
  /** Nothing was counted before. */
  since?: string | null
  scope: 'ALL' | 'TEAM' | 'OWN' | 'NONE'
  /** The levels that lead a team, the lowest first. */
  levels: Array<{ code: string; name: string }>
  people: LeadTimePerson[]
}

const request = async <T>(path: string, init?: RequestInit) => (await authedApiRequest<{ data: T }>(`/api/lead-time${path}`, init)).data

export const fetchLeadTime = () => request<LeadTimeConfig>('')
export const saveLeadTime = (config: LeadTimeConfig) => request<LeadTimeConfig>('', { method: 'PUT', body: JSON.stringify(config) })
export const fetchLateLeads = () => request<LateLeads>('/late')
export const fetchLeadTimeReport = ({ from, to }: { from?: string; to?: string }) =>
  request<LeadTimeReport>(`/report?${new URLSearchParams({ ...(from && { from }), ...(to && { to }) })}`)
