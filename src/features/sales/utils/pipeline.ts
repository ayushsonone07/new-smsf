import { fmt } from '../../../components/dash/format'
import type {
  LeadTarget,
  Pipeline,
  PipelineCell,
  PipelineDay,
  PipelineCounts,
  PipelinePerson,
  PipelineTrend,
  ReportFilter,
  Sent,
} from '../../../api/sales-reports.api'
import { share } from './salesReports'

export type Range = 'TODAY' | '7D' | '30D' | '90D' | '1Y' | 'ALL' | 'CUSTOM'

export const RANGES: Array<{ value: Range; label: string; title: string }> = [
  { value: '7D', label: '7D', title: 'Last 7 days' },
  { value: '30D', label: '30D', title: 'Last 30 days' },
  { value: '90D', label: '90D', title: 'Last 90 days' },
  { value: '1Y', label: '1Y', title: 'Last 1 year' },
  { value: 'ALL', label: 'All', title: 'All time' },
  { value: 'CUSTOM', label: 'Custom', title: 'Chosen dates' },
]

/** Only for pages where one day is a useful time. */
export const TODAY: (typeof RANGES)[number] = { value: 'TODAY', label: 'Today', title: 'Today' }

const RANGE_DAYS: Partial<Record<Range, number>> = { TODAY: 1, '7D': 7, '30D': 30, '90D': 90, '1Y': 365 }

export type Dates = Pick<ReportFilter, 'from' | 'to'>

/** The day on this computer; toISOString would give yesterday before 5:30 in the morning. */
export const isoDay = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

/** Today counts as one of the days. */
export function rangeDates(range: Range, now = new Date()): Dates {
  const days = RANGE_DAYS[range]
  if (!days) return {}
  return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)), to: isoDay(now) }
}

/** Months in the dates for the monthly targets: 30 days are one month, a year is twelve. Nothing for all time. */
export function monthsIn({ from, to }: Dates): number | null {
  if (!from || !to) return null
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  return days >= 365 ? (days * 12) / 365 : days / 30
}

export const shortDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export function rangeText(range: Range, dates: Dates): string {
  if (range === 'TODAY') return TODAY.title
  if (range !== 'CUSTOM') return RANGES.find(({ value }) => value === range)!.title
  return dates.from && dates.to ? `${shortDay(dates.from)} to ${shortDay(dates.to)}` : 'Choose dates'
}

export interface PipelineFilter {
  office: string
  type: string
  funnel: string
  /** Email of a leader: only their team. */
  leader: string
  /** Email of one person. */
  agent: string
  /** The server filters by these two, so the numbers come again. */
  group: string
  category: string
}

export const NO_FILTER: PipelineFilter = { office: '', type: '', funnel: '', leader: '', agent: '', group: '', category: '' }

type Counts = Omit<PipelineCell, 'type' | 'funnel' | 'agent' | 'status'>

const COUNTS = [
  'came', 'called', 'talked', 'met', 'won', 'now', 'late', 'today', 'sales', 'priced', 'revenue', 'meetings',
  'paid', 'received', 'unpaid', 'due',
] as const satisfies ReadonlyArray<keyof Counts>

export function add(cells: PipelineCell[]): Counts {
  const sum = Object.fromEntries(COUNTS.map((name) => [name, 0])) as unknown as Counts
  cells.forEach((cell) => COUNTS.forEach((name) => { sum[name] += cell[name] }))
  return sum
}

const nameKey = (name: string) => name.trim().toLowerCase()

/**
 * The parts the server sends one by one, as one set of numbers. "Google free Leads" and "Google Free Leads" are the
 * same lead type, under the name most leads have.
 */
