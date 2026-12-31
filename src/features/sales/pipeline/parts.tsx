import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Loader2, Search } from 'lucide-react'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import { fmt } from '../../../components/dash/format'
import { STATUS_LABEL } from '../utils/myLeads'
import { RANGES, TODAY, rangeDates, type Dates, type Range, rangeText } from '../utils/pipeline'
import { DateRangePicker } from '../../../components/head/customers-list/CustomersListFilters'
import './pipeline.css'

export type Tone = 'blue' | 'green' | 'amber' | 'red' | 'grey'

/** One page. Its title is in the top bar, so the page starts with one row of filters and dates. */
export function Page({ filters, actions, loading, children }: {
  filters?: ReactNode
  actions?: ReactNode
  /** New numbers are on their way; the old ones stay on screen. */
  loading?: boolean
  children: ReactNode
}) {
  return (
    <div className={`sp${loading ? ' is-loading' : ''}`} aria-busy={loading}>
      {(filters || actions) && (
        <div className="sp-bar">
          {filters}
          <div className="sp-row sp-bar__end">{loading && <Loader2 aria-label="Loading" size={16} className="animate-spin" />}{actions}</div>
        </div>
      )}
      <div className="sp-body">{children}</div>
    </div>
  )
}

export function Card({ title, note, aside, className, children }: {
  title?: ReactNode
  note?: ReactNode
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`sp-card ${className ?? ''}`}>
      {title && (
        <div className="sp-card__head">
          <div><h2>{title}</h2>{note && <p>{note}</p>}</div>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

export function Seg<T extends string>({ label, value, onChange, options }: {
  label: string
  value: T
  onChange: (value: T) => void
  options: Array<{ value: T; label: string; count?: number; title?: string }>
}) {
  return (
    <div className="sp-seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-pressed={option.value === value}
          className={option.value === value ? 'is-on' : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.label}{option.count !== undefined && <em>{fmt(option.count)}</em>}
        </button>
      ))}
    </div>
  )
}

export function Tabs<T extends string>({ label, value, onChange, tabs }: {
  label: string
  value: T
  onChange: (value: T) => void
  tabs: Array<{ value: T; label: string }>
}) {
  return (
    <div className="sp-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={tab.value === value}
          className={tab.value === value ? 'is-on' : undefined}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

/** The dates of a page. `ready` is false while "Custom" still misses a date. */
export function useRange(start: Range = '90D') {
  const [range, setRange] = useState<Range>(start)
  const [custom, setCustom] = useState<Dates>({})
  const dates = useMemo(() => (range === 'CUSTOM' ? custom : rangeDates(range)), [range, custom])
  const ready = range !== 'CUSTOM' || Boolean(dates.from && dates.to && dates.from <= dates.to)
  const change = (next: Range) => {
    // "Custom" starts from the dates on screen.
    if (next === 'CUSTOM' && range !== 'CUSTOM') setCustom(range === 'ALL' ? rangeDates('90D') : dates)
    setRange(next)
  }
  return { range, dates, ready, change, setCustom }
}

/** Today, 30 days, all time or chosen dates, with a calendar for the last one. */
function CalendarRangePicker({ value }: { value: ReturnType<typeof useRange> }) {
  const { range, dates, change, setCustom } = value
  const [picking, setPicking] = useState(false)
  const chosen = range === 'CUSTOM' && dates.from && dates.to ? rangeText(range, dates) : ''
  const options = [TODAY, ...RANGES.filter((one) => ['30D', 'ALL', 'CUSTOM'].includes(one.value))]
    .map((one) => (one.value === 'CUSTOM' && chosen ? { ...one, label: chosen } : one))
  return (
    <div className="sp-dates">
      <Seg label="Dates" value={range} options={options} onChange={(next) => { change(next); setPicking(next === 'CUSTOM') }} />
      {picking && (
        <DateRangePicker label="Sales" from={dates.from ?? ''} to={dates.to ?? ''} autoOpen hideTrigger
          onChange={(from, to) => { if (from && to) setCustom({ from, to }) }}
          onReset={() => change('30D')} onDismiss={() => setPicking(false)} />
      )}
    </div>
  )
}

export function RangePicker({ value, today, calendar }: { value: ReturnType<typeof useRange>; today?: boolean; calendar?: boolean }) {
  const { range, dates, change, setCustom } = value
  if (calendar) return <CalendarRangePicker value={value} />
  return (
    <>
      <Seg label="Dates" value={range} onChange={change} options={today ? [TODAY, ...RANGES] : RANGES} />
      {range === 'CUSTOM' && (
        <>
          <input type="date" aria-label="From" value={dates.from ?? ''} max={dates.to} onChange={(event) => setCustom({ ...dates, from: event.target.value })} />
          <input type="date" aria-label="To" value={dates.to ?? ''} min={dates.from} onChange={(event) => setCustom({ ...dates, to: event.target.value })} />
        </>
      )}
    </>
  )
}

export function Choice({ label, all, value, onChange, options }: {
  label: string
  all: string
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
}) {
  return (
    <select aria-label={label} value={value} className={value ? 'is-set' : undefined} onChange={(event) => onChange(event.target.value)}>
      <option value="">{all}</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  )
}

export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="sp-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

export function KpiTile({ icon, tone, label, value, note, red, onClick }: {
  icon: ReactNode
  tone: Exclude<Tone, 'grey'>
  label: string
  value: ReactNode
  note?: ReactNode
  /** The note needs action. */
  red?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <i className={`sp-tile sp-tile--${tone}`} aria-hidden="true">{icon}</i>
      <span>{label}</span>
      <b>{value}</b>
      <small className={red ? 'is-red' : undefined}>{note}</small>
    </>
  )
  return onClick
    ? <button type="button" className="sp-kpi" onClick={onClick}>{body}</button>
    : <div className="sp-kpi">{body}</div>
}

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`sp-badge sp-badge--${tone}`}><i aria-hidden="true" />{children}</span>
}

