import { useEffect, useState } from 'react'
import { authedApiRequest, authedFileRequest } from './client'
import {
  getCurrentPhoneNumber,
  updateSessionPhoneNumber,
} from '../app/auth/session'
import { fetchCurrentUserProfileMeta } from './department-users.api'

const AIRTEL_API_BASE = '/api/v1/airtel'

export interface AirtelClickToCallResponse {
  status?: string
  message?: string
  data?: unknown
  success?: boolean
}

export interface AirtelCallsQuery {
  search?: string
  status?: string
  callType?: string
  fromDate?: string
  toDate?: string
  page?: number
  size?: number
  sortBy?: string
  sortDir?: string
  /** DEPARTMENT or TICKET — where the call was started */
  contextType?: CallContextType
  ticketNumber?: string
  customerId?: number | string
  /** Sales leaders only: the calls of this person of the team. */
  person?: string
}

export type CallContextType = 'DEPARTMENT' | 'TICKET'

/** Where the agent is calling from — decides which tab the recording shows up in. */
export interface CallContext {
  contextType: CallContextType
  /** Required for TICKET calls */
  ticketNumber?: string
  customerId?: number | string | null
  customerName?: string
  departmentType?: string
  subServiceName?: string
  /** Optional agent phone override (used by Admin Config test tool). */
  fromNumberOverride?: string
}

export interface AirtelParticipant {
  id: number
  participantIndex?: number
  participantAddress?: string
  participantName?: string
  participantType?: string
  status?: string
  durationMs?: number
}

export interface AirtelCallSummary {
  id: number
  callTimestamp?: string
  overallCallStatus?: string
  callType?: string
  customerName?: string
  callerNumber?: string
  callerName?: string
  callerCircleName?: string
  airtelCallerId?: string
  destinationNumber?: string
  destinationName?: string
  destinationCircleName?: string
  overallCallDuration?: string
  durationMs?: number
  conversationDurationMs?: number
  hasRecording?: boolean
  recordingUrl?: string
  participantCount?: number
  sessionId?: string
  customerId?: number
  departmentType?: string
  subServiceName?: string
  contextType?: CallContextType
  ticketNumber?: string
  createdAt?: string
  /** The AI check of a connected call: PENDING, PROCESSING, DONE, SKIPPED or FAILED. Staff only. */
  analysisStatus?: string | null
  analysisScore?: number | null
  analysisOutcome?: string | null
}

export interface CallAnalysis {
  callId: string
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'SKIPPED' | 'FAILED' | 'NOT_CHECKED'
  message?: string | null
  score?: number | null
  outcome?: string | null
  customerMood?: string | null
  /** One point in each line. */
  summary?: string | null
  /** What the agent said wrong or left out. */
  notDone?: string[]
  focusNext?: string[]
  howTheyTalked?: string | null
  nextStep?: string | null
  agentTalkPercent?: number | null
  checks?: Array<{ key: string; title: string; result: string; evidence?: string | null }>
  goodPoints?: string[]
  improvements?: Array<{ point: string; sayInstead?: string | null }>
  transcript?: Array<{ speaker: string; text: string; second: number }>
}

export interface AirtelCallDetail extends AirtelCallSummary {
  callerOperatorName?: string
  hangupCause?: string
  participants?: AirtelParticipant[]
}

export interface AirtelAnalytics {
  totalCalls?: number
  uniqueCallers?: number
  answeredCalls?: number
  answerRate?: number
  missedCalls?: number
  otherCalls?: number
  avgDurationMs?: number
  totalConversationMs?: number
  recordedCalls?: number
}

export interface AirtelPagination {
  pageNumber: number
  elementSize: number
  totalElements: number
  totalPage: number
  first: boolean
  last: boolean
}

export interface AirtelCallsPage extends AirtelPagination {
  data: AirtelCallSummary[]
}

function queryString(query: AirtelCallsQuery): string {
  const search = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  })
  return search.toString()
}

