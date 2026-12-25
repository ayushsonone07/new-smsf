import { apiRequest } from './client'

export interface OfferCustomer {
  ownerName: string
  businessName: string
  email: string
  phone: string
  gstin: string
  address: string
  city: string
  state: string
  pinCode: string
}

/** Amounts in rupees, times in milliseconds. */
export interface OfferPage {
  status: 'OPEN' | 'ENDED' | 'PAID'
  plan: string
  months?: number | null
  included: string[]
  /** The mail of a proposal plan, which has no list of features. */
  brochure?: string | null
  /** Price, discount and amount are with GST. */
  price?: number | null
  discount?: number | null
  coupon?: string | null
  amount: number
  taxable: number
  gst: number
  endsAt?: number | null
  sellerName?: string | null
  sellerPhone?: string | null
  /** A customer in another state pays IGST. */
  homeState: string
  /** Only while the offer is open. */
  customer?: OfferCustomer | null
  paymentId?: string | null
  paidAt?: number | null
}

export interface OfferCheckout {
  key: string
  orderId: string
  amountPaise: number
}

async function ask<T>(token: string, path = '', body?: unknown): Promise<T> {
  const response = await apiRequest<{ success?: boolean; message?: string; data?: T }>(
    `/api/public/offers/${encodeURIComponent(token)}${path}`,
    path.startsWith('/') ? { method: 'POST', body: JSON.stringify(body ?? {}) } : undefined,
    true,
  )
  if (!response?.success || !response.data) throw new Error(response?.message || 'The server did not answer. Try again.')
  return response.data
}

/** byStaff: so that a look by us does not count as the customer opening the page. */
export const fetchOffer = (token: string, byStaff: boolean) => ask<OfferPage>(token, byStaff ? '?staff=true' : '')
export const startOfferPayment = (token: string, customer: OfferCustomer) => ask<OfferCheckout>(token, '/checkout', customer)
/** Asks Razorpay now. */
export const checkOfferPaid = (token: string) => ask<OfferPage>(token, '/paid')
