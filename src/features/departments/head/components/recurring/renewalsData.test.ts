import { describe, expect, it } from 'vitest'
import type { RenewalRow } from '../../../../../api/recurring.api'
import {
  NO_DATE,
  OTHER_PACKAGES,
  byDate,
  byMonth,
  byPackage,
  filterRows,
  monthLabel,
  monthPackageChart,
  paymentTypeOf,
  searchRows,
  totalsOf,
} from './renewalsData'

const row = (id: number, overrides: Partial<RenewalRow> = {}): RenewalRow => ({
  customerId: id,
  ownerName: `Owner ${id}`,
  businessName: `Business ${id}`,
  phoneNumber: `90000000${id}`,
  email: null,
  salesPerson: 'Asha',
  packageName: 'Only Google',
  plans: ['Only Google'],
  amountPaid: 1000,
  amountPending: 0,
  onboardedAt: '2025-01-10',
  renewalDate: '2026-01-10',
  ...overrides,
})

const rows: RenewalRow[] = [
  row(1),
  row(2, { renewalDate: '2026-01-25', amountPaid: 500, amountPending: 500 }),
  row(3, { renewalDate: '2026-03-02', packageName: 'Only WhatsApp', amountPaid: 0, amountPending: 2000 }),
  row(4, { renewalDate: null, packageName: 'No package', amountPaid: null, amountPending: null }),
]

describe('renewalsData', () => {
  it('classifies payment type from paid and pending amounts', () => {
    expect(rows.map(paymentTypeOf)).toEqual(['FULL', 'PARTIAL', 'UNPAID', 'NO_AMOUNT'])
  })

  it('adds up totals, treating unknown amounts as zero', () => {
    expect(totalsOf(rows)).toEqual({ clients: 4, paid: 1500, pending: 2500, value: 4000 })
  })

  it('groups by month in date order with "No date" last', () => {
    const months = byMonth(rows, 'RENEWAL')
    expect(months.map((group) => group.key)).toEqual(['2026-01', '2026-03', NO_DATE])
    expect(months[0]).toMatchObject({ label: 'Jan 2026', clients: 2, paid: 1500, pending: 500 })
    expect(byMonth(rows, 'ONBOARDING').map((group) => group.key)).toEqual(['2025-01'])
  })

  it('groups by date and by package', () => {
    expect(byDate(rows, 'RENEWAL').map((group) => group.key)).toEqual(['2026-01-10', '2026-01-25', '2026-03-02', NO_DATE])
    expect(byPackage(rows)[0]).toMatchObject({ key: 'Only Google', clients: 2 })
  })

  it('filters by package, payment type, month and date', () => {
    const none = { packageName: '', paymentType: '' as const, month: '', date: '' }
    expect(filterRows(rows, 'RENEWAL', { ...none, packageName: 'Only WhatsApp' }).map((r) => r.customerId)).toEqual([3])
    expect(filterRows(rows, 'RENEWAL', { ...none, paymentType: 'PARTIAL' }).map((r) => r.customerId)).toEqual([2])
    expect(filterRows(rows, 'RENEWAL', { ...none, month: '2026-01' }).map((r) => r.customerId)).toEqual([1, 2])
    expect(filterRows(rows, 'RENEWAL', { ...none, date: '2026-01-25' }).map((r) => r.customerId)).toEqual([2])
  })

  it('stacks the top packages per month and folds the rest into "Other packages"', () => {
    const chart = monthPackageChart(rows, 'RENEWAL', 'value', 1)
    expect(chart.series).toEqual(['Only Google', OTHER_PACKAGES])
    expect(chart.data).toEqual([
      { month: '2026-01', label: 'Jan 2026', 'Only Google': 2000, [OTHER_PACKAGES]: 0 },
      { month: '2026-03', label: 'Mar 2026', 'Only Google': 0, [OTHER_PACKAGES]: 2000 },
    ])
  })

  it('searches name, phone and package, and formats month labels', () => {
    expect(searchRows(rows, 'whatsapp').map((r) => r.customerId)).toEqual([3])
    expect(searchRows(rows, '  ').length).toBe(4)
    expect(monthLabel('2026-12')).toBe('Dec 2026')
  })
})
