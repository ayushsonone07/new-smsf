import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchCallRecording, getLeadCalls, initiateAirtelClickToCall, useAirtelCallCooldown } from '../../../api/airtel.api'
import type { MyLead } from '../../../api/my-leads.api'
import { LeadCallButton, LeadCalls } from './LeadCalls'

vi.mock('../../../api/airtel.api', () => ({
  getLeadCalls: vi.fn(),
  getCallAnalysis: vi.fn().mockResolvedValue({ status: 'DONE', score: 72, summary: 'Asked for the price', goodPoints: ['Greeted'], notDone: ['No next date'] }),
  requestCallAnalysis: vi.fn(),
  fetchCallRecording: vi.fn(),
  initiateAirtelClickToCall: vi.fn(),
  useAirtelCallCooldown: vi.fn(),
}))

const lead = { leadId: 'l1', ownerName: 'Asha', contact: '9000000001', status: 'PENDING' } as MyLead
const show = (node: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useAirtelCallCooldown).mockReturnValue(0)
})

it('calls the customer through Airtel', async () => {
  vi.mocked(initiateAirtelClickToCall).mockImplementation(async () => {
    vi.mocked(useAirtelCallCooldown).mockReturnValue(30)
    return { success: true } as never
  })
  show(<LeadCallButton lead={lead} myPhone="9000077999" />)
  fireEvent.click(screen.getByRole('button', { name: 'Call Asha' }))
  expect(await screen.findByText('Your phone will ring first.')).toBeInTheDocument()
  expect(initiateAirtelClickToCall).toHaveBeenCalledWith('9000000001', {
    contextType: 'DEPARTMENT', customerName: 'Asha', fromNumberOverride: '9000077999',
  })
  expect(screen.getByRole('button', { name: 'Call Asha' })).toBeDisabled()
})

it('shows why a call did not start', async () => {
  vi.mocked(initiateAirtelClickToCall).mockResolvedValue({ success: false, message: 'Your phone number is missing' } as never)
  show(<LeadCallButton lead={lead} />)
  fireEvent.click(screen.getByRole('button', { name: 'Call Asha' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Your phone number is missing')
})

it('lists every call both ways and names a missed one', async () => {
  vi.mocked(getLeadCalls).mockResolvedValue({
    data: [
      { id: 1, callerNumber: '9000077999', destinationNumber: '9000000001', callerName: 'Ravi', overallCallStatus: 'Answered', conversationDurationMs: 200000, callTimestamp: '2026-12-20T10:00:00', hasRecording: true, recordingUrl: '/r1', analysisStatus: 'DONE', analysisScore: 72 },
      { id: 2, callerNumber: '919000000001', destinationNumber: '9000077999', overallCallStatus: 'Missed', callTimestamp: '2026-12-19T10:00:00' },
      { id: 3, callerNumber: '9000077999', destinationNumber: '9000000001', overallCallStatus: 'Missed', callTimestamp: '2026-12-18T10:00:00' },
      { id: 4, callerNumber: '09000000001', overallCallStatus: 'Answered', conversationDurationMs: 5000, callTimestamp: '2026-12-17T10:00:00' },
      { id: 5, callerNumber: '9000077999', destinationNumber: '9000000001', overallCallStatus: 'Answered', conversationDurationMs: 14000, callTimestamp: '2026-12-16T10:00:00', hasRecording: true, recordingUrl: '/r5' },
    ],
    totalElements: 13,
  } as never)
  show(<LeadCalls leadId="l1" contact="+91 90000 00001" />)
  const rows = await screen.findAllByRole('listitem')
  expect(rows.map((row) => row.textContent)).toEqual([
    expect.stringMatching(/Outbound.*Ravi.*Connected.*3 min 20 s.*72.*AI analysis/),
    expect.stringMatching(/Inbound.*Missed call.*No recording/),
    expect.stringMatching(/Outbound.*Not answered/),
    expect.stringMatching(/Inbound.*Connected.*5 s/),
    expect.stringMatching(/Outbound.*Connected.*14 s.*No score yet.*AI analysis/),
  ])
  expect(within(rows[1]).queryByRole('button')).toBeNull()
  // The newest checked call is open without a click.
  expect(await screen.findByText('Asked for the price')).toBeInTheDocument()
  expect(getLeadCalls).toHaveBeenCalledWith('l1', 10)
  vi.mocked(fetchCallRecording).mockRejectedValue(new Error('Airtel has not given this recording yet.'))
  fireEvent.click(within(rows[0]).getByRole('button', { name: 'Play recording' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Airtel has not given this recording yet.')
  expect(fetchCallRecording).toHaveBeenCalledWith(1, 'l1')
  fireEvent.click(screen.getByRole('button', { name: /Show more \(8 older\)/ }))
  expect(getLeadCalls).toHaveBeenCalledWith('l1', 20)
})
