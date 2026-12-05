import type { RenewalGroupBy, RenewalRow } from '../../../../../api/recurring.api'

/**
 * Pure helpers for the Renewals tab of the Recurring dashboard: filter the rows from
 * GET /api/recurring/renewals and group them by month, package and date on the client.
 */

export type PaymentType = 'FULL' | 'PARTIAL' | 'UNPAID' | 'NO_AMOUNT'

export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = {
  FULL: 'Fully paid',
  PARTIAL: 'Partly paid',
  UNPAID: 'Not paid',
  NO_AMOUNT: 'No amount',
}

export const OTHER_PACKAGES = 'Other packages'
export const NO_DATE = 'No date'

export interface Totals {
  clients: number
  paid: number
  pending: number
  /** paid + pending */
  value: number
}

export interface GroupTotals extends Totals {
  key: string
  label: string
}

export interface RenewalFilters {
  packageName: string
  paymentType: PaymentType | ''
  month: string
  date: string
}

const paidOf = (row: RenewalRow) => row.amountPaid ?? 0
const pendingOf = (row: RenewalRow) => row.amountPending ?? 0

export function paymentTypeOf(row: RenewalRow): PaymentType {
  const paid = paidOf(row)
  const pending = pendingOf(row)
  if (paid <= 0 && pending <= 0) return 'NO_AMOUNT'
  if (pending <= 0) return 'FULL'
  if (paid <= 0) return 'UNPAID'
  return 'PARTIAL'
}

/** The date the page groups on: renewal date, or onboarding date. yyyy-MM-dd or null. */
export function dateOf(row: RenewalRow, groupBy: RenewalGroupBy): string | null {
  return groupBy === 'ONBOARDING' ? row.onboardedAt : row.renewalDate
}

/** yyyy-MM, or NO_DATE. */
export function monthKeyOf(row: RenewalRow, groupBy: RenewalGroupBy): string {
  const date = dateOf(row, groupBy)
  return date && date.length >= 7 ? date.slice(0, 7) : NO_DATE
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-03" -> "Mar 2026". */
export function monthLabel(key: string): string {
  const [year, month] = key.split('-')
  const index = Number(month) - 1
  return MONTHS[index] && year ? `${MONTHS[index]} ${year}` : key
}

export function filterRows(rows: RenewalRow[], groupBy: RenewalGroupBy, filters: RenewalFilters): RenewalRow[] {
  return rows.filter(
    (row) =>
      (!filters.packageName || row.packageName === filters.packageName) &&
      (!filters.paymentType || paymentTypeOf(row) === filters.paymentType) &&
      (!filters.month || monthKeyOf(row, groupBy) === filters.month) &&
      (!filters.date || (dateOf(row, groupBy) ?? NO_DATE) === filters.date),
  )
}

export function totalsOf(rows: RenewalRow[]): Totals {
  let paid = 0
  let pending = 0
  for (const row of rows) {
    paid += paidOf(row)
    pending += pendingOf(row)
  }
  return { clients: rows.length, paid, pending, value: paid + pending }
}

function groupRows(rows: RenewalRow[], keyOf: (row: RenewalRow) => string): Map<string, RenewalRow[]> {
  const groups = new Map<string, RenewalRow[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const list = groups.get(key)
    if (list) list.push(row)
    else groups.set(key, [row])
  }
  return groups
}

const withTotals = (key: string, label: string, rows: RenewalRow[]): GroupTotals => ({ key, label, ...totalsOf(rows) })

/** Oldest month first; "No date" last. */
export function byMonth(rows: RenewalRow[], groupBy: RenewalGroupBy): GroupTotals[] {
  return [...groupRows(rows, (row) => monthKeyOf(row, groupBy))]
    .sort(([a], [b]) => (a === NO_DATE ? 1 : b === NO_DATE ? -1 : a.localeCompare(b)))
    .map(([key, list]) => withTotals(key, key === NO_DATE ? NO_DATE : monthLabel(key), list))
}

/** Earliest date first; "No date" last. */
export function byDate(rows: RenewalRow[], groupBy: RenewalGroupBy): GroupTotals[] {
  return [...groupRows(rows, (row) => dateOf(row, groupBy) ?? NO_DATE)]
    .sort(([a], [b]) => (a === NO_DATE ? 1 : b === NO_DATE ? -1 : a.localeCompare(b)))
    .map(([key, list]) => withTotals(key, key, list))
}

/** Most clients first, then highest value. */
export function byPackage(rows: RenewalRow[]): GroupTotals[] {
  return [...groupRows(rows, (row) => row.packageName)]
    .map(([key, list]) => withTotals(key, key, list))
    .sort((a, b) => b.clients - a.clients || b.value - a.value || a.label.localeCompare(b.label))
}

export type ChartMetric = 'clients' | 'value' | 'paid' | 'pending'

export interface MonthPackageChart {
  /** Package series in stack order; the last may be OTHER_PACKAGES. */
  series: string[]
  /** One point per month: { month, label, [package]: number }. */
  data: Array<Record<string, string | number>>
}

/**
 * Stacked monthly bars: the `topCount` biggest packages (by clients) get their own series,
 * the rest add up into "Other packages". Months with no date are left out of the chart.
 */
export function monthPackageChart(
  rows: RenewalRow[],
  groupBy: RenewalGroupBy,
  metric: ChartMetric,
  topCount = 6,
): MonthPackageChart {
  const packages = byPackage(rows)
  const top = packages.slice(0, topCount).map((group) => group.key)
  const topSet = new Set(top)
  const series = packages.length > topCount ? [...top, OTHER_PACKAGES] : top

  const months = byMonth(rows, groupBy).filter((group) => group.key !== NO_DATE)
  const points = new Map<string, Record<string, string | number>>()
  for (const month of months) {
    const point: Record<string, string | number> = { month: month.key, label: month.label }
    for (const name of series) point[name] = 0
    points.set(month.key, point)
  }

  for (const row of rows) {
    const point = points.get(monthKeyOf(row, groupBy))
    if (!point) continue
    const name = topSet.has(row.packageName) ? row.packageName : OTHER_PACKAGES
    const amount =
      metric === 'clients'
        ? 1
        : metric === 'paid'
          ? paidOf(row)
          : metric === 'pending'
            ? pendingOf(row)
            : paidOf(row) + pendingOf(row)
    point[name] = Number(point[name] ?? 0) + amount
  }

  return { series, data: months.map((month) => points.get(month.key)!) }
}

export function searchRows(rows: RenewalRow[], query: string): RenewalRow[] {
  const text = query.trim().toLowerCase()
  if (!text) return rows
  return rows.filter((row) =>
    [row.businessName, row.ownerName, row.phoneNumber, row.email, row.salesPerson, row.packageName]
      .some((value) => value?.toLowerCase().includes(text)),
  )
}
