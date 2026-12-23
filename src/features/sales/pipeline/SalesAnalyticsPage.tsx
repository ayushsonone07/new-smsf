import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { fmt } from '../../../components/dash/format'
import { add, groupBy, officesOf, rangeText, shortRupees, trend, type GroupBy } from '../utils/pipeline'
import { percent, share } from '../utils/salesReports'
import { Band, DayBars, Funnels, OutcomeDonut } from './charts'
import { useSalesPages, usePipeline } from './data'
import { Filters } from './Filters'
import { Card, Empty, Page, RangePicker, Seg, Waiting, useRange } from './parts'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const plural = (count: number, one: string) => `${fmt(count)} ${one}${count === 1 ? '' : 's'}`

export function SalesAnalyticsPage() {
  const range = useRange()
  const [by, setBy] = useState<GroupBy>('type')
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData } = usePipeline(range)
  const { go } = useSalesPages()
  const meta = rangeText(range.range, range.dates)
  if (!data || !view) {
    return (
      <Page title="Analytics" meta={meta} actions={<RangePicker value={range} />}><Card><Waiting error={error} onRetry={() => void refetch()} /></Card></Page>
    )
  }
  const { cells } = view
  const all = add(cells)
  const count = (status: string) => add(cells.filter((cell) => cell.status === status))
  const open = all.now - count('DONE').now - count('NOT_INTERESTED').now
  const meetings = count('MEETING_SCHEDULED_AT')
  const steps = [
    ['Leads came', all.came], ['Called', all.called], ['Talked', all.talked], ['Meeting', all.met], ['Sale won', all.won],
  ] as const
  const points = trend(view.days, data.byWeek, range.dates)
  const weekdays = DAYS.map((_, index) =>
    points.filter((point) => (new Date(`${point.day}T00:00:00`).getDay() + 6) % 7 === index).reduce((sum, point) => sum + point.came, 0))
  const most = Math.max(...weekdays, 1)
  const todo = [
    { count: add(cells.filter((cell) => cell.agent === '' && cell.status === 'PENDING')).now, label: 'New leads not given to anyone', to: 'manage-leads' },
    { count: all.late, label: 'Late follow-ups', to: 'team-performance' },
    { count: count('PENDING').now, label: 'Leads nobody has called', to: 'dashboard' },
    { count: meetings.late, label: 'Meetings without a result', to: 'sales-meetings' },
  ].filter((row) => row.count > 0)

  return (
    <Page title="Analytics" meta={meta} loading={isPlaceholderData} actions={<RangePicker value={range} />}>
      <Filters data={data} filter={filter} onChange={setFilter} />
      <section className="sp-hero">
        <h2>{plural(all.came, 'lead')} came, {plural(all.sales, 'sale')} won, {fmt(open)} open now.</h2>
        <p>The band follows only the leads that came in this period.</p>
        <ul className="sp-hero__steps">
          {steps.map(([label, value], index) => (
            <li key={label}>{label}<b>{fmt(value)}</b>{index === 0 ? '100%' : `${Math.round(share(value, steps[index - 1][1]))}% of the step before`}</li>
          ))}
        </ul>
        {all.came > 0 && <Band counts={steps.map(([, value]) => value)} />}
      </section>
      <div className="sp-grid">
        <Card className="sp-6" title="Leads that came" note={`By ${data.byWeek ? 'week' : 'day'}`}>
          <DayBars points={points} byWeek={data.byWeek} color="#2563EB" value={(index) => points[index].came} format={fmt} />
        </Card>
        <Card className="sp-6" title="Sale value" note={`Sales won, by ${data.byWeek ? 'week' : 'day'}`}>
          <DayBars points={points} byWeek={data.byWeek} color="#16A34A" value={(index) => points[index].revenue} format={shortRupees} />
        </Card>
        <Card className="sp-3" title="Do this now" note="As of now, not only for these dates">
          {todo.length === 0 ? <Empty title="Nothing is waiting" /> : (
            <ul className="sp-list">
              {todo.map((row) => (
                <li key={row.label}>
                  <button type="button" className="sp-list__row" onClick={() => go(row.to)}>
                    <div><b>{row.label}</b></div><b className="is-late">{fmt(row.count)}</b><ChevronRight size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="sp-5" title="What happened to the leads" note="Leads that came in this period"><OutcomeDonut cells={cells} /></Card>
        <Card className="sp-4" title="Days when leads come" note="Leads that came in this period">
          {data.byWeek ? <Empty title="Choose 90 days or less">Longer dates are counted by week.</Empty> : (
            <ul className="sp-score">
              {DAYS.map((day, index) => (
                <li key={day} style={{ gridTemplateColumns: '90px minmax(0, 1fr) 48px' }}>
                  <span>{day}</span>
                  <span className="sp-meter" style={{ width: '100%', height: 10 }} aria-hidden="true"><i style={{ width: `${(weekdays[index] / most) * 100}%` }} /></span>
                  <b>{fmt(weekdays[index])}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card
          title="Compare the funnels" note={`Of all leads that came, ${percent(share(all.won, all.came))} became a sale.`}
          aside={(
            <Seg<GroupBy> label="Compare by" value={by} onChange={setBy} options={[
              { value: 'type', label: 'Lead type' }, { value: 'funnel', label: 'Funnel type' },
              ...(officesOf(view.people).length ? [{ value: 'office' as const, label: 'Office' }] : []), { value: 'agent', label: 'Person' },
            ]} />
          )}
        >
          <Funnels key={by} limit={8} groups={groupBy(cells, by, data.people)} />
        </Card>
      </div>
    </Page>
  )
}