export function assemble(counts: PipelineCounts, further: Array<Sent<PipelineCell>> = [], trend?: PipelineTrend): Pipeline {
  const naming = (field: 'type' | 'funnel') => {
    const names = new Map<string, Map<string, number>>()
    counts.cells.forEach((cell) => {
      const spellings = names.get(nameKey(cell[field])) ?? new Map<string, number>()
      spellings.set(cell[field], (spellings.get(cell[field]) ?? 0) + (cell.now ?? 0))
      names.set(nameKey(cell[field]), spellings)
    })
    const best = new Map([...names].map(([key, spellings]) => [key, [...spellings].sort((a, b) => b[1] - a[1])[0][0]]))
    return (name: string) => best.get(nameKey(name)) ?? name
  }
  const type = naming('type')
  const funnel = naming('funnel')
  const zero = add([])
  return {
    ...counts,
    cells: [...counts.cells, ...further].map((cell) => ({ ...zero, ...cell, type: type(cell.type), funnel: funnel(cell.funnel) })),
    targets: counts.targets.map((target) => ({ ...target, leadType: type(target.leadType) })),
    byWeek: trend?.byWeek ?? false,
    days: (trend?.days ?? []).map((day) => ({ came: 0, sales: 0, revenue: 0, ...day, type: type(day.type), funnel: funnel(day.funnel) })),
  }
}

/** Sales whose amount nobody entered and whose package has no price: they are missing in the sale value. */
export const withoutAmount = ({ sales, priced }: Pick<Counts, 'sales' | 'priced'>) =>
  sales > priced ? `${fmt(sales - priced)} without an amount` : ''

export const NO_OFFICE = 'No office'

const officeOf = (people: PipelinePerson[]) => {
  const offices = new Map(people.map((person) => [person.email, person.office || NO_OFFICE]))
  return (agent: string) => offices.get(agent) ?? NO_OFFICE
}

/** Offices with their number of people, the ones without an office last. Empty when no office is set at all. */
export function officesOf(people: PipelinePerson[]): Array<{ name: string; people: number }> {
  const counts = new Map<string, number>()
  people.filter((person) => person.active).forEach((person) => {
    const office = person.office || NO_OFFICE
    counts.set(office, (counts.get(office) ?? 0) + 1)
  })
  if ([...counts.keys()].every((name) => name === NO_OFFICE)) return []
  return [...counts]
    .map(([name, count]) => ({ name, people: count }))
    .sort((a, b) => Number(a.name === NO_OFFICE) - Number(b.name === NO_OFFICE) || a.name.localeCompare(b.name))
}

/** The leader and everyone below. */
export const inTeamOf = (person: PipelinePerson, leader: string) => person.email === leader || Boolean(person.leaders?.includes(leader))

/** The part of the numbers the filters leave. The server already kept what this person may not see. */
export function applyFilter(data: Pipeline, filter: PipelineFilter) {
  const office = officeOf(data.people)
  const team = new Set(filter.leader ? data.people.filter((person) => inTeamOf(person, filter.leader)).map((person) => person.email) : [])
  const keep = (row: { type: string; funnel: string; agent: string }) =>
    (!filter.type || row.type === filter.type) &&
    (!filter.funnel || row.funnel === filter.funnel) &&
    (!filter.agent || row.agent === filter.agent) &&
    (!filter.leader || team.has(row.agent)) &&
    (!filter.office || (row.agent !== '' && office(row.agent) === filter.office))
  return {
    cells: data.cells.filter(keep),
    days: data.days.filter(keep),
    people: data.people.filter(
      (person) =>
        (!filter.agent || person.email === filter.agent) &&
        (!filter.leader || team.has(person.email)) &&
        (!filter.office || (person.office || NO_OFFICE) === filter.office),
    ),
  }
}

export type GroupBy = 'type' | 'funnel' | 'office' | 'agent'

export interface Group extends Counts {
  key: string
  name: string
}

/** One line per lead type, funnel, office or person, most leads first. */
export function groupBy(cells: PipelineCell[], by: GroupBy, people: PipelinePerson[]): Group[] {
  const office = officeOf(people)
  const names = new Map(people.map((person) => [person.email, person.name]))
  const groups = new Map<string, PipelineCell[]>()
  cells.forEach((cell) => {
    const key = by === 'office' ? (cell.agent ? office(cell.agent) : '') : cell[by]
    groups.set(key, [...(groups.get(key) ?? []), cell])
  })
  return [...groups]
    .map(([key, group]) => ({
      key,
      name: by === 'agent' ? (names.get(key) ?? (key || 'Not given to anyone')) : key || 'Not given to anyone',
      ...add(group),
    }))
    .sort((a, b) => b.came - a.came || b.now - a.now || a.name.localeCompare(b.name))
}

export type Outcome = 'won' | 'meeting' | 'talking' | 'unreached' | 'lost'

