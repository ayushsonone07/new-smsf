import { authedApiRequest } from './client'
import type { AuditStatus } from './sales-audit.api'

export type MyLeadStatus =
  | 'PENDING'
  | 'CONNECTED'
  | 'FOLLOW_UP'
  | 'MEETING_SCHEDULED_AT'
  | 'NOT_CONNECTED'
  | 'NOT_INTERESTED'
  | 'DONE'

export type MyLeadsList = 'TODAY' | 'LATE' | 'STUCK' | 'ALL' | MyLeadStatus

export interface MyLead {
  leadId: string
  ownerName?: string | null
  businessName?: string | null
  contact?: string | null
  email?: string | null
  city?: string | null
  category?: string | null
  leadType?: string | null
  leadGroup?: string | null
  leadPrice?: number | null
  funnelType?: string | null
  status: MyLeadStatus
  remark?: string | null
  interest?: string | null
  webinarAttended?: boolean | null
  webinarMinutes?: number | null
  webinarWatchPct?: number | null
  followUpAt?: string | null
  statusSince: string
  createdAt: string
  /** The follow-up or meeting time has passed. */
  late: boolean
  /** Open, and nothing has moved for a week. */
  stuck: boolean
  audit?: { id: number; status: AuditStatus; score?: number | null } | null
}

export interface MyLeadsPage {
  leads: MyLead[]
  total: number
  page: number
  size: number
  counts: Record<MyLeadsList, number>
  /** The agent's own number, which Airtel rings first. */
  myPhone?: string | null
}

export interface LeadHistoryItem {
  at: string
  by?: string | null
  oldStatus?: string | null
  newStatus: string
  remark?: string | null
}

export async function fetchMyLeads(params: { view: MyLeadsList; search: string; page: number }): Promise<MyLeadsPage> {
  const query = new URLSearchParams({ view: params.view, page: String(params.page), size: '20' })
  if (params.search) query.set('search', params.search)
  return (await authedApiRequest<{ data: MyLeadsPage }>(`/api/my-leads?${query}`)).data
}

export async function fetchLeadHistory(leadId: string): Promise<LeadHistoryItem[]> {
  return (await authedApiRequest<{ data: LeadHistoryItem[] }>(`/api/my-leads/${encodeURIComponent(leadId)}/history`)).data
}
