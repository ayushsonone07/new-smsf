import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import type { PipelineCell, PipelinePerson } from '../../../api/sales-reports.api'
import { StatusTables } from './StatusTables'

const people: PipelinePerson[] = [
  { email: 'pravin@mbgcard.com', name: 'Pravin Singh', office: 'Delhi', level: 'City head', active: true, leaders: [], calls: 2, answered: 1, talkMs: 60_000 },
  { email: 'abhishek@mbgcard.com', name: 'Abhishek', office: 'Delhi', level: 'Manager', active: true, leaders: ['pravin@mbgcard.com'], calls: 1, answered: 1, talkMs: 30_000 },
  { email: 'amit@mbgcard.com', name: 'Amit Kumar', office: 'Delhi', level: 'Team member', active: true, leaders: ['abhishek@mbgcard.com', 'pravin@mbgcard.com'], calls: 0, answered: 0, talkMs: 0 },
  { email: 'naman@mbgcard.com', name: 'Naman Soni', office: 'Jabalpur', level: 'City head', active: true, leaders: [], calls: 0, answered: 0, talkMs: 0 },
]

const cell = (agent: string, came: number, status: MyLeadStatus = 'PENDING', late = 0): PipelineCell => ({
  agent, type: 'Inbound', funnel: 'Default', status, came, called: 0, talked: 0, met: 0, won: 0, now: came, late, today: 0,
  sales: 0, priced: 0, revenue: 0, meetings: 0, paid: 0, received: 0, unpaid: 0, due: 0,
})

const renderTables = (props: Partial<Parameters<typeof StatusTables>[0]> = {}) => {
  const onPerson = vi.fn()
  const onFollowUps = vi.fn()
  render(
      <StatusTables
        cells={[cell('pravin@mbgcard.com', 5), cell('abhishek@mbgcard.com', 4, 'CONNECTED', 1), cell('amit@mbgcard.com', 3)]}
        people={people}
        search=""
        onPerson={onPerson}
        onFollowUps={onFollowUps}
        {...props}
      />
  )
  return { onPerson, onFollowUps }
}

it('adds up everything in view in the boxes above the tables', () => {
  renderTables({ cells: [cell('amit@mbgcard.com', 5), cell('naman@mbgcard.com', 2, 'PENDING', 1), cell('', 3)] })
  const box = (label: string) => within(screen.getByRole('group', { name: 'Overall counts' })).getByText(label).parentElement!.textContent
  expect(box('Leads')).toBe('Leads10')
  expect(box('Late now')).toBe('Late now1')
  expect(box('Calls')).toBe('Calls3')
})

it('opens the follow-ups from their box', () => {
  const { onFollowUps } = renderTables()
  fireEvent.click(screen.getByRole('button', { name: /^Follow-ups/ }))
  expect(onFollowUps).toHaveBeenCalled()
})

it('lists people only, without a city head table, and opens a person', () => {
  const { onPerson } = renderTables()
  expect(screen.queryByRole('heading', { name: 'By City Head' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Amit Kumar' }))
  expect(onPerson).toHaveBeenCalledWith('amit@mbgcard.com')
})
