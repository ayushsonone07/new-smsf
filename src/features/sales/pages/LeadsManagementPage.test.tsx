import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchAssignableUsers, fetchFunnels, fetchPaidLeadPaymentLinks, getLeads, updateLeadDetails, type LeadInfo } from '../../../api/leads.api'
import { fetchLatestAudits } from '../../../api/sales-audit.api'
import { saveActiveCachedPaymentLink } from '../utils/paymentLinkCache'
import { LeadsManagementPage } from './LeadsManagementPage'

vi.mock('../../../api/leads.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/leads.api')>(),
  fetchAssignableUsers: vi.fn(),
  fetchFunnels: vi.fn(),
  fetchPaidLeadPaymentLinks: vi.fn(),
  getLeads: vi.fn(),
  updateLeadDetails: vi.fn(),
}))

vi.mock('../../../api/sales-audit.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/sales-audit.api')>(),
  fetchLatestAudits: vi.fn(),
}))

function renderLeads() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LeadsManagementPage initialTab="leads" />
    </QueryClientProvider>,
  )
}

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

  vi.mocked(fetchLatestAudits).mockResolvedValue([])

  renderLeads()

  const timer = /\d{2}h \d{2}m \d{2}s/
  const paidBadge = await screen.findByText('Paid', { selector: '.sp-badge' }, { timeout: 5000 })
  const buyPlanRow = within(paidBadge.closest('tr')!)
  const unpaidRow = within(screen.getByText('Unpaid Customer').closest('tr')!)
  expect(fetchPaidLeadPaymentLinks).toHaveBeenCalledWith([cachedLink, unpaidLink])
  expect(buyPlanRow.getByText('Buy Plan Customer')).toBeInTheDocument()
  expect(buyPlanRow.queryByText(timer)).toBeNull()
  expect(unpaidRow.getByText(timer)).toBeInTheDocument()
}, 10_000)

function mockOneLead(lead: Partial<LeadInfo> = {}) {
  vi.mocked(fetchAssignableUsers).mockResolvedValue([])
  vi.mocked(fetchFunnels).mockResolvedValue([])
  vi.mocked(fetchPaidLeadPaymentLinks).mockResolvedValue([])
  vi.mocked(getLeads).mockResolvedValue({
    leads: [{ leadId: 'lead-1', ownerName: 'Audit Customer', businessName: '', leadType: 'Inbound', leadStatus: 'CONNECTED', category: '', ...lead }],
    viewCounts: { ALL: 1215, LATE: 101 },
    totalElements: 1,
    totalPages: 1,
    currentPage: 0,
    pageSize: 10,
    isFirstPage: true,
    isLastPage: true,
  })
}

it('shows the score and only a View result button once a lead has a transcript', async () => {
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockResolvedValue([
    { id: 1, leadId: 'lead-1', agentEmail: 'a@example.test', submittedBy: 'a@example.test', status: 'DONE', score: 62, mistakeCount: 2, createdAt: '2026-12-21T10:00:00' },
  ])
  renderLeads()

  const row = within((await screen.findByText('62')).closest('tr')!)
  expect(row.getByRole('button', { name: 'View result' })).toBeInTheDocument()
  expect(row.queryByRole('button', { name: 'Add transcript' })).toBeNull()
  expect(screen.getByRole('tab', { name: 'Sales Audit' })).toBeInTheDocument()
})

it('offers Add transcript on a lead without one', async () => {
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  renderLeads()

  expect(await screen.findByRole('button', { name: 'Add transcript' })).toBeInTheDocument()
})

it('hides the sales audit from a department that may not use it', async () => {
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockRejectedValue(new Error('Only the sales team can use the sales audit.'))
  renderLeads()

  await screen.findByText('Audit Customer')
  expect(screen.queryByRole('button', { name: 'Add transcript' })).toBeNull()
  expect(screen.queryByRole('tab', { name: 'Sales Audit' })).toBeNull()
})

it('opens a quick list, sorts, and keeps the counts on the tabs', async () => {
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  renderLeads()
  await screen.findByText('Audit Customer')

  fireEvent.click(screen.getByRole('button', { name: /^Late\s*101$/ }))
  await waitFor(() => expect(getLeads).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'LATE', page: 0, counts: true })))
  fireEvent.click(screen.getByRole('button', { name: 'Next call' }))
  await waitFor(() => expect(getLeads).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'LATE', sort: 'NEXT_CALL', down: false })))
  expect(await screen.findByText('Audit Customer')).toBeInTheDocument()
})

it('shows the number of a lead without a name and saves the name', async () => {
  mockOneLead({ ownerName: 'na', businessName: 'na', contact: '9000033783', leadStatus: 'PENDING' })
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  vi.mocked(updateLeadDetails).mockResolvedValue()
  renderLeads()

  expect(await screen.findByText('90000 33783')).toBeInTheDocument()
  expect(screen.getByText('First call')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Add name' }))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha Gupta' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(updateLeadDetails).toHaveBeenCalledWith({ leadId: 'lead-1', ownerName: 'Asha Gupta' }))
})
