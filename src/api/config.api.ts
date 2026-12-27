import { apiClient } from './axios'

export interface SmtpConfigDTO {
  id?: number
  username: string
  password?: string
  host: string
  port: number
  fromEmail: string
  fromName: string
  authEnabled: boolean
  starttlsEnabled: boolean
  sslEnabled?: boolean
  active?: boolean
  templateId?: number
  templateName?: string
}

export interface TemplateDTO {
  templateId?: number
  templateName: string
  templateType: 'EMAIL' | 'WHATSAPP' | 'NOTIFICATION' | string
  emailSubject: string
  emailBody: string
  createdAt?: string
}

export interface WebhookConfig {
  id?: string
  name: string
  url: string
  token?: string
  enabled: boolean
  eventTypes: string[]
}

export interface TutorialDTO {
  id?: string | number
  title: string
  description: string
  category?: string
  departmentType: string
  duration?: string
  type?: 'video' | 'article'
  thumbnailUrl?: string
  videoUrl?: string
  tags?: string
  published?: boolean
  publishedAt?: string
}

export interface HrmSmtpConfig {
  host: string
  port: number
  username: string
  password?: string
  fromEmail: string
  fromName: string
  authEnabled: boolean
  starttlsEnabled: boolean
  active?: boolean
}

export async function getCompletedAssignmentPasswordStatus(): Promise<boolean> {
  const response = await apiClient.get<CustomApiResponse<{ configured: boolean }>>(
    '/api/config/completed-customer-assignment-password',
  )
  return Boolean(response.data?.data?.configured)
}

export async function saveCompletedAssignmentPassword(password: string): Promise<void> {
  await apiClient.put('/api/config/completed-customer-assignment-password', { password })
}

interface CustomApiResponse<T> {
  status?: string | number
  message?: string
  data?: T
  success?: boolean
}

// ── SMTP ────────────────────────────────────────────────────────────────────────
export async function getSmtpConfigs(): Promise<SmtpConfigDTO[]> {
  try {
    const res = await apiClient.get<CustomApiResponse<SmtpConfigDTO[]> | SmtpConfigDTO[]>('/api/smtp/config/fetch')
    const payload = res.data
    if (Array.isArray(payload)) return payload
    if (payload && Array.isArray(payload.data)) return payload.data
    return []
  } catch (err) {
    console.warn('Failed to fetch SMTP configs:', err)
    return []
  }
}

export async function createSmtpConfig(dto: SmtpConfigDTO): Promise<SmtpConfigDTO> {
  const res = await apiClient.post<CustomApiResponse<SmtpConfigDTO>>('/api/smtp/config/create', dto)
  return res.data?.data || dto
}

export async function updateSmtpConfig(dto: SmtpConfigDTO): Promise<SmtpConfigDTO> {
  const res = await apiClient.patch<CustomApiResponse<SmtpConfigDTO>>('/api/smtp/config/update', dto)
  return res.data?.data || dto
}

export async function deleteSmtpConfig(id: number): Promise<void> {
  await apiClient.delete(`/api/smtp/config/delete/${id}`)
}

export async function testSmtpEmail(recipientEmail: string, dto: SmtpConfigDTO): Promise<void> {
  await apiClient.post(`/api/smtp/test?recipientEmail=${encodeURIComponent(recipientEmail)}`, dto)
}

export async function sendFaceEnrollLink(recipientUsername: string, link: string): Promise<void> {
  await apiClient.post(
    `/api/smtp/sendFaceLink?recipientUsername=${encodeURIComponent(recipientUsername)}&link=${encodeURIComponent(link)}`,
  )
}

