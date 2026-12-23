import { expect, it } from 'vitest'
import { formatLeadPrice, toCsv, webinarText } from './leadImport'

it('does not let a name in the file run as an Excel formula', () => {
  expect(toCsv([['=HYPERLINK("x")', '+91 98', null, 5]])).toBe('"\'=HYPERLINK(""x"")","\'+91 98","","5"')
})

it('shows price and attendance only when they are known', () => {
  expect(formatLeadPrice(null)).toBe('')
  expect(formatLeadPrice(1999)).toBe('₹1,999')
  expect(webinarText({})).toBe('')
  expect(webinarText({ webinarAttended: false })).toBe('Did not attend')
  expect(webinarText({ webinarAttended: true, webinarMinutes: 40, webinarWatchPct: 66 })).toBe('Attended 66%')
  expect(webinarText({ webinarAttended: true, webinarMinutes: 0 })).toBe('Attended 0 min')
})
