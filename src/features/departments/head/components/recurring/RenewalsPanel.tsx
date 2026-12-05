import { useMemo, useState, type ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertCircle, Loader2, X } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getRenewals, type RenewalGroupBy, type RenewalRow } from '../../../../../api/recurring.api'
import { StatTileRow } from '../../../../../components/ui/StatTile'
import { Select } from '../../../../../components/ui/Select'
import { SearchInput } from '../../../../../components/ui/SearchInput'
import { DataTable, type DataTableColumn } from '../../../../../components/ui/DataTable'
import { TablePagination } from '../../../../../components/ui/TablePagination'
import { useDebounce } from '../../../../../hooks/useDebounce'
import { formatCurrency, formatDate } from './recurringFormat'
import {
  NO_DATE,
  OTHER_PACKAGES,
  PAYMENT_TYPE_LABEL,
  byDate,
  byMonth,
  byPackage,
  dateOf,
  filterRows,
  monthLabel,
  monthPackageChart,
  paymentTypeOf,
  searchRows,
  totalsOf,
  type ChartMetric,
  type GroupTotals,
  type PaymentType,
} from './renewalsData'

const CHART_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#e11d48', '#0891b2']
const OTHER_COLOR = '#94a3b8'

const METRIC_LABEL: Record<ChartMetric, string> = {
  clients: 'Clients',
  value: 'Renewal value',
  paid: 'Amount paid',
  pending: 'To be taken',
}

const PAYMENT_BADGE: Record<PaymentType, string> = {
  FULL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
  UNPAID: 'bg-red-50 text-red-700 border-red-200',
  NO_AMOUNT: 'bg-slate-50 text-slate-600 border-slate-200',
}

const SELECT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-400 focus:outline-none'
const CARD_CLASS = 'bg-white rounded-2xl border border-slate-200 shadow-sm'

const yearStart = () => `${new Date().getFullYear()}-01-01`
const yearEnd = () => `${new Date().getFullYear()}-12-31`

/** Client-side pagination for the tables below (the API returns every matching row). */
function usePaged<T>(items: T[], initialSize = 10) {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(initialSize)
  const lastPage = Math.max(0, Math.ceil(items.length / size) - 1)
  const current = Math.min(page, lastPage)
  return {
    rows: items.slice(current * size, current * size + size),
    pagination: {
      page: current,
      pageSize: size,
      totalResults: items.length,
      onPageChange: setPage,
      onPageSizeChange: (next: number) => {
        setSize(next)
        setPage(0)
      },
      pageSizeOptions: [10, 20, 50],
    },
  }
}