// ── HRM SMTP ────────────────────────────────────────────────────────────────────
// SMSB proxies HRM SMTP settings to HRM-System-backend via /api/hrm/integration/smtp-settings
export async function getHrmSmtpConfig(): Promise<HrmSmtpConfig | null> {
  try {
    const res = await apiClient.get<CustomApiResponse<any>>('/api/hrm/integration/smtp-settings')
    const payload = res.data
    // SMSB wraps response as: { status, message, data: { data: HrmSmtpSettingsDto, ... } }
    const inner = payload?.data
    if (inner && 'data' in inner && inner.data) return inner.data as HrmSmtpConfig
    if (inner && 'host' in inner) return inner as HrmSmtpConfig
    return null
  } catch {
    return null
  }
}

export async function saveHrmSmtpConfig(dto: HrmSmtpConfig): Promise<void> {
  await apiClient.put('/api/hrm/integration/smtp-settings', dto)
}

export async function testHrmSmtpEmail(toEmail: string): Promise<void> {
  await apiClient.post('/api/hrm/smtp/test', { toEmail })
}

// ── Templates ───────────────────────────────────────────────────────────────────
export async function getTemplates(templateId?: number): Promise<TemplateDTO[]> {
  try {
    const url = templateId ? `/api/smtp/templates/fetch?templateId=${templateId}` : '/api/smtp/templates/fetch'
    const res = await apiClient.get<CustomApiResponse<TemplateDTO[]> | TemplateDTO[]>(url)
    const payload = res.data
    if (Array.isArray(payload)) return payload
    if (payload && Array.isArray(payload.data)) return payload.data
    return []
  } catch (err) {
    console.warn('Failed to fetch templates:', err)
    return []
  }
}

export async function createTemplate(dto: TemplateDTO): Promise<TemplateDTO> {
  const res = await apiClient.post<CustomApiResponse<TemplateDTO>>('/api/smtp/template/create', dto)
  return res.data?.data || dto
}

export async function updateTemplate(action: 'edit' | 'delete', dto: Partial<TemplateDTO>): Promise<void> {
  await apiClient.patch(`/api/smtp/template/update?action=${action}`, dto)
}

// ── WhatsApp Flows ──────────────────────────────────────────────────────────────
export async function getWhatsAppConfigs(): Promise<Record<string, string>> {
  try {
    const res = await apiClient.get<CustomApiResponse<Record<string, string>> | Record<string, string>>(
      '/api/config/fetch?configurationType=WHATSAPP_FLOW_IDS',
    )
    const payload = res.data
    if (payload && 'data' in payload && payload.data && typeof payload.data === 'object') {
      return payload.data as Record<string, string>
    }
    if (payload && typeof payload === 'object') return payload as Record<string, string>
    return {}
  } catch (err) {
    console.warn('Failed to fetch WhatsApp configs:', err)
    return {}
  }
}

export async function saveWhatsAppConfigs(configs: Record<string, string>): Promise<void> {
  await apiClient.post('/api/config/create', {
    ...configs,
    configurationType: 'WHATSAPP_FLOW_IDS',
  })
}

export interface WhatsAppMetaTemplateItem {
  key: string
  label: string
  templateName: string
  defaultTemplateName: string
  enabled: boolean
  variablesHint: string
  hasButton: boolean
  /** Only for the call reminder: how long before the call. */
  minutes?: number
}

export async function getWhatsAppMetaTemplates(): Promise<WhatsAppMetaTemplateItem[]> {
  const res = await apiClient.get<CustomApiResponse<WhatsAppMetaTemplateItem[]>>(
    '/api/config/whatsapp-templates',
  )
  return Array.isArray(res.data?.data) ? res.data.data : []
}

export async function saveWhatsAppMetaTemplates(
  templates: Array<{ key: string; templateName: string; enabled: boolean; minutes?: number }>,
): Promise<WhatsAppMetaTemplateItem[]> {
  const res = await apiClient.put<CustomApiResponse<WhatsAppMetaTemplateItem[]>>(
    '/api/config/whatsapp-templates',
    templates,
  )
  return Array.isArray(res.data?.data) ? res.data.data : []
}

