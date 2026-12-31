import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import {
  fetchPendingLeads, fetchReportSetup, fetchSalesReport, fetchSalesTeam, saveTeamMember,
  type SalesReport, type TeamMember, type TeamRow,
} from '../../../api/sales-reports.api'
import { fetchMyTeam, fetchOrg, type OrgLevel } from '../../../api/org.api'
import { SalesDashboardView } from './SalesDashboardView'

vi.mock('../../../api/sales-reports.api', () => ({
  fetchReportSetup: vi.fn(),
  fetchSalesReport: vi.fn(),
  fetchPendingLeads: vi.fn(),
  fetchSalesTeam: vi.fn(),
  saveTeamMember: vi.fn(),
}))

vi.mock('../../../api/org.api', () => ({ ORG_KEY: ['org'], fetchOrg: vi.fn(), fetchMyTeam: vi.fn() }))

const AGENT: OrgLevel = { code: 'AGENT', name: 'Team member', order: 2, sees: 'OWN', mayAssign: false, mayAdd: false, active: true }
const MANAGER: OrgLevel = { code: 'MANAGER', name: 'Manager', order: 1, sees: 'TEAM', mayAssign: true, mayAdd: false, active: true }
const stages = { PENDING: 6, CONNECTED: 0, FOLLOW_UP: 0, MEETING_SCHEDULED_AT: 0, NOT_CONNECTED: 0, NOT_INTERESTED: 0, DONE: 2 }
const row = (name: string, more: Partial<TeamRow>): TeamRow => ({
  email: `${name}@x`.toLowerCase(), name, active: true, role: AGENT, leads: 8, won: 2, stages, sales: 2, priced: 2,
  revenue: 40000, target: 100000, salary: 20000, untouched: 0, late: 1, ...more,
})
const report: SalesReport = {
  summary: { totalLeads: 100, totalRevenue: 500000, leads: 8, won: 2, sales: 2, priced: 2, revenue: 40000, target: 100000, untouched: 3, late: 1 },
  stages,
  aging: [{ status: 'PENDING', fresh: 3, waiting: 0, late: 3 }],
  team: [row('Mina', { role: MANAGER }), row('Amit', {})],
  byType: [{ name: 'Paid Webinar', leads: 8, won: 2, priced: 2, revenue: 40000 }],
  byCity: [{ name: 'Indore', leads: 8, won: 2, priced: 2, revenue: 40000 }],
  byGroup: [], byAgent: [], byTypeAndAgent: [], byGroupAndAgent: [],
  salesByType: [{ name: 'Paid Webinar', agent: 'Amit', won: 2, revenue: 40000 }],
  salesByPackage: [{ name: 'GMB', agent: 'Amit', won: 2, revenue: 40000 }],
  withoutPackage: 0,
}
const member = (name: string, more: Partial<TeamMember>): TeamMember => ({
  email: `${name}@x`.toLowerCase(), name, department: 'SALES_DEPARTMENT', head: false, role: AGENT, ...more,
})

const open = async (section?: string) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SalesDashboardView /></QueryClientProvider>)
  expect(await screen.findByText('₹40,000')).toBeInTheDocument()
  if (section) fireEvent.click(screen.getByRole('radio', { name: section }))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchReportSetup).mockResolvedValue({
    scope: 'ALL', seesSalary: true, cities: ['Indore'], leadTypes: ['Paid Webinar'], managers: [{ email: 'mina@x', name: 'Mina' }],
  })
  vi.mocked(fetchSalesReport).mockResolvedValue(report)
  vi.mocked(fetchPendingLeads).mockResolvedValue({ leads: [], total: 0, page: 0, size: 50 })
  vi.mocked(fetchSalesTeam).mockResolvedValue([member('Mina', { role: MANAGER }), member('Amit', { salary: 20000 })])
  vi.mocked(fetchOrg).mockResolvedValue({ admin: true, levels: [MANAGER, AGENT], offices: [{ id: 1, name: 'Delhi', active: true }], people: [] })
  vi.mocked(saveTeamMember).mockResolvedValue(member('Amit', {}))
  vi.mocked(fetchMyTeam).mockResolvedValue({
    scope: 'ALL', mayAssign: true,
    people: [
      { email: 'mina@x', name: 'Mina', level: 'Manager', step: 2, leaders: [] },
      { email: 'tia@x', name: 'Tia', level: 'Team leader', step: 3, leaders: ['mina@x'] },
      { email: 'tom@x', name: 'Tom', level: 'Team leader', step: 3, leaders: ['other@x'] },
    ],
  })
})

it('shows the team of the team leader chosen, among those of the manager', async () => {
  await open()
  const leader = await screen.findByLabelText('Team leader')
  fireEvent.change(screen.getByLabelText('Manager'), { target: { value: 'mina@x' } })
  await waitFor(() => expect(within(leader).queryByRole('option', { name: 'Tom' })).toBeNull())
  fireEvent.change(leader, { target: { value: 'tia@x' } })
  await waitFor(() => expect(vi.mocked(fetchSalesReport).mock.lastCall?.[0].manager).toBe('tia@x'))
})

it('starts with this month and shows the target', async () => {
  await open()
  const filter = vi.mocked(fetchSalesReport).mock.calls[0][0]
  expect(filter.from).toMatch(/-01$/)
  expect(screen.getByText('40%')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'ALL' } })
  await waitFor(() => expect(vi.mocked(fetchSalesReport).mock.lastCall?.[0].from).toBeUndefined())
  fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Indore' } })
  await waitFor(() => expect(vi.mocked(fetchSalesReport).mock.lastCall?.[0].city).toBe('Indore'))
})

it('opens the team of a manager by name', async () => {
  await open('Team')
  fireEvent.click(await screen.findByRole('button', { name: 'Mina' }))
  await waitFor(() => expect(vi.mocked(fetchSalesReport).mock.lastCall?.[0].manager).toBe('mina@x'))
  expect(screen.getByRole('columnheader', { name: 'Salary' })).toBeInTheDocument()
})

it('hides salary and team setup from a manager', async () => {
  vi.mocked(fetchReportSetup).mockResolvedValue({ scope: 'TEAM', seesSalary: false, cities: [], leadTypes: [], managers: [] })
  await open('Team')
  expect(screen.queryByRole('columnheader', { name: 'Salary' })).not.toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'Team setup' })).not.toBeInTheDocument()
})

it('saves who an agent reports to, with the target', async () => {
  await open('Team setup')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Amit' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Amit' }))
  await dialog.findByRole('option', { name: 'Delhi' })
  fireEvent.change(dialog.getByLabelText('Office'), { target: { value: 'Delhi' } })
  fireEvent.change(dialog.getByLabelText('Reports to'), { target: { value: 'mina@x' } })
  fireEvent.change(dialog.getByLabelText('Target per month (₹)'), { target: { value: '150000' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(saveTeamMember).toHaveBeenCalledWith('amit@x', {
    city: 'Delhi', role: 'AGENT', reportsTo: 'mina@x', target: 150000, salary: 20000,
  }))
})
