import { apiRequest } from './client'

export interface NewRegisterCouponResult {
  code: string
  name: string
  discountPercent: number
}

export interface NewRegisterPricing {
  baseAmount: number
  couponCode?: string | null
  discountAmount: number
  taxableBase: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  totalGst: number
  finalPayable: number
  interState: boolean
}

export interface NewRegisterCheckoutResponse {
  draftId: string
  razorpayKey: string
  razorpayOrderId: string
  amountPaise: number
  currency: string
  pricing: NewRegisterPricing
}

export interface NewRegisterVerifyResponse {
  draftId: string
  customerId: number | null
  paymentId: string
  paymentMethod: string
  proposalNumber: string
  invoiceNumber: string
  paidAt: string | null
  expirationDate?: string | null
  pricing: NewRegisterPricing
}

interface ApiEnvelope<T> {
  success?: boolean
  message?: string
  data?: T
}

export async function validateNewRegisterCoupon(code: string): Promise<NewRegisterCouponResult> {
  const res = await apiRequest<ApiEnvelope<NewRegisterCouponResult>>(
    '/api/auth/new-update-register/coupon',
    {
      method: 'POST',
      body: JSON.stringify({ code: code.trim().toUpperCase() }),
    },
    true,
  )
  if (!res?.success || !res.data) {
    throw new Error(res?.message || 'Invalid coupon code.')
  }
  return res.data
}

export async function createNewRegisterCheckout(
  payload: Record<string, unknown>,
): Promise<NewRegisterCheckoutResponse> {
  const res = await apiRequest<ApiEnvelope<NewRegisterCheckoutResponse>>(
    '/api/auth/new-update-register/checkout',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
  )
  if (!res?.success || !res.data) {
    throw new Error(res?.message || 'Could not initialize Razorpay checkout.')
  }
  return res.data
}

export async function verifyNewRegisterPayment(payload: {
  draftId: string
  razorpayOrderId: string
  razorpayPaymentId: string
  razorpaySignature: string
  paymentMethod?: string
}): Promise<NewRegisterVerifyResponse> {
  const res = await apiRequest<ApiEnvelope<NewRegisterVerifyResponse>>(
    '/api/auth/new-update-register/verify',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
  )
  if (!res?.success || !res.data) {
    throw new Error(res?.message || 'Payment verification failed.')
  }
  return res.data
}
