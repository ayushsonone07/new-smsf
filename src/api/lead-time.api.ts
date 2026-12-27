import { authedApiRequest } from './client'
import type { MyLeadStatus } from './my-leads.api'

/** What a lead waits for: the first call, a planned follow-up, the result of a meeting, or a next step. */
export type LeadTimeRule = 'NEW_LEAD' | 'FOLLOW_UP' | 'MEETING_RESULT' | 'NEXT_DATE'
/** MINUTES: of office time. EVENING: the check at the end of the day. DAYS: working days later, in the morning. */
export type LeadTimeUnit = 'MINUTES' | 'EVENING' | 'DAYS'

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
  agentEmail: string
  agent: string
  office?: string | null
  /** The leaders who know about it. */
  told: string[]
}

export interface LateLeads {
  /** The admin has turned the time limits on. */
  on: boolean
  total: number
  rows: LateLead[]
}

const request = async <T>(path: string, init?: RequestInit) => (await authedApiRequest<{ data: T }>(`/api/lead-time${path}`, init)).data

export const fetchLeadTime = () => request<LeadTimeConfig>('')
export const saveLeadTime = (config: LeadTimeConfig) => request<LeadTimeConfig>('', { method: 'PUT', body: JSON.stringify(config) })
export const fetchLateLeads = () => request<LateLeads>('/late')
