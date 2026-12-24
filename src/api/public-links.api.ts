import { ApiError, apiRequest } from './client'

/*
 * Calls of the public pages a customer opens from a link. A login token here comes from the link
 * itself, so a refused call must never sign out or use the login of somebody using the same browser.
 */

interface Envelope<T> {
  success?: boolean
  message?: string
  data?: T
}

async function call<T>(endpoint: string, options: RequestInit, token?: string): Promise<T | undefined> {
  const result = await apiRequest<Envelope<T> | undefined>(
    endpoint,
    token ? { ...options, headers: { Authorization: `Bearer ${token}` } } : options,
    true,
  )
  if (!result || result.success === false) throw new Error(result?.message || 'The request could not be completed.')
  return result.data
}

/** True when the login token of the link is no longer accepted. */
export const isLinkExpired = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 401 &&
  /jwt/i.test(String((error.responseData as { error?: unknown } | undefined)?.error ?? ''))

/** `paise` is the amount in the smallest unit. */
export async function createRazorpayOrder(paise: number): Promise<string> {
  const order = await call<{ orderId?: string }>(`/api/razorpay/createOrder?amount=${paise}`, { method: 'POST' })
  if (!order?.orderId) throw new Error('The payment could not be started.')
  return order.orderId
}

export const verifyRazorpayPayment = (payment: { orderId: string; paymentId: string; signature: string }) =>
  call('/api/razorpay/verifyPayment', { method: 'POST', body: JSON.stringify(payment) })

export interface DeliveryServices {
  customerId: number
  customerName?: string | null
  departments?: Array<{
    department: string
    subServices?: Array<{ name: string; status?: string | null }> | null
  }> | null
}

export async function fetchDeliveryServices(customerId: string, token: string): Promise<DeliveryServices> {
  const data = await call<DeliveryServices>(`/api/auth/${customerId}/sub-services`, {}, token)
  if (!data) throw new Error('The service details could not be loaded.')
  return data
}

/** The customer's answer: COMPLETED confirms the delivery, IN_PROGRESS sends it back to the team. */
export const replyToDelivery = (
  customerId: string,
  departmentType: string,
  subServiceName: string,
  newStatus: 'COMPLETED' | 'IN_PROGRESS',
  token: string,
) =>
  call(
    `/api/auth/${customerId}/${encodeURIComponent(departmentType)}/sub-service/update`,
    { method: 'PUT', body: JSON.stringify({ subServiceName, newStatus }) },
    token,
  )

export function enrollFace(email: string, photo: Blob, token: string) {
  const body = new FormData()
  body.append('userEmail', email)
  body.append('photo', photo, `${email}_face.jpg`)
  return call('/api/recognition/enroll', { method: 'POST', body }, token)
}
