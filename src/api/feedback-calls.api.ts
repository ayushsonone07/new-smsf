import { authedApiRequest } from './client'

const BASE = '/api/v1/voice/feedback-calls'

export interface ServiceFeedbackConfig {
  id?: number
  enabled: boolean
  checkpointSchedule: string
  missedRetrySchedule: string
  positiveDtmf: string
  negativeDtmf: string
  callingWindowStart: string
  callingWindowEnd: string
  notifyOnNegativeFeedback: boolean
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface ServiceFeedbackCycle {
  id: number
  customerId?: number | null
  customerName?: string | null
  businessName?: string | null
  customerPhone: string
  customerEmail?: string | null
  serviceType?: string | null
  departmentName?: string | null
  assignedUserId?: number | null
  assignedUserName?: string | null
  assignedUserEmail?: string | null
  departmentHeadName?: string | null
  departmentHeadEmail?: string | null
  cycleStatus: 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | string
  latestFeedback: 'PENDING' | 'POSITIVE' | 'NEGATIVE' | 'NO_RESPONSE' | string
  latestDtmf?: string | null
  currentCheckpointIndex: number
  currentCheckpointLabel?: string | null
  checkpointRetryCount: number
  totalCallsMade: number
  lastCallStatus?: string | null
  lastCallAt?: string | null
  t0AnchorAt: string
  checkpointStartedAt?: string | null
  nextCallAt?: string | null
  callingWindowStart?: string | null
  callingWindowEnd?: string | null
  triggeredBy?: string | null
  createdAt: string
  updatedAt?: string | null
}

export interface ServiceFeedbackAttempt {
  id: number
  cycleId: number
  checkpointIndex: number
  checkpointLabel?: string | null
  retryNumber: number
  sessionId?: string | null
  callStatus?: string | null
  dtmfResponse?: string | null
  feedbackResult?: string | null
  calledAt: string
  respondedAt?: string | null
}

export interface FeedbackCustomerOption {
  customerId: number
  customerName?: string | null
  businessName?: string | null
  phoneNumber?: string | null
  email?: string | null
  services: Array<{
    serviceType?: string | null
    departmentName?: string | null
    assignedUserName?: string | null
    assignedUserEmail?: string | null
    departmentHeadEmail?: string | null
  }>
}

export interface FeedbackAnalytics {
  total: number
  active: number
  completed: number
  positive: number
  negative: number
  pending: number
  noResponse: number
  departments: string[]
}

export interface FeedbackCyclePage {
  content: ServiceFeedbackCycle[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in (res as Record<string, unknown>)) {
    return (res as { data: T }).data
  }
  return res as T
}

export async function fetchFeedbackConfig(): Promise<ServiceFeedbackConfig> {
  const res = await authedApiRequest(`${BASE}/config`)
  return unwrap<ServiceFeedbackConfig>(res)
}

export async function updateFeedbackConfig(
  payload: Partial<ServiceFeedbackConfig>,
): Promise<ServiceFeedbackConfig> {
  const res = await authedApiRequest(`${BASE}/config`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  return unwrap<ServiceFeedbackConfig>(res)
}

export async function fetchFeedbackAnalytics(): Promise<FeedbackAnalytics> {
  const res = await authedApiRequest(`${BASE}/analytics`)
  return unwrap<FeedbackAnalytics>(res)
}

export async function fetchFeedbackCycles(params: {
  search?: string
  feedback?: string
  department?: string
  cycleStatus?: string
  page?: number
  size?: number
}): Promise<FeedbackCyclePage> {
  const q = new URLSearchParams()
  if (params.search) q.set('search', params.search)
  if (params.feedback && params.feedback !== 'ALL') q.set('feedback', params.feedback)
  if (params.department && params.department !== 'ALL') q.set('department', params.department)
  if (params.cycleStatus && params.cycleStatus !== 'ALL') q.set('cycleStatus', params.cycleStatus)
  q.set('page', String(params.page ?? 0))
  q.set('size', String(params.size ?? 20))
  const res = await authedApiRequest(`${BASE}/cycles?${q.toString()}`)
  return unwrap<FeedbackCyclePage>(res)
}

export async function fetchFeedbackAttempts(cycleId: number): Promise<ServiceFeedbackAttempt[]> {
  const res = await authedApiRequest(`${BASE}/cycles/${cycleId}/attempts`)
  return unwrap<ServiceFeedbackAttempt[]>(res)
}

export async function searchFeedbackCustomers(search: string): Promise<FeedbackCustomerOption[]> {
  const q = new URLSearchParams()
  if (search) q.set('search', search)
  const res = await authedApiRequest(`${BASE}/customers?${q.toString()}`)
  return unwrap<FeedbackCustomerOption[]>(res)
}

export async function triggerFeedbackCycle(payload: {
  customerId: number
  serviceType?: string
  callingWindowStart: string
  callingWindowEnd: string
}): Promise<ServiceFeedbackCycle> {
  const res = await authedApiRequest(`${BASE}/trigger`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return unwrap<ServiceFeedbackCycle>(res)
}

export interface BulkFeedbackTriggerSummary {
  startedCount: number
  skippedActiveCount: number
  skippedNoPhoneCount: number
  skippedDepartmentCount: number
  totalCustomersEvaluated: number
  callingWindowStart: string
  callingWindowEnd: string
  scheduledAt: string
  immediateWindow: boolean
}

export async function triggerAllFeedbackCycles(payload: {
  department?: string
  callingWindowStart: string
  callingWindowEnd: string
}): Promise<BulkFeedbackTriggerSummary> {
  const res = await authedApiRequest(`${BASE}/trigger-all`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return unwrap<BulkFeedbackTriggerSummary>(res)
}

export async function triggerFeedbackCallNow(cycleId: number): Promise<ServiceFeedbackCycle> {
  const res = await authedApiRequest(`${BASE}/cycles/${cycleId}/call-now`, {
    method: 'POST',
  })
  return unwrap<ServiceFeedbackCycle>(res)
}

export async function cancelFeedbackCycle(cycleId: number): Promise<ServiceFeedbackCycle> {
  const res = await authedApiRequest(`${BASE}/cycles/${cycleId}/cancel`, {
    method: 'POST',
  })
  return unwrap<ServiceFeedbackCycle>(res)
}