export async function getMyAirtelCalls(query: AirtelCallsQuery): Promise<AirtelCallsPage> {
  const response = await authedApiRequest<AirtelCallsPage | { data: AirtelCallsPage }>(
    `${AIRTEL_API_BASE}/my-calls?${queryString(query)}`,
  )
  return 'pageNumber' in response ? response : response.data
}

export async function getMyAirtelAnalytics(query: AirtelCallsQuery): Promise<AirtelAnalytics> {
  const response = await authedApiRequest<AirtelAnalytics | { data: AirtelAnalytics }>(
    `${AIRTEL_API_BASE}/my-calls/analytics?${queryString(query)}`,
  )
  return 'data' in response ? response.data : response
}

/** Every call with one lead, both ways, whoever of the sales team had it. */
export async function getLeadCalls(leadId: string, size: number): Promise<{ data: AirtelCallSummary[]; totalElements: number }> {
  const response = await authedApiRequest<Partial<AirtelCallsPage>>(`/api/my-leads/${encodeURIComponent(leadId)}/calls?size=${size}`)
  return { data: response.data ?? [], totalElements: response.totalElements ?? 0 }
}

export async function getDepartmentAirtelCalls(
  query: AirtelCallsQuery,
  departmentType: string,
): Promise<AirtelCallsPage> {
  const search = queryString({ ...query, departmentType } as AirtelCallsQuery)
  const response = await authedApiRequest<AirtelCallsPage | { data: AirtelCallsPage }>(
    `${AIRTEL_API_BASE}/department/calls?${search}`,
  )
  return 'pageNumber' in response ? response : response.data
}

export async function getDepartmentAirtelAnalytics(
  query: AirtelCallsQuery,
  departmentType: string,
): Promise<AirtelAnalytics> {
  const search = queryString({ ...query, departmentType } as AirtelCallsQuery)
  const response = await authedApiRequest<AirtelAnalytics | { data: AirtelAnalytics }>(
    `${AIRTEL_API_BASE}/department/calls/analytics?${search}`,
  )
  return 'data' in response ? response.data : response
}

export async function getAirtelCalls(query: AirtelCallsQuery): Promise<AirtelCallsPage> {
  const response = await authedApiRequest<AirtelCallsPage | { data: AirtelCallsPage }>(
    `${AIRTEL_API_BASE}/calls?${queryString(query)}`,
  )
  return 'pageNumber' in response ? response : response.data
}

export async function getAirtelAnalytics(query: AirtelCallsQuery): Promise<AirtelAnalytics> {
  const response = await authedApiRequest<AirtelAnalytics | { data: AirtelAnalytics }>(
    `${AIRTEL_API_BASE}/calls/analytics?${queryString(query)}`,
  )
  return 'data' in response ? response.data : response
}

const inNameOf = (person?: string) => (person ? `?person=${encodeURIComponent(person)}` : '')

export async function getAirtelCallDetail(id: number, person?: string): Promise<AirtelCallDetail> {
  const response = await authedApiRequest<AirtelCallDetail | { data: AirtelCallDetail }>(
    `${AIRTEL_API_BASE}/calls/${id}${inNameOf(person)}`,
  )
  return 'id' in response ? response : response.data
}

/** The AI check of one call; null when the call was never checked. With a lead: also a colleague's call with that lead. */
export async function getCallAnalysis(id: number | string, leadId?: string, person?: string): Promise<CallAnalysis | null> {
  const calls = leadId ? `/api/my-leads/${encodeURIComponent(leadId)}/calls` : `${AIRTEL_API_BASE}/calls`
  const response = await authedApiRequest<{ data?: CallAnalysis | [] | null }>(
    `${calls}/${encodeURIComponent(String(id))}/analysis${leadId ? '' : inNameOf(person)}`,
  )
  // While the notification service is down the gateway answers with an empty list.
  if (Array.isArray(response?.data)) throw new Error('The call service is not available right now.')
  return response?.data ?? null
}

