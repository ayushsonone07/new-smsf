import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getAirtelObdResponses, launchAirtelObdCampaign } from '../../../api/voice-campaign.api'
import { CustomerFeedbackTestForm } from './CustomerFeedbackTestForm'

vi.mock('../../../api/voice-campaign.api', () => ({
  getAirtelObdResponses: vi.fn(),
  launchAirtelObdCampaign: vi.fn(),
}))

it('launches the feedback prompt and displays the returned digit for that campaign', async () => {
  const audioUrl = 'https://example.com/customer-feedback.wav'
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const launch = vi.mocked(launchAirtelObdCampaign)
  const getResponses = vi.mocked(getAirtelObdResponses)
  launch.mockImplementation(async ({ campaignName }) => ({ success: true, campaignName, campaignId: 'test-123' }))
  const page = { totalElements: 0, totalPage: 0, pageNumber: 0, elementSize: 200, data: [] }
  getResponses.mockResolvedValueOnce(page).mockResolvedValueOnce({
    ...page,
    totalElements: 1,
    totalPage: 1,
    data: [{ id: 'obd-1', phoneNumber: '9876543210', callStatus: 'ANSWERED', dtmfResponse: '2' }],
  })

  render(
    <QueryClientProvider client={queryClient}>
      <CustomerFeedbackTestForm
        open
        rule={{
          id: 'feedback',
          eventKey: 'CUSTOMER_FEEDBACK',
          label: 'Customer Feedback',
          source: 'CUSTOM',
          enabled: true,
          mode: 'DTMF',
          allowedInput: '1,2',
          cooldownMinutes: 10,
          audioUrl,
        }}
        defaultAudioUrl=""
        defaultAllowedInput="1,2"
      />
    </QueryClientProvider>,
  )

  fireEvent.change(screen.getByLabelText('Customer phone numbers'), {
    target: { value: '+91 9876543210, 9876543210, 9123456780' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Send Test Calls' }))
  expect(await screen.findByText('Waiting for Airtel’s post-call webhook.')).toBeVisible()

  const request = launch.mock.calls[0][0]
  expect(request).toMatchObject({
    callPurpose: 'CUSTOMER_FEEDBACK',
    audioUrl,
    phoneNumbers: ['9876543210', '9123456780'],
    dtmfEnabled: true,
    allowedInput: '1,2',
  })
  expect(getResponses).toHaveBeenCalledWith({
    campaignName: request.campaignName,
    campaignId: 'test-123',
    size: 200,
  })

  const refresh = screen.getByRole('button', { name: 'Refresh' })
  await waitFor(() => expect(refresh).toBeEnabled())
  fireEvent.click(refresh)
  const row = await screen.findByRole('row', { name: /9876543210 ANSWERED 2/ })
  expect(within(row).getByRole('cell', { name: '2' })).toBeVisible()
})
