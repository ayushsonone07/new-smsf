import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, Clock, MessagesSquare, PhoneCall, PhoneOutgoing, Target, UserPlus } from 'lucide-react'
import { fetchMyLeads } from '../../../api/my-leads.api'
import { fetchMyMonth } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { add, averageTalk, groupBy, known, knownTalk, shortRupees, trend as trendPoints, withoutAmount } from '../utils/pipeline'
import { percent, rupees, share } from '../utils/salesReports'
import { CallNow } from './CallNow'
import { DayBars, Funnels, OutcomeDonut } from './charts'
import { useSalesPages, usePipeline } from './data'
import { FollowUpLine } from './FollowUps'
import { MeetingList } from './MeetingList'
import { Card, KpiTile, Page, Part, RangePicker, Waiting, useRange } from './parts'

/** An agent's own work: what to do now first, then how it went. */
export function SalesAgentDashboard() {
  const range = useRange()
  const { data, view, filter, error, refetch, isPlaceholderData, steps, trend } = usePipeline(range, { trend: true })
  const { user, go } = useSalesPages()
  const { data: month } = useQuery({ queryKey: ['my-leads', 'month'], queryFn: fetchMyMonth })
  // The agent's own number, which Airtel rings first.
  const { data: mine } = useQuery({ queryKey: ['my-leads', 'list', 'TODAY', '', 0], queryFn: () => fetchMyLeads({ view: 'TODAY', search: '', page: 0 }) })

  const me = data?.people.find((person) => person.email === user?.email?.trim().toLowerCase()) ?? data?.people[0]
  if (!data || !view) {
    return (
      <Page actions={<RangePicker value={range} />}>
        <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
      </Page>
    )
  }
  const { cells } = view
  const all = add(cells)
  const fresh = add(cells.filter((cell) => cell.status === 'PENDING')).now
  const meetings = add(cells.filter((cell) => cell.status === 'MEETING_SCHEDULED_AT'))
  const points = trendPoints(view.days, data.byWeek, range.dates)

  return (
    <Page loading={isPlaceholderData} actions={<RangePicker value={range} />}>
      <FollowUpLine />
      <div className="sp-kpis" style={{ ['--n' as string]: 7 }}>
        <KpiTile icon={<PhoneOutgoing size={19} />} tone="amber" label="Calls due" value={fmt(all.late + all.today)} red={all.late > 0}
          note={all.late ? `${fmt(all.late)} are late` : 'None are late'} onClick={() => go('manage-leads')} />
        <KpiTile icon={<UserPlus size={19} />} tone="red" label="New leads" value={fmt(fresh)} note="Not called yet" onClick={() => go('manage-leads')} />
        <KpiTile icon={<PhoneCall size={19} />} tone="blue" label="My calls" value={known(me?.calls)}
          note={me?.calls ? `${known(me.answered)} answered` : 'Through Airtel, in this period'} onClick={() => go('airtel-calls')} />
        <KpiTile icon={<Clock size={19} />} tone="blue" label="My talk time" value={knownTalk(me?.talkMs)}
          note={me?.answered ? `${averageTalk(me.talkMs, me.answered)} for a call` : 'Time on answered calls'} onClick={() => go('airtel-calls')} />
        <KpiTile icon={<MessagesSquare size={19} />} tone="blue" label="Meetings" value={fmt(all.meetings)}
          note={`${fmt(meetings.now - meetings.late)} coming up`} onClick={() => go('sales-meetings')} />
        <KpiTile icon={<BadgeCheck size={19} />} tone="green" label="Sales won" value={fmt(all.sales)} note={[all.revenue ? rupees(all.revenue) : '', withoutAmount(all)].filter(Boolean).join(', ') || 'In this period'} />
        <KpiTile icon={<Target size={19} />} tone="green" label="Target"
          value={month?.target ? percent(share(month.revenue, month.target)) : month ? shortRupees(month.revenue) : '–'}
          note={month?.target ? `${rupees(month.revenue)} of ${rupees(month.target)}` : month ? 'Sold. No target is set.' : ''} onClick={() => go('my-target')} />
      </div>
      <div className="sp-grid">
        <CallNow own className="sp-8" filter={filter} myPhone={mine?.myPhone} counts={{ fresh, late: all.late, today: all.today }} />
        <MeetingList className="sp-4" dates={range.dates} ready={range.ready} filter={filter} onAll={() => go('sales-meetings')} />
        <Card className="sp-5" title="What happened to my leads" note={`${fmt(all.came)} leads that came in this period`}><Part state={steps}><OutcomeDonut cells={cells} /></Part></Card>
        <Card className="sp-7" title="My sales over time" note={`Value of sales won, by ${data.byWeek ? 'week' : 'day'}`}>
          <Part state={trend}><DayBars points={points} byWeek={data.byWeek} color="#16A34A" value={(index) => points[index].revenue} format={shortRupees} /></Part>
        </Card>
        <Card title="My funnel by lead type" note="From lead to sale"><Part state={steps}><Funnels groups={groupBy(cells, 'type', data.people)} /></Part></Card>
      </div>
    </Page>
  )
}
