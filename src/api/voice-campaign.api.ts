import { ApiError, authedApiRequest } from './client'

const VOICE_API_BASE = '/api/v1/voice'

export interface VoiceCampaignItem {
  id: string
  sessionId: string
  provider: string
  campaignName?: string
  recipientNumber: string
  customerName?: string
  callingNumber?: string
  voiceFileId?: string
  ticketNumber?: string
  callPurpose?: string
  departmentType?: string
  status: string
  overallCallStatus: string
  providerResponse?: string
  createdAt: string
  metadata?: Record<string, unknown>
}

export interface VoiceCampaignPagination {
  pageNumber: number
  elementSize: number
  totalElements: number
  totalPage: number
  first?: boolean
  last?: boolean
}

export interface VoiceCampaignPage extends VoiceCampaignPagination {
  data: VoiceCampaignItem[]
  content?: VoiceCampaignItem[]
  total?: number
  totalPages?: number
}

export interface VoiceCampaignAnalytics {
  totalCampaigns: number
  totalInitiated: number
  totalSuccess: number
  totalFailed: number
  totalToday: number
}

export interface VoiceCampaignQuery {
  status?: string
  search?: string
  fromDate?: string
  toDate?: string
  page?: number
  size?: number
  sortBy?: string
  sortDir?: string
}

function queryString(params: Record<string, unknown>): string {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      q.append(k, String(v))
    }
  })
  return q.toString()
}

export async function getVoiceCampaigns(query: VoiceCampaignQuery = {}): Promise<VoiceCampaignPage> {
  const qs = queryString(query as Record<string, unknown>)
  const endpoint = `${VOICE_API_BASE}/campaigns${qs ? `?${qs}` : ''}`
  const response = await authedApiRequest<any>(endpoint)

  if (response && typeof response === 'object') {
    // If response is nested like { data: { data: [...], totalElements: ... } }
    if (response.data && !Array.isArray(response.data) && ('data' in response.data || 'content' in response.data)) {
      return response.data
    }
    return response
  }
  return { data: [], totalElements: 0, totalPage: 0, pageNumber: 0, elementSize: 15 } as any
}

export async function getVoiceCampaignAnalytics(): Promise<VoiceCampaignAnalytics> {
  const endpoint = `${VOICE_API_BASE}/campaigns/analytics`
  const response = await authedApiRequest<any>(endpoint)
  if (response && response.data && typeof response.data === 'object' && !Array.isArray(response.data)) {
    return response.data
  }
  return response || {}
}

export interface VoiceEventRule {
  eventKey: string
  label: string
  source?: string
  enabled: boolean
  campaignPrefix: string
  voiceFileId?: string
  callingNumber?: string
  builtIn?: boolean
  cooldownMinutes?: number | null
}

export interface VoiceConfig {
  enabled: boolean
  apiUrl: string
  maskedToken?: string
  tokenConfigured: boolean
  callingNumber: string
  defaultVoiceFileId: string
  callbackUrl?: string
  updatedBy?: string
  updatedAt?: string
  eventRules?: VoiceEventRule[]
}

export interface UpdateVoiceConfigInput {
  enabled?: boolean
  apiUrl?: string
  token?: string
  callingNumber?: string
  defaultVoiceFileId?: string
  callbackUrl?: string
  eventRules?: VoiceEventRule[]
}

export interface TestVoiceCallInput {
  phoneNumber: string
  voiceFileId?: string
  callingNumber?: string
}

export async function getVoiceConfig(): Promise<VoiceConfig> {
  const endpoint = `${VOICE_API_BASE}/config`
  const response = await authedApiRequest<any>(endpoint)
  if (response && response.data && typeof response.data === 'object') {
    return response.data
  }
  return response || {}
}

