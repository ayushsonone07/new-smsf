import { useEffect, useState } from 'react'
import {
  PhoneOutgoing,
  RefreshCw,
  Send,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Upload,
} from 'lucide-react'
import {
  getAirtelObdResponses,
  launchAirtelObdCampaign,
  uploadAirtelObdAudio,
  type AirtelObdResponseItem,
} from '../../../api/voice-campaign.api'
import { AirtelSettingsTab } from './AirtelSettingsTab'
import { prepareAirtelWavFile } from '../../../utils/wavConverter'

interface AirtelCampaignTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
  hideConfigBanner?: boolean
  externalRefreshSignal?: number
  syncedAudioUrl?: string
}

const DEFAULT_DTMF_AUDIO =
  'https://openapi.airtel.in/gateway/airtel-xchange/assets/audios/admin/tts/static_tts/30-11-2026/680/1370301680_680.wav'

export function AirtelCampaignTab({
  onNotify,
  hideConfigBanner = false,
  externalRefreshSignal = 0,
  syncedAudioUrl,
}: AirtelCampaignTabProps) {
  const [subView, setSubView] = useState<'campaigns' | 'settings'>('campaigns')
  const [responses, setResponses] = useState<AirtelObdResponseItem[]>([])
  const [loading, setLoading] = useState(true)
  const [dtmfFilter, setDtmfFilter] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [selectedPayload, setSelectedPayload] = useState<AirtelObdResponseItem | null>(null)

  const [campaignName, setCampaignName] = useState('')
  const [dtmfEnabled, setDtmfEnabled] = useState(true)
  const [phoneNumbersRaw, setPhoneNumbersRaw] = useState('')
  const [audioUrl, setAudioUrl] = useState(DEFAULT_DTMF_AUDIO)
  const [allowedInput, setAllowedInput] = useState('1,2')
  const [launching, setLaunching] = useState(false)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  useEffect(() => {
    if (syncedAudioUrl && syncedAudioUrl.trim()) {
      setAudioUrl(syncedAudioUrl.trim())
    }
  }, [syncedAudioUrl])

  const loadResponses = async (targetPage = page, targetDtmf = dtmfFilter) => {
    setLoading(true)
    try {
      const res = await getAirtelObdResponses({
        dtmf: targetDtmf || undefined,
        page: targetPage,
        size: 20,
      })
      const items = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.content)
          ? res.content
          : []
      setResponses(items)
      setTotalElements(res.totalElements ?? items.length)
      setTotalPages(res.totalPage ?? 1)
    } catch {
      onNotify('Failed to load Airtel OBD webhook responses', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadResponses(page, dtmfFilter)
  }, [page, dtmfFilter, externalRefreshSignal])

  const uploadQuickWav = async (rawFile: File) => {
    if (!rawFile) return

    setUploadingAudio(true)
    try {
      const { file: preparedFile, converted } = await prepareAirtelWavFile(rawFile)
      const res = await uploadAirtelObdAudio(preparedFile, false)
      setAudioUrl(res.audioUrl)
      onNotify(
        converted
          ? `Converted "${rawFile.name}" to 8kHz mono PCM .wav & uploaded! Audio URL updated.`
          : `Uploaded "${preparedFile.name}" to Airtel. Audio URL updated for this campaign.`,
        'success',
      )
    } catch (err: any) {
      onNotify(err?.message || 'Failed to upload .wav audio prompt to Airtel', 'error')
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
      onNotify('Campaign name, phone number(s), and audio URL are required', 'error')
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
      onNotify(
        createdId
          ? `Airtel campaign launched (ID: ${createdId})`
          : 'Airtel campaign launched successfully',
        'success',
      )
      setCampaignName('')
      setPhoneNumbersRaw('')
      loadResponses(0, dtmfFilter)
    } catch (err: any) {
      onNotify(err?.message || 'Failed to launch Airtel OBD campaign', 'error')
    } finally {
      setLaunching(false)
    }
  }

  return (
    <div className="space-y-6">
      {!hideConfigBanner && (
        <div className="flex items-center gap-2 bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm w-fit">
          <button
            type="button"
            onClick={() => setSubView('campaigns')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subView === 'campaigns'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Airtel Campaign
          </button>
          <button
            type="button"
            onClick={() => setSubView('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              subView === 'settings'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Airtel OBD Settings
          </button>
        </div>
      )}

      {!hideConfigBanner && subView === 'settings' ? (
        <AirtelSettingsTab
          onBack={() => setSubView('campaigns')}
          onNotify={onNotify}
          onSaved={(cfg) => {
            if (cfg.defaultAudioUrl) setAudioUrl(cfg.defaultAudioUrl)
          }}
        />
      ) : (
        <>

      {/* Launch Campaign Card */}
      <form
        onSubmit={handleLaunch}
        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <PhoneOutgoing className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Launch Airtel OBD Campaign</h2>
              <p className="text-[11px] text-slate-500">
                Single API for both DTMF (1/2) and Plain Audio broadcasts
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={dtmfEnabled}
              onChange={(e) => setDtmfEnabled(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>DTMF Input Enabled</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Campaign Name *
            </label>
            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              placeholder="e.g. dtmf_test_02"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Phone Numbers (comma/newline) *
            </label>
            <input
              type="text"
              value={phoneNumbersRaw}
              onChange={(e) => setPhoneNumbersRaw(e.target.value)}
              placeholder="8795438658, 9876543210"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <label className="block text-[11px] font-semibold text-slate-600">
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
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="https://openapi.airtel.in/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {dtmfEnabled && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Allowed DTMF Digits
              </label>
              <input
                type="text"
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

      {/* Webhook Responses Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Airtel OBD Webhook Responses ({totalElements})
            </h2>
            <p className="text-[11px] text-slate-500">
              Incoming CDR &amp; DTMF callbacks pushed to /api/v1/voice/airtel/obd/callback/cdr
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={dtmfFilter}
              onChange={(e) => {
                setPage(0)
                setDtmfFilter(e.target.value)
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white"
            >
              <option value="">All DTMF</option>
              <option value="1">DTMF: 1</option>
              <option value="2">DTMF: 2</option>
              <option value="0">DTMF: 0</option>
            </select>

            <button
              type="button"
              onClick={() => loadResponses(page, dtmfFilter)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="px-4 py-3">Received At</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Customer / SOP</th>
                <th className="px-4 py-3">Campaign ID</th>
                <th className="px-4 py-3">Session ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">DTMF</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Loading webhook responses...
                  </td>
                </tr>
              ) : responses.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No Airtel OBD webhook responses recorded yet.
                  </td>
                </tr>
              ) : (
                responses.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {item.receivedAt ? new Date(item.receivedAt).toLocaleString() : '-'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                      {item.phoneNumber || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {item.customerId || item.subServiceName || item.callPurpose ? (
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-800">
                            {item.customerName || (item.customerId ? `#${item.customerId}` : '-')}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {[item.serviceType, item.subServiceName || item.callPurpose].filter(Boolean).join(' • ')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      {item.campaignId || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      {item.sessionId || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                        {item.callStatus || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.dtmfResponse ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {item.dtmfResponse}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.durationSeconds != null ? `${item.durationSeconds}s` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedPayload(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Raw Payload Modal */}
      {selectedPayload && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Webhook Raw Payload ({selectedPayload.phoneNumber || selectedPayload.id})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedPayload(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 text-[11px] bg-slate-950 text-emerald-300 overflow-auto max-h-[65vh]">
              {JSON.stringify(selectedPayload.rawPayload ?? selectedPayload, null, 2)}
            </pre>
          </div>
        </div>
      )}

        </>
      )}
    </div>
  )
}
