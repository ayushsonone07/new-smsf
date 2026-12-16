import { authedApiRequest } from './client'

/** One paid checkout from /new-register. */
export interface CustomerPurchase {
  draftId: string
  planName: string
  serviceMonths: number | null
  planStartAt: string | null
  planExpiresAt: string | null
  paidAt: string | null
  baseAmount: number
  couponCode: string | null
  discountAmount: number
  taxableBase: number
  totalGst: number
  finalPayable: number
  salesPersonName: string | null
  salesPersonPhone: string | null
  salesEmployeeId: string | null
  paymentId: string | null
  invoiceNumber: string | null
}

export interface CustomerPurchases {
  customerId: number
  salesPersonName: string | null
  planName: string | null
  registeredAt: string | null
  currentExpiry: string | null
  amountPaid: string | null
  amountPending: string | null
  source: string | null
  purchases: CustomerPurchase[]
}

/** Admin only. */
export async function getCustomerPurchases(customerId: string | number): Promise<CustomerPurchases> {
  const response = await authedApiRequest<{ message?: string; data?: CustomerPurchases }>(
    `/api/customer-purchases/${encodeURIComponent(String(customerId))}`,
  )
  if (!response.data) throw new Error(response.message || 'Could not load purchase details.')
  return response.data
}
