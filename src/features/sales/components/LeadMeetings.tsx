import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Loader2, MessageCircle, Video } from 'lucide-react'
import {
  cancelLeadMeeting,
  createLeadMeeting,
  fetchLeadMeetings,
  moveLeadMeeting,
  type LeadMeeting,
  type LeadMeetingsView,
  type MeetingPlan,
} from '../../../api/zoho-meetings.api'
import { meetingChat, minutesOf } from '../utils/leadMeetings'
import { formatDue, toServerTime } from '../utils/myLeads'
import { Badge } from '../pipeline/parts'
import { MeetingRecordings } from './MeetingRecordings'
import { usePoll } from '../../../app/realtime/usePoll'
import './Proposal.css'

const LENGTHS = [15, 30, 45, 60, 90, 120]
function PlanForm({ old, save, onClose }: {
  /** The meeting that gets another time. */
  old?: LeadMeeting
  save: (plan: MeetingPlan) => Promise<unknown>
  onClose: () => void
}) {
  const [at, setAt] = useState(old?.startsAt.slice(0, 16) ?? '')
  const [minutes, setMinutes] = useState(old ? minutesOf(old) : 30)
  const [remark, setRemark] = useState('')
  const saving = useMutation({
    mutationFn: () => save({ startsAt: toServerTime(at), minutes, remark: remark.trim() || undefined }),
    onSuccess: onClose,
  })
  return (
    <form className="meet-form" onSubmit={(event) => { event.preventDefault(); saving.mutate() }}>
      <label>Day and time<input type="datetime-local" required value={at} onChange={(event) => setAt(event.target.value)} /></label>
      <label>Length
        <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
          {[...new Set([...LENGTHS, minutes])].sort((a, b) => a - b).map((length) => <option key={length} value={length}>{length} minutes</option>)}
        </select>
      </label>
      <label className="is-wide">Remark (optional)<input type="text" maxLength={2000} value={remark} onChange={(event) => setRemark(event.target.value)} /></label>
      <div className="sp-row is-wide">
        <button type="submit" className="sp-btn is-primary" disabled={saving.isPending}>
          {saving.isPending && <Loader2 size={16} className="animate-spin" />} {old ? 'Save new time' : 'Create meeting'}
        </button>
        <button type="button" className="sp-btn" disabled={saving.isPending} onClick={onClose}>Back</button>
      </div>
      {saving.error && <p role="alert" className="pay-note is-bad is-wide">{saving.error.message}</p>}
    </form>
  )
}

function CopyButton({ link }: { link: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button" className="sp-btn"
      onClick={() => void navigator.clipboard.writeText(link).then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      })}
    >
      {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy link'}
    </button>
  )
}

/** The time, twice a minute: the buttons depend on it. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** The Zoho meetings of one lead. A meeting belongs to this lead by Zoho's own number, so nothing gets mixed up. */
export function LeadMeetings({ leadId, contact, name, closed = false, onPlanned }: {
  leadId: string
  contact?: string | null
  name?: string | null
  /** The sale is won: nothing new is planned. */
  closed?: boolean
  /** The server has put the lead on "meeting" with this date. */
  onPlanned?: (plan: MeetingPlan) => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<'new' | 'move' | 'cancel' | null>(null)
  const key = ['my-leads', 'meetings', leadId]
  const now = useNow()
  const { data, error } = useQuery({
    queryKey: key,
    queryFn: () => fetchLeadMeetings(leadId),
    refetchInterval: usePoll(60_000),
    retry: false,
  })
  const keep = (view: LeadMeetingsView, plan?: MeetingPlan) => {
    queryClient.setQueryData(key, view)
    // The answer is the new list already; the history and the lists of leads are not.
    void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === 'my-leads' && queryKey[1] !== 'meetings' })
    if (plan) onPlanned?.(plan)
  }
  const cancel = useMutation({
    mutationFn: async (id: number) => keep(await cancelLeadMeeting(leadId, id)),
    onSuccess: () => setForm(null),
  })
  if (error) return <p role="alert" className="pay-note is-bad">{error.message}</p>
  if (!data) return <p className="pay-note">Loading...</p>

  const open = data.meetings.find((meeting) => meeting.status === 'PLANNED' && Date.parse(meeting.endsAt) > now)
  const others = data.meetings.filter((meeting) => meeting !== open)
  const mayChange = data.mine && data.ready && !closed
  const chat = open && meetingChat(contact, name, open)
  return (
    <div className="pay">
      {!data.ready && <p className="pay-note">Zoho Meeting is not connected yet. The admin can connect it in Settings.</p>}
      {open && (
        <div className="pay-link">
          <div className="sp-row">
            <Badge tone={Date.parse(open.startsAt) <= now ? 'green' : 'blue'}>{Date.parse(open.startsAt) <= now ? 'Now' : 'Coming up'}</Badge>
            <b>{formatDue(open.startsAt)}</b>
            <span className="pay-note">{minutesOf(open)} minutes · {open.agentEmail}</span>
          </div>
          {form === 'move' ? (
            <PlanForm old={open} onClose={() => setForm(null)} save={async (plan) => keep(await moveLeadMeeting(leadId, open.id, plan), plan)} />
          ) : form === 'cancel' ? (
            <div className="sp-row">
              <span>Cancel this meeting? Tell the customer yourself.</span>
              <button type="button" className="sp-btn is-danger" disabled={cancel.isPending} onClick={() => cancel.mutate(open.id)}>
                {cancel.isPending && <Loader2 size={16} className="animate-spin" />} Yes, cancel
              </button>
              <button type="button" className="sp-btn" disabled={cancel.isPending} onClick={() => setForm(null)}>No</button>
              {cancel.error && <span role="alert" className="pay-note is-bad">{cancel.error.message}</span>}
            </div>
          ) : (
            <>
              <div className="sp-row">
                {open.startLink && <a className="sp-btn is-primary" href={open.startLink} target="_blank" rel="noopener noreferrer"><Video size={16} /> Start</a>}
                {chat && <a className="sp-btn" href={chat} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> Send on WhatsApp</a>}
                <CopyButton link={open.joinLink} />
                {mayChange && <button type="button" className="sp-btn" onClick={() => setForm('move')}>Change time</button>}
                {mayChange && <button type="button" className="sp-btn" onClick={() => { cancel.reset(); setForm('cancel') }}>Cancel</button>}
              </div>
              {open.startLink && <p className="pay-note">Always start from here. The link you copy or send is for the customer.</p>}
            </>
          )}
        </div>
      )}
      {!open && mayChange && (form === 'new'
        ? <PlanForm onClose={() => setForm(null)} save={async (plan) => keep(await createLeadMeeting(leadId, plan), plan)} />
        : <div className="sp-row"><button type="button" className="sp-btn is-primary" onClick={() => setForm('new')}><Video size={16} /> Create Zoho meeting</button></div>)}
      {!open && data.meetings.length === 0 && !mayChange && data.ready && <p className="pay-note">No meeting was made with this lead.</p>}
      {others.length > 0 && (
        <ul className="calls">
          {others.map((meeting) => (
            <li key={meeting.id} className="calls-line">
              <span>{formatDue(meeting.startsAt)}</span>
              <span className="calls-none">{minutesOf(meeting)} minutes · {meeting.agentEmail}</span>
              <span className="calls-end"><Badge tone="grey">{meeting.status === 'CANCELLED' ? 'Cancelled' : 'Over'}</Badge></span>
              {meeting.recordings && <MeetingRecordings leadId={leadId} meeting={meeting} ready={data.ready} onLooked={keep} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
