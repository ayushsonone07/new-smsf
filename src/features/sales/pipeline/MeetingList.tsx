import { useQuery } from '@tanstack/react-query'
import { CalendarClock, FileText } from 'lucide-react'
import { fetchSalesMeetings, type SalesMeeting } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { formatDue } from '../utils/myLeads'
import type { Dates, PipelineFilter } from '../utils/pipeline'
import { Badge, Card, Empty, StatusBadge, Waiting } from './parts'

const SHOWN = 6

export const meetingName = (meeting: SalesMeeting) => meeting.business || meeting.name || meeting.contact || 'Lead'

<<<<<<< HEAD
export function useMeetings(
  dates: Dates,
  ready: boolean,
  filter: Pick<PipelineFilter, 'office' | 'agent'>,
  limit?: number,
) {
  return useQuery({
    queryKey: ['sales-reports', 'meetings', dates, filter.office, filter.agent, limit ?? 'all'],
    queryFn: () => fetchSalesMeetings({ ...dates, office: filter.office, agent: filter.agent, limit }),
=======
export function useMeetings(dates: Dates, ready: boolean, filter: Pick<PipelineFilter, 'office' | 'agent'>, size?: number) {
  return useQuery({
    queryKey: ['sales-reports', 'meetings', dates, filter.office, filter.agent, size],
    queryFn: () => fetchSalesMeetings({ ...dates, office: filter.office, agent: filter.agent, size }),
>>>>>>> 9635b835ce26dab58552781be9ea236b853ba393
    enabled: ready,
  })
}

/** The next meetings, the ones without a result, and the last ones held. */
export function MeetingList({ dates, ready, filter, onAll, className }: {
  dates: Dates
  ready: boolean
  filter: Pick<PipelineFilter, 'office' | 'agent'>
  onAll: () => void
  className?: string
}) {
<<<<<<< HEAD
  const { data, error, refetch } = useMeetings(dates, ready, filter, 6)
=======
  const { data, error, refetch } = useMeetings(dates, ready, filter, SHOWN)
>>>>>>> 9635b835ce26dab58552781be9ea236b853ba393
  const rows = data
    ? [
        ...data.comingUp.slice(0, 3).map((meeting) => ({ meeting, badge: <Badge tone="blue">Coming up</Badge>, next: true })),
        ...data.waiting.slice(0, 3).map((meeting) => ({ meeting, badge: <Badge tone="red">No result</Badge>, next: true })),
        ...data.done.map((meeting) => ({ meeting, badge: meeting.result ? <StatusBadge status={meeting.result} /> : null, next: false })),
      ].slice(0, SHOWN)
    : []
  return (
    <Card
      title="Meetings"
      note={data && `${fmt(data.doneTotal)} done, ${fmt(data.comingUpTotal)} coming up, ${fmt(data.waitingTotal)} without a result`}
      className={className}
    >
      {!data ? <Waiting error={error} onRetry={() => void refetch()} />
        : rows.length === 0 ? <Empty title="No meetings">Fix one by setting a lead to Meeting.</Empty>
          : (
            <ul className="sp-list">
              {rows.map(({ meeting, badge, next }, index) => (
                <li key={`${meeting.leadId}-${index}`}>
                  <div className="sp-list__row">
                    <i className="sp-tile sp-tile--blue" aria-hidden="true">{next ? <CalendarClock size={17} /> : <FileText size={17} />}</i>
                    <div><b>{meetingName(meeting)}</b><small>{meeting.agent}{meeting.at ? `, ${formatDue(meeting.at)}` : ', no time set'}</small></div>
                    {badge}
                  </div>
                </li>
              ))}
            </ul>
          )}
      <button type="button" className="sp-toggle sp-link" style={{ margin: '8px auto 0' }} onClick={onAll}>See all meetings</button>
    </Card>
  )
}