function Section({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`${CARD_CLASS} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          {hint && <p className="text-xs text-slate-500 mt-0.5">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500 uppercase tracking-wider">
      {label}
      {children}
    </label>
  )
}

/** Totals columns shared by the month, package and date tables. */
function totalsColumns(first: DataTableColumn<GroupTotals>, grandValue?: number): DataTableColumn<GroupTotals>[] {
  const columns: DataTableColumn<GroupTotals>[] = [
    first,
    { key: 'clients', title: 'Clients', className: 'text-right', render: (row) => row.clients },
    { key: 'paid', title: 'Amount paid', className: 'text-right', render: (row) => formatCurrency(row.paid) },
    {
      key: 'pending',
      title: 'To be taken',
      className: 'text-right',
      render: (row) => <span className={row.pending > 0 ? 'text-amber-700 font-medium' : ''}>{formatCurrency(row.pending)}</span>,
    },
    { key: 'value', title: 'Renewal value', className: 'text-right font-semibold', render: (row) => formatCurrency(row.value) },
  ]
  if (grandValue !== undefined) {
    columns.push({
      key: 'share',
      title: 'Share',
      className: 'text-right text-slate-500',
      render: (row) => (grandValue > 0 ? `${Math.round((row.value / grandValue) * 100)}%` : '—'),
    })
  }
  return columns
}

const linkButton = 'text-left font-medium text-blue-700 hover:underline'

/** Long combined package names ("A + B + C + …") shortened for the chart legend and tooltip. */
const shortName = (name: string, max = 40) => (name.length > max ? `${name.slice(0, max - 1)}…` : name)

/**
 * Renewals tab of the Recurring dashboard: customers coming up for renewal (or onboarded) in a
 * date range, grouped by month, package and date. Read-only; data from GET /api/recurring/renewals.
 */
export function RenewalsPanel() {
  const [groupBy, setGroupBy] = useState<RenewalGroupBy>('RENEWAL')
  const [from, setFrom] = useState(yearStart)
  const [to, setTo] = useState(yearEnd)
  const [packageName, setPackageName] = useState('')
  const [paymentType, setPaymentType] = useState<PaymentType | ''>('')
  const [month, setMonth] = useState('')
  const [date, setDate] = useState('')
  const [metric, setMetric] = useState<ChartMetric>('clients')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 250)

  const rangeInvalid = Boolean(from && to && to < from)

  const query = useQuery({
    queryKey: ['recurring-renewals', { groupBy, from, to }],
    queryFn: () => getRenewals({ groupBy, from, to }),
    enabled: !rangeInvalid,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })
  const allRows = useMemo(() => query.data ?? [], [query.data])

  // Package and month choices come from the date range only, so picking one never empties the others.
  const packageOptions = useMemo(() => byPackage(allRows).map((group) => group.key), [allRows])
  const monthOptions = useMemo(
    () => byMonth(allRows, groupBy).filter((group) => group.key !== NO_DATE),
    [allRows, groupBy],
  )

  const rows = useMemo(
    () => filterRows(allRows, groupBy, { packageName, paymentType, month, date: '' }),
    [allRows, groupBy, packageName, paymentType, month],
  )
  const totals = useMemo(() => totalsOf(rows), [rows])
  const months = useMemo(() => byMonth(rows, groupBy), [rows, groupBy])
  const packages = useMemo(() => byPackage(rows), [rows])
  const dates = useMemo(() => byDate(rows, groupBy), [rows, groupBy])
  const chart = useMemo(() => monthPackageChart(rows, groupBy, metric), [rows, groupBy, metric])

  const clientRows = useMemo(() => {
    const onDate = date ? rows.filter((row) => (dateOf(row, groupBy) ?? NO_DATE) === date) : rows
    return searchRows(onDate, debouncedSearch)
  }, [rows, date, groupBy, debouncedSearch])

  const datePaged = usePaged(dates)
  const clientPaged = usePaged(clientRows)

  const dateLabel = groupBy === 'ONBOARDING' ? 'Onboarding date' : 'Renewal date'
  const hasFilters = Boolean(packageName || paymentType || month || date || search)
  const resetFilters = () => {
    setPackageName('')
    setPaymentType('')
    setMonth('')
    setDate('')
    setSearch('')
  }

  const formatMetric = (value: number) => (metric === 'clients' ? String(value) : formatCurrency(value))
  const dim = query.isFetching && !query.isLoading ? ' opacity-60 pointer-events-none' : ''

  const clientColumns: DataTableColumn<RenewalRow>[] = [
    {
      key: 'client',
      title: 'Client',
      render: (row) => (
        <div className="min-w-[160px]">
          <div className="font-semibold text-slate-900">{row.businessName || row.ownerName || '—'}</div>
          {row.businessName && row.ownerName && <div className="text-xs text-slate-500">{row.ownerName}</div>}
        </div>
      ),
    },
    {
      key: 'contact',
      title: 'Contact',
      render: (row) => (
        <div className="text-xs text-slate-600">
          <div>{row.phoneNumber || '—'}</div>
          {row.email && <div className="text-slate-400 break-all">{row.email}</div>}
        </div>
      ),
    },
    { key: 'package', title: 'Package', render: (row) => <span className="text-slate-700">{row.packageName}</span> },
    { key: 'sales', title: 'Sales person', render: (row) => row.salesPerson || '—' },
    { key: 'onboarded', title: 'Onboarded', render: (row) => formatDate(row.onboardedAt) },
    { key: 'renewal', title: 'Renewal', render: (row) => formatDate(row.renewalDate) },
    { key: 'paid', title: 'Amount paid', className: 'text-right', render: (row) => formatCurrency(row.amountPaid) },
    { key: 'pending', title: 'To be taken', className: 'text-right', render: (row) => formatCurrency(row.amountPending) },
    {
      key: 'status',
      title: 'Payment',
      render: (row) => {
        const type = paymentTypeOf(row)
        return (
          <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${PAYMENT_BADGE[type]}`}>
            {PAYMENT_TYPE_LABEL[type]}
          </span>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className={`${CARD_CLASS} p-5 space-y-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <FilterField label="Group by">
            <Select
              className={SELECT_CLASS}
              value={groupBy}
              onChange={(event) => {
                setGroupBy(event.target.value as RenewalGroupBy)
                setMonth('')
                setDate('')
              }}
            >
              <option value="RENEWAL">Renewal date</option>
              <option value="ONBOARDING">Onboarding date</option>
            </Select>
          </FilterField>
          <FilterField label="From">
            <input type="date" className={SELECT_CLASS} value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
          </FilterField>
          <FilterField label="To">
            <input type="date" className={SELECT_CLASS} value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
          </FilterField>
          <FilterField label="Package">
            <Select className={SELECT_CLASS} value={packageName} onChange={(event) => setPackageName(event.target.value)}>
              <option value="">All packages</option>
              {packageOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="Payment">
            <Select
              className={SELECT_CLASS}
              value={paymentType}
              onChange={(event) => setPaymentType(event.target.value as PaymentType | '')}
            >
              <option value="">All payments</option>
              {(Object.keys(PAYMENT_TYPE_LABEL) as PaymentType[]).map((type) => (
                <option key={type} value={type}>
                  {PAYMENT_TYPE_LABEL[type]}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label="Month">
            <Select
              className={SELECT_CLASS}
              value={month}
              onChange={(event) => {
                setMonth(event.target.value)
                setDate('')
              }}
            >
              <option value="">All months</option>
              {monthOptions.map((group) => (
                <option key={group.key} value={group.key}>
                  {group.label}
                </option>
              ))}
            </Select>
          </FilterField>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setFrom('')
              setTo('')
            }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
          >
            All dates
          </button>
          <button
            type="button"
            onClick={() => {
              setFrom(yearStart())
              setTo(yearEnd())
            }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
          >
            This year
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5" /> Clear filters
            </button>
          )}
          <span className="text-slate-500">
            {query.isLoading ? 'Loading…' : `${totals.clients} of ${allRows.length} clients in this range`}
          </span>
        </div>
      </div>

      {rangeInvalid && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>"To" must be on or after "From".</span>
        </div>
      )}
      {query.error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{query.error instanceof Error ? query.error.message : 'Could not load renewals'}</span>
        </div>
      )}

      {query.isLoading ? (
        <div className={`${CARD_CLASS} flex items-center justify-center gap-2 p-10 text-sm text-slate-500`}>
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" /> Loading renewals…
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity${dim}`}>
          <StatTileRow
            columns={4}
            items={[
              { label: 'Clients', value: totals.clients },
              { label: 'Amount paid', value: formatCurrency(totals.paid), tone: 'success' },
              { label: 'To be taken', value: formatCurrency(totals.pending), tone: 'warning' },
              { label: 'Renewal value', value: formatCurrency(totals.value), tone: 'primary' },
            ]}
          />

          <Section
            title="Month-wise by package"
            hint={`${METRIC_LABEL[metric]} per month of ${dateLabel.toLowerCase()}. Click a bar to see that month.`}
            action={
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                Show
                <Select className={`${SELECT_CLASS} w-auto`} value={metric} onChange={(event) => setMetric(event.target.value as ChartMetric)}>
                  {(Object.keys(METRIC_LABEL) as ChartMetric[]).map((key) => (
                    <option key={key} value={key}>
                      {METRIC_LABEL[key]}
                    </option>
                  ))}
                </Select>
              </label>
            }
          >
            <div className="px-3 pb-5">
              {chart.data.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No clients in this range.</p>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart
                    data={chart.data}
                    margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    onClick={(state) => {
                      const index = Number(state?.activeTooltipIndex)
                      const point = Number.isInteger(index) ? chart.data[index] : undefined
                      if (point) {
                        setMonth(String(point.month))
                        setDate('')
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={8} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={metric === 'clients' ? 36 : 72}
                      allowDecimals={false}
                      tickFormatter={(value: number) =>
                        metric === 'clients' ? String(value) : `₹${Number(value).toLocaleString('en-IN', { notation: 'compact' })}`
                      }
                    />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      content={({ active, payload, label }) => {
                        const items = (payload ?? []).filter((item) => Number(item.value) > 0)
                        if (!active || items.length === 0) return null
                        const total = items.reduce((sum, item) => sum + Number(item.value), 0)
                        return (
                          <div className="max-w-[300px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
                            <div className="mb-1 font-semibold text-slate-900">{label}</div>
                            {items.map((item) => (
                              <div key={String(item.name)} className="flex items-center justify-between gap-3">
                                <span className="flex min-w-0 items-center gap-1.5 text-slate-600">
                                  <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: item.color }} />
                                  <span className="truncate">{shortName(String(item.name))}</span>
                                </span>
                                <span className="font-medium text-slate-900">{formatMetric(Number(item.value))}</span>
                              </div>
                            ))}
                            {items.length > 1 && (
                              <div className="mt-1 flex justify-between border-t border-slate-100 pt-1 font-semibold text-slate-900">
                                <span>Total</span>
                                <span>{formatMetric(total)}</span>
                              </div>
                            )}
                          </div>
                        )
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 12 }}
                      formatter={(value: string) => <span title={value}>{shortName(value)}</span>}
                    />
                    {chart.series.map((name, index) => (
                      <Bar
                        key={name}
                        dataKey={name}
                        stackId="packages"
                        fill={name === OTHER_PACKAGES ? OTHER_COLOR : CHART_COLORS[index % CHART_COLORS.length]}
                        cursor="pointer"
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Section>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Section title="Month by month" hint="Click a month to filter the page.">
              <DataTable
                rows={months}
                rowKey={(row) => row.key}
                emptyState="No clients in this range."
                columns={totalsColumns({
                  key: 'month',
                  title: 'Month',
                  render: (row) =>
                    row.key === NO_DATE ? (
                      row.label
                    ) : (
                      <button
                        type="button"
                        className={`${linkButton}${month === row.key ? ' underline' : ''}`}
                        onClick={() => {
                          setMonth(month === row.key ? '' : row.key)
                          setDate('')
                        }}
                      >
                        {row.label}
                      </button>
                    ),
                })}
              />
            </Section>

            <Section title="Package-wise" hint="Click a package to filter the page.">
              <DataTable
                rows={packages}
                rowKey={(row) => row.key}
                emptyState="No clients in this range."
                columns={totalsColumns(
                  {
                    key: 'package',
                    title: 'Package',
                    render: (row) => (
                      <button
                        type="button"
                        className={`${linkButton}${packageName === row.key ? ' underline' : ''}`}
                        onClick={() => setPackageName(packageName === row.key ? '' : row.key)}
                      >
                        {row.label}
                      </button>
                    ),
                  },
                  totals.value,
                )}
              />
            </Section>
          </div>

          <Section title="Date-wise" hint={`${dateLabel} by day. Click a date to list its clients below.`}>
            <DataTable
              rows={datePaged.rows}
              rowKey={(row) => row.key}
              emptyState="No clients in this range."
              columns={totalsColumns({
                key: 'date',
                title: dateLabel,
                render: (row) =>
                  row.key === NO_DATE ? (
                    row.label
                  ) : (
                    <button
                      type="button"
                      className={`${linkButton}${date === row.key ? ' underline' : ''}`}
                      onClick={() => setDate(date === row.key ? '' : row.key)}
                    >
                      {formatDate(row.key)}
                    </button>
                  ),
              })}
            />
            <TablePagination {...datePaged.pagination} />
          </Section>

          <Section
            title="Client details"
            hint={
              date
                ? `Clients with ${dateLabel.toLowerCase()} ${formatDate(date)}`
                : month
                  ? `Clients in ${monthLabel(month)}`
                  : 'Every client in the filters above'
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                {date && (
                  <button
                    type="button"
                    onClick={() => setDate('')}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                  >
                    {formatDate(date)} <X className="w-3 h-3" />
                  </button>
                )}
                <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, package…" ariaLabel="Search clients" />
              </div>
            }
          >
            <DataTable
              rows={clientPaged.rows}
              rowKey={(row) => String(row.customerId)}
              emptyState="No clients match these filters."
              columns={clientColumns}
            />
            <TablePagination {...clientPaged.pagination} />
          </Section>
        </div>
      )}
    </div>
  )
}