export async function testWhatsAppMetaTemplate(payload: {
  phone: string
  templateKey: string
  templateName?: string
}): Promise<string> {
  const res = await apiClient.post<CustomApiResponse<string>>(
    '/api/config/whatsapp-templates/test',
    payload,
  )
  if (res.data?.success === false) {
    throw new Error(res.data.message || 'Failed to send test WhatsApp template')
  }
  return res.data?.message || 'Test WhatsApp template sent'
}

// ── Voice OBD ────────────────────────────────────────────────────────────────
export async function getCloudshopeConfigs(): Promise<Record<string, string>> {
  try {
    const res = await apiClient.get<CustomApiResponse<any>>('/api/v1/voice/config')
    const d = res.data?.data || res.data
    if (d && typeof d === 'object') {
      return {
        cloudshopeToken: d.maskedToken || '',
        cloudshopeCallingNumber: d.callingNumber || '',
        cloudshopeVoiceFileId: d.defaultVoiceFileId || '',
        cloudshopeEnabled: String(d.enabled ?? true),
        cloudshopeCallbackUrl: d.callbackUrl || '',
        cloudshopeApiUrl: d.apiUrl || '',
      }
    }
    return {}
  } catch (err) {
    console.warn('Failed to fetch Cloudshope OBD configs:', err)
    return {}
  }
}

export async function saveCloudshopeConfigs(configs: Record<string, string>): Promise<void> {
  const payload: any = {
    callingNumber: configs.cloudshopeCallingNumber,
    defaultVoiceFileId: configs.cloudshopeVoiceFileId,
    enabled: configs.cloudshopeEnabled !== 'false',
    callbackUrl: configs.cloudshopeCallbackUrl,
    apiUrl: configs.cloudshopeApiUrl,
  }
  if (configs.cloudshopeToken && !configs.cloudshopeToken.includes('••••')) {
    payload.token = configs.cloudshopeToken
  }
  await apiClient.put('/api/v1/voice/config', payload)
}

export async function testCloudshopeConnection(phoneNumber: string): Promise<{
  success: boolean
  message: string
}> {
  try {
    const res = await apiClient.post<CustomApiResponse<any>>('/api/v1/voice/test-call', {
      phoneNumber,
    })
    const d = res.data?.data || res.data
    const isSuccess = d?.status === 'SUCCESS' || d?.success === true
    return {
      success: isSuccess,
      message: d?.message || (isSuccess ? 'Test call initiated successfully' : 'Test call failed'),
    }
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error('Unknown error')
    return {
      success: false,
      message: error.message || 'Test call failed with unknown error',
    }
  }
}

// ── Customer Management & Dynamic Service Templates ────────────────────────────
export async function getOnboardingStatus(): Promise<boolean> {
  try {
    const res = await apiClient.get<CustomApiResponse<string | boolean>>('/api/settings/onboarding-status/fetch')
    const val = res.data?.data
    return val === true || val === 'true'
  } catch {
    return false
  }
}

export async function updateOnboardingStatus(onboardingStatus: boolean): Promise<boolean> {
  const res = await apiClient.post<CustomApiResponse<boolean>>('/api/settings/onboarding-status/update', {
    onboardingStatus,
  })
  return res.data?.data ?? onboardingStatus
}

export async function getServiceDataTemplate(): Promise<Record<string, string>> {
  try {
    const res = await apiClient.get<CustomApiResponse<Record<string, string>>>('/api/config/get/service-data-template')
    return res.data?.data || {}
  } catch {
    return {}
  }
}

export async function saveServiceDataTemplate(template: Record<string, string>): Promise<void> {
  await apiClient.put('/api/config/manage/service-data-template', template)
}

// ── Department Config / Completion Email ────────────────────────────────────────
export interface ServiceCompletionMethodConfig {
  iSendEmail?: boolean
}

