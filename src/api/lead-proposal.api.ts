import { authedApiRequest } from './client'
import type { OfferCustomer } from './lead-offer.api'

/** What the customer did on the page of the offer. */
export interface OfferProgress {
  openedAt?: number | null
  /** The details they filled in. */
  customer?: OfferCustomer | null
  customerId?: number | null
  /** Once paid. BY_HAND: the sales person has to enter the sale. */
  registration?: 'DONE' | 'RUNNING' | 'BY_HAND' | null
}

/** Amounts in rupees with GST, times in milliseconds. */
export interface LeadPayment {
  status: 'NONE' | 'OPEN' | 'ENDED' | 'PAID'
  plan?: string | null
  price?: number | null
  discount?: number | null
  amount?: number | null
  link?: string | null
  endsAt?: number | null
  paidAt?: number | null
  paymentId?: string | null
  mailedTo?: string | null
  mailedAt?: number | null
  /** Missing for an old link that leads straight to Razorpay. */
  progress?: OfferProgress | null
}

export type DiscountType = 'NONE' | 'PERCENT' | 'AMOUNT' | 'COUPON'

export interface ProposalPayload {
  offer: {
    packageKey?: string
    dynamicPlanId?: string
    price?: number
    discountType: DiscountType
    discountValue?: number
    couponCode?: string
  }
  ownerName: string
  businessName: string
  customerEmail: string
  customerPhone: string
  /** For a proposal plan: the company plan the customer is registered with after paying. */
  registerPlanId?: string
  onboardingCity: 'Jabalpur' | 'Delhi'
  sendEmail?: boolean
  sendWhatsApp?: boolean
}

export interface ProposalPreview {
  html: string
  price: number
  discount: number
  amount: number
}

export interface SentProposal {
  payment: LeadPayment
  /** Why the mail did not go out, although the link was made. */
  mailProblem?: string | null
}

async function ask<T>(leadId: string, path: string, body?: unknown): Promise<T> {
  const response = await authedApiRequest<{ success?: boolean; message?: string; data?: T }>(
    `/api/leads/${encodeURIComponent(leadId)}/${path}`,
    path === 'payment' ? undefined : { method: 'POST', body: JSON.stringify(body ?? {}) },
  )
  if (!response?.success || !response.data) throw new Error(response?.message || 'The server did not answer. Try again.')
  return response.data
}

/** Asks Razorpay when the link is still open. */
export const fetchLeadPayment = (leadId: string) => ask<LeadPayment>(leadId, 'payment')
export const previewProposal = (leadId: string, payload: ProposalPayload) => ask<ProposalPreview>(leadId, 'proposal/preview', payload)
export const sendProposal = (leadId: string, payload: ProposalPayload) => ask<SentProposal>(leadId, 'proposal', payload)
export const sendProposalAgain = (leadId: string) => ask<SentProposal>(leadId, 'proposal/again')
