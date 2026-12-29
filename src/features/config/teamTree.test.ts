import { expect, it } from 'vitest'
import type { OrgLevel, OrgPerson } from '../../api/org.api'
import { leadersFor, teamLevels, teamName, teamTree } from './teamTree'

const levels: OrgLevel[] = [
  { code: 'CITY_HEAD', name: 'City head', order: 1, sees: 'OFFICE', mayAssign: true, mayAdd: false, active: true },
  { code: 'MANAGER', name: 'Manager', order: 2, sees: 'TEAM', mayAssign: true, mayAdd: false, active: true },
  { code: 'AGENT', name: 'Team member', order: 3, sees: 'OWN', mayAssign: false, mayAdd: false, active: true },
]
const person = (name: string, level: string, reportsTo?: string, more: Partial<OrgPerson> = {}): OrgPerson =>
  ({ email: `${name}@x`, name, department: 'SALES_DEPARTMENT', head: false, level, reportsTo, ...more })

const people = [
  person('amit', 'AGENT', 'Mina@x'), person('mina', 'MANAGER', 'chief@x'), person('chief', 'CITY_HEAD', 'boss@x'),
  person('solo', 'AGENT', 'gone@x'), person('boss', 'AGENT', undefined, { head: true }),
]

it('shows everyone below their leader', () => {
  expect(teamTree(people, levels).map(({ person: { name }, depth, below }) => [name, depth, below])).toEqual([
    ['boss', 0, 1], ['chief', 1, 1], ['mina', 2, 1], ['amit', 3, 0], ['solo', 0, 0],
  ])
})

it('loses nobody when two people report to each other', () => {
  expect(teamTree([person('one', 'AGENT', 'two@x'), person('two', 'AGENT', 'one@x')], levels)).toHaveLength(2)
})

it('offers only leaders of a higher level in the same team', () => {
  const all = [...people, person('field', 'MANAGER', undefined, { department: 'FIELD_SALES_DEPARTMENT' }),
    person('ops', 'MANAGER', undefined, { department: 'OPERATION_DEPARTMENT' })]
  expect(leadersFor(all, levels, 'SALES_DEPARTMENT', 'MANAGER').map((row) => row.name)).toEqual(['chief', 'boss'])
  expect(leadersFor(all, levels, 'SALES_DEPARTMENT', 'AGENT').map((row) => row.name)).toEqual(['mina', 'chief', 'boss', 'field'])
})

it('names the team', () => expect(teamName('FIELD_SALES_DEPARTMENT')).toBe('Sales'))

it('finds the level of a person from the structure, or from the list of a leader', () => {
  const find = teamLevels({ admin: false, levels, offices: [], people: [person('chief', 'CITY_HEAD', undefined, { office: 'Delhi' }), people[4]] })
  expect(find('Chief@X')).toEqual({ name: 'City head', office: 'Delhi' })
  expect(find('boss@x').name).toBe('Department head')
  expect(find('nobody@x').name).toBe('—')
  const own = teamLevels(undefined, { scope: 'TEAM', mayAssign: true, people: [{ email: 'mina@x', name: 'mina', level: 'Manager', office: null }] })
  expect(own('mina@x').name).toBe('Manager')
})