export async function getServiceCompletionMethods(): Promise<Record<string, ServiceCompletionMethodConfig>> {
  try {
    const res = await apiClient.get<CustomApiResponse<Record<string, ServiceCompletionMethodConfig>>>(
      '/api/config/department/completionMethod',
    )
    return res.data?.data || {}
  } catch {
    return {}
  }
}

export async function updateServiceCompletionMethod(departmentType: string, isSendEmail: boolean): Promise<void> {
  await apiClient.patch('/api/config/service-completion-method', {
    departmentType,
    isSendEmail,
  })
}

// ── Webhooks ────────────────────────────────────────────────────────────────────
export async function getWebhooks(): Promise<WebhookConfig[]> {
  try {
    const res = await apiClient.get<CustomApiResponse<WebhookConfig[]> | WebhookConfig[]>('/api/config/webhooks')
    const payload = res.data
    if (Array.isArray(payload)) return payload
    if (payload && Array.isArray(payload.data)) return payload.data
    return []
  } catch {
    return []
  }
}

export async function getWebhookEventTypes(): Promise<string[]> {
  try {
    const res = await apiClient.get<CustomApiResponse<string[]> | string[]>('/api/config/webhooks/event-types')
    const payload = res.data
    if (Array.isArray(payload)) return payload
    if (payload && Array.isArray(payload.data)) return payload.data
    return [
      'CUSTOMER_REGISTERED',
      'ONBOARDING_COMPLETED',
      'SERVICE_STATUS_CHANGED',
      'PAYMENT_CONFIRMED',
      'TICKET_CREATED',
      'CALL_COMPLETED',
    ]
  } catch {
    return [
      'CUSTOMER_REGISTERED',
      'ONBOARDING_COMPLETED',
      'SERVICE_STATUS_CHANGED',
      'PAYMENT_CONFIRMED',
      'TICKET_CREATED',
      'CALL_COMPLETED',
    ]
  }
}

export async function createWebhook(webhook: WebhookConfig): Promise<WebhookConfig> {
  const res = await apiClient.post<CustomApiResponse<WebhookConfig>>('/api/config/webhooks', webhook)
  return res.data?.data || webhook
}

export async function updateWebhook(id: string, webhook: WebhookConfig): Promise<WebhookConfig> {
  const res = await apiClient.put<CustomApiResponse<WebhookConfig>>(`/api/config/webhooks/${id}`, webhook)
  return res.data?.data || webhook
}

export async function deleteWebhook(id: string): Promise<void> {
  await apiClient.delete(`/api/config/webhooks/${id}`)
}

// ── Tutorials ───────────────────────────────────────────────────────────────────
export async function getTutorials(): Promise<TutorialDTO[]> {
  try {
    const res = await apiClient.get<CustomApiResponse<TutorialDTO[]> | TutorialDTO[]>('/api/tutorials/admin')
    const payload = res.data
    if (Array.isArray(payload)) return payload
    if (payload && Array.isArray(payload.data)) return payload.data
    return []
  } catch {
    try {
      const fallback = await apiClient.get<CustomApiResponse<TutorialDTO[]> | TutorialDTO[]>('/api/tutorials')
      const payload = fallback.data
      if (Array.isArray(payload)) return payload
      if (payload && Array.isArray(payload.data)) return payload.data
      return []
    } catch {
      return []
    }
  }
}

export async function createTutorial(dto: TutorialDTO): Promise<TutorialDTO> {
  const res = await apiClient.post<CustomApiResponse<TutorialDTO>>('/api/tutorials/admin', dto)
  return res.data?.data || dto
}

export async function deleteTutorial(id: string | number): Promise<void> {
  await apiClient.delete(`/api/tutorials/admin/${id}`)
}

// ── Security ────────────────────────────────────────────────────────────────────
export async function resetSuperAdminPassword(): Promise<void> {
  await apiClient.post('/api/auth/admin/reset-admin-password', {})
}
