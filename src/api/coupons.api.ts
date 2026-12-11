import { authedApiRequest } from './client'

export interface CouponCode {
  id: string
  name: string
  code: string
  discountPercent: number
  createdAt: string
  createdBy: string | null
}

export interface CreateCouponPayload {
  name: string
  code: string
  discountPercent: number
}

function unwrap<T>(response: any): T {
  return (response?.data?.data ?? response?.data ?? response) as T
}

export async function fetchCoupons(): Promise<CouponCode[]> {
  const response = await authedApiRequest<any>('/api/coupons')
  const data = unwrap<unknown>(response)
  if (!Array.isArray(data)) throw new Error(response?.message || 'Could not load coupons.')
  return data as CouponCode[]
}

export async function createCoupon(payload: CreateCouponPayload): Promise<CouponCode> {
  const response = await authedApiRequest<any>('/api/coupons', {
    method: 'POST', body: JSON.stringify(payload),
  })
  const coupon = unwrap<CouponCode>(response)
  if (!coupon?.id) throw new Error(response?.message || 'Could not generate coupon.')
  return coupon
}

export async function updateCoupon(id: string, payload: CreateCouponPayload): Promise<CouponCode> {
  const response = await authedApiRequest<any>('/api/coupons/' + encodeURIComponent(id), {
    method: 'PUT', body: JSON.stringify(payload),
  })
  const coupon = unwrap<CouponCode>(response)
  if (!coupon?.id) throw new Error(response?.message || 'Could not update coupon.')
  return coupon
}

export async function deleteCoupon(id: string): Promise<void> {
  await authedApiRequest<any>('/api/coupons/' + encodeURIComponent(id), { method: 'DELETE' })
}

export async function validateCoupon(code: string): Promise<CouponCode> {
  const response = await authedApiRequest<any>(
    '/api/coupons/validate?code=' + encodeURIComponent(code.trim().toUpperCase()),
  )
  const coupon = unwrap<CouponCode>(response)
  if (!coupon?.code) throw new Error(response?.message || 'Invalid coupon code.')
  return coupon
}
