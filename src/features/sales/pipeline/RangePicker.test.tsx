import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { RangePicker, useRange } from './parts'

function Dates() {
  const range = useRange('30D')
  return (
    <>
      <RangePicker value={range} calendar />
      <output>{`${range.range} ${range.dates.from ?? ''} ${range.dates.to ?? ''}`}</output>
    </>
  )
}

it('offers four choices and opens a calendar for custom dates', () => {
  render(<Dates />)
  const buttons = within(screen.getByRole('group', { name: 'Dates' })).getAllByRole('button')
  expect(buttons.map((one) => one.textContent)).toEqual(['Today', '30D', 'All', 'Custom'])

  fireEvent.click(buttons[3])
  const calendar = within(screen.getByRole('dialog'))
  fireEvent.click(calendar.getByRole('button', { name: 'Last 3 days' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('status').textContent).toMatch(/^CUSTOM \d{4}-\d\d-\d\d \d{4}-\d\d-\d\d$/)

  fireEvent.click(within(screen.getByRole('group', { name: 'Dates' })).getAllByRole('button')[3])
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset Filter' }))
  expect(screen.getByRole('status').textContent).toMatch(/^30D /)
})
