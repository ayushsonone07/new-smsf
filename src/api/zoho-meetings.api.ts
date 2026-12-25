import { authedApiRequest } from './client'

export interface LeadMeeting {
  id: number
  topic: string
  agentEmail: string
  startsAt: string
  endsAt: string
  status: 'PLANNED' | 'CANCELLED'
  joinLink: string
  /** Opens the meeting as its host; only the host gets it. */
  startLink?: string | null
}

export interface LeadMeetingsView {
  /** Zoho is connected. */
  ready: boolean
  /** This person has the lead and may plan. */
  mine: boolean
  meetings: LeadMeeting[]
}

export interface MeetingPlan {
  startsAt: string
  minutes: number
  remark?: string
}

export interface ZohoPerson {
  email: string
  name: string
  department?: string | null
  zohoUserId?: string | null
  /** Chosen by the admin; otherwise found by the email. */
  byHand: boolean
}

export interface ZohoPeople {
  people: ZohoPerson[]
  users: Array<{ id: string; email: string; name: string; licensed: boolean }>
}

const send = async <T>(path: string, method = 'GET', body?: unknown) =>
  (await authedApiRequest<{ data: T }>(path, body === undefined ? { method } : { method, body: JSON.stringify(body) })).data
const lead = (leadId: string) => `/api/my-leads/${encodeURIComponent(leadId)}/meetings`

export const fetchLeadMeetings = (leadId: string) => send<LeadMeetingsView>(lead(leadId))
export const createLeadMeeting = (leadId: string, plan: MeetingPlan) => send<LeadMeetingsView>(lead(leadId), 'POST', plan)
export const moveLeadMeeting = (leadId: string, id: number, plan: MeetingPlan) => send<LeadMeetingsView>(`${lead(leadId)}/${id}`, 'PUT', plan)
export const cancelLeadMeeting = (leadId: string, id: number) => send<LeadMeetingsView>(`${lead(leadId)}/${id}/cancel`, 'POST', {})

const ADMIN = '/api/auth/admin/zoho'
/** Zoho's own page, where the admin allows TaskCRM. */
export const startZohoConnect = async (redirectUri: string) => (await send<{ url: string }>(`${ADMIN}/connect`, 'POST', { redirectUri })).url
export const fetchZohoPeople = () => send<ZohoPeople>(`${ADMIN}/people`)
/** An empty id: use the Zoho user with the same email again. */
export const linkZohoPerson = (email: string, zohoUserId: string) => send<ZohoPeople>(`${ADMIN}/people`, 'PUT', { email, zohoUserId })