export async function updateVoiceConfig(input: UpdateVoiceConfigInput): Promise<VoiceConfig> {
  const endpoint = `${VOICE_API_BASE}/config`
  const response = await authedApiRequest<any>(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (response && response.data && typeof response.data === 'object') {
    return response.data
  }
  return response || {}
}

export async function sendTestVoiceCall(input: TestVoiceCallInput): Promise<any> {
  const endpoint = `${VOICE_API_BASE}/test-call`
  const response = await authedApiRequest<any>(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (response && response.data && typeof response.data === 'object') {
    return response.data
  }
  return response || {}
}

export interface AirtelObdResponseItem {
  id: string
  provider?: string
  sessionId?: string
  campaignId?: string
  campaignName?: string
  correlationId?: string
  phoneNumber?: string
  callStatus?: string
  dtmfResponse?: string
  durationSeconds?: number | null
  customerId?: number | null
  customerName?: string
  serviceType?: string
  subServiceName?: string
  departmentType?: string
  callPurpose?: string
  ticketNumber?: string | null
  assignedToEmail?: string | null
  rawPayload?: Record<string, unknown>
  receivedAt?: string
}

export interface AirtelPurposeAudioRule {
  id: string
  eventKey: string
  label: string
  source: string
  enabled: boolean
  mode: 'DTMF' | 'AUDIO'
  allowedInput: string
  cooldownMinutes: number
  audioUrl: string
  audioFileName?: string
  audioUploadedAt?: string
}

export interface AirtelObdConfig {
  enabled: boolean
  dtmfEnabled: boolean
  defaultAudioUrl: string
  defaultAudioFileName?: string
  audioUploadedAt?: string
  allowedInput: string
  cooldownMinutes: number
  purposeRules?: AirtelPurposeAudioRule[]
  updatedBy?: string
  updatedAt?: string
}

export interface UploadAirtelAudioResponse {
  success?: boolean
  audioUrl: string
  fileName?: string
  uploadedAt?: string
  savedAsDefault?: boolean
  message?: string
}

export async function getAirtelObdConfig(): Promise<AirtelObdConfig> {
  const res = await authedApiRequest<any>(`${VOICE_API_BASE}/airtel/obd/config`)
  return res?.data ?? res
}

export async function updateAirtelObdConfig(input: Partial<AirtelObdConfig>): Promise<AirtelObdConfig> {
  const res = await authedApiRequest<any>(`${VOICE_API_BASE}/airtel/obd/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  return res?.data ?? res
}

export async function uploadAirtelObdAudio(
  file: File,
  saveAsDefault = false,
): Promise<UploadAirtelAudioResponse> {
  const formData = new FormData()
  formData.append('files', file)
  formData.append('saveAsDefault', String(saveAsDefault))
  return authedApiRequest<UploadAirtelAudioResponse>(`${VOICE_API_BASE}/airtel/obd/upload-audio`, {
    method: 'POST',
    body: formData,
  })
}

export interface AirtelObdAnalytics {
  totalCallbacks: number
  answered: number
  missed: number
  dtmfReceived: number
  averageDurationSeconds: number | null
}

const AIRTEL_RESPONSES_PATH = VOICE_API_BASE + '/airtel/responses'

export async function getAirtelObdResponseAnalytics(signal?: AbortSignal): Promise<AirtelObdAnalytics> {
  try {
    const response = await authedApiRequest<AirtelObdAnalytics | { data: AirtelObdAnalytics }>(
      AIRTEL_RESPONSES_PATH + '/analytics',
      { signal },
    )
    const stats = response && typeof response === 'object' && 'data' in response ? response.data : response
    if (
      stats &&
      [stats.totalCallbacks, stats.answered, stats.missed, stats.dtmfReceived].every(Number.isFinite) &&
      (stats.averageDurationSeconds == null || Number.isFinite(stats.averageDurationSeconds))
    ) {
      return stats
    }
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw error
  }

  // Older gateways can serve callbacks before the dedicated analytics route is available.
  return summarizeAirtelObdResponses(signal)
}

async function summarizeAirtelObdResponses(signal?: AbortSignal): Promise<AirtelObdAnalytics> {
  const options = { size: 200 }
  const firstPage = await getAirtelObdResponses({ ...options, page: 0 }, signal)
  const summary: AirtelObdAnalytics = {
    totalCallbacks: 0,
    answered: 0,
    missed: 0,
    dtmfReceived: 0,
    averageDurationSeconds: null,
  }
  const seen = new Set<string>()
  let durationTotal = 0
  let durationCount = 0

  for (let page = 0; page < Math.max(1, firstPage.totalPage); page++) {
    signal?.throwIfAborted()
    const result = page === 0 ? firstPage : await getAirtelObdResponses({ ...options, page }, signal)
    for (const item of result.data) {
      if (seen.has(item.id)) continue
      seen.add(item.id)

      const status = callbackText(item.callStatus) || callbackText(item.rawPayload?.Overall_Call_Status)
        || callbackText(item.rawPayload?.overallCallStatus) || callbackText(item.rawPayload?.status)
      const digit = callbackText(item.dtmfResponse) || callbackText(item.rawPayload?.DTMF_Capture)
        || callbackText(item.rawPayload?.dtmf) || callbackText(item.rawPayload?.dtmfCapture)
      const duration = callbackDuration(item)
      summary.totalCallbacks += 1
      if (status === 'answered') summary.answered += 1
      if (status === 'missed') summary.missed += 1
      if (digit) summary.dtmfReceived += 1
      if (duration != null) {
        durationTotal += duration
        durationCount += 1
      }
    }
  }

  summary.averageDurationSeconds = durationCount ? durationTotal / durationCount : null
  return summary
}

function callbackText(value: unknown): string {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim().toLowerCase() : ''
  return text === 'null' ? '' : text
}

function callbackDuration(item: AirtelObdResponseItem): number | null {
  if (item.durationSeconds != null && Number.isFinite(item.durationSeconds) && item.durationSeconds >= 0) {
    return item.durationSeconds
  }
  const duration = callbackText(item.rawPayload?.Overall_Call_Duration)
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(duration)) return null
  return duration.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0)
}

export interface AirtelObdResponsePage extends VoiceCampaignPagination {
  data: AirtelObdResponseItem[]
  content?: AirtelObdResponseItem[]
}

export interface LaunchAirtelObdCampaignInput {
  campaignName: string
  dtmfEnabled: boolean
  phoneNumbers: string[]
  audioUrl: string
  allowedInput?: string
  callPurpose?: string
}

interface AirtelObdCampaignResult {
  success: boolean
  campaignName: string
  campaignId?: string
  airtelResponse?: { success?: boolean; campaignId?: string; message?: string }
}

export async function getAirtelObdResponses(query: {
  dtmf?: string
  campaignName?: string
  campaignId?: string
  page?: number
  size?: number
} = {}, signal?: AbortSignal): Promise<AirtelObdResponsePage> {
  type PagePayload = Partial<VoiceCampaignPagination> & {
    data?: AirtelObdResponseItem[]
    content?: AirtelObdResponseItem[]
    number?: number
    size?: number
    totalPages?: number
    message?: string
  }
  const qs = queryString(query)
  const endpoint = qs ? AIRTEL_RESPONSES_PATH + '?' + qs : AIRTEL_RESPONSES_PATH
  const response = await authedApiRequest<PagePayload | { data: PagePayload; message?: string }>(endpoint, { signal })
  const page = response?.data && !Array.isArray(response.data) ? response.data : response as PagePayload
  if (response?.message === 'Notification service offline' || page?.message === 'Notification service offline') {
    throw new Error('Notification service offline')
  }
  const items = page?.data ?? page?.content
  if (!Array.isArray(items)) throw new Error('Airtel webhook responses are unavailable')

  // Airtel callback records may have no provider field. Reject rows explicitly tagged for other providers.
  const data = items.filter((item) => item && (
    !item.provider || callbackText(item.provider).startsWith('airtel')
  ))
  const elementSize = (page.elementSize ?? page.size ?? query.size) || 20
  const totalElements = page.totalElements ?? data.length
  return {
    ...page,
    data,
    content: page.content ? data : undefined,
    totalElements,
    totalPage: page.totalPage ?? page.totalPages ?? Math.ceil(totalElements / elementSize),
    pageNumber: page.pageNumber ?? page.number ?? query.page ?? 0,
    elementSize,
  }
}

export async function getHelpCenterObdResponses(query: {
  departmentType?: string
  status?: string
  dtmf?: string
  search?: string
  ticketNumber?: string
  fromDate?: string
  toDate?: string
  page?: number
  size?: number
} = {}, signal?: AbortSignal): Promise<AirtelObdResponsePage> {
  type PagePayload = Partial<VoiceCampaignPagination> & {
    data?: AirtelObdResponseItem[]
    content?: AirtelObdResponseItem[]
    number?: number
    size?: number
    totalPages?: number
    message?: string
  }
  const qs = queryString(query)
  const endpoint = `${VOICE_API_BASE}/airtel/department/responses${qs ? '?' + qs : ''}`
  const response = await authedApiRequest<PagePayload | { data: PagePayload; message?: string }>(endpoint, { signal })
  const page = response?.data && !Array.isArray(response.data) ? response.data : response as PagePayload
  if (response?.message === 'Notification service offline' || page?.message === 'Notification service offline') {
    throw new Error('Notification service offline')
  }
  const items = page?.data ?? page?.content ?? []
  const elementSize = (page?.elementSize ?? page?.size ?? query.size) || 20
  const totalElements = page?.totalElements ?? items.length
  return {
    ...page,
    data: items,
    content: page?.content ? items : undefined,
    totalElements,
    totalPage: page?.totalPage ?? page?.totalPages ?? Math.ceil(totalElements / elementSize),
    pageNumber: page?.pageNumber ?? page?.number ?? query.page ?? 0,
    elementSize,
  }
}

export async function launchAirtelObdCampaign(input: LaunchAirtelObdCampaignInput): Promise<AirtelObdCampaignResult> {
  return authedApiRequest<AirtelObdCampaignResult>(`${VOICE_API_BASE}/airtel/obd/campaigns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}
