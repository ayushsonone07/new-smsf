import { authedApiRequest } from './client'

export interface HelpCenterConfigItem {
  id: number
  name: string
  code: string
  category?: string | null
  color?: string | null
  followupHours?: number | null
  resolveHours?: number | null
  sortOrder: number
  isActive: boolean
  isDefault: boolean
  isSystem: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

interface HelpCenterConfigResponse {
  status?: string
  message?: string
  success?: boolean
  data?: HelpCenterConfigItem[]
}

export interface CreateTicketStatusRequest {
  name: string
  isActive: boolean
  isDefault: boolean
  followupHours?: number | null
  resolveHours?: number | null
}

export interface CreateTicketPriorityRequest {
  name: string
  followupHours: number
  resolveHours: number
  color: string
  sortOrder: number
  isActive: boolean
  isDefault: boolean
}

export interface SlaAlertConfig {
  id?: number
  notifyDepartmentUser: boolean
  notifyDepartmentHead: boolean
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface UpdateTicketStatusRequest {
  name: string
  sortOrder: number
  isActive: boolean
  isDefault: boolean
  followupHours?: number | null
  resolveHours?: number | null
}

async function fetchConfigItems(path: 'statuses' | 'priorities') {
  const response = await authedApiRequest<HelpCenterConfigResponse>(
    `/api/help-center/config/${path}`,
  )

  return Array.isArray(response?.data) ? response.data : []
}

export function fetchTicketStatuses() {
  return fetchConfigItems('statuses')
}

export function fetchTicketPriorities() {
  return fetchConfigItems('priorities')
}

export async function fetchSlaAlertConfig(): Promise<SlaAlertConfig> {
  const response = await authedApiRequest<{ data?: SlaAlertConfig; success?: boolean }>(
    '/api/help-center/config/sla-alerts',
  )
  const data = response?.data ?? (response as unknown as SlaAlertConfig)
  return {
    notifyDepartmentUser: data?.notifyDepartmentUser !== false,
    notifyDepartmentHead: data?.notifyDepartmentHead !== false,
    updatedBy: data?.updatedBy ?? null,
    updatedAt: data?.updatedAt ?? null,
  }
}

export async function updateSlaAlertConfig(payload: {
  notifyDepartmentUser: boolean
  notifyDepartmentHead: boolean
}): Promise<SlaAlertConfig> {
  const response = await authedApiRequest<{ data?: SlaAlertConfig; success?: boolean; message?: string }>(
    '/api/help-center/config/sla-alerts',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-User-Role': 'SUPER_ADMIN' },
      body: JSON.stringify(payload),
    },
  )
  const data = response?.data ?? (response as unknown as SlaAlertConfig)
  if (!data || response?.success === false) {
    throw new Error(response?.message || 'Could not update SLA alert config')
  }
  return {
    notifyDepartmentUser: data.notifyDepartmentUser !== false,
    notifyDepartmentHead: data.notifyDepartmentHead !== false,
    updatedBy: data.updatedBy ?? null,
    updatedAt: data.updatedAt ?? null,
  }
}

export async function createTicketStatus(payload: CreateTicketStatusRequest) {
  const response = await authedApiRequest<
    Omit<HelpCenterConfigResponse, 'data'> & { data?: HelpCenterConfigItem }
  >('/api/help-center/config/statuses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  const data = response?.data ?? (response as unknown as HelpCenterConfigItem)
  if (!data || response?.success === false) {
    throw new Error(response?.message || 'Could not create ticket status')
  }

  return data
}

export async function createTicketPriority(payload: CreateTicketPriorityRequest) {
  const response = await authedApiRequest<
    Omit<HelpCenterConfigResponse, 'data'> & { data?: HelpCenterConfigItem }
  >('/api/help-center/config/priorities', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  const data = response?.data ?? (response as unknown as HelpCenterConfigItem)
  if (!data || response?.success === false) {
    throw new Error(response?.message || 'Could not create ticket priority')
  }

  return data
}

export async function updateTicketPriority(id: number, payload: CreateTicketPriorityRequest) {
  const response = await authedApiRequest<
    Omit<HelpCenterConfigResponse, 'data'> & { data?: HelpCenterConfigItem }
  >(`/api/help-center/config/priorities/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  const data = response?.data ?? (response as unknown as HelpCenterConfigItem)
  if (!data || response?.success === false) {
    throw new Error(response?.message || 'Could not update ticket priority')
  }

  return data
}

export async function deleteTicketPriority(id: number) {
  const response = await authedApiRequest<Omit<HelpCenterConfigResponse, 'data'>>(
    `/api/help-center/config/priorities/${id}`,
    {
      method: 'DELETE',
      headers: { 'X-User-Role': 'SUPER_ADMIN' },
    },
  )

  if (response?.success === false) {
    throw new Error(response?.message || 'Could not delete ticket priority')
  }
}

export async function updateTicketStatusConfig(id: number, payload: UpdateTicketStatusRequest) {
  const response = await authedApiRequest<
    Omit<HelpCenterConfigResponse, 'data'> & { data?: HelpCenterConfigItem }
  >(`/api/help-center/config/statuses/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-User-Role': 'SUPER_ADMIN' },
    body: JSON.stringify(payload),
  })
  const data = response?.data ?? (response as unknown as HelpCenterConfigItem)
  if (!data || response?.success === false) throw new Error(response?.message || 'Could not update ticket status')
  return data
}

export async function deleteTicketStatusConfig(id: number) {
  const response = await authedApiRequest<Omit<HelpCenterConfigResponse, 'data'>>(
    `/api/help-center/config/statuses/${id}`,
    { method: 'DELETE', headers: { 'X-User-Role': 'SUPER_ADMIN' } },
  )
  if (response?.success === false) throw new Error(response?.message || 'Could not delete ticket status')
}

export async function setTicketConfigActive(
  type: 'status' | 'priority',
  id: number,
  active: boolean,
) {
  const path = type === 'status' ? 'statuses' : 'priorities'
  const response = await authedApiRequest<Omit<HelpCenterConfigResponse, 'data'> & { data?: HelpCenterConfigItem }>(
    `/api/help-center/config/${path}/${id}/toggle-active?active=${active}`,
    { method: 'PATCH' },
  )

  if (response?.success === false) {
    throw new Error(response?.message || `Could not ${active ? 'activate' : 'deactivate'} ticket ${type}`)
  }

  return response?.data ?? (response as unknown as HelpCenterConfigItem)
}

export interface TicketObdAckConfig {
  id?: number
  enabled: boolean
  protectedStatuses: string
  retrySchedule: string
  positiveDtmf: string
  negativeDtmf: string
  callingWindowStart: string
  callingWindowEnd: string
  notifyOnExhausted: boolean
  updatedBy?: string | null
  updatedAt?: string | null
}

export async function fetchObdAckConfig(): Promise<TicketObdAckConfig> {
  const response = await authedApiRequest<{ data?: TicketObdAckConfig; success?: boolean; message?: string }>(
    '/api/help-center/config/obd-ack',
  )
  return response?.data ?? (response as unknown as TicketObdAckConfig)
}

export async function updateObdAckConfig(payload: Partial<TicketObdAckConfig>): Promise<TicketObdAckConfig> {
  const response = await authedApiRequest<{ data?: TicketObdAckConfig; success?: boolean; message?: string }>(
    '/api/help-center/config/obd-ack',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
  if (response?.success === false) {
    throw new Error(response?.message || 'Could not update OBD acknowledgement configuration')
  }
  return response?.data ?? (response as unknown as TicketObdAckConfig)
}

export async function triggerManualObdAckCall(ticketNumber: string) {
  return authedApiRequest<{ success?: boolean; message?: string }>(
    `/api/help-center/config/obd-ack/manual-call/${encodeURIComponent(ticketNumber)}`,
    { method: 'POST' },
  )
}
