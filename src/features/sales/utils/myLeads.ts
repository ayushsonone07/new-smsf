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

/** "Today, 4:30 pm", "Tomorrow, 11:00 am", "21 Dec, 4:30 pm" */
export function formatDue(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
  const days = Math.round((startOfDay(date) - startOfDay(now)) / DAY)
  const day =
    days === 0 ? 'Today'
      : days === 1 ? 'Tomorrow'
        : days === -1 ? 'Yesterday'
          : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  return `${day}, ${time}`
}

/** Whole days since then: "Today", "1 day", "9 days" */
export function daysSince(iso: string, now = new Date()): string {
  const days = Math.max(0, Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY))
  return days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`
}

/** "Talked 3 min 20 s", "Calling", "Not connected" */
export function callResult(call: { overallCallStatus?: string; conversationDurationMs?: number }): string {
  const seconds = Math.round((call.conversationDurationMs ?? 0) / 1000)
  if (seconds > 0) return `Talked ${seconds >= 60 ? `${Math.floor(seconds / 60)} min ` : ''}${seconds % 60} s`
  if (/^(initiated|ringing|in_progress)$/i.test(call.overallCallStatus ?? '')) return 'Calling'
  return 'Not connected'
}
