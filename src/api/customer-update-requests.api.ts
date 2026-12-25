import { authedApiRequest } from './client'

export type UpdateRequestStatus = 'PENDING' | 'RESOLVED' | 'REJECTED'

export interface CustomerDetailUpdateRequest {
  id: number
  customerId: number
  requestedBy?: string | null
  fieldKey: string
  fieldLabel: string
  currentValue?: string | null
  requestedValue: string
  message?: string | null
  status: UpdateRequestStatus
  resolvedBy?: string | null
  resolvedAt?: string | null
  createdAt: string
}

interface ApiEnvelope<T> {
  data?: T
  message?: string
  success?: boolean
}

export async function createCustomerUpdateRequest(payload: {
  customerId?: number | string | null
  phone?: string | null
  fieldKey: string
  fieldLabel: string
  currentValue?: string | null
  requestedValue: string
  message?: string | null
}): Promise<CustomerDetailUpdateRequest> {
  const response = await authedApiRequest<ApiEnvelope<CustomerDetailUpdateRequest>>(
    '/api/common/customerDetails/update-requests',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId: payload.customerId ? Number(payload.customerId) : undefined,
        phone: payload.phone || undefined,
        fieldKey: payload.fieldKey,
        fieldLabel: payload.fieldLabel,
        currentValue: payload.currentValue ?? '',
        requestedValue: payload.requestedValue,
        message: payload.message || undefined,
      }),
    },
  )
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to submit update request.')
  }
  return response.data
}

export async function fetchCustomerUpdateRequests(params: {
  customerId?: number | string | null
  phone?: string | null
}): Promise<CustomerDetailUpdateRequest[]> {
  const query = new URLSearchParams()
  if (params.customerId) query.set('customerId', String(params.customerId))
  if (params.phone) query.set('phone', params.phone)
  if (!query.toString()) return []

  const response = await authedApiRequest<ApiEnvelope<CustomerDetailUpdateRequest[]>>(
    `/api/common/customerDetails/update-requests?${query.toString()}`,
  )
  return Array.isArray(response?.data) ? response.data : []
}

export async function fetchPendingUpdateRequestCustomerIds(): Promise<number[]> {
  try {
    const response = await authedApiRequest<ApiEnvelope<number[]>>(
      '/api/common/customerDetails/update-requests/pending-customers',
    )
    return Array.isArray(response?.data) ? response.data : []
  } catch {
    return []
  }
}

export async function updateCustomerUpdateRequestStatus(
  id: number,
  status: UpdateRequestStatus,
): Promise<CustomerDetailUpdateRequest> {
  const response = await authedApiRequest<ApiEnvelope<CustomerDetailUpdateRequest>>(
    `/api/common/customerDetails/update-requests/${id}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    },
  )
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to update request status.')
  }
  return response.data
}
