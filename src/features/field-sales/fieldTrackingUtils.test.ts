import { describe, expect, it } from 'vitest'
import type { FieldTrackingUser } from '../../api/field-sales.api'
import {
  dayHeading,
  distanceText,
  escapeHtml,
  eventTitle,
  filterTrackingUsers,
  formatClock,
  groupByDay,
  initials,
  isMappable,
  relativeDayLabel,
  routeMarkerLabels,
  shiftYmd,
  statusLine,
  statusStyle,
} from './fieldTrackingUtils'

const TODAY = '2026-12-03'

function user(overrides: Partial<FieldTrackingUser>): FieldTrackingUser {
  return {
    empId: '1',
    name: 'Yogendra Singh',
    phone: '+91 98765 43210',
    branch: 'Jaipur',
    reportingManager: null,
    attendance: 'P',
    status: 'CHECKED_IN',
    statusLabel: 'Checked In',
    statusTime: '2026-12-03 09:59:00',
    latitude: 26.9,
    longitude: 75.8,
    address: null,
    checkins: 2,
    workedHours: null,
    distance: null,
    crmUserId: null,
    ...overrides,
  }
}

describe('initials', () => {
  it('uses first and last name initials', () => {
    expect(initials('Yogendra Singh')).toBe('YS')
    expect(initials('  nitesh  kumar sharma ')).toBe('NS')
  })
  it('handles single names and blanks', () => {
    expect(initials('Ravi')).toBe('RA')
    expect(initials('')).toBe('?')
    expect(initials(null)).toBe('?')
  })
})

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    expect(escapeHtml('<b>"A&B"</b>')).toBe('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;')
  })
})

describe('shiftYmd', () => {
  it('crosses month and year boundaries', () => {
    expect(shiftYmd('2026-12-01', -1)).toBe('2026-11-30')
    expect(shiftYmd('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('formatClock', () => {
  it('formats Lystloc IST wall-clock times without timezone shifts', () => {
    expect(formatClock('2026-12-03 09:32:12')).toBe('9:32 AM')
    expect(formatClock('2026-12-03 18:41:00')).toBe('6:41 PM')
    expect(formatClock('2026-12-03 00:05:00')).toBe('12:05 AM')
    expect(formatClock('2026-12-03 12:00:00', true)).toBe('12:00 PM')
    expect(formatClock('2026-12-03 09:59:00', true)).toBe('09:59 AM')
  })
  it('passes through already formatted or unknown values', () => {
    expect(formatClock('09:15 am')).toBe('09:15 AM')
    expect(formatClock('n/a')).toBe('n/a')
    expect(formatClock(null)).toBe('—')
  })
})

describe('relativeDayLabel / dayHeading', () => {
  it('labels today and yesterday', () => {
    expect(relativeDayLabel('2026-12-03', TODAY)).toBe('Today')
    expect(relativeDayLabel('2026-12-02', TODAY)).toBe('Yesterday')
    expect(relativeDayLabel('2026-11-28', TODAY)).toBe('28 Nov')
    expect(relativeDayLabel('2025-11-28', TODAY)).toBe('28 Nov 2025')
  })
  it('builds long headings for older dates', () => {
    expect(dayHeading('2026-12-01', TODAY)).toBe('Tue, 01 Dec 2026')
    expect(dayHeading('2026-12-02', TODAY)).toBe('Yesterday')
  })
})

describe('statusLine', () => {
  it('matches the Lystloc status format', () => {
    expect(statusLine('CHECKED_IN', '2026-12-03 09:59:00', 'Checked In', TODAY)).toBe('Checked In - Today 09:59 AM')
    expect(statusLine('LOGGED_OUT', '2026-12-02 19:05:00', null, TODAY)).toBe('Logged Out - Yesterday 07:05 PM')
    expect(statusLine('ABSENT', null, 'Absent', TODAY)).toBe('Absent')
  })
})

describe('statusStyle', () => {
  it('colours statuses like Lystloc', () => {
    expect(statusStyle('CHECKED_IN').color).toBe('#0e7490')
    expect(statusStyle('logged_in').label).toBe('Logged In')
    expect(statusStyle('weird').label).toBe('Unknown')
  })
})

describe('filterTrackingUsers / isMappable', () => {
  const users = [
    user({ empId: '1' }),
    user({ empId: '2', name: 'Nitesh', phone: '9000000001', attendance: 'A', status: 'ABSENT' }),
    user({ empId: '3', name: 'Amit', phone: null, latitude: null, longitude: null }),
  ]
  it('filters by presence', () => {
    expect(filterTrackingUsers(users, 'present', '').map((u) => u.empId)).toEqual(['1', '3'])
    expect(filterTrackingUsers(users, 'absent', '').map((u) => u.empId)).toEqual(['2'])
  })
  it('searches name and phone digits', () => {
    expect(filterTrackingUsers(users, 'all', 'yog').map((u) => u.empId)).toEqual(['1'])
    expect(filterTrackingUsers(users, 'all', '98765 432').map((u) => u.empId)).toEqual(['1'])
    expect(filterTrackingUsers(users, 'all', '9000').map((u) => u.empId)).toEqual(['2'])
  })
  it('hides absent users and missing coordinates from the map', () => {
    expect(users.filter(isMappable).map((u) => u.empId)).toEqual(['1'])
    expect(isMappable(user({ latitude: 0, longitude: 0 }))).toBe(false)
  })
})

describe('eventTitle', () => {
  it('appends the visit duration once', () => {
    expect(eventTitle({ title: 'Checked Out', type: 'CHECKED_OUT', durationMinutes: 20 })).toBe('Checked Out (20 min)')
    expect(eventTitle({ title: 'Checked Out (20 min)', type: 'CHECKED_OUT', durationMinutes: 20 })).toBe(
      'Checked Out (20 min)',
    )
    expect(eventTitle({ title: 'Checked Out', type: 'CHECKED_OUT', durationMinutes: 75 })).toBe('Checked Out (1h 15m)')
    expect(eventTitle({ title: '', type: 'LOGGED_IN' })).toBe('Logged In')
  })
})

describe('distanceText', () => {
  it('marks estimated distances', () => {
    expect(distanceText({ distance: '12.3 km', distanceKm: 12.34, distanceApprox: true })).toBe('≈ 12.3 km (estimated)')
    expect(distanceText({ distance: '8 km', distanceKm: null, distanceApprox: false })).toBe('8 km')
    expect(distanceText({ distance: null, distanceKm: null, distanceApprox: true })).toBe('—')
  })
})

describe('groupByDay', () => {
  it('groups by date preserving order', () => {
    const groups = groupByDay([
      { time: '2026-12-03 18:00:00' },
      { time: '2026-12-03 09:00:00' },
      { time: '2026-12-02 17:00:00' },
    ])
    expect(groups.map((g) => [g.day, g.items.length])).toEqual([
      ['2026-12-03', 2],
      ['2026-12-02', 1],
    ])
  })
})

describe('routeMarkerLabels', () => {
  it('labels login, numbered check-in/out pairs and logout', () => {
    expect(
      routeMarkerLabels([
        { type: 'LOGGED_IN' },
        { type: 'CHECKED_IN' },
        { type: 'CHECKED_OUT' },
        { type: 'CHECKED_IN' },
        { type: 'CHECKED_OUT' },
        { type: 'LOGGED_OUT' },
      ]),
    ).toEqual(['L', '1', '1', '2', '2', 'O'])
  })
})
