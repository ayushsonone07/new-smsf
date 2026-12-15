import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Loader2, PhoneOutgoing, Send, Upload, X } from 'lucide-react'
import { launchAirtelObdCampaign, uploadAirtelObdAudio } from '../../../api/voice-campaign.api'
import { prepareAirtelWavFile } from '../../../utils/wavConverter'

interface AirtelCampaignLaunchFormProps {
  configuredAudioUrl: string
  onNotify?: (msg: string, type?: 'success' | 'error') => void
}

const DEFAULT_DTMF_AUDIO =
  'https://openapi.airtel.in/gateway/airtel-xchange/assets/audios/admin/tts/static_tts/30-11-2026/680/1370301680_680.wav'

export function AirtelCampaignLaunchForm({ configuredAudioUrl, onNotify }: AirtelCampaignLaunchFormProps) {
  const queryClient = useQueryClient()
  const fieldId = useId()
  const [expanded, setExpanded] = useState(false)
  const [campaignName, setCampaignName] = useState('')
  const [dtmfEnabled, setDtmfEnabled] = useState(true)
  const [phoneNumbersRaw, setPhoneNumbersRaw] = useState('')
  const [audioOverride, setAudioUrl] = useState<string | null>(null)
  const audioUrl = audioOverride ?? (configuredAudioUrl.trim() || DEFAULT_DTMF_AUDIO)
  const [allowedInput, setAllowedInput] = useState('1,2')
  const [launching, setLaunching] = useState(false)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  const uploadQuickWav = async (rawFile: File) => {
    if (!rawFile) return

    setUploadingAudio(true)
    try {
      const { file: preparedFile, converted } = await prepareAirtelWavFile(rawFile)
      const res = await uploadAirtelObdAudio(preparedFile, false)
      setAudioUrl(res.audioUrl)
      onNotify?.(
        converted
          ? `Converted "${rawFile.name}" to 8kHz mono PCM .wav & uploaded! Audio URL updated.`
          : `Uploaded "${preparedFile.name}" to Airtel. Audio URL updated for this campaign.`,
        'success',
      )
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to upload .wav audio prompt to Airtel', 'error')
    } finally {
      setUploadingAudio(false)
    }
  }

  const handleQuickWavUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    if (rawFile) void uploadQuickWav(rawFile)
  }

  const handleAudioDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const rawFile = e.dataTransfer.files?.[0]
    if (rawFile) void uploadQuickWav(rawFile)
  }

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault()
    const phones = phoneNumbersRaw
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!campaignName.trim() || phones.length === 0 || !audioUrl.trim()) {
      onNotify?.('Campaign name, phone number(s), and audio URL are required', 'error')
      return
    }
    setLaunching(true)
    try {
      const res = await launchAirtelObdCampaign({
        campaignName: campaignName.trim(),
        dtmfEnabled,
        phoneNumbers: phones,
        audioUrl: audioUrl.trim(),
        allowedInput: dtmfEnabled ? allowedInput.trim() || '1,2' : undefined,
      })
      const createdId = res?.airtelResponse?.campaignId
      onNotify?.(
        createdId
          ? `Airtel campaign launched (ID: ${createdId})`
          : 'Airtel campaign launched successfully',
        'success',
      )
      setCampaignName('')
      setPhoneNumbersRaw('')
      void queryClient.invalidateQueries({ queryKey: ['airtel-obd-responses'] })
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to launch Airtel OBD campaign', 'error')
    } finally {
      setLaunching(false)
    }
  }

  return (
    <section aria-labelledby={fieldId + '-title'} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <PhoneOutgoing className="w-4 h-4" />
          </div>
          <div>
            <h2 id={fieldId + '-title'} className="text-sm font-bold text-slate-900">Launch Airtel OBD Campaign</h2>
            <p className="text-[11px] text-slate-500">
              Single API for both DTMF (1/2) and Plain Audio broadcasts
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={fieldId + '-details'}
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {expanded ? 'Hide details' : 'Show details'}
          <ChevronDown size={16} className={expanded ? 'rotate-180' : undefined} aria-hidden="true" />
        </button>
      </div>

      <form id={fieldId + '-details'} hidden={!expanded} onSubmit={handleLaunch} className="space-y-4">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={dtmfEnabled}
            onChange={(e) => setDtmfEnabled(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>DTMF Input Enabled</span>
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor={fieldId + '-campaign-name'} className="block text-[11px] font-semibold text-slate-600 mb-1">
              Campaign Name *
            </label>
            <input
              type="text"
              id={fieldId + '-campaign-name'}
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              placeholder="e.g. dtmf_test_02"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor={fieldId + '-phone-numbers'} className="block text-[11px] font-semibold text-slate-600 mb-1">
              Phone Numbers (comma/newline) *
            </label>
            <input
              type="text"
              id={fieldId + '-phone-numbers'}
              value={phoneNumbersRaw}
              onChange={(e) => setPhoneNumbersRaw(e.target.value)}
              placeholder="8795438658, 9876543210"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <label htmlFor={fieldId + '-audio-url'} className="block text-[11px] font-semibold text-slate-600">
                Audio URL *
              </label>
              <button
                type="button"
                disabled={!audioUrl || uploadingAudio}
                onClick={() => setAudioUrl('')}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <X className="w-3 h-3" />
                <span>Remove File</span>
              </button>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleAudioDrop}
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-3 py-3 mb-2 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200">
                  {uploadingAudio ? (
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                  ) : (
                    <Upload className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="m-0 truncate text-xs font-semibold text-slate-800">
                    {uploadingAudio ? 'Uploading audio...' : 'Upload audio file here'}
                  </p>
                  <p className="m-0 truncate text-[11px] text-slate-500">
                    WAV or MP3 · Automatically converted to Airtel format
                  </p>
                </div>
              </div>
              <label className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                Browse
                <input
                  type="file"
                  accept=".wav,.mp3,audio/*"
                  disabled={uploadingAudio}
                  onChange={handleQuickWavUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <input
              type="text"
              id={fieldId + '-audio-url'}
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="https://openapi.airtel.in/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {dtmfEnabled && (
            <div>
              <label htmlFor={fieldId + '-allowed-digits'} className="block text-[11px] font-semibold text-slate-600 mb-1">
                Allowed DTMF Digits
              </label>
              <input
                type="text"
                id={fieldId + '-allowed-digits'}
                value={allowedInput}
                onChange={(e) => setAllowedInput(e.target.value)}
                placeholder="1,2"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={launching}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {launching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{launching ? 'Launching...' : 'Launch Campaign'}</span>
          </button>
        </div>
      </form>
    </section>
  )
}
