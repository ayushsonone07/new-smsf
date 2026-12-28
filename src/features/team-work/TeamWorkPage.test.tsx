import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchTeamWork, fetchWorkReport, giveWork, type TeamWork, type WorkRow } from '../../api/team-work.api'
import { TeamWorkPage } from './TeamWorkPage'

vi.mock('../../api/team-work.api', () => ({ fetchTeamWork: vi.fn(), fetchWorkReport: vi.fn(), giveWork: vi.fn() }))

const row = (id: number, part: Partial<WorkRow>): WorkRow => ({
  id, kind: 'TASK', ref: `${id}`, title: `Shop ${id}`, service: 'GOOGLE SERVICE', agentEmail: 'asha@x', agent: 'Asha', office: 'Jabalpur',
  department: 'GOOGLE_DEPARTMENT', state: 'NEW', givenAt: '2026-12-26T10:00:00', late: [], cameBack: false, told: [], ...part,
})
const person = (name: string, department = 'GOOGLE_DEPARTMENT') => ({ email: `${name.toLowerCase()}@x`, name, office: 'Jabalpur', department, head: false, open: 2 })
const work: TeamWork = {
  on: true, scope: 'TEAM', mayGive: true, ticketsAt: '2026-12-27T10:00:00', people: [person('Asha'), person('Ravi'), person('Meena', 'SEO_DEPARTMENT')],
  counts: { ALL: 2, NEW: 1, WORKING: 0, CUSTOMER: 1, LATE: 1, BACK: 0 }, total: 2,
  rows: [row(1, { late: ['TASK_START'], dueAt: '2026-12-26T14:00:00', told: ['Lead'] }), row(2, { kind: 'TICKET', ref: 'T-9', state: 'CUSTOMER' })],
}
const zero = { given: 0, started: 0, startLate: 0, finished: 0, doneLate: 0, takenBack: 0, open: 0, lateNow: 0 }

const open = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TeamWorkPage /></QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/google-head/team-work')
  vi.mocked(fetchTeamWork).mockResolvedValue(work)
  vi.mocked(giveWork).mockResolvedValue(1)
})

it('gives chosen work to someone of the same department', async () => {
  open()
  fireEvent.click(await screen.findByLabelText('Choose Shop 1'))
  expect(screen.getByText('Not started in time')).toBeInTheDocument()
  const bar = within(screen.getByRole('group', { name: 'Give to someone else' }))
  expect(bar.getAllByRole('option').map((option) => option.textContent)).toEqual(['Give to...', 'Ravi (2 open)'])
  fireEvent.change(bar.getByLabelText('Give to'), { target: { value: 'ravi@x' } })
  fireEvent.click(bar.getByRole('button', { name: 'Give' }))
  await waitFor(() => expect(giveWork).toHaveBeenCalledWith([1], 'ravi@x'))
  await waitFor(() => expect(screen.queryByRole('group', { name: 'Give to someone else' })).toBeNull())
})

it('keeps the choice and says why when it was refused', async () => {
  vi.mocked(giveWork).mockRejectedValue(new Error('Choose someone of your team.'))
  open()
  fireEvent.click(await screen.findByLabelText('Choose Shop 1'))
  fireEvent.change(screen.getByLabelText('Give to'), { target: { value: 'ravi@x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Give' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose someone of your team.')
})

it('opens the late work from the bell, and a member cannot give', async () => {
  window.history.replaceState(null, '', '/google-user/team-work?show=late')
  vi.mocked(fetchTeamWork).mockResolvedValue({ ...work, scope: 'OWN', mayGive: false })
  open()
  await screen.findByText('Shop 1')
  expect(fetchTeamWork).toHaveBeenCalledWith(expect.objectContaining({ show: 'LATE' }))
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.queryByLabelText('Person')).toBeNull()
})

it('adds the work of a team up for its leader', async () => {
  const one = (name: string, given: number) => ({ ...person(name), leaders: { TEAM_LEADER: 'Lead' }, tasks: { ...zero, given, started: given }, tickets: { ...zero, given: 1, startLate: 1 } })
  vi.mocked(fetchWorkReport).mockResolvedValue({ on: true, since: '2026-12-20T10:00:00', scope: 'TEAM', levels: [{ code: 'TEAM_LEADER', name: 'Team leader' }], people: [one('Asha', 2), one('Ravi', 4)] })
  open()
  fireEvent.click(screen.getByRole('tab', { name: 'Report' }))
  fireEvent.click(await screen.findByRole('tab', { name: 'By team leader' }))
  expect(within(screen.getByText('Lead').closest('tr')!).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Lead2 people', '8', '675%', '2', '0', '0', '0', '0', '0'])
  fireEvent.click(screen.getByRole('button', { name: 'Tickets' }))
  expect(within(screen.getByText('Lead').closest('tr')!).getAllByRole('cell')[1]).toHaveTextContent('2')
})
