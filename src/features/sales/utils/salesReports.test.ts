import { expect, it } from 'vitest'
import { periodDates, pivot, share, totalsByName } from './salesReports'

const sale = (name: string, agent: string, won: number, revenue: number) => ({ name, agent, won, revenue })

it('gives the dates of each period, also over a new year', () => {
  const early = new Date(2027, 0, 1, 2, 0)
  expect(periodDates('TODAY', early)).toEqual({ from: '2027-01-01', to: '2027-01-01' })
  expect(periodDates('YESTERDAY', early)).toEqual({ from: '2026-12-31', to: '2026-12-31' })
  expect(periodDates('WEEK', early)).toEqual({ from: '2026-12-26', to: '2027-01-01' })
  expect(periodDates('LAST_MONTH', early)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  expect(periodDates('ALL', early)).toEqual({})
})

it('makes one column per name and keeps every rupee when there are too many', () => {
  const sales = [sale('A', 'Amit', 1, 100), sale('B', 'Amit', 1, 50), sale('C', 'Bela', 2, 30), sale('A', 'Bela', 1, 10)]
  expect(pivot(sales, 'revenue')).toEqual({
    columns: ['A', 'B', 'C'],
    rows: [
      { agent: 'Amit', values: [100, 50, 0], total: 150 },
      { agent: 'Bela', values: [10, 0, 30], total: 40 },
    ],
  })
  const short = pivot(sales, 'revenue', 2)
  expect(short.columns).toEqual(['A', 'Other'])
  expect(short.rows.map((row) => row.values)).toEqual([[100, 50], [10, 30]])
  expect(totalsByName(sales)[0]).toEqual({ name: 'A', won: 2, revenue: 110 })
})

it('does not divide by a missing target', () => {
  expect(share(10, null)).toBe(0)
  expect(share(10, 0)).toBe(0)
  expect(share(10, 40)).toBe(25)
})
