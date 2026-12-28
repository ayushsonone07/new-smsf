import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { addPerson, fetchPeopleWork, removePeople, type OrgStructure } from '../../../api/org.api'
import { AddPersonDialog } from './AddPersonDialog'
import { RemovePeopleDialog } from './RemovePeopleDialog'

vi.mock('../../../api/org.api', () => ({ ORG_KEY: ['org'], addPerson: vi.fn(), fetchPeopleWork: vi.fn(), removePeople: vi.fn() }))

const person = (email: string, level: string, office: string) => ({ email, name: email.split('@')[0], department: 'SALES_DEPARTMENT', head: false, office, level })
const org: OrgStructure = {
  admin: true,
  levels: [
    { code: 'CITY_HEAD', name: 'City head', order: 1, sees: 'OFFICE', mayAssign: true, mayAdd: false, active: true },
    { code: 'MANAGER', name: 'Manager', order: 2, sees: 'TEAM', mayAssign: true, mayAdd: false, active: true },
    { code: 'AGENT', name: 'Team member', order: 3, sees: 'OWN', mayAssign: false, mayAdd: false, active: true },
  ],
  offices: [{ id: 1, name: 'Delhi', active: true }, { id: 2, name: 'Jabalpur', active: true }],
  people: [person('neha@x', 'CITY_HEAD', 'Delhi'), person('mina@x', 'MANAGER', 'Delhi'), person('jaya@x', 'CITY_HEAD', 'Jabalpur'), person('amit@x', 'AGENT', 'Delhi')],
}
const show = (dialog: ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{dialog}</QueryClientProvider>)
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => vi.clearAllMocks())

it('puts a new person of an office without managers below its city head', async () => {
  vi.mocked(addPerson).mockResolvedValue(org)
  const added = vi.fn()
  show(<AddPersonDialog org={org} team="SALES_DEPARTMENT" onClose={vi.fn()} onAdded={added} />)
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }))
  for (const text of ['Write 3 to 20 letters', 'Choose the office', 'Choose the level']) expect(screen.getByText(text)).toBeInTheDocument()
  type(/^Name/, 'Ravi Kumar'); type(/^Phone/, '9000000001'); type(/^Email/, 'ravi@x.com'); type(/^Password/, 'abc12345')
  type(/^Office/, 'Jabalpur'); type(/^Level/, 'AGENT')
  expect(screen.getByLabelText(/^Reports to/)).toHaveValue('jaya@x')
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }))
  await waitFor(() => expect(added).toHaveBeenCalledWith('Ravi Kumar'))
  expect(vi.mocked(addPerson).mock.calls[0][0]).toMatchObject({ office: 'Jabalpur', level: 'AGENT', reportsTo: 'jaya@x', department: 'SALES_DEPARTMENT' })
})

it('asks for the leader when there are several', () => {
  show(<AddPersonDialog org={org} team="SALES_DEPARTMENT" onClose={vi.fn()} onAdded={vi.fn()} />)
  type(/^Office/, 'Delhi'); type(/^Level/, 'AGENT')
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }))
  expect(screen.getByText('Choose who this person reports to')).toBeInTheDocument()
  expect(addPerson).not.toHaveBeenCalled()
})

it('removes someone with leads only after another person gets them', async () => {
  vi.mocked(fetchPeopleWork).mockResolvedValue([{ email: 'amit@x', name: 'amit', leads: 12, open: 9, meetings: 1, people: 0, customers: false }])
  vi.mocked(removePeople).mockResolvedValue(org)
  const removed = vi.fn()
  show(<RemovePeopleDialog org={org} emails={['amit@x']} onClose={vi.fn()} onRemoved={removed} />)
  const button = await screen.findByRole('button', { name: 'Give leads and remove' })
  expect(button).toBeDisabled()
  expect(screen.queryByRole('option', { name: /amit/ })).not.toBeInTheDocument()
  type(/Give all 12 leads to/, 'mina@x')
  fireEvent.click(button)
  await waitFor(() => expect(removed).toHaveBeenCalledWith(1))
  expect(removePeople).toHaveBeenCalledWith(['amit@x'], 'mina@x')
})

it('lets a city head add people of the own office, on a lower level', async () => {
  vi.mocked(addPerson).mockResolvedValue(org)
  const mine: OrgStructure = { ...org, admin: false, leader: 'neha@x', offices: [org.offices[0]], people: org.people.filter((one) => one.office === 'Delhi') }
  show(<AddPersonDialog org={mine} team="SALES_DEPARTMENT" onClose={vi.fn()} onAdded={vi.fn()} />)
  expect(screen.getByLabelText(/^Office/)).toHaveValue('Delhi')
  expect(screen.getByLabelText(/^Office/)).toBeDisabled()
  expect(screen.queryByRole('option', { name: 'City head' })).not.toBeInTheDocument()
  type(/^Name/, 'Ravi Kumar'); type(/^Phone/, '9000000001'); type(/^Email/, 'ravi@x.com'); type(/^Password/, 'abc12345')
  type(/^Level/, 'MANAGER')
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }))
  await waitFor(() => expect(vi.mocked(addPerson).mock.calls[0]?.[0]).toMatchObject({ office: 'Delhi', level: 'MANAGER', reportsTo: 'neha@x' }))
})
