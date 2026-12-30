import { describe, expect, it } from 'vitest'
import type { PipelineCell, PipelinePerson } from '../../../api/sales-reports.api'
import { NO_FILTER, add, applyFilter, assemble, byStatus, callsOf, groupBy, known, knownTalk, monthsIn, outcomes, personRows, rangeDates, scoreOf, toTable, topNames, withoutAmount, workOf } from './pipeline'

const cell = (change: Partial<PipelineCell>): PipelineCell => ({
  type: 'Webinar', funnel: 'Oct', agent: 'a@x', status: 'PENDING', came: 0, called: 0, talked: 0, met: 0, won: 0, now: 0, late: 0, today: 0,
  sales: 0, priced: 0, revenue: 0, meetings: 0, paid: 0, received: 0, unpaid: 0, due: 0, ...change,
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

  it('keeps a leader with everyone below them', () => {
    const team = [person('head@x'), person('a@x', { leaders: ['head@x'] }), person('b@x', { leaders: ['other@x'] })]
    const data = { scope: 'ALL' as const, cells, people: team, days: [], byWeek: false, targets: [] }
    const view = applyFilter(data, { ...NO_FILTER, leader: 'head@x' })
    expect(view.people.map(({ email }) => email)).toEqual(['head@x', 'a@x'])
    expect(byStatus(view.cells)).toEqual({ PENDING: 10, FOLLOW_UP: 4 })
  })

  it('shows talk time of less than a minute, and a dash while it is not known', () => {
    expect([undefined, 0, 20_000, 60_000].map(knownTalk)).toEqual(['–', knownTalk(0), '20 s', knownTalk(60_000)])
    expect(knownTalk(0)).not.toBe('–')
    expect(callsOf(people)).toBeUndefined()
    expect(callsOf([person('a@x', { calls: 2, answered: 1, talkMs: 5000 }), person('b@x')])).toEqual({ calls: 2, answered: 1, talkMs: 5000 })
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

  it('puts the parts from the server together', () => {
    const base = { funnel: 'Oct', agent: 'a@x' }
    const data = assemble(
      {
        scope: 'ALL', people, targets: [{ leadType: 'google free leads', monthly: 5 }],
        cells: [
          { ...base, type: 'Google free Leads', status: 'NOT_INTERESTED', came: 4, called: 4, talked: 4, now: 4 },
          { ...base, type: 'Google Free Leads', status: 'PENDING', came: 1, now: 1 },
        ],
      },
      [{ ...base, type: 'Google free Leads', status: 'NOT_INTERESTED', met: 3 }],
    )
    const groups = groupBy(data.cells, 'type', people)
    expect(groups.map(({ name, came, talked, met, sales }) => [name, came, talked, met, sales])).toEqual([['Google free Leads', 5, 4, 3, 0]])
    expect(outcomes(data.cells)).toEqual({ won: 0, meeting: 0, talking: 0, unreached: 1, lost: 4 })
    expect(data.targets[0].leadType).toBe('Google free Leads')
    expect(data.days).toEqual([])
  })

  it('says how many sales have no amount', () => {
    expect(withoutAmount({ sales: 2, priced: 1 })).toBe('1 without an amount')
    expect(withoutAmount({ sales: 2, priced: 2 })).toBe('')
  })

  it('does not show unknown calls as zero', () => {
    expect(known(undefined)).toBe('–')
    expect(known(0)).toBe('0')
  })

  it('keeps a copied table in one row for each line', () => {
    expect(toTable([['Name', 'Leads'], ['A\tB\nC', 3]]).split('\n')).toHaveLength(2)
  })
})

describe('the work of a person', () => {
  const own = [
    cell({ came: 10, now: 10 }), cell({ came: 4, status: 'FOLLOW_UP' }), cell({ came: 2, status: 'NOT_INTERESTED', type: 'Google' }),
    cell({ came: 1, status: 'DONE', type: 'Direct', sales: 1, paid: 1, received: 5000, unpaid: 1, due: 2000 }),
  ]

  it('splits the leads that came without losing one', () => {
    const work = workOf(own)
    expect(work).toEqual({ pending: 10, working: 4, lost: 2, closed: 1 })
    expect(Object.values(work).reduce((sum, value) => sum + value)).toBe(add(own).came)
    expect(add(own)).toMatchObject({ received: 5000, due: 2000 })
  })

  it('names the lead types with the most leads first', () => {
    expect(topNames(own, 'type')).toBe('Webinar (14), Google (2), 1 more')
    expect(topNames([], 'funnel')).toBe('')
  })
})
