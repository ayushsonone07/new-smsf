import { authedApiRequest } from './client'

export interface MeetingRecording {
  id: number
  startedAt?: string | null
  seconds: number
  status: 'WAITING' | 'WORKING' | 'DONE' | 'FAILED'
  /** Why it waits or was not checked. */
  message?: string | null
  /** It can be played here. */
  saved: boolean
  /** Only while it is not saved here. */
  zohoLink?: string | null
  auditStatus?: string | null
  score?: number | null
}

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
  /** Null while the meeting is not over. */
  recordings?: MeetingRecording[] | null
  /** None was found so far, but it can still come. */
  recordingExpected?: boolean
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

/**
 * OWN: ready for own meetings. NO_LICENCE: in Zoho, but without a licence. SHARED: several people use this Zoho user,
 * so only one of them can hold a meeting at a time. OTHER: uses the Zoho user of another email alone.
 */
export type ZohoState = 'OWN' | 'NO_LICENCE' | 'SHARED' | 'OTHER' | 'NONE'

export interface ZohoPerson {
  email: string
  name: string
  department?: string | null
  zohoUserId?: string | null
  /** Chosen by the admin; otherwise found by the email. */
  byHand: boolean
  state: ZohoState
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
/** Asks Zoho now, instead of waiting for the next time the server does. */
export const lookForRecording = (leadId: string, id: number) => send<LeadMeetingsView>(`${lead(leadId)}/${id}/recordings/look`, 'POST', {})
/** A link that plays the video for three hours. */
export const fetchRecordingLink = async (leadId: string, id: number, recordingId: number) =>
  (await send<{ url: string }>(`${lead(leadId)}/${id}/recordings/${recordingId}/link`)).url

const ADMIN = '/api/auth/admin/zoho'
/** Zoho's own page, where the admin allows TaskCRM. */
export const startZohoConnect = async (redirectUri: string) => (await send<{ url: string }>(`${ADMIN}/connect`, 'POST', { redirectUri })).url
export const fetchZohoPeople = () => send<ZohoPeople>(`${ADMIN}/people`)
/** An empty id: use the Zoho user with the same email again. */
export const linkZohoPerson = (email: string, zohoUserId: string) => send<ZohoPeople>(`${ADMIN}/people`, 'PUT', { email, zohoUserId })
