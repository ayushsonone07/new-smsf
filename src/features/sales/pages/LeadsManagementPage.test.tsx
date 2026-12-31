import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchAssignableUsers, fetchPaidLeadPaymentLinks, getLeads, updateLeadDetails, updateLeadStatus, type LeadInfo } from '../../../api/leads.api'
import { setSession } from '../../../app/auth/session'
import { fetchLeadHistory, fetchMyLeads } from '../../../api/my-leads.api'
import { fetchMyTeam } from '../../../api/org.api'
import { fetchLatestAudits } from '../../../api/sales-audit.api'
import { saveActiveCachedPaymentLink } from '../utils/paymentLinkCache'
import { LeadsManagementPage } from './LeadsManagementPage'

vi.mock('../../../api/leads.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/leads.api')>(),
  fetchAssignableUsers: vi.fn(),
  fetchPaidLeadPaymentLinks: vi.fn(),
  getLeads: vi.fn(),
  updateLeadDetails: vi.fn(),
  updateLeadStatus: vi.fn(),
}))

vi.mock('../../../api/org.api', () => ({ fetchMyTeam: vi.fn(), fetchLeadHolder: vi.fn() }))

vi.mock('../../../api/my-leads.api', () => ({ fetchMyLeads: vi.fn(), fetchLeadHistory: vi.fn() }))

vi.mock('../../../api/sales-audit.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/sales-audit.api')>(),
  fetchLatestAudits: vi.fn(),
}))

function renderLeads() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LeadsManagementPage />
    </QueryClientProvider>,
  )
}

const loginAgent = (departmentType: string) =>
  setSession({
    token: 'test', refreshToken: 'test', issuedAt: new Date().toISOString(),
    user: { id: '1', name: 'Agent', email: 'agent@example.test', username: 'agent@example.test', role: 'USER', departmentType },
  } as never)

beforeEach(() => {
  vi.mocked(fetchMyTeam).mockResolvedValue({ scope: 'NONE', mayAssign: false, people: [] })
})

afterEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
})

it('removes the timer for the paid Buy Plan link and keeps it for the unpaid link', async () => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.mocked(fetchAssignableUsers).mockResolvedValue([])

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
  const paidBadge = await screen.findByText('Payment done', { selector: '.sp-badge' }, { timeout: 5000 })
  const buyPlanRow = within(paidBadge.closest('tr')!)
  const unpaidRow = within(screen.getByText('Unpaid Customer').closest('tr')!)
  expect(fetchPaidLeadPaymentLinks).toHaveBeenCalledWith([cachedLink, unpaidLink])
  expect(buyPlanRow.getByText('Buy Plan Customer')).toBeInTheDocument()
  expect(buyPlanRow.queryByText(timer)).toBeNull()
  expect(unpaidRow.getByText(timer)).toBeInTheDocument()
}, 10_000)

