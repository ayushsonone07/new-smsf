import { describe, expect, it } from 'vitest'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import { LISTS, STATUS_LABEL, applyStatuses, daysSince, formatDue, statusChoices, statusLabel, toServerTime } from './myLeads'

const now = new Date(2026, 11, 22, 10, 0)

it('sends the time the agent typed, not a UTC time', () => {
  expect(toServerTime('2026-12-22T16:30')).toBe('2026-12-22T16:30:00')
})

it('names the days around today', () => {
  expect(formatDue('2026-12-22T16:30:00', now)).toMatch(/^Today, 4:30/)
  expect(formatDue('2026-12-23T00:05:00', now)).toMatch(/^Tomorrow/)
  expect(formatDue('2026-12-21T23:59:00', now)).toMatch(/^Yesterday/)
  expect(formatDue('2026-12-30T11:00:00', now)).toMatch(/^30 Dec,/)
  expect(formatDue('2025-06-03T11:00:00', now)).toMatch(/^3 Jun(e)? 2025/)
})

it('counts calendar days in a status', () => {
  expect(daysSince('2026-12-22T01:00:00', now)).toBe('Today')
  expect(daysSince('2026-12-21T23:00:00', now)).toBe('1 day')
  expect(daysSince('2026-12-13T09:00:00', now)).toBe('9 days')
})

it('gives statuses a plain name', () => {
  expect(statusLabel('MEETING_SCHEDULED_AT')).toBe('Meeting')
  expect(statusLabel('SOMETHING_OLD')).toBe('something old')
})

describe('status names of the super admin', () => {
  it('uses the new names and order, and offers a status that is off only to a lead that has it', () => {
    const before = Object.entries(STATUS_LABEL).map(([status, label], index) => ({ status: status as MyLeadStatus, label, active: true, sortOrder: index }))
    applyStatuses([...before].reverse().map((row) => (row.status === 'CONNECTED' ? { ...row, label: 'Talked', active: false } : row)))

    expect(statusLabel('CONNECTED')).toBe('Talked')
    expect(LISTS.find(({ id }) => id === 'CONNECTED')?.label).toBe('Talked')
    expect(statusChoices()[0]).toEqual(['DONE', 'Sale won'])
    expect(statusChoices().map(([status]) => status)).not.toContain('CONNECTED')
    expect(statusChoices('CONNECTED').map(([status]) => status)).toContain('CONNECTED')

    applyStatuses(before)
  })
})
