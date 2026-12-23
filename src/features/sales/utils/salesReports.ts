import type { ReportFilter, ReportSale, ReportSetup, TeamRole } from '../../../api/sales-reports.api'

export type Period = 'TODAY' | 'YESTERDAY' | 'WEEK' | 'DAYS_30' | 'MONTH' | 'LAST_MONTH' | 'ALL' | 'CUSTOM'

export const PERIODS: Array<{ id: Period; label: string }> = [
  { id: 'TODAY', label: 'Today' },
  { id: 'YESTERDAY', label: 'Yesterday' },
  { id: 'WEEK', label: 'Last 7 days' },
  { id: 'DAYS_30', label: 'Last 30 days' },
  { id: 'MONTH', label: 'This month' },
  { id: 'LAST_MONTH', label: 'Last month' },
  { id: 'ALL', label: 'All time' },
  { id: 'CUSTOM', label: 'Choose dates' },
]

export const ROLE_LABEL: Record<TeamRole, string> = { AGENT: 'Agent', MANAGER: 'Manager', CITY_HEAD: 'City head' }

export const canOpenDashboard = (setup?: ReportSetup) => setup?.scope === 'ALL' || setup?.scope === 'TEAM'

/** The day on this computer; toISOString would give yesterday before 5:30 in the morning. */
const day = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

export function periodDates(period: Period, now = new Date()): Pick<ReportFilter, 'from' | 'to'> {
  const at = (month: number, date: number) => day(new Date(now.getFullYear(), month, date))
  const month = now.getMonth()
  const today = now.getDate()
  switch (period) {
    case 'TODAY': return { from: at(month, today), to: at(month, today) }
    case 'YESTERDAY': return { from: at(month, today - 1), to: at(month, today - 1) }
    case 'WEEK': return { from: at(month, today - 6), to: at(month, today) }
    case 'DAYS_30': return { from: at(month, today - 29), to: at(month, today) }
    case 'MONTH': return { from: at(month, 1), to: at(month, today) }
    case 'LAST_MONTH': return { from: at(month - 1, 1), to: at(month, 0) }
    default: return {}
  }
}

const rupee = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
export const rupees = (value?: number | null) => (value == null ? '—' : rupee.format(value))

export const share = (part: number, whole?: number | null) => (whole ? (part / whole) * 100 : 0)
export const percent = (value: number) => `${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`
export const average = (sum: number, count: number) => (count ? sum / count : null)

export interface Pivot {
  columns: string[]
  rows: Array<{ agent: string; values: number[]; total: number }>
}

/** One row per agent and one column per name, biggest first. Names past the limit are added up in "Other". */
export function pivot(sales: ReportSale[], value: 'won' | 'revenue', limit = 8): Pivot {
  const totals = new Map<string, number>()
  sales.forEach((sale) => totals.set(sale.name, (totals.get(sale.name) ?? 0) + sale[value]))
  const names = [...totals].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  const shown = names.length > limit ? names.slice(0, limit - 1) : names
  const columns = names.length > limit ? [...shown, 'Other'] : shown
  const agents = new Map<string, number[]>()
  sales.forEach((sale) => {
    const values = agents.get(sale.agent) ?? columns.map(() => 0)
    const index = shown.indexOf(sale.name)
    values[index < 0 ? columns.length - 1 : index] += sale[value]
    agents.set(sale.agent, values)
  })
  const rows = [...agents].map(([agent, values]) => ({ agent, values, total: values.reduce((a, b) => a + b, 0) }))
  return { columns, rows: rows.sort((a, b) => b.total - a.total) }
}

export function totalsByName(sales: ReportSale[]): Array<{ name: string; won: number; revenue: number }> {
  const totals = new Map<string, { name: string; won: number; revenue: number }>()
  sales.forEach((sale) => {
    const total = totals.get(sale.name) ?? { name: sale.name, won: 0, revenue: 0 }
    total.won += sale.won
    total.revenue += sale.revenue
    totals.set(sale.name, total)
  })
  return [...totals.values()].sort((a, b) => b.revenue - a.revenue || b.won - a.won)
}
