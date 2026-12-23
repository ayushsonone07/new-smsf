import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, MessagesSquare, PhoneCall, PhoneOutgoing, Target, UserPlus } from 'lucide-react'
import { fetchMyLeads } from '../../../api/my-leads.api'
import { fetchMyMonth } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { add, groupBy, known, rangeText, shortRupees, talkTime, trend } from '../utils/pipeline'
import { percent, rupees, share } from '../utils/salesReports'
import { CallNow } from './CallNow'
import { DayBars, Funnels, OutcomeDonut } from './charts'
import { useSalesPages, usePipeline } from './data'
import { MeetingList } from './MeetingList'
import { Card, KpiTile, Page, RangePicker, Waiting, useRange } from './parts'

const greeting = (hour: number) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')

/** An agent's own work: what to do now first, then how it went. */
export function SalesAgentDashboard() {
  const range = useRange()
  const { data, view, filter, error, refetch, isPlaceholderData } = usePipeline(range)
  const { user, go } = useSalesPages()
  const { data: month } = useQuery({ queryKey: ['my-leads', 'month'], queryFn: fetchMyMonth })
  // The agent's own number, which Airtel rings first.
  const { data: mine } = useQuery({ queryKey: ['my-leads', 'list', 'TODAY', '', 0], queryFn: () => fetchMyLeads({ view: 'TODAY', search: '', page: 0 }) })

  const now = new Date()
  const me = data?.people.find((person) => person.email === user?.email?.trim().toLowerCase()) ?? data?.people[0]
  const name = (me?.name ?? user?.name ?? '').split(' ')[0]
  const title = `${greeting(now.getHours())}${name && !name.includes('@') ? `, ${name}` : ''}`
  const meta = [
    me?.office && `${me.office} office`,
    now.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
    rangeText(range.range, range.dates),
  ].filter(Boolean).join('. ')
  if (!data || !view) {
    return (
      <Page title={title} meta={meta} actions={<RangePicker value={range} />}>
        <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
      </Page>
    )
  }
  const { cells } = view
  const all = add(cells)
  const fresh = add(cells.filter((cell) => cell.status === 'PENDING')).now
  const meetings = add(cells.filter((cell) => cell.status === 'MEETING_SCHEDULED_AT'))
  const points = trend(view.days, data.byWeek, range.dates)

  return (
    <Page title={title} meta={meta} loading={isPlaceholderData} actions={<RangePicker value={range} />}>
      <div className="sp-kpis">
        <KpiTile icon={<PhoneOutgoing size={19} />} tone="amber" label="Calls due" value={fmt(all.late + all.today)} red={all.late > 0}
          note={all.late ? `${fmt(all.late)} are late` : 'None are late'} onClick={() => go('manage-leads')} />
        <KpiTile icon={<UserPlus size={19} />} tone="red" label="New leads" value={fmt(fresh)} note="Not called yet" onClick={() => go('manage-leads')} />
        <KpiTile icon={<PhoneCall size={19} />} tone="blue" label="My calls" value={known(me?.calls)}
          note={me?.calls ? `${known(me.answered)} answered, ${talkTime(me.talkMs)}` : 'Through Airtel, in this period'} onClick={() => go('airtel-calls')} />
        <KpiTile icon={<MessagesSquare size={19} />} tone="blue" label="Meetings done" value={fmt(all.meetings)}
          note={`${fmt(meetings.now - meetings.late)} coming up`} onClick={() => go('sales-meetings')} />
        <KpiTile icon={<BadgeCheck size={19} />} tone="green" label="Sales won" value={fmt(all.sales)} note={all.revenue ? rupees(all.revenue) : 'In this period'} />
        <KpiTile icon={<Target size={19} />} tone="green" label="Target this month"
          value={month?.target ? percent(share(month.revenue, month.target)) : month ? shortRupees(month.revenue) : '–'}
          note={month?.target ? `${rupees(month.revenue)} of ${rupees(month.target)}` : month ? 'Sold. No target is set.' : ''} onClick={() => go('my-target')} />
      </div>
      <div className="sp-grid">
        <CallNow own className="sp-8" filter={filter} myPhone={mine?.myPhone} counts={{ fresh, late: all.late, today: all.today }} />
        <MeetingList className="sp-4" dates={range.dates} ready={range.ready} filter={filter} onAll={() => go('sales-meetings')} />
        <Card className="sp-5" title="What happened to my leads" note={`${fmt(all.came)} leads that came in this period`}><OutcomeDonut cells={cells} /></Card>
        <Card className="sp-7" title="My sales over time" note={`Value of sales won, by ${data.byWeek ? 'week' : 'day'}`}>
          <DayBars points={points} byWeek={data.byWeek} color="#16A34A" value={(index) => points[index].revenue} format={shortRupees} />
        </Card>
        <Card title="My funnel by lead type" note="From lead to sale"><Funnels groups={groupBy(cells, 'type', data.people)} /></Card>
      </div>
    </Page>
  )
}
