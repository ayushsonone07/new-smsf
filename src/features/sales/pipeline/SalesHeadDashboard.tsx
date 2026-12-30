import { useCallback, useMemo, useState } from 'react'
import {
  BadgeCheck, ChevronRight, Clock, Hourglass, IndianRupee, MapPin, MessagesSquare, PhoneOff, Table2, Target, Users, Workflow,
} from 'lucide-react'
import { fmt } from '../../../components/dash/format'
import {
  add, averageTalk, callsOf, expected, groupBy, type GroupBy, known, knownTalk, NO_OFFICE, officesOf, personRows, shortRupees, trend as trendPoints, withoutAmount,
} from '../utils/pipeline'
import { average, percent, rupees, share } from '../utils/salesReports'
import { CallNow } from './CallNow'
import { Band, DayBars, FlowChart, FlowTable, Funnels } from './charts'
import { useSalesPages, usePipeline } from './data'
import { Filters } from './Filters'
import { FollowUpCard } from './FollowUps'
import { MeetingList } from './MeetingList'
import { Card, Empty, KpiTile, Meter, Page, Part, RangePicker, Seg, Waiting, useRange } from './parts'
import { RecentCalls } from './RecentCalls'
import { TargetDialog } from './TargetDialog'
import { TeamTable } from './TeamTable'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const plural = (count: number, one: string) => `${fmt(count)} ${one}${count === 1 ? '' : 's'}`

