import { expect, it } from 'vitest'
import type { CrmLists } from '../../../api/crm-lists.api'
import { choicesOf, filtersOf, uniqueNames } from './crmLists'

const lists: CrmLists = {
  LEAD_TYPE: [
    { id: 1, name: 'Meta', active: true, used: false },
    { id: 2, name: 'Direct', active: false, used: true },
    { id: 3, name: 'Campaign', active: false, used: false },
    { id: null, name: 'Lystloc', active: false, used: true },
  ],
  FUNNEL: [], LEAD_GROUP: [], CATEGORY: [],
}

it('offers in forms what is on, and in filters also what leads still have', () => {
  expect(choicesOf(lists, 'LEAD_TYPE')).toEqual(['Meta'])
  expect(filtersOf(lists, 'LEAD_TYPE')).toEqual(['Meta', 'Direct', 'Lystloc'])
  expect(choicesOf(undefined, 'CATEGORY')).toEqual([])
})

it('names each value once', () => {
  expect(uniqueNames(['Google free', 'google Free', '', 'Meta'])).toEqual(['Google free', 'Meta'])
})