/** Status colours; each one is always shown with its name and number. */
export const OUTCOMES: Array<{ id: Outcome; label: string; color: string }> = [
  { id: 'won', label: 'Sale won', color: '#16A34A' },
  { id: 'meeting', label: 'Meeting fixed or done', color: '#0F766E' },
  { id: 'talking', label: 'Talking', color: '#2563EB' },
  { id: 'unreached', label: 'Not reached yet', color: '#D97706' },
  { id: 'lost', label: 'Not interested', color: '#DC2626' },
]

/** Where the leads that came in the period are now. The five parts add up to all of them. */
export function outcomes(cells: PipelineCell[]): Record<Outcome, number> {
  const result: Record<Outcome, number> = { won: 0, meeting: 0, talking: 0, unreached: 0, lost: 0 }
  cells.forEach((cell) => {
    if (cell.status === 'DONE') result.won += cell.came
    else if (cell.status === 'NOT_INTERESTED') result.lost += cell.came
    else {
      result.meeting += cell.met
      result.talking += cell.talked - cell.met
      result.unreached += cell.came - cell.talked
    }
  })
  return result
}

export interface PersonRow extends PipelinePerson, Counts {
  /** Sale value expected in the period; nothing without a target or for all time. */
  goal?: number | null
}

/** People who are in the team now, or have numbers in this view. */
export function personRows(cells: PipelineCell[], people: PipelinePerson[], months?: number | null): PersonRow[] {
  const byAgent = new Map<string, PipelineCell[]>()
  cells.forEach((cell) => byAgent.set(cell.agent, [...(byAgent.get(cell.agent) ?? []), cell]))
  return people
    .filter((person) => person.email)
    .map((person) => ({
      ...person,
      ...add(byAgent.get(person.email) ?? []),
      goal: person.target && months ? Math.round(person.target * months) : null,
    }))
    .filter((row) => row.came || row.now || row.calls || row.sales || row.meetings)
}

const WORKING = ['CONNECTED', 'FOLLOW_UP', 'MEETING_SCHEDULED_AT', 'NOT_CONNECTED']

/** Where the leads that came in the period stand now. The four parts add up to all of them. */
export function workOf(cells: PipelineCell[]) {
  const came = (keep: (status: string) => boolean) => cells.reduce((sum, cell) => sum + (keep(cell.status) ? cell.came : 0), 0)
  return {
    pending: came((status) => status === 'PENDING'),
    working: came((status) => WORKING.includes(status)),
    lost: came((status) => status === 'NOT_INTERESTED'),
    closed: came((status) => status === 'DONE'),
  }
}

/** Leads that came in the dates, by the status they have now. */
export function byStatus(cells: PipelineCell[]): Partial<Record<string, number>> {
  const counts: Partial<Record<string, number>> = {}
  cells.forEach((cell) => { counts[cell.status] = (counts[cell.status] ?? 0) + cell.came })
  return counts
}

/** The names with the most leads: "Webinar 999 (12), Google (4), 2 more". */
export function topNames(cells: PipelineCell[], by: 'type' | 'funnel', shown = 2): string {
  const groups = groupBy(cells, by, []).filter((group) => group.came)
  return [
    ...groups.slice(0, shown).map((group) => `${group.name} (${fmt(group.came)})`),
    ...(groups.length > shown ? [`${fmt(groups.length - shown)} more`] : []),
  ].join(', ')
}

export interface Score {
  parts: Array<{ label: string; value: number }>
  /** The average of the parts that can be counted. */
  total: number | null
}

export function scoreOf(row: PersonRow): Score {
  const parts: Score['parts'] = []
  if (row.came) parts.push({ label: 'Leads called', value: share(row.called, row.came) })
  if (row.goal) parts.push({ label: 'Target reached', value: Math.min(100, share(row.revenue, row.goal)) })
  if (row.now) parts.push({ label: 'Work on time', value: share(row.now - row.late, row.now) })
  if (row.auditScore != null) parts.push({ label: 'Call audit', value: row.auditScore })
  return { parts, total: parts.length ? parts.reduce((sum, part) => sum + part.value, 0) / parts.length : null }
}

export interface Point {
  day: string
  came: number
  sales: number
  revenue: number
}

