import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchLateLeads, type LateLead } from '../../../api/lead-time.api'
import { assignLeadToUser } from '../../../api/leads.api'
import { fetchFollowUps, fetchPipelineLeads } from '../../../api/sales-reports.api'
import { FollowUpsPage } from './FollowUpsPage'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../components/StatusNames', () => ({ withStatusNames: (page: unknown) => page }))
vi.mock('../../../api/my-leads.api', async (original) => ({ ...(await original<object>()), fetchMyLeads: vi.fn().mockResolvedValue({ myPhone: '9000077999' }) }))
vi.mock('../../../api/lead-time.api', () => ({ fetchLateLeads: vi.fn() }))
vi.mock('../../../api/leads.api', async (original) => ({ ...(await original<object>()), assignLeadToUser: vi.fn().mockResolvedValue({}) }))
vi.mock('../../../api/org.api', () => ({
  fetchMyTeam: vi.fn().mockResolvedValue({ scope: 'TEAM', mayAssign: true, people: [{ email: 'Lata@example.com', name: 'Lata' }, { email: 'jay@example.com', name: 'Jay' }, { email: 'asha@example.com', name: 'Asha' }] }),
}))
vi.mock('../../../api/sales-reports.api', async (original) => ({
  ...(await original<object>()), fetchFollowUps: vi.fn(), fetchPipelineLeads: vi.fn(),
}))

const asha = { email: 'asha@example.com', name: 'Asha', office: 'Indore', left: 3, done: 1, late: 2 }
const ravi = { email: 'ravi@example.com', name: 'Ravi', office: null, left: 1, done: 4, late: 0 }
const done = { leadId: 'l9', name: 'Meena', business: 'Meena Stores', agentEmail: ravi.email, agent: 'Ravi', at: '2026-12-27T10:00:00', result: 'NOT_INTERESTED' as const, remark: 'No budget' }
const lead = {
  leadId: 'l1', name: 'Pravin', business: 'Pravin Foods', contact: '9000000001', type: 'Hot', funnel: 'Ads', agentEmail: asha.email, agent: 'Asha',
  status: 'FOLLOW_UP' as const, days: 1, followUpAt: '2026-12-27T11:00:00', late: false, group: 'New',
}
const show = () => render(<QueryClientProvider client={new QueryClient()}><FollowUpsPage /></QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/')
  vi.mocked(fetchLateLeads).mockResolvedValue({ on: false, total: 0, rows: [], back: [] })
  vi.mocked(fetchPipelineLeads).mockResolvedValue({ leads: [lead], total: 1, page: 0, size: 25 })
})

it('shows a manager how many each person has and has done, and one person after a click', async () => {
  vi.mocked(fetchFollowUps).mockResolvedValue({ scope: 'TEAM', people: [asha, ravi], done: [done] })
  show()
  expect(await screen.findByRole('button', { name: /To do today\s*4/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Done today\s*5\s*of 9/ })).toBeInTheDocument()
  const row = screen.getByRole('button', { name: 'Asha' }).closest('tr')!
  expect(row).toHaveTextContent('1 of 4 done')
  expect(await screen.findByText('Pravin Foods')).toBeInTheDocument()

  fireEvent.click(within(row).getByRole('button', { name: 'Asha' }))
  await waitFor(() => expect(fetchPipelineLeads).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'DUE_TODAY', agent: asha.email })))
  expect(screen.getByRole('button', { name: /Late from before\s*2/ })).toBeInTheDocument()
})

it('gives an agent the own list, with the results of today', async () => {
  vi.mocked(fetchFollowUps).mockResolvedValue({ scope: 'OWN', people: [ravi], done: [done] })
  show()
  expect(await screen.findByRole('button', { name: 'Write result' })).toBeInTheDocument()
  expect(screen.queryByText('By person')).toBeNull()
  expect(screen.queryByRole('tab', { name: /Not done in time/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Done today/ }))
  expect(await screen.findByText('No budget')).toBeInTheDocument()
})

it('opens from the bell with the leads that were not worked on in time, and who knows about them', async () => {
  window.history.replaceState(null, '', '/sales-user/follow-ups?show=late')
  const late: LateLead = {
    leadId: 'l7', business: 'Asha Salon', contact: '9000000007', status: 'PENDING', rule: 'NEW_LEAD', dueAt: '2026-12-27T10:00:00',
    agentEmail: 'jay@example.com', agent: 'Jay', office: 'Delhi', told: ['Lata (Team leader)'],
  }
  vi.mocked(fetchFollowUps).mockResolvedValue({ scope: 'TEAM', people: [asha, ravi], done: [] })
  vi.mocked(fetchLateLeads).mockResolvedValue({ on: true, total: 1, rows: [late], back: [] })
  show()
  const row = (await screen.findByText('Asha Salon')).closest('tr')!
  expect(row).toHaveTextContent('First call')
  expect(row).toHaveTextContent('Lata (Team leader)')
  expect(screen.getByRole('tab', { name: 'Not done in time (1)' })).toHaveAttribute('aria-selected', 'true')
  fireEvent.change(screen.getByLabelText('Person'), { target: { value: asha.email } })
  expect(await screen.findByText('No lead matches')).toBeInTheDocument()
})

it('lets a leader give a lead that came back to someone else', async () => {
  window.history.replaceState(null, '', '/sales-user/follow-ups?show=back')
  const back: LateLead = {
    leadId: 'l8', business: 'Asha Salon', contact: '9000000008', status: 'PENDING', rule: 'NEW_LEAD', dueAt: '2026-12-27T10:00:00', agentEmail: 'jay@example.com',
    agent: 'Jay', told: [], holderEmail: 'lata@example.com', holder: 'Lata', backAt: '2026-12-27T14:00:00',
  }
  vi.mocked(fetchFollowUps).mockResolvedValue({ scope: 'TEAM', people: [asha, ravi], done: [] })
  vi.mocked(fetchLateLeads).mockResolvedValue({ on: true, total: 0, rows: [], back: [back] })
  show()
  const choice = await screen.findByLabelText('Give Asha Salon to')
  expect(choice.closest('tr')).toHaveTextContent('Did not make the first call')
  expect(within(choice).queryByText('Lata')).toBeNull()
  expect(within(choice).getByText('Jay (had it before)')).toBeInTheDocument()
  fireEvent.change(choice, { target: { value: asha.email } })
  vi.mocked(fetchLateLeads).mockResolvedValue({ on: true, total: 0, rows: [], back: [] })
  fireEvent.click(screen.getByRole('button', { name: 'Give' }))
  expect(await screen.findByText('No lead has come back')).toBeInTheDocument()
  expect(assignLeadToUser).toHaveBeenCalledWith('l8', asha.email)
})
