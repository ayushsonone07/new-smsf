import { describe, expect, it, vi } from 'vitest'
import { ApiError, authedApiRequest } from './client'
import { getAirtelObdResponseAnalytics, getAirtelObdResponses } from './voice-campaign.api'

vi.mock('./client', async (importOriginal) => ({
  ...await importOriginal<typeof import('./client')>(),
  authedApiRequest: vi.fn(),
}))

const request = vi.mocked(authedApiRequest)
const responsesPath = '/api/v1/voice/airtel/responses'

describe('Airtel OBD analytics', () => {
  it('accepts a wrapped Airtel analytics response without loading callback pages', async () => {
    const stats = { totalCallbacks: 14, answered: 11, missed: 3, dtmfReceived: 5, averageDurationSeconds: 9 }
    request.mockResolvedValueOnce({ data: stats })

    await expect(getAirtelObdResponseAnalytics()).resolves.toEqual(stats)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith(responsesPath + '/analytics', expect.any(Object))
  })

  it('calculates analytics from all Airtel pages when the dedicated route is missing', async () => {
    const signal = new AbortController().signal
    const answered = { id: 'answered', callStatus: 'Answered', dtmfResponse: '0', durationSeconds: 10 }
    request
      .mockRejectedValueOnce(new ApiError('Not found', 404))
      .mockResolvedValueOnce({
        data: {
          content: [answered, { id: 'cloudshope', provider: 'CLOUDSHOPE', callStatus: 'Answered', durationSeconds: 75 }],
          totalPages: 2,
          size: 200,
          number: 0,
        },
      })
      .mockResolvedValueOnce({
        data: [
          answered,
          { id: 'missed', provider: 'AIRTEL_OBD', rawPayload: { Overall_Call_Status: 'MISSED', Overall_Call_Duration: '00:00:14' } },
          { id: 'unknown' },
        ],
        totalPage: 2,
      })

    await expect(getAirtelObdResponseAnalytics(signal)).resolves.toEqual({
      totalCallbacks: 3,
      answered: 1,
      missed: 1,
      dtmfReceived: 1,
      averageDurationSeconds: 12,
    })
    expect(request.mock.calls).toEqual([
      [responsesPath + '/analytics', { signal }],
      [responsesPath + '?size=200&page=0', { signal }],
      [responsesPath + '?size=200&page=1', { signal }],
    ])
  })

  it('keeps provider-tagged Cloudshope rows out of the Airtel response list', async () => {
    request.mockResolvedValueOnce({
      data: [{ id: 'airtel-callback' }, { id: 'cloudshope-campaign', provider: 'Cloudshope' }],
      totalPage: 1,
    })

    await expect(getAirtelObdResponses()).resolves.toMatchObject({
      data: [{ id: 'airtel-callback' }],
    })
  })

  it('reports an outage instead of treating unavailable callback data as zero', async () => {
    request
      .mockResolvedValueOnce({ success: true, data: [], message: 'Notification service offline' })
      .mockResolvedValueOnce({ success: true, data: [], message: 'Notification service offline' })

    await expect(getAirtelObdResponseAnalytics()).rejects.toThrow('Notification service offline')
  })
})
