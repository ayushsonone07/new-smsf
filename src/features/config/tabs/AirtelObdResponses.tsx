import { useCallback, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Copy, Download, Eye, RefreshCw, Search, X } from 'lucide-react'
import { getAirtelObdResponseAnalytics, getAirtelObdResponses, type AirtelObdResponseItem } from '../../../api/voice-campaign.api'
import { Drawer } from '../../../components/ui/Drawer'
import { FilterTabs, type FilterTab } from '../../../components/ui/FilterTabs'
import { IconButton } from '../../../components/ui/IconButton'
import { Pill } from '../../../components/ui/Pill'
import { StatTile } from '../../../components/ui/StatTile'
import { TablePagination } from '../../../components/ui/TablePagination'
import { showToast } from '../../../components/ui/showToast'

const DEFAULT_PAGE_SIZE = 20
const EMPTY = '—'
const buttonClass = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const filterClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700'
const detailTitle = 'Webhook response details'

type DetailTab = 'overview' | 'participants' | 'json'

const detailTabs: FilterTab<DetailTab>[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'participants', label: 'Participants & audio' },
  { value: 'json', label: 'Raw JSON' },
]

function readField(source: Record<string, unknown> | undefined, ...keys: string[]) {
  for (const key of keys) {
    const value = source?.[key]
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const text = String(value).trim()
    if (text && text.toLowerCase() !== 'null') return text
  }
  return ''
}

function readRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is Record<string, unknown> =>
    entry !== null && typeof entry === 'object' && !Array.isArray(entry),
  )
}

function getResponseDetails(item: AirtelObdResponseItem) {
  const raw = item.rawPayload
  const receivedAt = item.receivedAt ? new Date(item.receivedAt) : null
  return {
    date: receivedAt?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    time: receivedAt?.toLocaleTimeString('en-IN'),
    phone: item.phoneNumber || readField(raw, 'Caller_Number', 'customerNumber', 'destination'),
    type: item.callPurpose?.toLowerCase().replace(/_/g, ' '),
    campaignId: item.campaignId || readField(raw, 'Campaign_Id', 'campaignId', 'campaign_id'),
    campaignName: item.campaignName || readField(raw, 'Campaign_Name', 'campaignName', 'campaign_name'),
    status: item.callStatus || readField(raw, 'Overall_Call_Status', 'overallCallStatus', 'status'),
    dtmf: readField({ dtmfResponse: item.dtmfResponse }, 'dtmfResponse') || readField(raw, 'DTMF_Capture', 'dtmf', 'dtmfCapture'),
    duration: item.durationSeconds != null
      ? item.durationSeconds + 's'
      : readField(raw, 'Overall_Call_Duration'),
  }
}

function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase()
  return status ? (
    <Pill tone={normalized === 'answered' ? 'success' : normalized === 'missed' ? 'danger' : 'neutral'} size="sm">
      {status}
    </Pill>
  ) : <>{EMPTY}</>
}

async function copyText(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value)
    showToast({ type: 'success', message: label + ' copied' })
  } catch {
    showToast({ type: 'error', message: 'Clipboard unavailable' })
  }
}

function DetailFields({ fields }: { fields: [string, string | number | null | undefined][] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="mt-1.5 break-words text-sm font-medium text-slate-800">{value || value === 0 ? value : EMPTY}</dd>
        </div>
      ))}
    </dl>
  )
}

