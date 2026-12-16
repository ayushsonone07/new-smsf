import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import {
  getAirtelObdConfig,
  getAirtelObdResponseAnalytics,
  getAirtelObdResponses,
  getVoiceCampaignAnalytics,
  getVoiceCampaigns,
  launchAirtelObdCampaign,
} from '../../../api/voice-campaign.api'
import { AirtelCampaignTab } from './AirtelCampaignTab'
import { AdminVoiceCampaignPage } from '../../departments/pages/AdminVoiceCampaignPage'

vi.mock('../../../api/voice-campaign.api', () => ({
  getAirtelObdConfig: vi.fn(),
  getAirtelObdResponses: vi.fn(),
  getAirtelObdResponseAnalytics: vi.fn(),
  launchAirtelObdCampaign: vi.fn(),
  getVoiceCampaigns: vi.fn(),
  getVoiceCampaignAnalytics: vi.fn(),
}))

it('launches from Airtel OBD Settings with the saved audio and refreshes responses on return', async () => {
  const user = userEvent.setup()
  const audioUrl = 'https://example.com/prompt.wav'
  const getResponses = vi.mocked(getAirtelObdResponses)

  vi.mocked(getAirtelObdConfig).mockResolvedValue({
    enabled: true,
    dtmfEnabled: true,
    defaultAudioUrl: audioUrl,
    allowedInput: '1,2',
    cooldownMinutes: 2,
  })
  vi.mocked(getAirtelObdResponseAnalytics).mockResolvedValue({ totalCallbacks: 0, answered: 0, missed: 0, dtmfReceived: 0, averageDurationSeconds: null })
  getResponses.mockResolvedValue({ data: [], totalPage: 0, totalElements: 0, pageNumber: 0, elementSize: 20 })
  vi.mocked(launchAirtelObdCampaign).mockResolvedValue({ success: true, campaignName: 'Manual campaign' })

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AirtelCampaignTab onNotify={vi.fn()} />
    </QueryClientProvider>,
  )

  await screen.findByText('No Airtel OBD webhook responses found.')
  expect(screen.queryByRole('heading', { name: 'Launch Airtel OBD Campaign' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Airtel OBD Settings' }))
  const launch = within(await screen.findByRole('region', { name: 'Launch Airtel OBD Campaign' }))
  expect(launch.queryByRole('button', { name: 'Launch Campaign' })).toBeNull()
  await user.click(launch.getByRole('button', { name: 'Show details' }))
  await waitFor(() => expect(screen.getByLabelText('Audio URL *', { exact: true })).toHaveValue(audioUrl))

  await user.type(screen.getByLabelText('Campaign Name *'), 'Manual campaign')
  await user.type(screen.getByLabelText('Phone Numbers (comma/newline) *'), '9876543210')
  await user.click(launch.getByRole('button', { name: 'Hide details' }))
  expect(launch.queryByRole('button', { name: 'Launch Campaign' })).toBeNull()
  await user.click(launch.getByRole('button', { name: 'Show details' }))
  expect(launch.getByLabelText('Campaign Name *')).toHaveValue('Manual campaign')
  await user.click(launch.getByRole('button', { name: 'Launch Campaign' }))

  expect(launchAirtelObdCampaign).toHaveBeenCalledWith({
    campaignName: 'Manual campaign',
    phoneNumbers: ['9876543210'],
    audioUrl,
    dtmfEnabled: true,
    allowedInput: '1,2',
  })

  await user.click(screen.getByRole('button', { name: 'Back to Airtel Campaign' }))
  await waitFor(() => expect(getResponses).toHaveBeenCalledTimes(2))
})

it('opens Voice Campaigns on Airtel without requesting Cloudshope records or analytics', async () => {
  vi.mocked(getAirtelObdResponses).mockResolvedValue({
    data: [{ id: 'airtel-call', phoneNumber: '9876543210', callStatus: 'Answered' }],
    totalElements: 1,
    totalPage: 1,
    pageNumber: 0,
    elementSize: 20,
  })
  vi.mocked(getAirtelObdResponseAnalytics).mockResolvedValue({
    totalCallbacks: 1,
    answered: 1,
    missed: 0,
    dtmfReceived: 0,
    averageDurationSeconds: 8,
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const rootRoute = createRootRoute()
  const airtelCampaignRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/voice-campaigns/airtel-campaign',
    component: AdminVoiceCampaignPage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([airtelCampaignRoute]),
    history: createMemoryHistory({ initialEntries: ['/admin/voice-campaigns/airtel-campaign'] }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  expect(await screen.findByText('9876543210')).toBeInTheDocument()
  expect(await screen.findByText('100.0%')).toBeInTheDocument()
  expect(getVoiceCampaigns).not.toHaveBeenCalled()
  expect(getVoiceCampaignAnalytics).not.toHaveBeenCalled()
})
