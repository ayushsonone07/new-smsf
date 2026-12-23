import { afterEach, expect, it } from 'vitest'
import type { LeadInfo } from '../../../api/leads.api'
import { leadNames, leadPayment, nextCall } from './leadRow'

const now = new Date(2026, 11, 23, 12, 0)
const lead = (more: Partial<LeadInfo>): LeadInfo => ({
  leadId: 'l1', ownerName: '', businessName: '', leadType: '', leadStatus: 'FOLLOW_UP', category: '', ...more,
})
afterEach(() => localStorage.clear())

it('uses the business or the number when the name is not known', () => {
  expect(leadNames(lead({ ownerName: 'Asha', businessName: 'Star' }))).toEqual({ title: 'Asha', business: 'Star', unnamed: false })
  expect(leadNames(lead({ ownerName: 'na', businessName: 'Star' }))).toEqual({ title: 'Star', business: '', unnamed: false })
  expect(leadNames(lead({ ownerName: 'na', contact: '9000033783' }))).toMatchObject({ title: '90000 33783', unnamed: true })
})

it('tells when to call next', () => {
  expect(nextCall(lead({ latestFollowUpCall: '2026-12-21T16:30:00' }), now)).toMatchObject({ text: '2 days late', late: true })
  expect(nextCall(lead({ latestFollowUpCall: '2026-12-23T16:30:00' }), now)).toMatchObject({ text: 'Today', late: false })
  expect(nextCall(lead({ latestFollowUpCall: '2026-12-25T16:30:00' }), now).text).toBe('25 Dec')
  expect(nextCall(lead({}), now)).toMatchObject({ text: 'No date', late: true })
  expect(nextCall(lead({ leadStatus: 'PENDING', addedAt: '2026-12-20T10:00:00' }), now)).toMatchObject({ text: 'First call', note: 'Waiting 3 days' })
  // An old date says nothing once the lead is closed.
  expect(nextCall(lead({ leadStatus: 'DONE', latestFollowUpCall: '2026-12-21T16:30:00' }), now)).toEqual({ text: '—' })
})

it('puts the payment in one group', () => {
  const kind = (more: Partial<LeadInfo>) => leadPayment(lead(more), new Set(['https://paid']), now.getTime()).kind
  const paymentLink = 'https://link'
  expect(kind({})).toBe('NONE')
  // The server sends null for what is not known.
  expect(kind({ amountPaid: null, packageDescription: null } as never)).toBe('NONE')
  expect(kind({ paymentLink, paymentLinkExpire: '2026-12-24T12:00:00' })).toBe('LINK')
  expect(kind({ paymentLink, paymentStatus: 'EXPIRED' })).toBe('EXPIRED')
  expect(kind({ paymentLink: 'https://paid' })).toBe('PAID')
  expect(kind({ leadStatus: 'DONE', packageDescription: 'Automation (₹46,000)', amountPaid: '20,000' })).toBe('PART')
  expect(kind({ leadStatus: 'DONE', packageDescription: '199', amountPaid: '199' })).toBe('RECEIVED')
  expect(kind({ leadStatus: 'DONE', packageDescription: 'Only Google' })).toBe('PENDING')
})
