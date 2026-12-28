import type { LeadStatusSetting } from '../../../api/lead-statuses.api'
import type { MyLead, MyLeadsList, MyLeadStatus } from '../../../api/my-leads.api'

export const STATUS_LABEL: Record<MyLeadStatus, string> = {
  PENDING: 'New',
  CONNECTED: 'Connected',
  FOLLOW_UP: 'Follow-up',
  MEETING_SCHEDULED_AT: 'Meeting',
  NOT_CONNECTED: 'Not connected',
  NOT_INTERESTED: 'Not interested',
  DONE: 'Sale won',
}

export const LISTS: Array<{ id: MyLeadsList; label: string }> = [
  { id: 'TODAY', label: 'To do today' },
  { id: 'LATE', label: 'Late' },
  { id: 'STUCK', label: 'Stuck 7+ days' },
  { id: 'PENDING', label: STATUS_LABEL.PENDING },
  { id: 'FOLLOW_UP', label: STATUS_LABEL.FOLLOW_UP },
  { id: 'MEETING_SCHEDULED_AT', label: STATUS_LABEL.MEETING_SCHEDULED_AT },
  { id: 'CONNECTED', label: STATUS_LABEL.CONNECTED },
  { id: 'NOT_CONNECTED', label: STATUS_LABEL.NOT_CONNECTED },
  { id: 'DONE', label: STATUS_LABEL.DONE },
  { id: 'NOT_INTERESTED', label: STATUS_LABEL.NOT_INTERESTED },
  { id: 'ALL', label: 'All' },
]

const turnedOff = new Set<string>()

/** Takes over the names, the order and the use of the statuses that the super admin has set. */
export function applyStatuses(rows: LeadStatusSetting[]) {
  const labels: Partial<Record<MyLeadStatus, string>> = STATUS_LABEL
  turnedOff.clear()
  rows.forEach(({ status, label, active }) => {
    if (!(status in labels)) return
    delete labels[status] // added again below, so that the order is the new one
    labels[status] = label
    if (!active) turnedOff.add(status)
  })
  LISTS.forEach((list) => { list.label = labels[list.id as MyLeadStatus] ?? list.label })
}

/** The statuses that can be chosen; the one the lead has now is always there. */
export const statusChoices = (current?: string | null) =>
  Object.entries(STATUS_LABEL).filter(([status]) => status === current || !turnedOff.has(status))

export const statusLabel = (status?: string | null) =>
  status ? (STATUS_LABEL[status as MyLeadStatus] ?? status.replace(/_/g, ' ').toLowerCase()) : ''

export const needsDate = (status: string) => status === 'FOLLOW_UP' || status === 'MEETING_SCHEDULED_AT'

export const leadTitle = (lead: Pick<MyLead, 'ownerName' | 'businessName' | 'contact'>) =>
  lead.ownerName?.trim() || lead.businessName?.trim() || lead.contact || 'Lead'

/**
 * What a date-time box holds, ready to send. The server keeps India time without a zone, so turning it
 * into UTC first would save the follow-up 5½ hours early.
 */
export const toServerTime = (input: string) => (input.length === 16 ? `${input}:00` : input)

const DAY = 86_400_000
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

/** "Today, 4:30 pm", "Tomorrow, 11:00 am", "21 Dec, 4:30 pm", with the year when it is another one */
export function formatDue(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
  const days = Math.round((startOfDay(date) - startOfDay(now)) / DAY)
  const day =
    days === 0 ? 'Today'
      : days === 1 ? 'Tomorrow'
        : days === -1 ? 'Yesterday'
          : date.toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
          })
  return `${day}, ${time}`
}

/** Whole days since then: "Today", "1 day", "9 days" */
export function daysSince(iso: string, now = new Date()): string {
  const days = Math.max(0, Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY))
  return days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`
}

const lastTen = (phone?: string | null) => (phone ?? '').replace(/\D/g, '').slice(-10)
const RUNNING = /^(initiated|ringing|in_progress|queued)$/i
/** Airtel tells the result at the end of a call; after this time it will not come any more. */
const RESULT_WAIT = 2 * 3600_000

export type CallTone = 'green' | 'blue' | 'amber' | 'red' | 'grey'

/** One call with a lead: who called whom and how it ended. */
export function leadCall(
  call: {
    callType?: string; callerNumber?: string; destinationNumber?: string; callerName?: string; destinationName?: string
    overallCallStatus?: string; conversationDurationMs?: number; durationMs?: number; callTimestamp?: string; createdAt?: string
  },
  contact: string,
  now = Date.now(),
): { incoming: boolean; result: string; tone: CallTone; talked: string; person: string; at?: string } {
  const incoming = lastTen(call.callerNumber) === lastTen(contact)
    || (lastTen(call.destinationNumber) !== lastTen(contact) && /in/i.test(call.callType ?? '') && !/out/i.test(call.callType ?? ''))
  const status = call.overallCallStatus ?? ''
  const at = call.callTimestamp ?? call.createdAt
  const answered = /answer/i.test(status) && !/un|no/i.test(status)
  const seconds = Math.round((call.conversationDurationMs ?? (answered ? call.durationMs : 0) ?? 0) / 1000)
  const talked = seconds > 0 ? `${seconds >= 60 ? `${Math.floor(seconds / 60)} min ` : ''}${seconds % 60} s` : ''
  const [result, tone]: [string, CallTone] = talked ? ['Connected', 'green']
    : RUNNING.test(status) ? (at && now - Date.parse(at) > RESULT_WAIT ? ['No result', 'grey'] : ['Calling', 'blue'])
      : incoming ? ['Missed call', 'red']
        : /busy/i.test(status) ? ['Busy', 'amber']
          : /fail|reject|cancel/i.test(status) ? ['Not connected', 'amber'] : ['Not answered', 'amber']
  return { incoming, result, tone, talked, person: (incoming ? call.destinationName : call.callerName) ?? '', at }
}

/** "Talked 3 min 20 s", "Calling", "Not connected" */
export function callResult(call: { overallCallStatus?: string; conversationDurationMs?: number }): string {
  const seconds = Math.round((call.conversationDurationMs ?? 0) / 1000)
  if (seconds > 0) return `Talked ${seconds >= 60 ? `${Math.floor(seconds / 60)} min ` : ''}${seconds % 60} s`
  if (RUNNING.test(call.overallCallStatus ?? '')) return 'Calling'
  return 'Not connected'
}