function ResponseDrawer({ item, onClose }: { item: AirtelObdResponseItem; onClose: () => void }) {
  const [tab, setTab] = useState<DetailTab>('overview')
  const detail = getResponseDetails(item)
  const raw = item.rawPayload
  const participants = readRecords(raw?.participants)
  const audios = [
    ...readRecords(raw?.audios),
    ...participants.flatMap((participant) => readRecords(participant.audios)),
  ].map((audio) => readField(audio, 'audioURL', 'audioUrl', 'url'))
  const references = [...new Set([readField(raw, 'Recording', 'recordingUrl'), ...audios].filter(Boolean))]
  const overviewFields: [string, string | number | null | undefined][] = [
    ['Call status', detail.status],
    ['DTMF', detail.dtmf],
    ['Duration', detail.duration],
    ['Type', detail.type],
    ['Campaign ID', detail.campaignId],
    ['Campaign name', detail.campaignName],
    ['Call direction', readField(raw, 'Call_Type', 'callType')],
    ['Conversation duration', readField(raw, 'Conversation_Duration')],
    ['Billable duration', readField(raw, 'Billable_Duration')],
    ['Waiting time', readField(raw, 'Caller_Waiting_Time')],
    ['Hangup cause', readField(raw, 'Hangup_Cause', 'hangupCause')],
    ['Caller operator', readField(raw, 'Caller_Operator_Name')],
    ['Caller circle', readField(raw, 'Caller_Circle_Name')],
    ['Session ID', item.sessionId || readField(raw, 'Session_ID', 'sessionId')],
    ['Correlation ID', item.correlationId || readField(raw, 'Client_Correlation_Id', 'correlationId')],
    ['Customer ID', item.customerId ?? readField(raw, 'customerId')],
    ['Customer', item.customerName],
    ['Service / SOP', [item.serviceType, item.subServiceName].filter(Boolean).join(' / ')],
  ]
  const json = tab === 'json' && raw && Object.keys(raw).length > 0
    ? JSON.stringify(raw, (key, value: unknown) => {
        const name = key.toLowerCase().replace(/[^a-z]/g, '')
        return /^(?:.*token|authorization|.*password|.*secret|apikey)$/.test(name) ? '[REDACTED]' : value
      }, 2)
    : ''

  function exportJson() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'airtel-webhook-response.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <Drawer
      open
      onClose={onClose}
      width={720}
      ariaLabel={detailTitle}
      header={
        <header className="ui-drawer__header">
          <div>
            <h2 className="ui-drawer__title">{detailTitle}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {[detail.phone, detail.date, detail.time].filter(Boolean).join(' · ') || item.id}
            </p>
          </div>
          <IconButton label="Close" icon={<X size={18} aria-hidden="true" />} onClick={onClose} />
        </header>
      }
    >
      <div className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <StatusPill status={detail.status} />
          <Pill tone="info" size="sm">{detail.dtmf ? 'DTMF ' + detail.dtmf : 'No DTMF input'}</Pill>
        </div>
        <FilterTabs<DetailTab> tabs={detailTabs} value={tab} onChange={setTab} ariaLabel="Webhook details" />

        {tab === 'overview' && (
          <section role="tabpanel" aria-label="Overview" className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Call summary</h3>
            <DetailFields fields={overviewFields.filter(([, value], index) => index < 6 || value || value === 0)} />
          </section>
        )}

        {tab === 'participants' && (
          <section role="tabpanel" aria-label="Participants & audio" className="space-y-4">
            {participants.length === 0 && <p className="text-sm text-slate-500">No participant details were included.</p>}
            {participants.map((participant, index) => (
              <section key={index} className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">Participant {index + 1}</h3>
                <DetailFields fields={[
                  ['Phone', readField(participant, 'participantAddress')],
                  ['Role', readField(participant, 'participantType')],
                  ['Status', readField(participant, 'status')],
                  ['Hangup cause', readField(participant, 'hangupCause')],
                ]} />
              </section>
            ))}
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Audio references</h3>
              {references.length === 0 && <p className="text-sm text-slate-500">No audio reference was included.</p>}
              {references.map((reference) => (
                <div key={reference} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="break-all font-mono text-xs text-slate-700">{reference}</p>
                  {/^https?:\/\//i.test(reference) ? (
                    <a className={buttonClass} href={reference} target="_blank" rel="noreferrer">Open audio</a>
                  ) : (
                    <p className="text-xs text-slate-500">Playback is unavailable for this Airtel reference.</p>
                  )}
                </div>
              ))}
            </section>
          </section>
        )}

        {tab === 'json' && (
          <section role="tabpanel" aria-label="Raw JSON" className="space-y-3">
            {json ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonClass} onClick={() => void copyText(json, 'JSON')}>
                    <Copy size={14} aria-hidden="true" /> Copy JSON
                  </button>
                  <button type="button" className={buttonClass} onClick={exportJson}>
                    <Download size={14} aria-hidden="true" /> Export JSON
                  </button>
                </div>
                <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-100">{json}</pre>
              </>
            ) : <p className="text-sm text-slate-500">No raw webhook payload is available for this response.</p>}
          </section>
        )}
      </div>
    </Drawer>
  )
}

