import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { GatewaySettings } from '../../../api/payment-gateways.api'
import { fetchZohoPeople, type ZohoPerson } from '../../../api/zoho-meetings.api'
import { ZohoMeetingSetup } from './ZohoMeetingSetup'

vi.mock('../../../api/zoho-meetings.api')

const zoho = { id: 'ZOHO_MEETING', ready: true, fields: [] } as unknown as GatewaySettings
const person = (name: string, state: ZohoPerson['state'], byHand = false): ZohoPerson => ({
  name, email: `${name.toLowerCase()}@x.com`, state, byHand, zohoUserId: state === 'NONE' ? null : byHand ? '1' : name,
})
const users = [{ id: '1', email: 'lead@x.com', name: 'Lead', licensed: true }, { id: 'Zoya', email: 'zoya@x.com', name: 'Zoya', licensed: false }]
const show = (people: ZohoPerson[]) => {
  vi.mocked(fetchZohoPeople).mockResolvedValue({ people, users })
  render(<QueryClientProvider client={new QueryClient()}><ZohoMeetingSetup zoho={zoho} onNotify={vi.fn()} /></QueryClientProvider>)
}

beforeEach(() => { vi.clearAllMocks() })

it('shows who still needs an own host and copies only the emails that Zoho does not have', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.assign(navigator, { clipboard: { writeText } })
  show([person('Lead', 'OWN'), person('Xena', 'SHARED', true), person('Yash', 'NONE'), person('Zoya', 'NO_LICENCE')])
  expect(await screen.findByText('1 ready')).toBeInTheDocument()
  expect(screen.getByText('1 share a host')).toBeInTheDocument()
  expect(screen.getByText(/one for each person who holds meetings: 3 more/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Copy 2 emails' }))
  expect(writeText).toHaveBeenCalledWith('xena@x.com, yash@x.com')
  expect(within(screen.getByText('Xena').closest('tr')!).getByText('Shared host')).toBeInTheDocument()
  expect(screen.getByLabelText('Zoho user of Lead')).toBeDisabled()

  fireEvent.click(screen.getByRole('button', { name: 'Show only these 3' }))
  expect(screen.queryByLabelText('Zoho user of Lead')).toBeNull()
})

it('has no steps when everyone has an own host', async () => {
  show([person('Lead', 'OWN'), person('Xena', 'OWN')])
  expect(await screen.findByText('2 ready')).toBeInTheDocument()
  expect(screen.queryByText(/Buy Professional/)).toBeNull()
})
