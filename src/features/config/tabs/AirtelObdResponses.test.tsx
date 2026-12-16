import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAirtelObdResponseAnalytics, getAirtelObdResponses } from '../../../api/voice-campaign.api'
import { AirtelObdResponses } from './AirtelObdResponses'

vi.mock('../../../api/voice-campaign.api', () => ({
  getAirtelObdResponses: vi.fn(),
  getAirtelObdResponseAnalytics: vi.fn(),
}))

const getResponses = vi.mocked(getAirtelObdResponses)

function renderResponses() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AirtelObdResponses refreshSignal={0} />
    </QueryClientProvider>,
  )
}

describe('Airtel webhook responses', () => {
  beforeEach(() => {
    vi.mocked(getAirtelObdResponseAnalytics).mockResolvedValue({ totalCallbacks: 31, answered: 20, missed: 9, dtmfReceived: 13, averageDurationSeconds: 12.5 })
    getResponses.mockResolvedValue({
      data: [
        {
          id: 'answered',
          phoneNumber: '9876543210',
          callPurpose: 'CUSTOMER_FEEDBACK',
          callStatus: 'Answered',
          dtmfResponse: '0',
          durationSeconds: 0,
          rawPayload: {
            Campaign_Name: 'Feedback December',
            Hangup_Cause: 'SYSTEM_INITIATED',
            token: 'private-webhook-value',
            participants: [{
              participantAddress: '9876543210',
              audios: [{ audioURL: 'sound:/Recording/prompt' }],
            }],
          },
        },
        { id: 'missed', phoneNumber: '9876543211', callStatus: 'Missed' },
      ],
      totalPage: 1,
      totalElements: 2,
      pageNumber: 0,
      elementSize: 20,
    })
  })

  it('opens the selected call summary and shows participants and redacted JSON on demand', async () => {
    const user = userEvent.setup()
    renderResponses()

    const row = (await screen.findByText('Feedback December')).closest('tr')!
    const view = within(row).getByRole('button', { name: 'View' })
    await user.click(view)

    const drawer = within(screen.getByRole('dialog', { name: 'Webhook response details' }))
    expect(drawer.getByRole('heading', { name: 'Call summary' })).toBeInTheDocument()
    expect(drawer.getByText('DTMF 0')).toBeInTheDocument()
    expect(drawer.getByText('0s')).toBeInTheDocument()
    expect(drawer.getByText('SYSTEM_INITIATED')).toBeInTheDocument()
    expect(drawer.queryByText('sound:/Recording/prompt')).toBeNull()
    expect(drawer.queryByRole('button', { name: 'Copy JSON' })).toBeNull()

    await user.click(drawer.getByRole('tab', { name: 'Participants & audio' }))
    expect(drawer.getByText('sound:/Recording/prompt')).toBeInTheDocument()
    expect(drawer.queryByRole('link', { name: 'Open audio' })).toBeNull()

    await user.click(drawer.getByRole('tab', { name: 'Raw JSON' }))
    expect(drawer.getByText(/"token": "\[REDACTED\]"/)).toBeInTheDocument()
    expect(drawer.queryByText(/private-webhook-value/)).toBeNull()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(view).toHaveFocus()
  })

  it('searches by campaign name and treats zero as a captured digit', async () => {
    const user = userEvent.setup()
    renderResponses()

    await screen.findByText('Feedback December')
    const search = screen.getByRole('searchbox')
    await user.type(search, 'december')
    expect(screen.queryByText('9876543211')).toBeNull()
    await user.clear(search)
    await user.selectOptions(screen.getByRole('combobox', { name: 'DTMF' }), 'none')
    expect(screen.getByText('9876543211')).toBeInTheDocument()
    expect(screen.queryByText('9876543210')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'View' }))
    const drawer = within(screen.getByRole('dialog'))
    await user.click(drawer.getByRole('tab', { name: 'Raw JSON' }))
    expect(drawer.getByText('No raw webhook payload is available for this response.')).toBeInTheDocument()
  })

  it('loads each page and shows analytics for all callbacks', async () => {
    const user = userEvent.setup()
    getResponses.mockImplementation(async ({ page = 0, size = 20 } = {}) => ({
      data: [{ id: String(page), phoneNumber: page === 0 ? '9876543210' : '9876543211' }],
      totalElements: 31,
      totalPage: Math.ceil(31 / size),
      pageNumber: page,
      elementSize: size,
    }))
    renderResponses()

    await screen.findByText('9876543210')
    const analytics = within(screen.getByRole('region', { name: 'Webhook analytics' }))
    expect(await analytics.findByText('64.5%')).toBeInTheDocument()
    expect(analytics.getByText('12.5s')).toBeInTheDocument()

    const pages = within(screen.getByRole('navigation', { name: 'Webhook response pages' }))
    await user.click(pages.getByRole('button', { name: '2' }))
    await screen.findByText('9876543211')
    expect(analytics.getByText('64.5%')).toBeInTheDocument()

    await user.selectOptions(pages.getByRole('combobox', { name: 'Rows per page' }), '10')
    await waitFor(() => expect(getResponses).toHaveBeenLastCalledWith({ page: 0, size: 10, dtmf: undefined }))
    await screen.findByText('9876543210')
  })
})
