import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { fetchFunnels } from '../../../api/leads.api'
import { fetchSalesHeadSummary } from '../../../api/sales-summary.api'
import { SalesSummaryView } from './SalesSummaryView'

vi.mock('../../../api/leads.api', () => ({ fetchFunnels: vi.fn() }))
vi.mock('../../../api/sales-summary.api', () => ({ fetchSalesHeadSummary: vi.fn() }))

const counts = {
  totalLeads: 4, pendingLeads: 3, onProcessLeads: 0, followUpLeads: 0, notInterestedLeads: 0,
  completedLeads: 1, notConnectedLeads: 0, doneLeads: 0, totalRevenue: 5000,
}

it('tells an agent these are their own leads and offers no other agent', async () => {
  vi.mocked(fetchFunnels).mockResolvedValue([])
  vi.mocked(fetchSalesHeadSummary).mockResolvedValue({ ...counts, assignedUser: 'agent@example.test', departmentUsers: [] })
  render(<SalesSummaryView />)

  expect(await screen.findByText(/Your leads/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Agent:/ })).toBeNull()
})

it('asks for all time after an agent is chosen without dates', async () => {
  vi.mocked(fetchFunnels).mockResolvedValue([])
  vi.mocked(fetchSalesHeadSummary).mockResolvedValue({ ...counts, departmentUsers: ['agent@example.test'] })
  render(<SalesSummaryView />)

  await userEvent.click(await screen.findByRole('button', { name: /^Agent:/ }))
  await userEvent.click(screen.getByRole('option', { name: /agent@example.test/ }))

  await vi.waitFor(() => expect(fetchSalesHeadSummary).toHaveBeenLastCalledWith(
    expect.objectContaining({ departmentUser: 'agent@example.test', totalSummary: true }),
  ))
})