/** One point for every day or week of the period, also the ones where nothing happened. */
export function trend(days: PipelineDay[], byWeek: boolean, dates: Dates): Point[] {
  const points = new Map<string, Point>()
  days.forEach((row) => {
    const point = points.get(row.day) ?? { day: row.day, came: 0, sales: 0, revenue: 0 }
    point.came += row.came
    point.sales += row.sales
    point.revenue += row.revenue
    points.set(row.day, point)
  })
  const known = [...points.keys()].sort()
  const first = dates.from ?? known[0]
  const last = dates.to ?? known[known.length - 1]
  if (!first || !last) return []
  const date = new Date(`${first}T00:00:00`)
  if (byWeek) date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  const result: Point[] = []
  // 1,000 is far more than a chart can show; it only stops a wrong date from running on.
  for (let day = isoDay(date); day <= last && result.length < 1000; day = isoDay(date)) {
    result.push(points.get(day) ?? { day, came: 0, sales: 0, revenue: 0 })
    date.setDate(date.getDate() + (byWeek ? 7 : 1))
  }
  return result
}

/** Leads expected in the period for each type that has a target or got leads. */
export function expected(cells: PipelineCell[], targets: LeadTarget[], months?: number | null) {
  const came = new Map<string, number>()
  cells.forEach((cell) => came.set(cell.type, (came.get(cell.type) ?? 0) + cell.came))
  const monthly = new Map(targets.map((target) => [target.leadType, target.monthly]))
  return [...new Set([...came.keys(), ...monthly.keys()])]
    .map((type) => ({
      type,
      came: came.get(type) ?? 0,
      monthly: monthly.get(type) ?? 0,
      goal: months && monthly.get(type) ? Math.max(1, Math.round(monthly.get(type)! * months)) : null,
    }))
    .filter((row) => row.came || row.monthly)
    .sort((a, b) => b.came - a.came || a.type.localeCompare(b.type))
}

/** ₹950, ₹36,000, ₹16.1 L, ₹2.4 Cr */
export function shortRupees(value: number): string {
  const text = (amount: number) => amount.toLocaleString('en-IN', { maximumFractionDigits: 1 })
  if (value >= 1e7) return `₹${text(value / 1e7)} Cr`
  if (value >= 1e5) return `₹${text(value / 1e5)} L`
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

/** Seconds only for less than a minute, so that a short talk is not shown as nothing. */
export function talkTime(ms = 0): string {
  if (ms > 0 && ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))} s`
  const minutes = Math.round(ms / 60_000)
  return minutes < 60 ? `${minutes} min` : `${(minutes / 60).toLocaleString('en-IN', { maximumFractionDigits: 1 })} h`
}

/** The Airtel calls of these people together; nothing while the call service has not answered. */
export function callsOf(people: PipelinePerson[]) {
  const known = people.filter((person) => person.calls !== undefined)
  if (known.length === 0) return undefined
  const sum = (field: 'calls' | 'answered' | 'talkMs') => known.reduce((total, person) => total + (person[field] ?? 0), 0)
  return { calls: sum('calls'), answered: sum('answered'), talkMs: sum('talkMs') }
}

/** "3 min 20 s" for one answered call. */
export function averageTalk(talkMs = 0, answered = 0): string {
  const seconds = answered ? Math.round(talkMs / answered / 1000) : 0
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

/** Talk time, or a dash while it is not known. */
export const knownTalk = (talkMs: number | undefined) => (talkMs === undefined ? '–' : talkTime(talkMs))

/** A number that another service has to answer. */
export const known = (value: number | undefined) => (value === undefined ? '–' : fmt(value))

/** "5 days late", "Late today" */
export function lateText(followUpAt: string | null | undefined, now = new Date()): string {
  if (!followUpAt) return 'No date'
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.round((day(now) - day(new Date(followUpAt))) / 86_400_000)
  return days <= 0 ? 'Late today' : days === 1 ? '1 day late' : `${days} days late`
}

/** A table to paste into Excel or Sheets. Text that starts like a formula is kept as text. */
export const toTable = (rows: Array<Array<string | number>>) =>
  rows
    .map((row) =>
      row.map((cell) => (typeof cell === 'number' ? cell : (/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell).replace(/[\t\r\n]+/g, ' ')))
        .join('\t'))
    .join('\r\n')
