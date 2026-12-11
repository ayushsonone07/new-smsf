import { authedApiRequest } from './client'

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
  sessionId?: string
  campaignId?: string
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
} = {}): Promise<AirtelObdResponsePage> {
  const qs = queryString(query as Record<string, unknown>)
  const endpoint = `${VOICE_API_BASE}/airtel/responses${qs ? `?${qs}` : ''}`
  const response = await authedApiRequest<any>(endpoint)
  if (query.campaignName && response?.message === 'Notification service offline') {
    throw new Error(response.message)
  }
  if (response && typeof response === 'object') {
    if (response.data && !Array.isArray(response.data) && ('data' in response.data || 'content' in response.data)) {
      return response.data
    }
    return response
  }
  return { data: [], totalElements: 0, totalPage: 0, pageNumber: 0, elementSize: 20 }
}

export async function launchAirtelObdCampaign(input: LaunchAirtelObdCampaignInput): Promise<AirtelObdCampaignResult> {
  return authedApiRequest<AirtelObdCampaignResult>(`${VOICE_API_BASE}/airtel/obd/campaigns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}
