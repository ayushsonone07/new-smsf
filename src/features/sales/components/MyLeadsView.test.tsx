import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { updateLeadStatus } from '../../../api/leads.api'
import { fetchLeadHistory, fetchMyLeads, type MyLead, type MyLeadsPage } from '../../../api/my-leads.api'
import { fetchAudit, fetchLeadAudits } from '../../../api/sales-audit.api'
import { fetchMyMonth } from '../../../api/sales-reports.api'
import { MyLeadsView } from './MyLeadsView'

vi.mock('../../../api/leads.api', () => ({ updateLeadStatus: vi.fn() }))
vi.mock('../../../api/my-leads.api', () => ({ fetchMyLeads: vi.fn(), fetchLeadHistory: vi.fn() }))
vi.mock('../../../api/sales-reports.api', () => ({ fetchMyMonth: vi.fn() }))
vi.mock('../../../api/sales-audit.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/sales-audit.api')>(),
  fetchLeadAudits: vi.fn(),
  fetchAudit: vi.fn(),
}))

const lead: MyLead = {
  leadId: 'lead-1',
  ownerName: 'Asha Verma',
  contact: '9000000001',
  status: 'FOLLOW_UP',
  followUpAt: '2026-01-05T16:30:00',
  statusSince: '2026-01-01T10:00:00',
  createdAt: '2026-01-01T10:00:00',
  late: true,
  stuck: true,
}

const page = (leads: MyLead[]): MyLeadsPage => ({
  leads,
  total: leads.length,
  page: 0,
  size: 20,
  counts: { TODAY: 1, LATE: 1, STUCK: 1, ALL: 1, PENDING: 0, CONNECTED: 0, FOLLOW_UP: 1, MEETING_SCHEDULED_AT: 0, NOT_CONNECTED: 0, NOT_INTERESTED: 0, DONE: 0 },
})

const show = () =>
  render(<QueryClientProvider client={new QueryClient()}><MyLeadsView /></QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchMyLeads).mockResolvedValue(page([lead]))
  vi.mocked(fetchLeadHistory).mockResolvedValue([])
  vi.mocked(fetchMyMonth).mockResolvedValue({ sales: 2, priced: 2, revenue: 25000, target: 100000, totalLeads: 40, totalWon: 4 })
  vi.mocked(fetchLeadAudits).mockResolvedValue([])
  vi.mocked(updateLeadStatus).mockResolvedValue({ success: true })
})

it('opens on what to do today and marks a late call', async () => {
  show()
  expect(await screen.findByText(/^Late: /)).toBeInTheDocument()
  expect(fetchMyLeads).toHaveBeenCalledWith({ view: 'TODAY', search: '', page: 0 })
  expect(screen.getByRole('button', { name: 'To do today (1)' })).toHaveAttribute('aria-pressed', 'true')
})

it('saves a remark alone without moving the follow-up', async () => {
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Asha Verma' }))
  const save = screen.getByRole('button', { name: 'Save' })
  expect(save).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Remark'), { target: { value: 'Will decide on Monday' } })
  fireEvent.click(save)

  expect(await screen.findByText('Saved.')).toBeInTheDocument()
  expect(updateLeadStatus).toHaveBeenCalledWith({
    leadId: 'lead-1',
    oldStatus: 'FOLLOW_UP',
    newLeadStatus: 'FOLLOW_UP',
    description: 'Will decide on Monday',
    nextDate: '2026-01-05T16:30:00',
  })
  expect(save).toBeDisabled()
})

it('keeps the lead open with its new status when it leaves the list', async () => {
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Asha Verma' }))
  vi.mocked(fetchMyLeads).mockResolvedValue(page([]))
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'NOT_INTERESTED' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('Nothing left for today.')).toBeInTheDocument()
  expect(within(screen.getByRole('dialog')).getByText('Saved.')).toBeInTheDocument()
})

it('asks for the sale details instead of saving a won sale from here', async () => {
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Asha Verma' }))
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'DONE' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enter sale details' }))

  expect(await screen.findByText(/Billing Address/)).toBeInTheDocument()
  expect(updateLeadStatus).not.toHaveBeenCalled()
})

it('still lets a transcript be added when only a phone call was checked', async () => {
  const audit = { id: 4, leadId: 'lead-1', agentEmail: 'a@example.test', submittedBy: 'recording', status: 'DONE' as const, score: 70, mistakeCount: 0, fromRecording: true, createdAt: '2026-01-02T10:00:00' }
  vi.mocked(fetchLeadAudits).mockResolvedValue([audit])
  vi.mocked(fetchAudit).mockResolvedValue({ audit, transcript: 'Namaste', analysis: null })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Asha Verma' }))
  expect(await screen.findByText('70/100')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Add meeting transcript' }))
  await waitFor(() => expect(screen.getByLabelText(/Paste the full conversation/)).toBeInTheDocument())
})

it('shows the month against the target', async () => {
  show()
  expect(await screen.findByText('₹25,000')).toBeInTheDocument()
  expect(screen.getByText('25%')).toBeInTheDocument()
  expect(screen.getByText('10%')).toBeInTheDocument()
})
