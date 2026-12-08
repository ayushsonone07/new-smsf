import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchAssignableUsers, fetchFunnels, fetchPaidLeadPaymentLinks, getLeads } from '../../../api/leads.api'
import { saveActiveCachedPaymentLink } from '../utils/paymentLinkCache'
import { LeadsManagementPage } from './LeadsManagementPage'

vi.mock('../../../api/leads.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/leads.api')>(),
  fetchAssignableUsers: vi.fn(),
  fetchFunnels: vi.fn(),
  fetchPaidLeadPaymentLinks: vi.fn(),
  getLeads: vi.fn(),
}))

afterEach(() => window.localStorage.clear())

it('removes the timer for the paid Buy Plan link and keeps it for the unpaid link', async () => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.mocked(fetchAssignableUsers).mockResolvedValue([])
  vi.mocked(fetchFunnels).mockResolvedValue([])

  const cachedLink = 'https://rzp.io/l/buy-plan'
  const unpaidLink = 'https://rzp.io/l/still-unpaid'
  const expiry = Date.now() + 60 * 60 * 1000
  saveActiveCachedPaymentLink('buy-plan-lead', { paymentLink: cachedLink, expiresAt: expiry })

  const leadDetails = { businessName: '', leadType: 'Inbound', leadStatus: 'PENDING', category: '' }
  vi.mocked(getLeads).mockResolvedValue({
    leads: [
      { ...leadDetails, leadId: 'buy-plan-lead', ownerName: 'Buy Plan Customer' },
      {
        ...leadDetails,
        leadId: 'unpaid-lead',
        ownerName: 'Unpaid Customer',
        paymentLink: unpaidLink,
        paymentLinkExpire: new Date(expiry).toISOString(),
      },
    ],
    totalElements: 2,
    totalPages: 1,
    currentPage: 0,
    pageSize: 10,
    isFirstPage: true,
    isLastPage: true,
  })

  vi.mocked(fetchPaidLeadPaymentLinks).mockResolvedValue([cachedLink])

  render(<LeadsManagementPage initialTab="leads" />)

  const timer = /\d{2}h \d{2}m \d{2}s/
  const paidBadge = await screen.findByText('Paid', { exact: true }, { timeout: 5000 })
  const buyPlanRow = within(paidBadge.closest('tr')!)
  const unpaidRow = within(screen.getByText('Unpaid Customer').closest('tr')!)
  expect(fetchPaidLeadPaymentLinks).toHaveBeenCalledWith([cachedLink, unpaidLink])
  expect(buyPlanRow.getByText('Buy Plan Customer')).toBeInTheDocument()
  expect(buyPlanRow.queryByText(timer)).toBeNull()
  expect(unpaidRow.getByText(timer)).toBeInTheDocument()
}, 10_000)
