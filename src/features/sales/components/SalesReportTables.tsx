import { useState, type ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import {
  fetchPendingLeads,
  type ReportFilter,
  type ReportLine,
  type ReportSale,
  type SalesReport,
  type TeamRow,
} from '../../../api/sales-reports.api'
import { BarList, Chip, DashCard, Meter, Segmented } from '../../../components/dash/Dash'
import { fmt } from '../../../components/dash/format'
import { formatLeadPrice } from '../utils/leadImport'
import { STATUS_LABEL, formatDue } from '../utils/myLeads'
import { average, percent, pivot, rupees, share, totalsByName } from '../utils/salesReports'
import { usePoll } from '../../../app/realtime/usePoll'

export interface Column<T> {
  title: string
  cell: (row: T) => ReactNode
  text?: boolean
  strong?: boolean
}

export function ReportTable<T>({ rows, columns, rowKey, empty }: {
  rows: T[]
  columns: Array<Column<T>>
  rowKey: (row: T) => string
  empty: string
}) {
  if (rows.length === 0) return <p className="dash-empty">{empty}</p>
  return (
    <div className="sales-rep__scroll">
      <table className="sales-rep__table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.title} scope="col" className={column.text ? 'is-text' : undefined}>{column.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td
                  key={column.title}
                  className={[column.text && 'is-text', column.strong && 'is-strong'].filter(Boolean).join(' ') || undefined}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PercentMeter({ value, label }: { value: number; label: string }) {
  return (
    <span className="sales-rep__meter">
      <Meter value={value} tone="done" label={label} />
      <b>{percent(value)}</b>
    </span>
  )
}

const late = (count: number) => <span className={count > 0 ? 'is-late' : undefined}>{fmt(count)}</span>

// ==================== Team ====================

const STAGES: MyLeadStatus[] = [
  'PENDING', 'NOT_CONNECTED', 'CONNECTED', 'FOLLOW_UP', 'MEETING_SCHEDULED_AT', 'NOT_INTERESTED',
]
type Who = 'ALL' | 'LEADERS' | 'AGENTS'

export function TeamTable({ rows, seesSalary, onManager }: {
  rows: TeamRow[]
  seesSalary: boolean
  onManager: (email: string) => void
}) {
  const [who, setWho] = useState<Who>('ALL')
  const leads = (row: TeamRow) => Boolean(row.role) && row.role!.sees !== 'OWN'
  const shown = rows.filter((row) => who === 'ALL' || (who === 'LEADERS') === leads(row))
  const columns: Array<Column<TeamRow>> = [
    {
      title: 'Name',
      text: true,
      strong: true,
      cell: (row) => (
        <>
          {leads(row) && row.email ? (
            <button type="button" className="sales-rep__link" onClick={() => onManager(row.email!)} title={`Show the team of ${row.name}`}>
              {row.name}
            </button>
          ) : row.name}
          <small>
            {[row.role?.name, row.city, row.email && !row.active && 'Left'].filter(Boolean).join(' · ')}
          </small>
        </>
      ),
    },
    { title: 'Leads', strong: true, cell: (row) => fmt(row.leads) },
    { title: 'Won', strong: true, cell: (row) => fmt(row.won) },
    { title: 'Conversion', cell: (row) => percent(share(row.won, row.leads)) },
    { title: 'Revenue', strong: true, cell: (row) => rupees(row.revenue) },
    { title: 'Average sale', cell: (row) => rupees(average(row.revenue, row.priced)) },
    { title: 'Target', cell: (row) => rupees(row.target) },
    {
      title: 'Target done',
      cell: (row) =>
        row.target ? <PercentMeter value={share(row.revenue, row.target)} label={`${row.name}: target done`} /> : '—',
    },
    ...(seesSalary
      ? [
          { title: 'Salary', cell: (row: TeamRow) => rupees(row.salary) },
          {
            title: 'Revenue ÷ salary',
            cell: (row: TeamRow) =>
              row.salary ? `${(row.revenue / row.salary).toLocaleString('en-IN', { maximumFractionDigits: 1 })}x` : '—',
          },
        ]
      : []),
    { title: 'Late calls', cell: (row) => late(row.late) },
    { title: 'Not called 7+ days', cell: (row) => late(row.untouched) },
    { title: 'Audit score', cell: (row) => row.auditScore ?? '—' },
    ...STAGES.map((status) => ({ title: STATUS_LABEL[status], cell: (row: TeamRow) => fmt(row.stages[status]) })),
    { title: 'Reports to', text: true, cell: (row) => row.reportsTo || '—' },
  ]
  return (
    <DashCard
      title="Team"
      aside={
        <Segmented<Who>
          label="Who to show"
          value={who}
          onChange={setWho}
          options={[
            { value: 'ALL', label: 'Everyone' },
            { value: 'LEADERS', label: 'Managers' },
            { value: 'AGENTS', label: 'Agents' },
          ]}
        />
      }
    >
      <ReportTable
        rows={shown}
        columns={columns}
        rowKey={(row) => row.email ?? row.name}
        empty={who === 'LEADERS' ? 'No manager is set yet.' : 'No agents here.'}
      />
      <p className="sales-rep__note">A manager's row adds up the whole team, so the rows together are more than the total.</p>
    </DashCard>
  )
}

// ==================== Conversion ====================

const SPLITS = {
  byType: { label: 'Lead type', name: 'Lead type' },
  byCity: { label: 'City', name: 'City' },
  byGroup: { label: 'Lead group', name: 'Lead group' },
  byAgent: { label: 'Agent', name: '' },
  byTypeAndAgent: { label: 'Lead type and agent', name: 'Lead type' },
  byGroupAndAgent: { label: 'Lead group and agent', name: 'Lead group' },
} as const
type Split = keyof typeof SPLITS

export function ConversionTable({ report }: { report: SalesReport }) {
  const [split, setSplit] = useState<Split>('byType')
  const { name } = SPLITS[split]
  const columns: Array<Column<ReportLine>> = [
    ...(name ? [{ title: name, text: true, strong: true, cell: (row: ReportLine) => row.name }] : []),
    ...(split === 'byAgent' || split === 'byTypeAndAgent' || split === 'byGroupAndAgent'
      ? [{ title: 'Agent', text: true, strong: true, cell: (row: ReportLine) => row.agent }]
      : []),
    { title: 'Leads', cell: (row) => fmt(row.leads) },
    { title: 'Won', cell: (row) => fmt(row.won) },
    {
      title: 'Conversion',
      cell: (row) => (
        <PercentMeter value={share(row.won, row.leads)} label={`${row.name || row.agent} conversion`} />
      ),
    },
    { title: 'Revenue', strong: true, cell: (row) => rupees(row.revenue) },
    { title: 'Average sale', cell: (row) => rupees(average(row.revenue, row.priced)) },
  ]
  return (
    <DashCard
      title="Conversion"
      aside={
        <select
          aria-label="Split by"
          value={split}
          onChange={(event) => setSplit(event.target.value as Split)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
        >
          {Object.entries(SPLITS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      }
    >
      <ReportTable
        rows={report[split]}
        columns={columns}
        rowKey={(row) => `${row.name}\n${row.agent ?? ''}`}
        empty="No leads came in this period."
      />
      <p className="sales-rep__note">Leads that came in this period, and what those same leads brought so far.</p>
    </DashCard>
  )
}

// ==================== Sales ====================

function SalesTable({ title, sales, value }: { title: string; sales: ReportSale[]; value: 'won' | 'revenue' }) {
  const table = pivot(sales, value)
  const show = value === 'won' ? fmt : rupees
  return (
    <DashCard title={title}>
      <ReportTable
        rows={table.rows}
        rowKey={(row) => row.agent}
        empty="No sales in this period."
        columns={[
          { title: 'Agent', text: true, strong: true, cell: (row) => row.agent },
          { title: 'Total', strong: true, cell: (row) => show(row.total) },
          ...table.columns.map((name, index) => ({
            title: name,
            cell: (row: (typeof table.rows)[number]) => (row.values[index] ? show(row.values[index]) : '—'),
          })),
        ]}
      />
    </DashCard>
  )
}

function SalesBars({ title, sales, aside }: { title: string; sales: ReportSale[]; aside?: ReactNode }) {
  return (
    <DashCard title={title} aside={aside}>
      <BarList
        empty="No sales in this period."
        rows={totalsByName(sales).map((row) => ({
          key: row.name,
          label: row.name,
          sub: `${fmt(row.won)} sold`,
          value: row.revenue,
          display: rupees(row.revenue),
        }))}
      />
    </DashCard>
  )
}

export function SalesTables({ report }: { report: SalesReport }) {
  return (
    <>
      <div className="dash-grid-2">
        <SalesBars title="Revenue by lead type" sales={report.salesByType} />
        <SalesBars
          title="Revenue by package"
          sales={report.salesByPackage}
          aside={report.withoutPackage > 0 ? <span>{fmt(report.withoutPackage)} sales of all time have no package name</span> : null}
        />
      </div>
      <SalesTable title="Revenue by agent and lead type" sales={report.salesByType} value="revenue" />
      <SalesTable title="Packages sold by agent" sales={report.salesByPackage} value="won" />
    </>
  )
}

// ==================== Needs action ====================

export function PendingTable({ filter }: { filter: ReportFilter }) {
  const [page, setPage] = useState(0)
  const { data, error, refetch } = useQuery({
    queryKey: ['sales-reports', 'pending', filter.city, filter.leadType, filter.manager, page],
    queryFn: () => fetchPendingLeads(filter, page),
    placeholderData: keepPreviousData,
    refetchInterval: usePoll(60_000),
  })
  const pages = data ? Math.ceil(data.total / data.size) : 0
  return (
    <DashCard title="Needs action" aside={data ? <span>{fmt(data.total)} leads</span> : null}>
      {error ? (
        <p role="alert" className="dash-empty">
          {error.message}{' '}
          <button type="button" className="sales-rep__link" onClick={() => void refetch()}>Try again</button>
        </p>
      ) : !data ? (
        <p className="dash-empty">Loading...</p>
      ) : (
        <ReportTable
          rows={data.leads}
          rowKey={(row) => row.leadId}
          empty="Nothing is late."
          columns={[
            {
              title: 'Lead',
              text: true,
              strong: true,
              cell: (row) => <>{row.name}<small>{row.contact}</small></>,
            },
            {
              title: 'Why',
              text: true,
              cell: (row) => <Chip tone={row.late ? 'late' : 'alt'}>{row.late ? 'Late call' : 'Not called'}</Chip>,
            },
            { title: 'Days in status', strong: true, cell: (row) => fmt(row.days) },
            { title: 'Status', text: true, cell: (row) => STATUS_LABEL[row.status] },
            { title: 'Call was due', text: true, cell: (row) => (row.late && row.followUpAt ? formatDue(row.followUpAt) : '—') },
            { title: 'Agent', text: true, cell: (row) => <>{row.agent}{row.manager && <small>{row.manager}</small>}</> },
            { title: 'City', text: true, cell: (row) => row.city },
            { title: 'Lead type', text: true, cell: (row) => row.leadType },
            { title: 'Lead price', cell: (row) => formatLeadPrice(row.leadPrice) || '—' },
          ]}
        />
      )}
      {pages > 1 && (
        <div className="sales-rep__pager">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} of {fmt(pages)}</span>
          <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </DashCard>
  )
}

export function AgingTable({ aging }: { aging: SalesReport['aging'] }) {
  return (
    <DashCard title="Days in the same status" aside={<span>Open leads, now</span>}>
      <ReportTable
        rows={aging}
        rowKey={(row) => row.status}
        empty=""
        columns={[
          { title: 'Status', text: true, strong: true, cell: (row) => STATUS_LABEL[row.status] },
          { title: '0–3 days', cell: (row) => fmt(row.fresh) },
          { title: '4–6 days', cell: (row) => fmt(row.waiting) },
          { title: '7+ days', cell: (row) => late(row.late) },
        ]}
      />
    </DashCard>
  )
}
