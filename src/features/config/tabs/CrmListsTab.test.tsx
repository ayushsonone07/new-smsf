import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchCrmLists, saveCrmList, type CrmLists } from '../../../api/crm-lists.api'
import { CRM_LISTS_KEY } from '../../sales/utils/crmLists'
import { CrmListsTab } from './CrmListsTab'

vi.mock('../../../api/crm-lists.api')
vi.mock('../../../api/plan.api', () => ({ fetchPlanAmounts: vi.fn(async () => []) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a> }))

const option = (id: number, name: string, leads = 0, agents = 0) => ({ id, name, active: true, used: leads > 0, leads, agents })
const lists = (types: CrmLists['LEAD_TYPE']): CrmLists => ({ LEAD_TYPE: types, FUNNEL: [], LEAD_GROUP: [option(9, '999', 0, 2), option(8, '199')], CATEGORY: [] })

const open = async (tab = 'Lead types', old?: CrmLists) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
  if (old) client.setQueryData(CRM_LISTS_KEY, old)
  render(<QueryClientProvider client={client}><CrmListsTab onNotify={vi.fn()} /></QueryClientProvider>)
  fireEvent.click(screen.getByRole('tab', { name: tab }))
  await screen.findAllByRole('button', { name: 'Save' })
}
const save = (name: string) => fireEvent.submit(screen.getAllByRole('button', { name })[0].closest('form')!)

beforeEach(() => {
  vi.mocked(fetchCrmLists).mockResolvedValue(lists([option(1, 'Meta', 5), option(2, '1 press'), option(3, 'Direct', 12)]))
  vi.mocked(saveCrmList).mockResolvedValue(lists([option(1, 'Meta', 17)]))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

it('deletes an unused name with Save, and shows what is left', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Delete 1 press' }))
  expect(screen.getByText('Deleted when you save')).toBeTruthy()
  expect(saveCrmList).not.toHaveBeenCalled()
  save('Save and delete 1')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalled())
  expect(vi.mocked(saveCrmList).mock.calls[0][1]).toEqual([
    { id: 1, name: 'Meta', active: true }, { id: 2, name: '1 press', active: true, delete: true, moveTo: undefined }, { id: 3, name: 'Direct', active: true },
  ])
  await waitFor(() => expect(screen.queryByText('1 press')).toBeNull())
})

it('asks where the leads go before one in use is deleted', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Delete Direct' }))
  const target = screen.getByLabelText(/Move 12 leads to/) as HTMLSelectElement
  expect(target.required).toBe(true)
  expect([...target.options].map((item) => item.text)).toEqual(['Choose', 'Meta', '1 press'])
  fireEvent.change(target, { target: { value: '1' } })
  save('Save and delete 1')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalled())
  expect(vi.mocked(saveCrmList).mock.calls[0][1][2]).toEqual({ id: 3, name: 'Direct', active: true, delete: true, moveTo: 'Meta' })
})

it('asks again when the chosen name is deleted too', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Delete Direct' }))
  fireEvent.change(screen.getByLabelText(/Move 12 leads to/), { target: { value: '2' } })
  fireEvent.click(screen.getByRole('button', { name: 'Delete 1 press' }))
  expect((screen.getByLabelText(/Move 12 leads to/) as HTMLSelectElement).value).toBe('')
})

it('keeps a name when the delete is taken back', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Delete Direct' }))
  fireEvent.click(screen.getByRole('button', { name: 'Keep Direct' }))
  save('Save')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalled())
  expect(vi.mocked(saveCrmList).mock.calls[0][1][2]).toEqual({ id: 3, name: 'Direct', active: true })
})

it('counts a group that only agents have as in use', async () => {
  await open('Lead groups')
  fireEvent.click(screen.getByRole('button', { name: 'Delete 999' }))
  expect(screen.getByLabelText(/Move 2 agents to/)).toBeTruthy()
})

it('shows what the database has now, not an older list', async () => {
  await open('Lead types', lists([option(7, 'Old type')]))
  expect(screen.queryByDisplayValue('Old type')).toBeNull()
  expect(screen.getByDisplayValue('Meta')).toBeTruthy()
})

it('deletes all unused names at once, but never a new one', async () => {
  await open()
  fireEvent.click(screen.getAllByRole('button', { name: 'Add' })[0])
  fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Fresh' } })
  fireEvent.click(screen.getByRole('button', { name: 'Select not used (1)' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete selected (1)' }))
  save('Save and delete 1')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalled())
  expect(vi.mocked(saveCrmList).mock.calls[0][1].filter((row) => row.delete).map((row) => row.name)).toEqual(['1 press'])
  expect(vi.mocked(saveCrmList).mock.calls[0][1][0]).toEqual({ id: null, name: 'Fresh', active: true })
})

it('gives the leads of several names one new name', async () => {
  await open()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select Meta' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select Direct' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete selected (2)' }))
  fireEvent.change(screen.getByLabelText(/Move all 2 to/), { target: { value: '2' } })
  save('Save and delete 2')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalled())
  expect(vi.mocked(saveCrmList).mock.calls[0][1].map((row) => row.moveTo)).toEqual(['1 press', undefined, '1 press'])
})

it('leaves out names that only leads have, until one is changed', async () => {
  const onLeads = (name: string) => ({ id: null, name, active: false, used: true, leads: 4, agents: 0 })
  vi.mocked(fetchCrmLists).mockResolvedValue(lists([option(1, 'Meta', 5), onLeads('Hotel, Dentist'), onLeads('Salon')]))
  await open()
  save('Save')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalledTimes(1))
  expect(vi.mocked(saveCrmList).mock.calls[0][1]).toEqual([{ id: 1, name: 'Meta', active: true }])
})

it('gives the leads the new name when a name that only leads have is changed', async () => {
  const onLeads = (name: string) => ({ id: null, name, active: false, used: true, leads: 4, agents: 0 })
  vi.mocked(fetchCrmLists).mockResolvedValue(lists([option(1, 'Meta', 5), onLeads('Hotel, Dentist'), onLeads('Salon')]))
  await open()
  fireEvent.change(screen.getByDisplayValue('Hotel, Dentist'), { target: { value: 'Hotel' } })
  fireEvent.click(screen.getAllByLabelText('Can be chosen')[2])
  save('Save')
  await waitFor(() => expect(saveCrmList).toHaveBeenCalledTimes(1))
  expect(vi.mocked(saveCrmList).mock.calls[0][1]).toEqual([
    { id: 1, name: 'Meta', active: true }, { id: null, name: 'Hotel', active: false },
    { id: null, name: 'Hotel, Dentist', active: false, delete: true, moveTo: 'Hotel' }, { id: null, name: 'Salon', active: true },
  ])
})
