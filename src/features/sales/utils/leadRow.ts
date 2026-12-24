import type { LeadInfo } from '../../../api/leads.api'
import { formatDue, needsDate } from './myLeads'
import { resolveLeadPaymentLinkState } from './paymentLinkCache'
import { lateText } from './pipeline'

/** What the sheets hold for "not known" is not shown. */
export const known = (value?: string | null) => {
  const text = value?.trim() ?? ''
  return ['', 'na', 'n/a', '-', 'none', 'null', 'undefined'].includes(text.toLowerCase()) ? '' : text
}

/** "90000 33783" */
export const phoneText = (contact?: string | null) => {
  const text = known(contact)
  return /^\d{10}$/.test(text) ? `${text.slice(0, 5)} ${text.slice(5)}` : text
}

/** `title`: the name, else the business, else the number. `unnamed`: neither of the two is known. */
export function leadNames(lead: Pick<LeadInfo, 'ownerName' | 'businessName' | 'contact'>) {
  const owner = known(lead.ownerName)
  const business = known(lead.businessName)
  return {
    title: owner || business || phoneText(lead.contact) || 'No name',
    business: owner && business.toLowerCase() !== owner.toLowerCase() ? business : '',
    unnamed: !owner && !business,
  }
}

/** "22 Dec", with the year when it is not this one. */
export function shortDate(iso?: string | null, now = new Date()): string {
  const date = iso ? new Date(iso) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

/** When to call next. Only follow-ups and meetings have a date; a new lead waits for its first call. */
export function nextCall(
  lead: Pick<LeadInfo, 'leadStatus' | 'latestFollowUpCall' | 'addedAt'>,
  now = new Date(),
): { text: string; note?: string; late?: boolean } {
  const status = lead.leadStatus || 'PENDING'
  if (status === 'PENDING') {
    const days = lead.addedAt ? Math.floor((now.getTime() - new Date(lead.addedAt).getTime()) / 86_400_000) : 0
    return { text: 'First call', note: days > 0 ? `Waiting ${days} ${days === 1 ? 'day' : 'days'}` : 'Came today', late: true }
  }
  if (!needsDate(status)) return { text: '—' }
  if (!lead.latestFollowUpCall) return { text: 'No date', late: true }
  const [day, clock] = formatDue(lead.latestFollowUpCall, now).split(', ')
  // Dates from a sheet have no time.
  const time = lead.latestFollowUpCall.includes('T00:00') ? '' : clock
  const late = new Date(lead.latestFollowUpCall) < now
  return { text: late ? lateText(lead.latestFollowUpCall, now) : day, note: late ? [day, time].filter(Boolean).join(', ') : time, late }
}

/** "₹1,999", "Rs. 199/-" and "10000" as a number; null for a name. */
const rupees = (text?: string | null) => {
  const plain = (text ?? '').trim().toLowerCase().replace(/^(rs\.?|inr|₹)|\/-$|[, ]/g, '')
  return /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : null
}

export type PaymentKind = 'PAID' | 'PART' | 'RECEIVED' | 'PENDING' | 'LINK' | 'EXPIRED' | 'NONE'

/** Where the payment of a lead is, in the same groups as the payment filter. */
export function leadPayment(lead: LeadInfo, paidLinks: Set<string>, now: number) {
  const link = resolveLeadPaymentLinkState(lead, now)
  const pack = known(lead.packageDescription)
  const price = rupees(pack) ?? rupees(pack.match(/₹ ?[\d,]+/)?.[0])
  const received = rupees(lead.amountPaid)
  // Older sales hold only a price in the package field.
  const base = { link: link.paymentLink, pack: rupees(pack) === null ? pack : '', received, endsAt: null as number | null }
  const as = (kind: PaymentKind, endsAt: number | null = null) => ({ ...base, kind, endsAt })
  if (link.isPaid || (link.paymentLink && paidLinks.has(link.paymentLink))) return as('PAID')
  if (lead.leadStatus === 'DONE') return as(!received ? 'PENDING' : price !== null && price > received ? 'PART' : 'RECEIVED')
  if (!link.paymentLink) return as('NONE')
  const over = lead.paymentStatus === 'EXPIRED' || link.isExpired || (link.expiresAt !== null && link.expiresAt <= now)
  return over ? as('EXPIRED') : as('LINK', link.expiresAt)
}
