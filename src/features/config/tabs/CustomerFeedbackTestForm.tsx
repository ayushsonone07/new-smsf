import { useId, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { PhoneOutgoing, RefreshCw } from 'lucide-react'
import {
  getAirtelObdResponses,
  launchAirtelObdCampaign,
  type AirtelPurposeAudioRule,
} from '../../../api/voice-campaign.api'

interface CustomerFeedbackTestFormProps {
  open: boolean
  rule: AirtelPurposeAudioRule
  defaultAudioUrl: string
  defaultAllowedInput: string
}

export function CustomerFeedbackTestForm({
  open,
  rule,
  defaultAudioUrl,
  defaultAllowedInput,
}: CustomerFeedbackTestFormProps) {
  const fieldId = useId()
  const [phoneInput, setPhoneInput] = useState('')
  const [validationError, setValidationError] = useState('')
  const audioUrl = rule.audioUrl.trim() || defaultAudioUrl.trim()
  const allowedInput = rule.allowedInput.trim() || defaultAllowedInput.trim() || '1,2'

  const launch = useMutation({
    mutationFn: async (phoneNumbers: string[]) => {
      const callPurpose = rule.eventKey.trim().toUpperCase()
      const campaignName = `${callPurpose}_TEST_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`
      const result = await launchAirtelObdCampaign({
        campaignName,
        callPurpose,
        dtmfEnabled: true,
        allowedInput,
        audioUrl,
        phoneNumbers,
      })
      if (!result.success || result.airtelResponse?.success === false) {
        throw new Error(result.airtelResponse?.message || 'Airtel rejected the test campaign.')
      }
      return {
        campaignName: result.campaignName || campaignName,
        campaignId: result.campaignId ?? result.airtelResponse?.campaignId,
        recipientCount: phoneNumbers.length,
      }
    },
  })

  const test = launch.data
  const webhook = useQuery({
    queryKey: ['airtel-obd-test-responses', test?.campaignName, test?.campaignId],
    queryFn: () => getAirtelObdResponses({
      campaignName: test?.campaignName,
      campaignId: test?.campaignId,
      size: 200,
    }),
    enabled: open && Boolean(test),
    refetchInterval: (query) => {
      if (!open || !test) return false
      const list = query.state.data?.content ?? query.state.data?.data ?? []
      if (list.length >= test.recipientCount) return false
      if (query.state.dataUpdateCount >= 36) return false
      return 5000
    },
  })
  const responses = webhook.data?.content ?? webhook.data?.data ?? []

  function handleSendTest() {
    if (launch.isPending || !audioUrl || rule.mode !== 'DTMF') return

    const numbers = phoneInput
      .split(/[,\n]/)
      .map((number) => number.replace(/[ ()-]/g, '').trim())
      .filter(Boolean)
      .map((number) => number.replace(/^(?:\+91|91)(?=\d{10}$)/, ''))
    if (numbers.length === 0 || numbers.some((number) => !/^\d{10}$/.test(number))) {
      setValidationError('Enter 10-digit Indian phone numbers, with an optional +91 prefix.')
      return
    }

    setValidationError('')
    launch.mutate([...new Set(numbers)])
  }

  if (!open) return null

  return (
    <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-semibold text-slate-800">Test Customer Feedback</legend>
        <label htmlFor={fieldId} className="block text-xs font-semibold text-slate-700">
          Customer phone numbers
        </label>
        <textarea
          id={fieldId}
          value={phoneInput}
          onChange={(event) => {
            setPhoneInput(event.target.value)
            setValidationError('')
          }}
          aria-describedby={`${fieldId}-hint`}
          aria-invalid={Boolean(validationError)}
          placeholder="9876543210, 9123456780"
          rows={2}
          disabled={launch.isPending}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        />
        <p id={`${fieldId}-hint`} className="m-0 text-xs text-slate-600">
          Separate numbers with commas or new lines. Airtel will call these numbers and collect digits {allowedInput}.
        </p>
        {!audioUrl && <p className="m-0 text-xs text-rose-700">Upload an audio prompt or set a default audio URL.</p>}
        {rule.mode !== 'DTMF' && <p className="m-0 text-xs text-rose-700">Set this rule to DTMF mode to test keypad input.</p>}
        {(validationError || launch.error) && (
          <p role="alert" className="m-0 text-xs text-rose-700">{validationError || launch.error?.message}</p>
        )}
        <button
          type="button"
          onClick={handleSendTest}
          disabled={launch.isPending || !audioUrl || rule.mode !== 'DTMF'}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <PhoneOutgoing className="h-3.5 w-3.5" />
          {launch.isPending ? 'Sending…' : 'Send Test Calls'}
        </button>
      </fieldset>

      {test && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-slate-800">Webhook results</div>
              <p className="m-0 text-xs text-slate-600">
                Submitted to Airtel for {test.recipientCount} {test.recipientCount === 1 ? 'number' : 'numbers'}.
                {test.campaignId && <span> Campaign ID {test.campaignId}</span>}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void webhook.refetch()}
              disabled={webhook.isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${webhook.isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          {webhook.isError && <p role="alert" className="m-0 text-xs text-rose-700">{webhook.error.message}</p>}
          {!webhook.isError && responses.length === 0 && (
            <p role="status" className="m-0 text-xs text-slate-600">Waiting for Airtel’s post-call webhook.</p>
          )}
          {responses.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-600">
                  <tr>
                    <th scope="col" className="p-2">Phone number</th>
                    <th scope="col" className="p-2">Call status</th>
                    <th scope="col" className="p-2">Digit pressed</th>
                    <th scope="col" className="p-2">Received at</th>
                  </tr>
                </thead>
                <tbody>
                  {responses.map((response) => (
                    <tr key={response.id} className="border-t border-slate-100 text-slate-800">
                      <td className="p-2">{response.phoneNumber || 'Unavailable'}</td>
                      <td className="p-2">{response.callStatus || 'Unavailable'}</td>
                      <td className="p-2 font-semibold">{response.dtmfResponse || 'No digit reported'}</td>
                      <td className="whitespace-nowrap p-2">
                        {response.receivedAt ? new Date(response.receivedAt).toLocaleString() : 'Unavailable'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
