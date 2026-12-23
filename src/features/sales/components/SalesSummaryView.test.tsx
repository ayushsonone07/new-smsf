import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchFunnels } from '../../../api/leads.api'
import { fetchPipeline } from '../../../api/sales-reports.api'
import { fetchSalesHeadSummary } from '../../../api/sales-summary.api'
import { SalesSummaryView } from './SalesSummaryView'

vi.mock('../../../api/leads.api', () => ({ fetchFunnels: vi.fn() }))
vi.mock('../../../api/sales-reports.api', () => ({ fetchPipeline: vi.fn() }))
vi.mock('../../../api/sales-summary.api', () => ({ fetchSalesHeadSummary: vi.fn() }))

const counts = {
  totalLeads: 4, pendingLeads: 3, onProcessLeads: 0, followUpLeads: 0, notInterestedLeads: 0,
  completedLeads: 1, notConnectedLeads: 0, doneLeads: 0, totalRevenue: 5000,
}

const show = () =>
  render(<QueryClientProvider client={new QueryClient()}><SalesSummaryView /></QueryClientProvider>)

beforeEach(() => {
  vi.mocked(fetchPipeline).mockResolvedValue({ scope: 'ALL', cells: [], people: [], targets: [] })
})

it('tells an agent these are their own leads and offers no other agent', async () => {
  vi.mocked(fetchFunnels).mockResolvedValue([])
  vi.mocked(fetchSalesHeadSummary).mockResolvedValue({ ...counts, assignedUser: 'agent@example.test', departmentUsers: [] })
  show()

  expect(await screen.findByText(/Your leads/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Agent:/ })).toBeNull()
})

it('asks for all time after an agent is chosen without dates', async () => {
  vi.mocked(fetchFunnels).mockResolvedValue([])
  vi.mocked(fetchSalesHeadSummary).mockResolvedValue({ ...counts, departmentUsers: ['agent@example.test'] })
  show()

  await userEvent.click(await screen.findByRole('button', { name: /^Agent:/ }))
  await userEvent.click(screen.getByRole('option', { name: /agent@example.test/ }))

  await vi.waitFor(() => expect(fetchSalesHeadSummary).toHaveBeenLastCalledWith(
    expect.objectContaining({ departmentUser: 'agent@example.test', totalSummary: true }),
  ))
})

it('shows the leads, sales and revenue of each agent', async () => {
  const row = { type: 'Web', funnel: 'Oct', agent: 'agent@example.test' }
  vi.mocked(fetchFunnels).mockResolvedValue([])
  vi.mocked(fetchSalesHeadSummary).mockResolvedValue({ ...counts, departmentUsers: ['agent@example.test'] })
  vi.mocked(fetchPipeline).mockResolvedValue({
    scope: 'ALL', targets: [],
    people: [{ email: 'agent@example.test', name: 'Asha', active: true }] as never,
    cells: [
      { ...row, status: 'DONE', came: 1, sales: 1, priced: 1, revenue: 5000 },
      { ...row, status: 'PENDING', came: 3 },
    ],
  })
  show()

  const cells = within(await screen.findByRole('row', { name: /Asha/ })).getAllByRole('cell')
  expect(cells.slice(1).map((cell) => cell.textContent)).toEqual(['4', '25%1', '0', '3', '0', '1', '₹5,000'])
})
