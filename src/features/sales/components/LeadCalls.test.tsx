import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getMyAirtelCalls, initiateAirtelClickToCall, useAirtelCallCooldown } from '../../../api/airtel.api'
import type { MyLead } from '../../../api/my-leads.api'
import { LeadCallButton, LeadCalls } from './LeadCalls'

vi.mock('../../../api/airtel.api', () => ({
  getMyAirtelCalls: vi.fn(),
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

it('lists how the calls went', async () => {
  vi.mocked(getMyAirtelCalls).mockResolvedValue({
    data: [
      { id: 1, conversationDurationMs: 200000, callTimestamp: '2026-12-20T10:00:00' },
      { id: 2, overallCallStatus: 'MISSED', callTimestamp: '2026-12-19T10:00:00' },
    ],
  } as never)
  show(<LeadCalls contact="+91 90000 00001" />)
  expect(await screen.findByText('Talked 3 min 20 s')).toBeInTheDocument()
  expect(screen.getByText('Not connected')).toBeInTheDocument()
  expect(vi.mocked(getMyAirtelCalls).mock.calls[0][0]).toMatchObject({ search: '9000000001' })
})
