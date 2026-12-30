import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Copy, Download } from 'lucide-react'
import type { AuditPoint } from '../../../api/sales-audit.api'
import { fetchSalesReport } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { WideOnly } from '../../../components/ui/WideOnly'
import { STATUS_LABEL } from '../utils/myLeads'
import { downloadCsv } from '../utils/leadImport'
import { add, groupBy, officesOf, personRows, toTable, workOf, type Group } from '../utils/pipeline'
import { average, rupees, share, totalsByName } from '../utils/salesReports'
import { withStatusNames } from '../components/StatusNames'
import { useAuditPoints, usePipeline } from './data'
import { Filters } from './Filters'
import { Card, Page, RangePicker, Table, Tabs, Waiting, useRange, type Col } from './parts'

type Tab = 'summary' | 'agent' | 'type' | 'funnel' | 'office' | 'status' | 'package' | 'points'

/** Numbers stay numbers, so that Excel can add them up. */
interface Report {
  head: string[]
  rows: Array<Array<string | number>>
  /** Columns shown as rupees or percent. */
  money?: number[]
  rate?: number[]
  /** Columns with words. */
  text?: number[]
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

const listed = (points: AuditPoint[]) => points.map((point) => `${point.title} (${point.count})`).join('; ')

/** Every number of the period as a table that can be copied or downloaded. */
export const SalesReportsPage = withStatusNames(function SalesReportsPage() {
  const range = useRange()
  const [tab, setTab] = useState<Tab>('summary')
  const [copied, setCopied] = useState('')
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData, months, steps } = usePipeline(range)
  const points = useAuditPoints(range)
  const packages = useQuery({
    queryKey: ['sales-reports', 'report', { ...range.dates, leadType: filter.type, city: filter.office, manager: filter.leader, group: filter.group, category: filter.category }],
    queryFn: () => fetchSalesReport({ ...range.dates, leadType: filter.type, city: filter.office, manager: filter.leader, group: filter.group, category: filter.category }),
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
    if (tab === 'points') {
      if (!points.data) return null
      const shown = new Map(people.map((person) => [person.email, person]))
      return {
        head: ['Person', 'Office', 'Good points', 'Bad points', 'What to say instead', 'Score', 'Company info told %', 'Calls audited', 'Meetings audited', 'Mistakes', 'Mails sent'],
        rows: points.data.filter((row) => shown.has(row.agentEmail)).map((row) => [
          shown.get(row.agentEmail)!.name, shown.get(row.agentEmail)!.office ?? '', listed(row.good), listed(row.bad),
          row.bad.map((point) => point.advice).filter(Boolean).slice(0, 2).join(' '),
          row.score ?? '', row.coverage ?? '', row.calls, row.meetings, row.mistakes, row.warnings,
        ]),
        rate: [6],
        text: [1, 2, 3, 4],
      }
    }
    // The others show how far the leads got.
    if (!steps.ready) return null
    if (tab === 'agent') {
      return {
        head: ['Person', 'Office', 'Leads came', 'Pending', 'In progress', 'Called', 'Talked', 'Meetings done', 'Sales won', 'Sale value', 'Payment came', 'Payment to come', 'Target', 'Airtel calls', 'Talk minutes', 'Leads now', 'Late now', 'Call audit'],
        rows: personRows(cells, people, months).sort((a, b) => b.came - a.came).map((row) => ({ ...row, ...workOf(cells.filter((cell) => cell.agent === row.email)) })).map((row) => [
          row.name, row.office ?? '', row.came, row.pending, row.working, row.called, row.talked, row.meetings, row.sales, row.revenue, row.received, row.due, row.goal ?? '', row.calls ?? '', row.talkMs === undefined ? '' : Math.round(row.talkMs / 60_000), row.now, row.late, row.auditScore ?? '',
        ]),
        money: [9, 10, 11, 12],
        text: [1],
      }
    }
    if (tab === 'summary') {
      const all = add(cells)
      return {
        head: ['Number', 'Value'],
        rows: [
          ['Leads that came', all.came], ['Of them called', all.called], ['Of them talked', all.talked], ['Of them with a meeting', all.met],
          ['Of them became a sale', all.won], ['Meetings done in the period', all.meetings], ['Sales won in the period', all.sales],
          ['Sale value in the period (₹)', all.revenue], ['Payment that came (₹)', all.received], ['Payment still to come (₹)', all.due], ['Sales without an amount', all.sales - all.priced], ['Average for one sale (₹)', Math.round(average(all.revenue, all.priced) ?? 0)],
          ['Late follow-ups now', all.late], ['Due today', all.today],
        ],
      }
    }
    return byGroup({ type: 'Lead type', funnel: 'Funnel type', office: 'Office' }[tab], groupBy(cells, tab, data.people))
  }, [data, view, tab, packages.data, filter.agent, months, steps.ready, points.data])

  const cols = useMemo<Array<Col<Array<string | number>>>>(() => (report?.head ?? []).map((label, index) => ({
    key: label, label, num: index > 0 && !report?.text?.includes(index),
    sort: (row) => (row[index] === '' ? null : row[index]),
    cell: (row) => {
      const value = row[index]
      if (index === 0) return <b>{value}</b>
      if (typeof value === 'string') return report?.text?.includes(index) && index > 1 ? <div className="sp-text">{value || '–'}</div> : value || '–'
      return report?.money?.includes(index) ? rupees(value) : report?.rate?.includes(index) ? `${value}%` : fmt(value)
    },
  })), [report])

  const failed = tab === 'package' ? packages.error ?? error : tab === 'points' ? points.error ?? error : error ?? steps.error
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
    <Page filters={data && <Filters data={data} filter={filter} onChange={setFilter} />} loading={isPlaceholderData || (tab === 'package' && packages.isPlaceholderData)}
      actions={(
        <>
          <RangePicker value={range} />
          <button type="button" className="sp-btn" title="Copy the table" aria-label="Copy table" disabled={!report} onClick={() => void copy()}><Copy size={15} /><span>Copy</span></button>
          <button type="button" className="sp-btn" title="Download" aria-label="Download" disabled={!report} onClick={() => downloadCsv(name, [report!.head, ...report!.rows])}><Download size={15} /><span>Download</span></button>
        </>
      )}
    >
      <Tabs<Tab> label="Reports" value={tab} onChange={(next) => { setTab(next); setCopied('') }} tabs={[
        { value: 'summary', label: 'Summary' }, { value: 'agent', label: 'By person' }, { value: 'points', label: 'Good and bad points' }, { value: 'type', label: 'By lead type' }, { value: 'funnel', label: 'By funnel type' },
        ...(data && officesOf(data.people).length ? [{ value: 'office' as const, label: 'By office' }] : []), { value: 'status', label: 'By status' }, { value: 'package', label: 'By package' },
      ]} />
      {copied && <p role="status" className="sp-tools">{copied}</p>}
      <WideOnly key={tab} wide={(report?.head.length ?? 0) > 5}><Card>
        {!report ? <Waiting error={failed} onRetry={() => { void refetch(); if (tab === 'package') void packages.refetch(); else if (tab === 'points') void points.refetch(); else steps.retry() }} />
          : <Table key={tab} rows={report.rows} cols={cols} rowKey={(row) => String(row[0]) + String(row[1])} pageSize={25}
            empty={tab === 'points' ? 'No call or meeting was audited in these dates' : undefined}
            hint={tab === 'points' ? 'Waiting for data: a recorded call, or a meeting transcript added to a lead, is checked and then counted here.' : undefined} />}
        {tab === 'points' && (filter.type || filter.funnel || filter.group || filter.category) && <p className="sp-pager">The audits are not counted by lead type or funnel, so those filters do not change this table.</p>}
        {tab === 'package' && filter.funnel && <p className="sp-pager">Packages are not counted by funnel type, so that filter does not change this table.</p>}
      </Card></WideOnly>
    </Page>
  )
})