/** The sound of a call. The app fetches it itself, so the address of the call service is not needed. */
export async function fetchCallRecording(id: number | string, leadId?: string, person?: string): Promise<Blob> {
  const calls = leadId ? `/api/my-leads/${encodeURIComponent(leadId)}/calls` : `${AIRTEL_API_BASE}/calls`
  return (await authedFileRequest(`${calls}/${encodeURIComponent(String(id))}/recording${leadId ? '' : inNameOf(person)}`)).blob
}

export async function requestCallAnalysis(id: number | string, person?: string): Promise<CallAnalysis | null> {
  const response = await authedApiRequest<{ data?: CallAnalysis | null }>(
    `${AIRTEL_API_BASE}/calls/${encodeURIComponent(String(id))}/analysis${inNameOf(person)}`,
    { method: 'POST' },
  )
  return response?.data ?? null
}

function sanitizePhone(raw?: string | null): string | null {
  if (!raw) return null
  const digits = String(raw).replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return /^\d{10}$/.test(digits) ? digits : null
}

const AIRTEL_CALL_COOLDOWN_MS = 30_000
const AIRTEL_COOLDOWN_STORAGE_KEY = 'airtel_c2c_cooldown_until'
const cooldownListeners = new Set<() => void>()

function readCooldownUntil(): number {
  try {
    const raw = sessionStorage.getItem(AIRTEL_COOLDOWN_STORAGE_KEY)
    const parsed = raw ? Number(raw) : 0
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

function writeCooldownUntil(untilMs: number): void {
  try {
    if (untilMs <= Date.now()) {
      sessionStorage.removeItem(AIRTEL_COOLDOWN_STORAGE_KEY)
    } else {
      sessionStorage.setItem(AIRTEL_COOLDOWN_STORAGE_KEY, String(untilMs))
    }
  } catch {
    // Ignore storage errors
  }
  cooldownListeners.forEach((listener) => listener())
}

export function getAirtelCallCooldownSeconds(): number {
  const remainingMs = readCooldownUntil() - Date.now()
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0
}

export function useAirtelCallCooldown(): number {
  const [seconds, setSeconds] = useState<number>(() => getAirtelCallCooldownSeconds())

  useEffect(() => {
    const sync = () => setSeconds(getAirtelCallCooldownSeconds())
    cooldownListeners.add(sync)
    sync()
    const timer = window.setInterval(sync, 500)
    return () => {
      cooldownListeners.delete(sync)
      window.clearInterval(timer)
    }
  }, [])

  return seconds
}

export async function initiateAirtelClickToCall(
  customerPhone: string,
  context?: CallContext,
): Promise<AirtelClickToCallResponse> {
  const remainingSeconds = getAirtelCallCooldownSeconds()
  if (remainingSeconds > 0) {
    throw new Error(`Call already in progress. Please wait ${remainingSeconds}s before calling again.`)
  }
  if (context?.contextType === 'TICKET' && !context.ticketNumber) {
    throw new Error('Ticket number is required for a ticket call')
  }
  const toNumber = sanitizePhone(customerPhone)
  if (!toNumber) throw new Error('Invalid customer phone number')

  let fromNumber = context?.fromNumberOverride
    ? sanitizePhone(context.fromNumberOverride)
    : sanitizePhone(getCurrentPhoneNumber())

  // Some older login responses do not include the agent's phone number. In
  // that case resolve it from the same department profile endpoint used by
  // the profile menu, then cache it for subsequent calls.
  if (!fromNumber && !context?.fromNumberOverride) {
    const profile = await fetchCurrentUserProfileMeta()
    fromNumber = sanitizePhone(profile.phoneNumber)
    if (fromNumber) updateSessionPhoneNumber(fromNumber)
  }

  if (!fromNumber) {
    throw new Error('Update your number in Profile so you can place the call.')
  }

  const body: Record<string, unknown> = {
    fromNumber,
    toNumber,
    contextType: context?.contextType ?? 'DEPARTMENT',
  }
  if (context?.ticketNumber) body.ticketNumber = context.ticketNumber
  const customerId = context?.customerId != null && context.customerId !== '' ? Number(context.customerId) : NaN
  if (Number.isFinite(customerId)) body.customerId = customerId
  if (context?.customerName) body.customerName = context.customerName
  if (context?.departmentType) body.departmentType = context.departmentType
  if (context?.subServiceName) body.subServiceName = context.subServiceName

  try {
    const result = await authedApiRequest<AirtelClickToCallResponse>(`${AIRTEL_API_BASE}/click-to-call`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
    if (result?.success !== false) {
      writeCooldownUntil(Date.now() + AIRTEL_CALL_COOLDOWN_MS)
    }
    return result
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    const match = msg.match(/wait\s+(\d+)\s*s/i)
    if (match) {
      writeCooldownUntil(Date.now() + Number(match[1]) * 1000)
    }
    throw err
  }
}

/** Calls made from one Help Center ticket (scoped like department calls: user = own, head = dept, admin = all). */
export async function getTicketCalls(ticketNumber: string, page = 0, size = 20): Promise<AirtelCallsPage> {
  const search = queryString({ ticketNumber, contextType: 'TICKET', page, size, sortDir: 'desc' })
  const response = await authedApiRequest<AirtelCallsPage | { data: AirtelCallsPage }>(
    `${AIRTEL_API_BASE}/department/calls?${search}`,
  )
  return 'pageNumber' in response ? response : response.data
}

/**
 * Calls History: every call the viewer may see (user = own, head = department, SuperAdmin = all),
 * optionally only ticket calls or only department calls, with recordings.
 */
export async function getCallsHistory(query: AirtelCallsQuery): Promise<AirtelCallsPage> {
  const response = await authedApiRequest<AirtelCallsPage | { data: AirtelCallsPage }>(
    `${AIRTEL_API_BASE}/department/calls?${queryString({ sortDir: 'desc', ...query })}`,
  )
  return 'pageNumber' in response ? response : response.data
}

/** Department-context calls with one customer (customer drawer → Calls). */
export async function getCustomerDepartmentCalls(
  customerId: number | string,
  departmentType?: string,
  page = 0,
  size = 20,
): Promise<AirtelCallsPage> {
  const search = queryString({
    customerId,
    contextType: 'DEPARTMENT',
    page,
    size,
    sortDir: 'desc',
    ...(departmentType ? { departmentType } : {}),
  } as AirtelCallsQuery)
  const response = await authedApiRequest<AirtelCallsPage | { data: AirtelCallsPage }>(
    `${AIRTEL_API_BASE}/department/calls?${search}`,
  )
  return 'pageNumber' in response ? response : response.data
}

/** Move a call to a ticket, or back to the department. */
export async function moveCallContext(
  callId: string | number,
  target: { contextType: 'TICKET'; ticketNumber: string } | { contextType: 'DEPARTMENT' },
): Promise<AirtelCallDetail> {
  const response = await authedApiRequest<AirtelCallDetail | { data: AirtelCallDetail }>(
    `${AIRTEL_API_BASE}/calls/${encodeURIComponent(String(callId))}/context`,
    { method: 'PATCH', body: JSON.stringify(target) },
  )
  return 'id' in response ? response : response.data
}

export interface ClickToCallPermissionsData {
  permissions: Record<string, boolean>
  currentDepartmentEnabled: boolean
}

export async function getClickToCallPermissions(): Promise<ClickToCallPermissionsData> {
  const response = await authedApiRequest<{ data?: ClickToCallPermissionsData } & Partial<ClickToCallPermissionsData>>(
    `${AIRTEL_API_BASE}/click-to-call/permissions`,
  )
  const payload = response?.data ?? response
  return {
    permissions: payload?.permissions ?? {},
    currentDepartmentEnabled: payload?.currentDepartmentEnabled ?? true,
  }
}

export async function updateClickToCallPermissions(
  permissions: Record<string, boolean>,
): Promise<ClickToCallPermissionsData> {
  const response = await authedApiRequest<{ data?: ClickToCallPermissionsData } & Partial<ClickToCallPermissionsData>>(
    `${AIRTEL_API_BASE}/click-to-call/permissions`,
    { method: 'PUT', body: JSON.stringify(permissions) },
  )
  const payload = response?.data ?? response
  return {
    permissions: payload?.permissions ?? permissions,
    currentDepartmentEnabled: payload?.currentDepartmentEnabled ?? true,
  }
}

/** The Airtel number of click-to-call saved in Settings; empty when the server's own is used. Super admin only. */
export async function getClickToCallNumber(): Promise<string> {
  const response = await authedApiRequest<{ data?: { number?: string } }>(`${AIRTEL_API_BASE}/click-to-call/number`)
  return response?.data?.number ?? ''
}

export async function updateClickToCallNumber(number: string): Promise<string> {
  const response = await authedApiRequest<{ data?: { number?: string }; message?: string; success?: boolean }>(
    `${AIRTEL_API_BASE}/click-to-call/number`,
    { method: 'PUT', body: JSON.stringify({ number }) },
  )
  if (response?.success === false) throw new Error(response.message || 'The number was not saved.')
  return response?.data?.number ?? number
}

export interface ClickToCallPromptsData {
  defaultPrompt: string
  departmentPrompts: Record<string, string>
}

export async function getClickToCallPrompts(): Promise<ClickToCallPromptsData> {
  const response = await authedApiRequest<{ data?: ClickToCallPromptsData } & Partial<ClickToCallPromptsData>>(
    `${AIRTEL_API_BASE}/click-to-call/prompts`,
  )
  const payload = response?.data ?? response
  return {
    defaultPrompt: payload?.defaultPrompt ?? '',
    departmentPrompts: payload?.departmentPrompts ?? {},
  }
}

export async function updateClickToCallPrompts(
  data: ClickToCallPromptsData,
): Promise<ClickToCallPromptsData> {
  const response = await authedApiRequest<{ data?: ClickToCallPromptsData } & Partial<ClickToCallPromptsData>>(
    `${AIRTEL_API_BASE}/click-to-call/prompts`,
    { method: 'PUT', body: JSON.stringify(data) },
  )
  const payload = response?.data ?? response
  return {
    defaultPrompt: payload?.defaultPrompt ?? data.defaultPrompt,
    departmentPrompts: payload?.departmentPrompts ?? data.departmentPrompts,
  }
}

export async function getClickToCallAuditPermissions(): Promise<Record<string, boolean>> {
  const response = await authedApiRequest<{ data?: Record<string, boolean> }>(
    `${AIRTEL_API_BASE}/click-to-call/audit-permissions`,
  )
  return response?.data ?? {}
}

export async function updateClickToCallAuditPermissions(
  permissions: Record<string, boolean>,
): Promise<Record<string, boolean>> {
  const response = await authedApiRequest<{ data?: Record<string, boolean> }>(
    `${AIRTEL_API_BASE}/click-to-call/audit-permissions`,
    { method: 'PUT', body: JSON.stringify(permissions) },
  )
  return response?.data ?? permissions
}

export async function testClickToCallAudit(params: {
  departmentType: string
  prompt?: string
  transcript?: string
  file?: File | null
}): Promise<CallAnalysis> {
  const body = new FormData()
  if (params.departmentType) body.append('departmentType', params.departmentType)
  if (params.prompt?.trim()) body.append('prompt', params.prompt.trim())
  if (params.transcript?.trim()) body.append('transcript', params.transcript.trim())
  if (params.file) body.append('file', params.file)
  const response = await authedApiRequest<CallAnalysis | { data: CallAnalysis }>(
    `${AIRTEL_API_BASE}/click-to-call/test-audit`,
    { method: 'POST', body },
  )
  return 'status' in response ? response : response.data
}
