import type { SalesPackageOption } from '../../../api/leads.api'
import type { DiscountType, LeadPayment } from '../../../api/lead-proposal.api'
import type { PlanAmount } from '../../customers/types/register-business.types'

export interface PlanChoice {
  /** The value in the list. */
  id: string
  name: string
  /** In rupees with GST. */
  price: number
  /** "from ₹5,000": a higher price can be asked. */
  priceIsMinimum: boolean
  packageKey?: string
  dynamicPlanId?: string
}

const PRICE = /\s*\((from )?₹([\d,]+)\)/

/** The price stands in the name of the package: "Monthly Plan (₹6,900)". The server reads the same. */
export function packageChoices(packages: SalesPackageOption[]): PlanChoice[] {
  return packages.flatMap(({ key, label }) => {
    const found = label.match(PRICE)
    if (!found) return []
    return [{ id: `package:${key}`, name: label.replace(PRICE, ''), price: Number(found[2].replace(/,/g, '')), priceIsMinimum: Boolean(found[1]), packageKey: key }]
  })
}

export function planChoices(plans: PlanAmount[]): PlanChoice[] {
  return plans.flatMap((plan) => {
    const base = (Number(plan.amount) || 0) + (Number(plan.additionalAmount) || 0)
    if (!plan.enabled || base <= 0) return []
    const months = plan.durationMonths ? ` — ${plan.durationMonths} months` : ''
    return [{ id: `plan:${plan.planTypeId}`, name: `${plan.planName}${months}`, price: Math.round(base * 1.18), priceIsMinimum: false, dynamicPlanId: plan.planTypeId }]
  })
}

/** In rupees; 0 while the value is not a possible discount. The server has the last word. */
export function discountOf(price: number, type: DiscountType, value: number): number {
  const off = type === 'AMOUNT' ? Math.round(value) : type === 'NONE' ? 0 : Math.round((price * value) / 100)
  return off > 0 && off < price ? off : 0
}

/** Opens a chat with the text ready. Nothing goes out before the agent presses send. */
export function whatsAppLink(contact: string | null | undefined, name: string | null | undefined, payment: LeadPayment): string | null {
  const phone = (contact ?? '').replace(/\D/g, '').slice(-10)
  if (phone.length !== 10 || !payment.link) return null
  const amount = `₹${(payment.amount ?? 0).toLocaleString('en-IN')}`
  const plan = payment.plan?.replace(PRICE, '')
  const text = `Hello${name ? ` ${name}` : ''},\n\n${plan ? `Your MBG Card plan: ${plan}\n` : ''}Amount to pay: ${amount} (GST included)\n\nSee what you get, check your details and pay here: ${payment.link}`
  return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`
}
