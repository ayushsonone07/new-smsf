import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Copy, Download } from 'lucide-react'
import { fetchSalesReport } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { STATUS_LABEL } from '../utils/myLeads'
import { downloadCsv } from '../utils/leadImport'
import { add, groupBy, officesOf, personRows, rangeText, toTable, type Group } from '../utils/pipeline'
import { average, rupees, share, totalsByName } from '../utils/salesReports'
import { usePipeline } from './data'
import { Filters } from './Filters'
import { Card, Page, RangePicker, Table, Tabs, Waiting, useRange, type Col } from './parts'

type Tab = 'summary' | 'agent' | 'type' | 'funnel' | 'office' | 'status' | 'package'

/** Numbers stay numbers, so that Excel can add them up. */
interface Report {
  head: string[]
  rows: Array<Array<string | number>>
  /** Columns shown as rupees or percent. */
  money?: number[]
  rate?: number[]
}

const round = (value: number) => Math.round(value * 10) / 10

function byGroup(first: string, groups: Group[]): Report {
  return {
    head: [first, 'Leads came', 'Called', 'Talked', 'Meeting', 'Became a sale', 'Leads to sale %', 'Sales won', 'Sale value', 'Open and closed now', 'Late now'],
    rows: groups.map((row) => [
      row.name, row.came, row.called, row.talked, row.met, row.won, round(share(row.won, row.came)), row.sales, row.revenue, row.now, row.late,
    ]),
    money: [8],
    rate: [6],
  }
}

/** Every number of the period as a table that can be copied or downloaded. */
export function SalesReportsPage() {
  const range = useRange()
  const [tab, setTab] = useState<Tab>('summary')
  const [copied, setCopied] = useState('')
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData, months } = usePipeline(range)
  const packages = useQuery({
    queryKey: ['sales-reports', 'report', { ...range.dates, leadType: filter.type, city: filter.office }],
    queryFn: () => fetchSalesReport({ ...range.dates, leadType: filter.type, city: filter.office }),
    enabled: range.ready && tab === 'package',
    placeholderData: keepPreviousData,
  })

  const report = useMemo<Report | null>(() => {
    if (!data || !view) return null
    const { cells, people } = view
    if (tab === 'package') {
      if (!packages.data) return null
      const sales = packages.data.salesByPackage
      const agent = data.people.find((person) => person.email === filter.agent)?.name
      return {
        head: ['Package', 'Sales won', 'Sale value'],
        rows: totalsByName(agent ? sales.filter((sale) => sale.agent === agent) : sales).map((row) => [row.name, row.won, row.revenue]),
        money: [2],
      }
    }
    if (tab === 'status') {
      const total = add(cells)
      return {
        head: ['Status now', 'Leads that came in the period', 'Share %', 'All leads now', 'Late now'],
        rows: Object.entries(STATUS_LABEL).map(([status, label]) => {
          const sum = add(cells.filter((cell) => cell.status === status))
          return [label, sum.came, round(share(sum.came, total.came)), sum.now, sum.late]
        }),
        rate: [2],
      }
    }
    if (tab === 'agent') {
      return {
        head: ['Person', 'Office', 'Leads came', 'Called', 'Meetings done', 'Sales won', 'Sale value', 'Target', 'Airtel calls', 'Talk minutes', 'Leads now', 'Late now', 'Call audit'],
        rows: personRows(cells, people, months).sort((a, b) => b.came - a.came).map((row) => [
          row.name, row.office ?? '', row.came, row.called, row.meetings, row.sales, row.revenue, row.goal ?? '', row.calls ?? '', row.talkMs === undefined ? '' : Math.round(row.talkMs / 60_000), row.now, row.late, row.auditScore ?? '',
        ]),
        money: [6, 7],
      }
    }
    if (tab === 'summary') {
      const all = add(cells)
      return {
        head: ['Number', 'Value'],
        rows: [
          ['Leads that came', all.came], ['Of them called', all.called], ['Of them talked', all.talked], ['Of them with a meeting', all.met],
          ['Of them became a sale', all.won], ['Meetings done in the period', all.meetings], ['Sales won in the period', all.sales],
          ['Sale value in the period (₹)', all.revenue], ['Average for one sale (₹)', Math.round(average(all.revenue, all.priced) ?? 0)],
          ['Late follow-ups now', all.late], ['Due today', all.today],
        ],
      }
    }
    return byGroup({ type: 'Lead type', funnel: 'Funnel type', office: 'Office' }[tab], groupBy(cells, tab, data.people))
  }, [data, view, tab, packages.data, filter.agent, months])

  const cols = useMemo<Array<Col<Array<string | number>>>>(() => (report?.head ?? []).map((label, index) => ({
    key: label, label, num: index > 0 && !(tab === 'agent' && index === 1),
    sort: (row) => (row[index] === '' ? null : row[index]),
    cell: (row) => {
      const value = row[index]
      if (index === 0) return <b>{value}</b>
      if (typeof value === 'string') return value || '–'
      return report?.money?.includes(index) ? rupees(value) : report?.rate?.includes(index) ? `${value}%` : fmt(value)
    },
  })), [report, tab])

  const failed = tab === 'package' ? packages.error ?? error : error
  const name = `sales-${tab}-${range.dates.from ?? 'all'}${range.dates.to ? `-to-${range.dates.to}` : ''}.csv`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toTable([report!.head, ...report!.rows]))
      setCopied('Copied. Paste it in Excel or Sheets.')
    } catch {
      setCopied('The browser did not allow copying. Use Download.')
    }
  }
  return (
    <Page title="Reports" meta={rangeText(range.range, range.dates)} loading={isPlaceholderData || (tab === 'package' && packages.isPlaceholderData)}
      actions={(
        <>
          <RangePicker value={range} />
          <button type="button" className="sp-btn" disabled={!report} onClick={() => void copy()}><Copy size={16} /> Copy table</button>
          <button type="button" className="sp-btn" disabled={!report} onClick={() => downloadCsv(name, [report!.head, ...report!.rows])}><Download size={16} /> Download</button>
        </>
      )}
    >
      {data && <Filters data={data} filter={filter} onChange={setFilter} />}
      <Tabs<Tab> label="Reports" value={tab} onChange={(next) => { setTab(next); setCopied('') }} tabs={[
        { value: 'summary', label: 'Summary' }, { value: 'agent', label: 'By person' }, { value: 'type', label: 'By lead type' }, { value: 'funnel', label: 'By funnel type' },
        ...(data && officesOf(data.people).length ? [{ value: 'office' as const, label: 'By office' }] : []), { value: 'status', label: 'By status' }, { value: 'package', label: 'By package' },
      ]} />
      {copied && <p role="status" className="sp-tools">{copied}</p>}
      <Card>
        {!report ? <Waiting error={failed} onRetry={() => { void refetch(); void packages.refetch() }} />
          : <Table key={tab} rows={report.rows} cols={cols} rowKey={(row) => String(row[0]) + String(row[1])} pageSize={25} />}
        {tab === 'package' && filter.funnel && <p className="sp-pager">Packages are not counted by funnel type, so that filter does not change this table.</p>}
      </Card>
    </Page>
  )
}
