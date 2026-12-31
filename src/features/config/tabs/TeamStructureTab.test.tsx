import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchOrg, placePeople, saveLevels, saveOffices, type OrgStructure } from '../../../api/org.api'
import { fetchLeadAgents } from '../../../api/lead-import.api'
import { fetchSalesCalls } from '../../../api/sales-reports.api'
import { TeamStructureTab } from './TeamStructureTab'

vi.mock('../../../api/org.api', () => ({
  ORG_KEY: ['org'], fetchOrg: vi.fn(), placePeople: vi.fn(), saveLevels: vi.fn(), saveOffices: vi.fn(),
}))

vi.mock('../../../api/lead-import.api', async (load) => ({ ...(await load<object>()), fetchLeadAgents: vi.fn() }))
vi.mock('../../../api/sales-reports.api', async (load) => ({ ...(await load<object>()), fetchSalesCalls: vi.fn() }))

const org: OrgStructure = {
  admin: true,
  levels: [
    { code: 'MANAGER', name: 'Manager', order: 1, sees: 'TEAM', mayAssign: true, mayAdd: false, active: true },
    { code: 'AGENT', name: 'Team member', order: 2, sees: 'OWN', mayAssign: false, mayAdd: false, active: true },
  ],
  offices: [{ id: 1, name: 'Delhi', active: true }],
  people: [
    { email: 'mina@x', name: 'Mina', department: 'SALES_DEPARTMENT', head: false, office: 'Delhi', level: 'MANAGER' },
    { email: 'amit@x', name: 'Amit', department: 'SALES_DEPARTMENT', head: false, level: 'AGENT' },
    { email: 'bela@x', name: 'Bela', department: 'SALES_DEPARTMENT', head: false, level: 'AGENT' },
    { email: 'omi@x', name: 'Omi', department: 'OPERATION_DEPARTMENT', head: false, level: 'AGENT' },
  ],
}
const notify = vi.fn()
const open = async (section?: string) => {
  render(<QueryClientProvider client={new QueryClient()}><TeamStructureTab onNotify={notify} /></QueryClientProvider>)
  expect(await screen.findByText('amit@x')).toBeInTheDocument()
  if (section) fireEvent.click(screen.getByRole('tab', { name: section }))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchOrg).mockResolvedValue(org)
  for (const save of [placePeople, saveLevels, saveOffices]) vi.mocked(save as typeof placePeople).mockResolvedValue(org)
})

it('gives several people an office and a leader in one go, and leaves the level alone', async () => {
  await open()
  expect(screen.queryByText('omi@x')).not.toBeInTheDocument()
  fireEvent.click(screen.getByLabelText('Select Amit'))
  fireEvent.click(screen.getByLabelText('Select Bela'))
  const form = within(screen.getByText('2 selected').closest('form')!)
  expect(form.getByRole('button', { name: 'Save' })).toBeDisabled()
  fireEvent.change(form.getByLabelText('Office'), { target: { value: 'Delhi' } })
  fireEvent.change(form.getByLabelText('Reports to'), { target: { value: 'mina@x' } })
  fireEvent.click(form.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(vi.mocked(placePeople).mock.calls[0][0]).toEqual(
    { emails: ['amit@x', 'bela@x'], office: 'Delhi', level: undefined, reportsTo: 'mina@x' }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith('Team saved.'))
})

it('adds a level above the one where everyone starts', async () => {
  await open('Levels')
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  const names = screen.getAllByLabelText('Name of the level') as HTMLInputElement[]
  fireEvent.change(names[1], { target: { value: 'Team leader' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(vi.mocked(saveLevels).mock.calls[0][0].map((level) => level.name)).toEqual(['Manager', 'Team leader', 'Team member']))
  expect(screen.getByLabelText('What Team member sees')).toBeDisabled()
})

it('shows why an office cannot be turned off', async () => {
  vi.mocked(saveOffices).mockRejectedValue(new Error('1 people are in Delhi. Move them first.'))
  await open('Offices')
  fireEvent.click(screen.getByLabelText('Can be chosen'))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith('1 people are in Delhi. Move them first.', 'error'))
})

const agent = { email: 'Amit@x', name: 'Amit', phone: '9000000001', available: true, autoAssign: false, cities: [], leadGroups: [], leadsToday: 3, target: 8, achieved: 25 }

it('shows a leader the numbers of the own team, without a way to change automatic leads', async () => {
  vi.mocked(fetchOrg).mockResolvedValue({ ...org, admin: false, leader: 'mina@x', people: org.people.slice(0, 3) })
  vi.mocked(fetchLeadAgents).mockResolvedValue([agent])
  vi.mocked(fetchSalesCalls).mockResolvedValue({ complete: true, people: [{ email: 'amit@x', calls: 4, talkMs: 120000 }] } as never)
  await open()
  for (const text of ['9000000001', '25%', '1 P', '0 A', '4 calls', '3 leads today']) expect(await screen.findByText(text)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /automatic leads/i })).not.toBeInTheDocument()
})

it('asks for no numbers in the structure of an admin', async () => {
  await open()
  expect(fetchLeadAgents).not.toHaveBeenCalled()
  expect(fetchSalesCalls).not.toHaveBeenCalled()
})