export function AirtelObdResponses({ refreshSignal }: { refreshSignal: number }) {
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [dtmf, setDtmf] = useState('')
  const [selectedItem, setSelectedItem] = useState<AirtelObdResponseItem | null>(null)
  const closeDetails = useCallback(() => setSelectedItem(null), [])
  const digit = dtmf === 'none' ? '' : dtmf
  const responses = useQuery({
    queryKey: ['airtel-obd-responses', page, pageSize, digit, refreshSignal],
    queryFn: () => getAirtelObdResponses({ dtmf: digit || undefined, page, size: pageSize }),
    placeholderData: keepPreviousData,
  })
  const analytics = useQuery({
    queryKey: ['airtel-obd-responses', 'analytics', refreshSignal],
    queryFn: ({ signal }) => getAirtelObdResponseAnalytics(signal),
  })
  const { data, isError, isPlaceholderData, isPending } = responses
  const tableLoading = isPending || isPlaceholderData
  const refreshing = responses.isFetching || analytics.isFetching
  const stats = analytics.data
  const records = (data?.data ?? data?.content ?? []).map((item) => ({ item, ...getResponseDetails(item) }))
  const total = data?.totalElements ?? records.length
  const query = search.trim().toLowerCase()
  const visible = records.filter((row) =>
    (!query || [row.phone, row.campaignId, row.campaignName].some((value) => value.toLowerCase().includes(query))) &&
    (!status || row.status.toLowerCase() === status) &&
    (dtmf !== 'none' || !row.dtmf),
  )

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-slate-900">
            Airtel OBD Webhook Responses
            {!tableLoading && !isError && <Pill tone="info" size="sm">{total}</Pill>}
          </h2>
          <p className="mt-1 text-xs text-slate-500">Incoming CDR &amp; DTMF callbacks</p>
        </div>
        <button type="button" onClick={() => void Promise.all([responses.refetch(), analytics.refetch()])} disabled={refreshing} className={buttonClass}>
          <RefreshCw size={14} aria-hidden="true" className={refreshing ? 'animate-spin' : undefined} /> Refresh
        </button>
      </div>

      <section aria-labelledby="airtel-webhook-analytics" className="space-y-3">
        <h3 id="airtel-webhook-analytics" className="text-sm font-semibold text-slate-900">Webhook analytics</h3>
        {analytics.isError && !stats && <p role="status" className="text-xs text-slate-500">Could not load Airtel webhook analytics. Use Refresh to try again.</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatTile label="Total callbacks" value={stats?.totalCallbacks.toLocaleString('en-IN') ?? EMPTY} />
          <StatTile label="Answered" value={stats?.answered.toLocaleString('en-IN') ?? EMPTY} tone="success" />
          <StatTile label="Missed" value={stats?.missed.toLocaleString('en-IN') ?? EMPTY} tone="danger" />
          <StatTile label="DTMF received" value={stats?.dtmfReceived.toLocaleString('en-IN') ?? EMPTY} tone="primary" />
          <StatTile label="Answer rate" value={stats ? (stats.totalCallbacks ? stats.answered / stats.totalCallbacks * 100 : 0).toFixed(1) + '%' : EMPTY} tone="success" />
          <StatTile label="Average duration" value={stats?.averageDurationSeconds == null ? EMPTY : stats.averageDurationSeconds.toFixed(1) + 's'} />
        </div>
      </section>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <label className={'flex min-w-48 flex-1 items-center gap-2 focus-within:ring-2 focus-within:ring-indigo-500 ' + filterClass}>
            <Search size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search webhook responses on this page"
              placeholder="Search this page by phone, campaign ID or name"
              className="w-full min-w-0 outline-none"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select aria-label="Call status on this page" className={filterClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="answered">Answered</option>
            <option value="missed">Missed</option>
          </select>
          <select
            aria-label="DTMF"
            className={filterClass}
            value={dtmf}
            onChange={(event) => {
              const next = event.target.value
              if ((next === 'none' ? '' : next) !== digit) setPage(0)
              setDtmf(next)
            }}
          >
            <option value="">All DTMF</option>
            <option value="1">DTMF: 1</option>
            <option value="2">DTMF: 2</option>
            <option value="0">DTMF: 0</option>
            <option value="none">No input on this page</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                {['Received at', 'Phone', 'Type', 'Campaign ID', 'Campaign name', 'Status', 'DTMF', 'Duration', 'Details'].map((column) => (
                  <th key={column} scope="col" className="px-3 py-3">{column}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {(tableLoading || isError || visible.length === 0) && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    {tableLoading ? 'Loading webhook responses…' : isError ? 'Could not load webhook responses. Use Refresh to try again.'
                      : records.length > 0 ? 'No matching responses on this page.' : 'No Airtel OBD webhook responses found.'}
                  </td>
                </tr>
              )}
              {!tableLoading && !isError && visible.map((row) => (
                <tr key={row.item.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3">
                    <span className="font-semibold">{row.date || EMPTY}</span>
                    {row.time && <span className="mt-0.5 block text-slate-500">{row.time}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold">{row.phone || EMPTY}</td>
                  <td className="px-3 py-3">
                    {row.type ? <Pill tone="info" size="sm" className="capitalize">{row.type}</Pill> : EMPTY}
                  </td>
                  <td className="px-3 py-3">
                    {row.campaignId ? (
                      <div className="flex items-center gap-1">
                        <span className="max-w-40 break-all font-mono text-[11px]">{row.campaignId}</span>
                        <IconButton size="sm" label="Copy campaign ID" icon={<Copy size={13} aria-hidden="true" />} onClick={() => void copyText(row.campaignId, 'Campaign ID')} />
                      </div>
                    ) : EMPTY}
                  </td>
                  <td className="max-w-64 break-all px-3 py-3 font-mono text-[11px]">{row.campaignName || EMPTY}</td>
                  <td className="px-3 py-3"><StatusPill status={row.status} /></td>
                  <td className="px-3 py-3">{row.dtmf ? <Pill tone="info" size="sm">{row.dtmf}</Pill> : EMPTY}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold">{row.duration || EMPTY}</td>
                  <td className="px-3 py-3">
                    <button type="button" className={buttonClass} onClick={() => setSelectedItem(row.item)}>
                      <Eye size={14} aria-hidden="true" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!tableLoading && !isError && visible.length < records.length && (
          <p className="px-3 pb-2 pt-3 text-xs text-slate-500">Showing {visible.length} matching responses on this page</p>
        )}
        <nav aria-label="Webhook response pages">
          <TablePagination
            page={page}
            pageSize={pageSize}
            totalResults={total}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPage(0)
              setPageSize(size)
            }}
            disabled={tableLoading || isError}
          />
        </nav>
      </div>
      {selectedItem && <ResponseDrawer key={selectedItem.id} item={selectedItem} onClose={closeDetails} />}
    </section>
  )
}
