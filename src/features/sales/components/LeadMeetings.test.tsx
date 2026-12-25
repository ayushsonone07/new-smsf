import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { cancelLeadMeeting, createLeadMeeting, fetchLeadMeetings, type LeadMeeting, type LeadMeetingsView } from '../../../api/zoho-meetings.api'
import { meetingChat } from '../utils/leadMeetings'
import { LeadMeetings } from './LeadMeetings'

vi.mock('../../../api/zoho-meetings.api', () => ({
  fetchLeadMeetings: vi.fn(), createLeadMeeting: vi.fn(), moveLeadMeeting: vi.fn(), cancelLeadMeeting: vi.fn(),
}))

const at = (hours: number) => new Date(Date.now() + hours * 36e5).toISOString()
const meeting = (change: Partial<LeadMeeting> = {}): LeadMeeting => ({
  id: 5, topic: 'MBG Card and Asha', agentEmail: 'me@x.com', startsAt: at(24), endsAt: at(24.5), status: 'PLANNED',
  joinLink: 'https://meeting.zoho.in/join', startLink: 'https://meeting.zoho.in/start', ...change,
})
const show = (view: LeadMeetingsView, onPlanned = vi.fn()) => {
  vi.mocked(fetchLeadMeetings).mockResolvedValue(view)
  render(<QueryClientProvider client={new QueryClient()}><LeadMeetings leadId="L1" contact="9000000001" name="Asha" onPlanned={onPlanned} /></QueryClientProvider>)
  return onPlanned
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

it('creates a meeting and tells the page the new date', async () => {
  vi.mocked(createLeadMeeting).mockResolvedValue({ ready: true, mine: true, meetings: [meeting()] })
  const onPlanned = show({ ready: true, mine: true, meetings: [] })
  fireEvent.click(await screen.findByRole('button', { name: 'Create Zoho meeting' }))
  fireEvent.change(screen.getByLabelText('Day and time'), { target: { value: '2027-01-05T15:30' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create meeting' }))
  const plan = { startsAt: '2027-01-05T15:30:00', minutes: 30, remark: undefined }
  await waitFor(() => expect(createLeadMeeting).toHaveBeenCalledWith('L1', plan))
  await waitFor(() => expect(onPlanned).toHaveBeenCalledWith(plan))
  expect((await screen.findByRole('link', { name: 'Start' })).getAttribute('href')).toBe('https://meeting.zoho.in/start')
})

it('shows why a meeting was not created and keeps the form', async () => {
  vi.mocked(createLeadMeeting).mockRejectedValue(new Error('You have no Zoho Meeting user yet.'))
  show({ ready: true, mine: true, meetings: [] })
  fireEvent.click(await screen.findByRole('button', { name: 'Create Zoho meeting' }))
  fireEvent.change(screen.getByLabelText('Day and time'), { target: { value: '2027-01-05T15:30' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create meeting' }))
  expect((await screen.findByRole('alert')).textContent).toContain('no Zoho Meeting user')
})

it('asks before it cancels', async () => {
  vi.mocked(cancelLeadMeeting).mockResolvedValue({ ready: true, mine: true, meetings: [meeting({ status: 'CANCELLED' })] })
  show({ ready: true, mine: true, meetings: [meeting()] })
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(cancelLeadMeeting).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel' }))
  expect(await screen.findByText('Cancelled')).toBeTruthy()
  expect(await screen.findByRole('button', { name: 'Create Zoho meeting' })).toBeTruthy()
})

it('gives someone who does not hold the meeting no start and no change', async () => {
  show({ ready: true, mine: false, meetings: [meeting({ startLink: null })] })
  await screen.findByText('Coming up')
  expect(screen.queryByRole('link', { name: 'Start' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Change time' })).toBeNull()
})

it('says when Zoho is not connected', async () => {
  show({ ready: false, mine: true, meetings: [] })
  expect(await screen.findByText(/not connected yet/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Create Zoho meeting' })).toBeNull()
})

it('sends the customer the join link, never the start link', () => {
  const chat = decodeURIComponent(meetingChat('+91 90000 00001', 'Asha', meeting()) ?? '')
  expect(chat).toContain('wa.me/919000000001')
  expect(chat).toContain('https://meeting.zoho.in/join')
  expect(chat).not.toContain('/start')
  expect(meetingChat('123', 'Asha', meeting())).toBeNull()
})