/** The whole department for a head or admin, the own team for a manager. */
export function SalesHeadDashboard() {
  const range = useRange()
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData, months, steps, trend } = usePipeline(range, { trend: true })
  const { go, isHead } = useSalesPages()
  const [table, setTable] = useState(false)
  const [by, setBy] = useState<GroupBy>('type')
  const [targets, setTargets] = useState(false)
  const cells = view?.cells
  const rows = useMemo(() => (view ? personRows(view.cells, view.people, months) : []), [view, months])
  const onPerson = useCallback((agent: string) => {
    setFilter((old) => ({ ...old, agent: old.agent === agent ? '' : agent }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [setFilter])

  if (!data || !cells || !view) {
    return (
      <Page actions={<RangePicker value={range} />}>
        <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
      </Page>
    )
  }

  const all = add(cells)
  const status = (name: string) => add(cells.filter((cell) => cell.status === name))
  const fresh = status('PENDING').now
  const meetings = status('MEETING_SCHEDULED_AT')
  const unassigned = add(data.cells.filter((cell) => cell.agent === '' && cell.status === 'PENDING')).now
  // A lead target is for the whole department.
  const wanted = filter.office || filter.leader || filter.agent || filter.funnel || filter.group || filter.category || data.scope !== 'ALL'
    ? []
    : expected(cells, data.targets.filter((row) => !filter.type || row.leadType === filter.type), months)
  const goal = wanted.reduce((sum, row) => sum + (row.goal ?? 0), 0)
  const offices = officesOf(view.people)
  const calls = callsOf(view.people)
  const officeNumbers = new Map(groupBy(cells, 'office', data.people).map((group) => [group.key, group]))
  const open = all.now - status('DONE').now - status('NOT_INTERESTED').now
  const path = [
    ['Leads came', all.came], ['Called', all.called], ['Talked', all.talked], ['Meeting', all.met], ['Sale won', all.won],
  ] as const
  const points = trendPoints(view.days, data.byWeek, range.dates)
  const weekdays = DAYS.map((_, index) =>
    points.filter((point) => (new Date(`${point.day}T00:00:00`).getDay() + 6) % 7 === index).reduce((sum, point) => sum + point.came, 0))
  const most = Math.max(...weekdays, 1)
  const todo = [
    { count: unassigned, label: 'New leads not given to anyone', to: 'manage-leads' },
    { count: all.late, label: 'Late follow-ups', to: 'follow-ups' },
    { count: fresh, label: 'Leads nobody has called', to: 'manage-leads' },
    { count: meetings.late, label: 'Meetings without a result', to: 'sales-meetings' },
    { count: all.unpaid, label: 'Sales with payment still to come', to: 'team-performance' },
  ].filter((row) => row.count > 0)

  return (
    <Page loading={isPlaceholderData} filters={<Filters data={data} filter={filter} onChange={setFilter} />} actions={<RangePicker value={range} />}>
      <section className="sp-hero">
        <h2>{plural(all.came, 'lead')} came, {plural(all.sales, 'sale')} won, {fmt(open)} open now.</h2>
        <p>The band follows only the leads that came in this period{data.scope === 'TEAM' ? ', of you and your team' : ''}.</p>
        <Part state={steps}><ul className="sp-hero__steps">
          {path.map(([label, value], index) => (
            <li key={label}>{label}<b>{fmt(value)}</b>{index === 0 ? '100%' : `${Math.round(share(value, path[index - 1][1]))}% of the step before`}</li>
          ))}
        </ul>
        {all.came > 0 && <Band counts={path.map(([, value]) => value)} />}</Part>
      </section>

      <div className="sp-kpis" style={{ ['--n' as string]: 7 }}>
        <KpiTile icon={<Users size={19} />} tone="blue" label="Leads came" value={fmt(all.came)}
          note={goal ? all.came >= goal ? `Target ${fmt(goal)} reached` : `Target ${fmt(goal)}` : 'In this period'} />
        <KpiTile icon={<PhoneOff size={19} />} tone="red" label="Not called" value={fmt(fresh)} note="As of now" />
        <KpiTile icon={<Clock size={19} />} tone="blue" label="Talk time" value={knownTalk(calls?.talkMs)}
          note={calls ? `${averageTalk(calls.talkMs, calls.answered)} for a call` : 'Airtel calls in this period'} onClick={() => go('airtel-calls')} />
        <KpiTile icon={<Hourglass size={19} />} tone="amber" label="Late" value={fmt(all.late)} note={`${fmt(all.today)} more due today`} onClick={() => go('follow-ups')} />
        <KpiTile icon={<MessagesSquare size={19} />} tone="blue" label="Meetings" value={fmt(all.meetings)}
          note={`${fmt(meetings.now - meetings.late)} coming up`} onClick={() => go('sales-meetings')} />
        <KpiTile icon={<BadgeCheck size={19} />} tone="green" label="Sales won" value={fmt(all.sales)} note="In this period" />
        <KpiTile icon={<IndianRupee size={19} />} tone="green" label="Sale value" value={shortRupees(all.revenue)}
          note={withoutAmount(all) || (all.priced ? `${rupees(average(all.revenue, all.priced))} for one sale` : 'In this period')} red={all.sales > all.priced} />
      </div>

      <div className="sp-grid">
        <FollowUpCard />
        <Card className="sp-6" title="Leads that came" note={`By ${data.byWeek ? 'week' : 'day'}`}>
          <Part state={trend}><DayBars points={points} byWeek={data.byWeek} color="#2563EB" value={(index) => points[index].came} format={fmt} /></Part>
        </Card>
        <Card className="sp-6" title="Sale value" note={`Sales won, by ${data.byWeek ? 'week' : 'day'}`}>
          <Part state={trend}><DayBars points={points} byWeek={data.byWeek} color="#16A34A" value={(index) => points[index].revenue} format={shortRupees} /></Part>
        </Card>
        <Card
          className="sp-8" title="Which leads came, and what happened" note={`${fmt(all.came)} leads that came in this period, and where they are now.`}
          aside={(
            <button type="button" className="sp-toggle" aria-pressed={table} onClick={() => setTable(!table)}>
              {table ? <Workflow size={15} /> : <Table2 size={15} />}{table ? 'Chart' : 'Table'}
            </button>
          )}
        >
          <Part state={steps}>{table ? <FlowTable cells={cells} /> : <FlowChart cells={cells} />}</Part>
        </Card>
        <Card className="sp-4" title="Do this now" note="As of now, not only for these dates">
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
        <Card
          className="sp-7" title="Expected and came" note="For each lead type"
          aside={data.scope === 'ALL' && isHead && (
            <button type="button" className="sp-btn" onClick={() => setTargets(true)}><Target size={16} /> Set target</button>
          )}
        >
          {wanted.length === 0 ? <Empty title="Targets are for the whole department">Clear the filters to see them.</Empty> : (
            <div className="sp-expected">
              {wanted.slice(0, 7).map((row) => {
                const part = share(row.came, row.goal ?? Math.max(...wanted.map((other) => other.came), 1))
                return (
                  <div key={row.type}>
                    <div className="sp-expected__top"><b>{row.type}</b><span><b>{fmt(row.came)}</b>{row.goal ? ` of ${fmt(row.goal)}` : ''}</span></div>
                    <Meter label={row.type} value={part} />
                    <small className={row.goal && part < 100 ? 'is-late' : undefined}>
                      {!row.goal ? (months ? 'No target set' : 'Targets are for dates, not for all time')
                        : row.came >= row.goal ? `${fmt(row.came - row.goal)} more than expected, ${Math.round(part)}%`
                          : `${fmt(row.goal - row.came)} short, ${Math.round(part)}%`}
                    </small>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
        <Card className="sp-5" title="Days when leads come" note="Leads that came in this period">
          <Part state={trend}>{data.byWeek ? <Empty title="Choose 90 days or less">Longer dates are counted by week.</Empty> : (
            <ul className="sp-score">
              {DAYS.map((day, index) => (
                <li key={day} style={{ gridTemplateColumns: '90px minmax(0, 1fr) 48px' }}>
                  <span>{day}</span>
                  <span className="sp-meter" style={{ width: '100%', height: 10 }} aria-hidden="true"><i style={{ width: `${(weekdays[index] / most) * 100}%` }} /></span>
                  <b>{fmt(weekdays[index])}</b>
                </li>
              ))}
            </ul>
          )}</Part>
        </Card>

        <Card
          title="Where do we lose leads?" note="From lead to sale. Compare the same step in each funnel."
          aside={(
            <Seg<GroupBy> label="Compare by" value={by} onChange={setBy} options={[
              { value: 'type', label: 'Lead type' }, { value: 'funnel', label: 'Funnel type' },
              ...(offices.length ? [{ value: 'office' as const, label: 'Office' }] : []), { value: 'agent', label: 'Person' },
            ]} />
          )}
        >
          <Part state={steps}><Funnels key={by} groups={groupBy(cells, by, data.people)} /></Part>
        </Card>

        {offices.filter((office) => office.name !== NO_OFFICE || officeNumbers.get(office.name)?.came).map((office) => {
          const group = officeNumbers.get(office.name)
          const calls = callsOf(view.people.filter((person) => (person.office || NO_OFFICE) === office.name))
          return (
            <Card key={office.name} className="sp-6" title={<span className="sp-row"><MapPin size={16} />{office.name}</span>} note={`${fmt(office.people)} people`}>
              <div className="sp-office">
                <div><b>{fmt(group?.came)}</b><span>Leads</span></div>
                <div><b>{known(calls?.calls)}</b><span>Calls</span></div>
                <div><b>{knownTalk(calls?.talkMs)}</b><span>Talk time</span></div>
                <div><b>{fmt(group?.sales)}</b><span>Sales</span></div>
                <div><b>{shortRupees(group?.revenue ?? 0)}</b><span>Sale value</span></div>
                <div><b>{percent(share(group?.won ?? 0, group?.came))}</b><span>Leads to sale</span></div>
              </div>
            </Card>
          )
        })}

        <TeamTable rows={rows} onPerson={onPerson} />
        <CallNow key={JSON.stringify(filter)} className="sp-8" filter={filter} counts={{ fresh, late: all.late, today: all.today }} />
        <MeetingList className="sp-4" dates={range.dates} ready={range.ready} filter={filter} onAll={() => go('sales-meetings')} />
        <RecentCalls dates={range.dates} ready={range.ready} onAll={() => go('airtel-calls')} />
      </div>
      {targets && (
        <TargetDialog onClose={() => setTargets(false)}
          targets={expected(data.cells, data.targets, months).map((row) => ({ leadType: row.type, monthly: row.monthly }))} />
      )}
    </Page>
  )
}
