import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { Pipeline, PipelinePerson } from '../../../api/sales-reports.api'
import { applyFilter, NO_FILTER } from '../utils/pipeline'
import { Filters } from './Filters'

vi.mock('../../../api/org.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/org.api')>(),
  fetchOrg: vi.fn().mockRejectedValue(new Error('not allowed')),
}))
vi.mock('../utils/crmLists', async (importOriginal) => ({
  ...await importOriginal<typeof import('../utils/crmLists')>(),
  useCrmLists: () => ({ filters: { types: [], groups: [], categories: [] } }),
}))

const person = (name: string, office: string, level: string, leaders: string[] = []): PipelinePerson =>
  ({ email: name, name, office, level, leaders, active: true })

const data = {
  scope: 'ALL',
  cells: [],
  days: [],
  people: [
    person('Pravin', 'Delhi', 'City head'),
    person('Abhishek', 'Delhi', 'Manager', ['Pravin']),
    person('Amit', 'Delhi', 'Team member', ['Abhishek', 'Pravin']),
    person('Rohit', 'Delhi', 'Manager', ['Pravin']),
    person('Naman', 'Jabalpur', 'City head'),
    person('Neha', 'Jabalpur', 'Manager', ['Naman']),
  ],
} as unknown as Pipeline

function Page() {
  const [filter, setFilter] = useState(NO_FILTER)
  return (
    <>
      <Filters data={data} filter={filter} onChange={setFilter} />
      <output>{applyFilter(data, filter).people.map((one) => one.name).join(',')}</output>
    </>
  )
}

const select = (label: string) => screen.getByRole<HTMLSelectElement>('combobox', { name: label })
const options = (label: string) => within(select(label)).getAllByRole('option').map((one) => one.textContent)
const choose = (label: string, value: string) => fireEvent.change(select(label), { target: { value } })
const shown = () => screen.getByRole('status').textContent

it('narrows from office to city head to manager and their employees', () => {
  render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>)

  choose('Office', 'Delhi')
  expect(options('City head')).toEqual(['All city heads', 'Pravin'])
  choose('City head', 'Pravin')
  expect(options('Manager')).toEqual(['All managers', 'Abhishek', 'Rohit'])
  choose('Manager', 'Abhishek')
  expect(shown()).toBe('Abhishek,Amit')
  expect(select('City head').value).toBe('Pravin')

  choose('Manager', '')
  expect(shown()).toBe('Pravin,Abhishek,Amit,Rohit')

  choose('Office', 'Jabalpur')
  expect(select('City head').value).toBe('')
  expect(options('Manager')).toEqual(['All managers', 'Neha'])
})
