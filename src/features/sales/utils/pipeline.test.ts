import { describe, expect, it } from 'vitest'
import type { PipelineCell, PipelinePerson } from '../../../api/sales-reports.api'
import { NO_FILTER, add, applyFilter, groupBy, known, monthsIn, outcomes, personRows, rangeDates, scoreOf, toTable } from './pipeline'

const cell = (change: Partial<PipelineCell>): PipelineCell => ({
  type: 'Webinar', funnel: 'Oct', agent: 'a@x', status: 'PENDING', came: 0, called: 0, talked: 0, met: 0, won: 0, now: 0, late: 0, today: 0,
  sales: 0, priced: 0, revenue: 0, meetings: 0, ...change,
})
const person = (email: string, change: Partial<PipelinePerson> = {}): PipelinePerson => ({ email, name: email, active: true, ...change })

const cells = [
  cell({ came: 10, now: 10 }),
  cell({ status: 'FOLLOW_UP', came: 4, called: 4, talked: 4, met: 1, now: 4, late: 2 }),
  cell({ agent: 'b@x', type: 'Google', status: 'DONE', came: 2, called: 2, talked: 2, met: 2, won: 2, now: 2, sales: 2, priced: 2, revenue: 5000 }),
  cell({ agent: 'b@x', status: 'NOT_INTERESTED', came: 3, called: 3, talked: 3, met: 1, now: 3 }),
]
const people = [person('a@x', { office: 'Indore', target: 1000 }), person('b@x', { office: 'Bhopal' }), person('idle@x')]

describe('sales numbers', () => {
  it('counts both end days of a range', () => {
    expect(rangeDates('7D', new Date(2026, 11, 23, 23, 30))).toEqual({ from: '2026-12-17', to: '2026-12-23' })
    expect(rangeDates('ALL', new Date(2026, 11, 23))).toEqual({})
    expect(monthsIn({ from: '2026-11-24', to: '2026-12-23' })).toBe(1)
  })

  it('puts every lead in exactly one outcome', () => {
    const parts = outcomes(cells)
    expect(parts).toEqual({ won: 2, meeting: 1, talking: 3, unreached: 10, lost: 3 })
    expect(Object.values(parts).reduce((sum, value) => sum + value, 0)).toBe(add(cells).came)
  })

  it('filters by office, person and lead type together', () => {
    const data = { scope: 'ALL' as const, cells, people, days: [], byWeek: false, targets: [] }
    expect(add(applyFilter(data, { ...NO_FILTER, office: 'Bhopal' }).cells).came).toBe(5)
    expect(add(applyFilter(data, { ...NO_FILTER, office: 'Bhopal', type: 'Google' }).cells).came).toBe(2)
    expect(add(applyFilter(data, { ...NO_FILTER, office: 'Indore', agent: 'b@x' }).cells).came).toBe(0)
  })

  it('groups add up to the whole', () => {
    expect(groupBy(cells, 'type', people).map((group) => [group.name, group.came])).toEqual([['Webinar', 17], ['Google', 2]])
  })

  it('leaves out people without numbers and parts that cannot be counted', () => {
    const rows = personRows(cells, people, 1)
    expect(rows.map((row) => row.email)).toEqual(['a@x', 'b@x'])
    expect(scoreOf(rows[0]).parts.map((part) => part.label)).toEqual(['Leads called', 'Target reached', 'Work on time'])
    expect(scoreOf(rows[1]).parts.map((part) => part.label)).toEqual(['Leads called', 'Work on time'])
  })

  it('does not show unknown calls as zero', () => {
    expect(known(undefined)).toBe('–')
    expect(known(0)).toBe('0')
  })

  it('keeps a copied table in one row for each line', () => {
    expect(toTable([['Name', 'Leads'], ['A\tB\nC', 3]]).split('\n')).toHaveLength(2)
  })
})
