import { expect, it } from 'vitest'
import type { Colleague } from '../../../api/org.api'
import { chooseLeader, chooseOffice, hierarchyLists, leaderOf, NO_HIERARCHY, peopleIn } from './hierarchy'

const person = (email: string, office: string, level: string, step: number | null, leaders: string[] = []): Colleague => ({ email, name: email, office, level, step, leaders })
const people = [
  person('Chief@x', 'Delhi', 'City head', 1),
  person('mina@x', 'Delhi', 'Manager', 2, ['chief@x']),
  person('ravi@x', 'Delhi', 'Manager', 2, ['chief@x']),
  person('lata@x', 'Delhi', 'Team leader', 3, ['chief@x', 'mina@x']),
  person('amit@x', 'Delhi', 'Team member', null, ['chief@x', 'mina@x', 'lata@x']),
  person('jon@x', 'Jabalpur', 'Manager', 2),
]
const emails = (list: Colleague[]) => list.map((one) => one.email)
const offered = (choice = NO_HIERARCHY, me?: string) => hierarchyLists(people, choice, me).levels.map((level) => [level.name, ...emails(level.people)])

it('offers in each list only who fits the lists above', () => {
  expect(offered()).toEqual([['City head', 'Chief@x'], ['Manager', 'jon@x', 'mina@x', 'ravi@x'], ['Team leader', 'lata@x']])
  expect(offered(chooseOffice('Jabalpur'))).toEqual([['City head'], ['Manager', 'jon@x'], ['Team leader']])
  const ravi = chooseLeader(chooseLeader(NO_HIERARCHY, 1, 'Chief@x'), 2, 'ravi@x')
  // The other managers stay, so that another one can be chosen.
  expect(offered(ravi)).toEqual([['City head', 'Chief@x'], ['Manager', 'mina@x', 'ravi@x'], ['Team leader']])
})

it('shows the team of the lowest leader, and forgets what was chosen below a change', () => {
  const lata = chooseLeader(chooseLeader(NO_HIERARCHY, 2, 'mina@x'), 3, 'lata@x')
  expect(emails(peopleIn(people, lata))).toEqual(['lata@x', 'amit@x'])
  expect(leaderOf(chooseLeader(lata, 2, 'ravi@x'))).toBe('ravi@x')
  expect(leaderOf(chooseLeader(lata, 2, ''))).toBe('')
  expect(emails(peopleIn(people, chooseLeader(NO_HIERARCHY, 1, 'Chief@x')))).toHaveLength(5)
})

it('does not offer the viewer', () => {
  expect(offered(NO_HIERARCHY, 'chief@x')[0][0]).toBe('Manager')
})
