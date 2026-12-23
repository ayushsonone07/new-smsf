import { useCallback, useMemo, useState } from 'react'
import {
  BadgeCheck, ChevronRight, Hourglass, IndianRupee, MapPin, MessagesSquare, PhoneOff, Table2, Target, UserPlus, Users, Workflow,
} from 'lucide-react'
import { fmt } from '../../../components/dash/format'
import { add, expected, groupBy, type GroupBy, known, NO_OFFICE, officesOf, personRows, rangeText, shortRupees } from '../utils/pipeline'
import { average, percent, rupees, share } from '../utils/salesReports'
import { CallNow } from './CallNow'
import { FlowChart, FlowTable, Funnels } from './charts'
import { useSalesPages, usePipeline } from './data'
import { Filters } from './Filters'
import { MeetingList } from './MeetingList'
import { Card, Empty, KpiTile, Meter, Page, RangePicker, Seg, Waiting, useRange } from './parts'
import { RecentCalls } from './RecentCalls'
import { TargetDialog } from './TargetDialog'
import { TeamTable } from './TeamTable'

/** The whole department for a head or admin, the own team for a manager. */
export function SalesHeadDashboard() {
  const range = useRange()
  const { data, view, filter, setFilter, error, refetch, isPlaceholderData, months } = usePipeline(range)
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

  const meta = `${rangeText(range.range, range.dates)}${data?.scope === 'TEAM' ? '. You and your team' : ''}`
  if (!data || !cells || !view) {
    return (
      <Page title="Sales department" meta={meta} actions={<RangePicker value={range} />}>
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
  const wanted = filter.office || filter.agent || filter.funnel || data.scope !== 'ALL'
    ? []
    : expected(cells, data.targets.filter((row) => !filter.type || row.leadType === filter.type), months)
  const goal = wanted.reduce((sum, row) => sum + (row.goal ?? 0), 0)
  const offices = officesOf(view.people)
  const officeNumbers = new Map(groupBy(cells, 'office', data.people).map((group) => [group.key, group]))

  return (
    <Page title="Sales department" meta={meta} loading={isPlaceholderData} actions={<RangePicker value={range} />}>
      <Filters data={data} filter={filter} onChange={setFilter} />
      {unassigned > 0 && (
        <button type="button" className="sp-banner" onClick={() => go('manage-leads')}>
          <UserPlus size={17} /><span><b>{fmt(unassigned)} new {unassigned === 1 ? 'lead' : 'leads'}</b> not given to anyone</span><ChevronRight size={16} />
        </button>
      )}

      <div className="sp-kpis">
        <KpiTile icon={<Users size={19} />} tone="blue" label="Leads came" value={fmt(all.came)}
          note={goal ? all.came >= goal ? `Target ${fmt(goal)} reached` : `Target ${fmt(goal)}` : 'In this period'} />
        <KpiTile icon={<PhoneOff size={19} />} tone="red" label="Not called yet" value={fmt(fresh)} note="As of now" />
        <KpiTile icon={<Hourglass size={19} />} tone="amber" label="Late follow-ups" value={fmt(all.late)} note={`${fmt(all.today)} more due today`} />
        <KpiTile icon={<MessagesSquare size={19} />} tone="blue" label="Meetings done" value={fmt(all.meetings)}
          note={`${fmt(meetings.now - meetings.late)} coming up`} onClick={() => go('sales-meetings')} />
        <KpiTile icon={<BadgeCheck size={19} />} tone="green" label="Sales won" value={fmt(all.sales)} note="In this period" />
        <KpiTile icon={<IndianRupee size={19} />} tone="green" label="Sale value" value={shortRupees(all.revenue)}
          note={all.priced ? `${rupees(average(all.revenue, all.priced))} for one sale` : 'In this period'} />
      </div>

      <div className="sp-grid">
        <Card
          className="sp-8" title="Which leads came, and what happened" note={`${fmt(all.came)} leads that came in this period, and where they are now.`}
          aside={(
            <button type="button" className="sp-toggle" aria-pressed={table} onClick={() => setTable(!table)}>
              {table ? <Workflow size={15} /> : <Table2 size={15} />}{table ? 'Chart' : 'Table'}
            </button>
          )}
        >
          {table ? <FlowTable cells={cells} /> : <FlowChart cells={cells} />}
        </Card>
        <Card
          className="sp-4" title="Expected and came" note="For each lead type"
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

        <Card
          title="Where do we lose leads?" note="From lead to sale. Compare the same step in each funnel."
          aside={(
            <Seg<GroupBy> label="Compare by" value={by} onChange={setBy} options={[
              { value: 'type', label: 'Lead type' }, { value: 'funnel', label: 'Funnel type' },
              ...(offices.length ? [{ value: 'office' as const, label: 'Office' }] : []), { value: 'agent', label: 'Person' },
            ]} />
          )}
        >
          <Funnels key={by} groups={groupBy(cells, by, data.people)} />
        </Card>

        {offices.filter((office) => office.name !== NO_OFFICE || officeNumbers.get(office.name)?.came).map((office) => {
          const group = officeNumbers.get(office.name)
          const calls = view.people.filter((person) => (person.office || NO_OFFICE) === office.name)
            .reduce<number | undefined>((sum, person) => (person.calls === undefined ? sum : (sum ?? 0) + person.calls), undefined)
          return (
            <Card key={office.name} className="sp-6" title={<span className="sp-row"><MapPin size={16} />{office.name}</span>} note={`${fmt(office.people)} people`}>
              <div className="sp-office">
                <div><b>{fmt(group?.came)}</b><span>Leads</span></div>
                <div><b>{known(calls)}</b><span>Calls</span></div>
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