function mockOneLead(lead: Partial<LeadInfo> = {}) {
  vi.mocked(fetchAssignableUsers).mockResolvedValue([])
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
  // The other sales pages are in the menu; this page has only the leads.
  expect(screen.queryByRole('tab')).toBeNull()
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

it('opens a lead at the side with its history, and a head cannot change the status there', async () => {
  mockOneLead({ contact: '9000033783', city: 'na' })
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  vi.mocked(fetchLeadHistory).mockResolvedValue([{ at: '2026-12-02T13:52:00', by: 'a@example.test', newStatus: 'NOT_INTERESTED', remark: 'Call next year' }])
  renderLeads()

  fireEvent.click(await screen.findByRole('button', { name: 'Audit Customer' }))
  const side = within(await screen.findByRole('dialog', { name: /Audit Customer/ }))
  expect(await side.findByText('Call next year')).toBeInTheDocument()
  expect(side.getByRole('button', { name: 'Call Audit Customer' })).toBeInTheDocument()
  expect(side.queryByLabelText('Status')).toBeNull()
  expect(side.queryByText('City')).toBeNull()
  fireEvent.click(side.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('opens a lead from the free space of its row, not from the buttons in it', async () => {
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  vi.mocked(fetchLeadHistory).mockResolvedValue([])
  renderLeads()

  const row = (await screen.findByText('Audit Customer')).closest('tr')!
  fireEvent.click(within(row).getByRole('checkbox'))
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(row)
  expect(await screen.findByRole('dialog', { name: /Audit Customer/ })).toBeInTheDocument()
})

it('lets the agent save a status at the side; the lead stays open when it leaves the list', async () => {
  loginAgent('SALES_DEPARTMENT')
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  vi.mocked(fetchLeadHistory).mockResolvedValue([])
  vi.mocked(updateLeadStatus).mockResolvedValue({ success: true })
  renderLeads()

  fireEvent.click(await screen.findByRole('button', { name: 'Audit Customer' }))
  const side = within(await screen.findByRole('dialog'))
  vi.mocked(getLeads).mockResolvedValue({ leads: [], totalElements: 0, totalPages: 0, currentPage: 0, pageSize: 10, isFirstPage: true, isLastPage: true })
  fireEvent.change(side.getByLabelText('Status'), { target: { value: 'NOT_INTERESTED' } })
  fireEvent.click(side.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('No leads found')).toBeInTheDocument()
  expect(side.getByText('Saved.')).toBeInTheDocument()
  expect(updateLeadStatus).toHaveBeenCalledWith(expect.objectContaining({ leadId: 'lead-1', newLeadStatus: 'NOT_INTERESTED' }))
  expect(screen.queryByRole('tab')).toBeNull()
})

it('gives a field sales agent their own list, as the server refuses them the table', async () => {
  loginAgent('FIELD_SALES_DEPARTMENT')
  mockOneLead()
  vi.mocked(getLeads).mockClear()
  vi.mocked(fetchMyLeads).mockReturnValue(new Promise(() => {}))
  renderLeads()

  await waitFor(() => expect(fetchMyLeads).toHaveBeenCalled())
  expect(getLeads).not.toHaveBeenCalled()
})

it('lets a team leader give a lead to someone else in the team, but not change its status', async () => {
  loginAgent('SALES_DEPARTMENT')
  mockOneLead()
  vi.mocked(fetchMyTeam).mockResolvedValue({
    scope: 'TEAM', mayAssign: true, people: [{ email: 'agent@example.test', name: 'Agent' }, { email: 'amit@example.test', name: 'Amit' }],
  })
  renderLeads()

  await screen.findByText('Audit Customer')
  await waitFor(() => expect(screen.queryByLabelText(/^Status of/)).not.toBeInTheDocument())
  fireEvent.click(screen.getAllByRole('checkbox')[1])
  fireEvent.click(await screen.findByRole('button', { name: 'Assign (1)' }))
  const amit = await screen.findByText('amit@example.test')
  expect(amit).toBeInTheDocument()
})

it('narrows the leads and the user list by city and leader', async () => {
  setSession({
    token: 'test', refreshToken: 'test', issuedAt: new Date().toISOString(),
    user: { id: '1', name: 'Boss', email: 'boss@example.test', username: 'boss@example.test', role: 'ADMIN' },
  } as never)
  mockOneLead()
  vi.mocked(fetchLatestAudits).mockResolvedValue([])
  vi.mocked(fetchMyTeam).mockResolvedValue({
    scope: 'ALL', mayAssign: true, people: [
      { email: 'mina@example.test', name: 'Mina', level: 'Manager', office: 'Delhi', step: 2, leaders: [] },
      { email: 'lata@example.test', name: 'Lata', level: 'Team leader', office: 'Delhi', step: 3, leaders: ['mina@example.test'] },
      { email: 'jon@example.test', name: 'Jon', level: 'Manager', office: 'Jabalpur', step: 2, leaders: [] },
    ],
  })
  renderLeads()

  fireEvent.change(await screen.findByLabelText('City'), { target: { value: 'Delhi' } })
  expect(within(screen.getByLabelText('Manager')).queryByText('Jon')).toBeNull()
  fireEvent.change(screen.getByLabelText('Manager'), { target: { value: 'mina@example.test' } })
  fireEvent.change(screen.getByLabelText('Team leader'), { target: { value: 'lata@example.test' } })
  await waitFor(() => expect(getLeads).toHaveBeenLastCalledWith(expect.objectContaining({ office: 'Delhi', leader: 'lata@example.test', page: 0 })))

  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
  await waitFor(() => expect(getLeads).toHaveBeenLastCalledWith(expect.objectContaining({ office: undefined, leader: undefined })))
})

it('does not show the hierarchy to someone without a team', async () => {
  loginAgent('SALES_DEPARTMENT')
  mockOneLead()
  vi.mocked(fetchMyTeam).mockResolvedValue({ scope: 'OWN', mayAssign: false, people: [{ email: 'agent@example.test', name: 'Agent', office: 'Delhi' }] })
  renderLeads()

  await screen.findByText('Audit Customer')
  expect(screen.queryByLabelText('City')).toBeNull()
})
