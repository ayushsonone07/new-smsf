import type { LeadMeeting } from '../../../api/zoho-meetings.api'

export const minutesOf = (meeting: LeadMeeting) => Math.round((Date.parse(meeting.endsAt) - Date.parse(meeting.startsAt)) / 60_000)

/** Opens a chat with the text ready. Nothing goes out before the agent presses send. */
export function meetingChat(contact: string | null | undefined, name: string | null | undefined, meeting: LeadMeeting): string | null {
  const phone = (contact ?? '').replace(/\D/g, '').slice(-10)
  if (phone.length !== 10) return null
  const at = new Date(meeting.startsAt).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true })
  const text = `Hello${name ? ` ${name}` : ''},\n\nYour online meeting with MBG Card is on ${at} (${minutesOf(meeting)} minutes).\n\nJoin here: ${meeting.joinLink}`
  return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`
}
