import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchLeadTimeReport, type LeadTimeCounts, type LeadTimeReport } from '../../../api/lead-time.api'
import { WorkInTimePage } from './WorkInTimePage'

vi.mock('../../../api/lead-time.api', () => ({ fetchLeadTimeReport: vi.fn() }))

const counts = (part: Partial<LeadTimeCounts>): LeadTimeCounts => ({ given: 0, inTime: 0, late: 0, waiting: 0, followUp: 0, meeting: 0, nextDate: 0, takenBack: 0, open: 0, ...part })
const report: LeadTimeReport = {
  on: true, since: '2026-12-27T10:00:00', scope: 'ALL', levels: [{ code: 'TEAM_LEADER', name: 'Team leader' }],
  people: [
    { email: 'amit@x', name: 'Amit', office: 'Delhi', leaders: { TEAM_LEADER: 'Lata' }, counts: counts({ given: 10, inTime: 6, late: 2, waiting: 1, takenBack: 1 }) },
    { email: 'jay@x', name: 'Jay', office: 'Delhi', leaders: { TEAM_LEADER: 'Lata' }, counts: counts({ given: 4, inTime: 0, late: 2 }) },
    { email: 'ravi@x', name: 'Ravi', office: null, leaders: {}, counts: counts({ given: 1, open: 3 }) },
  ],
}
const show = () => render(<QueryClientProvider client={new QueryClient()}><WorkInTimePage /></QueryClientProvider>)
const cells = (name: string) => [...screen.getByText(name).closest('tr')!.cells].map((cell) => cell.textContent)

beforeEach(() => vi.clearAllMocks())

it('counts each person, and adds them up for a leader and an office', async () => {
  vi.mocked(fetchLeadTimeReport).mockResolvedValue(report)
  show()
  await screen.findByText('Amit')
  expect(cells('Amit').slice(0, 4)).toEqual(['AmitDelhi', '10', '675%', '2'])
  expect(cells('Ravi')[2]).toBe('0')
  expect(screen.getByText('60%')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('tab', { name: 'By team leader' }))
  expect(cells('Lata').slice(0, 4)).toEqual(['Lata2 people', '14', '660%', '4'])
  expect(cells('Nobody')[0]).toBe('Nobody1 person')
  fireEvent.click(screen.getByRole('tab', { name: 'By office' }))
  expect(cells('Delhi')[1]).toBe('14')
})

it('shows a team member only the own row', async () => {
  vi.mocked(fetchLeadTimeReport).mockResolvedValue({ ...report, scope: 'OWN', people: [report.people[0]] })
  show()
  expect(await screen.findByText('Amit')).toBeInTheDocument()
  expect(screen.queryByRole('tab')).toBeNull()
})