const STATUS_TONE: Record<MyLeadStatus, Tone> = {
  PENDING: 'grey',
  CONNECTED: 'blue',
  FOLLOW_UP: 'blue',
  MEETING_SCHEDULED_AT: 'blue',
  NOT_CONNECTED: 'amber',
  NOT_INTERESTED: 'red',
  DONE: 'green',
}

export const StatusBadge = ({ status }: { status: MyLeadStatus }) => (
  <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
)

export function Meter({ value, tone, label }: { value: number; tone?: 'green' | 'amber' | 'red'; label: string }) {
  const width = Math.max(0, Math.min(100, value))
  return (
    <span className={`sp-meter${tone ? ` is-${tone}` : ''}`} role="img" aria-label={`${label}: ${Math.round(value)}%`}>
      <i style={{ width: `${width}%` }} />
    </span>
  )
}

export const scoreTone = (value: number) => (value >= 75 ? 'green' : value >= 50 ? 'amber' : 'red')

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="sp-empty"><div><b>{title}</b>{children}</div></div>
}

/** What a list or card shows until its numbers are there. */
export function Waiting({ error, onRetry }: { error?: Error | null; onRetry: () => void }) {
  if (!error) return <Empty title="Loading..." />
  return (
    <div className="sp-empty" role="alert">
      <div>
        <b>This could not be loaded</b>
        {error.message}{' '}
        <button type="button" className="sp-link" onClick={onRetry}>Try again</button>
      </div>
    </div>
  )
}

/** Part of the numbers that comes on its own; the rest of the page does not wait for it. */
export const Part = ({ state, children }: { state: { ready: boolean; error: Error | null; retry: () => void }; children: ReactNode }) =>
  state.ready ? <>{children}</> : <Waiting error={state.error} onRetry={state.retry} />

export function Pager({ page, size, total, onPage, onSize, sizes = [10, 25, 50] }: {
  page: number
  size: number
  total: number
  onPage: (page: number) => void
  onSize?: (size: number) => void
  sizes?: number[]
}) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (total === 0) return null
  return (
    <div className="sp-pager">
      <span>Showing {fmt(page * size + 1)}–{fmt(Math.min(total, (page + 1) * size))} of {fmt(total)}</span>
      <div className="sp-row">
        {onSize && (
          <select aria-label="Rows on a page" value={size} onChange={(event) => onSize(Number(event.target.value))}>
            {sizes.map((rows) => <option key={rows} value={rows}>{rows} rows</option>)}
          </select>
        )}
        <button type="button" className="sp-btn" aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /></button>
        <span>Page {fmt(page + 1)} of {fmt(pages)}</span>
        <button type="button" className="sp-btn" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={16} /></button>
      </div>
    </div>
  )
}

export interface Col<T> {
  key: string
  label: string
  cell: (row: T) => ReactNode
  /** Makes the column sortable. */
  sort?: (row: T) => number | string | null | undefined
  num?: boolean
}

/** A table that sorts, and pages when there are many rows. Rows without a value stay last. */
export function Table<T>({ rows, cols, rowKey, first, empty = 'Nothing in these dates', hint, pageSize = 10 }: {
  rows: T[]
  cols: Array<Col<T>>
  rowKey: (row: T) => string
  /** The column it opens sorted by, highest first. */
  first?: string
  empty?: string
  /** What to do so that rows come. */
  hint?: ReactNode
  pageSize?: number
}) {
  const [sort, setSort] = useState({ key: first, down: true })
  const [size, setSize] = useState(pageSize)
  const [at, setAt] = useState(0)
  const sorted = useMemo(() => {
    const by = cols.find((col) => col.key === sort.key)?.sort
    if (!by) return rows
    return [...rows].sort((a, b) => {
      const [x, y] = [by(a), by(b)]
      if (x == null || y == null) return Number(x == null) - Number(y == null)
      const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort.down ? -order : order
    })
  }, [rows, cols, sort])
  const page = Math.min(at, Math.max(0, Math.ceil(rows.length / size) - 1))
  if (rows.length === 0) return <Empty title={empty}>{hint}</Empty>
  return (
    <>
      <div className="sp-scroll">
        <table>
          <thead>
            <tr>
              {cols.map((col) => {
                const on = sort.key === col.key
                return (
                  <th key={col.key} className={col.num ? 'is-num' : undefined} aria-sort={on ? (sort.down ? 'descending' : 'ascending') : undefined}>
                    {col.sort ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSort({ key: col.key, down: on ? !sort.down : Boolean(col.num) })
                          setAt(0)
                        }}
                      >
                        {col.label}
                        {!on ? <ChevronsUpDown size={13} /> : sort.down ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
                      </button>
                    ) : col.label}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(page * size, (page + 1) * size).map((row) => (
              <tr key={rowKey(row)}>
                {cols.map((col) => <td key={col.key} className={col.num ? 'is-num' : undefined}>{col.cell(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > pageSize && (
        <Pager page={page} size={size} total={rows.length} onPage={setAt} onSize={(next) => { setSize(next); setAt(0) }} />
      )}
    </>
  )
}
