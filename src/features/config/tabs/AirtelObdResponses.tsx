import { useCallback, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Copy, Download, Eye, PhoneCall, RefreshCw, Search, Users, X } from 'lucide-react'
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

function DetailFields({
  fields,
  onCopy,
}: {
  fields: Array<{ label: string; value: string | number | null | undefined; copyable?: boolean }>
  onCopy?: (val: string, label: string) => void
}) {
  return (
    <dl className="grid gap-2.5 sm:grid-cols-2">
      {fields.map(({ label, value, copyable }) => {
        const hasValue = Boolean(value || value === 0)
        return (
          <div key={label} className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
            <dd className="mt-1 flex items-center justify-between gap-2 break-words text-xs font-semibold text-slate-800">
              <span className="min-w-0 break-all">{hasValue ? value : EMPTY}</span>
              {copyable && hasValue && onCopy && (
                <button
                  type="button"
                  onClick={() => onCopy(String(value), label)}
                  className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  title={`Copy ${label}`}
                  aria-label={`Copy ${label}`}
                >
                  <Copy size={12} aria-hidden="true" />
                </button>
              )}
            </dd>
          </div>
        )
      })}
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
  const talkDuration = readField(raw, 'Conversation_Duration')
  const campaignFields: Array<{ label: string; value: string | number | null | undefined; copyable?: boolean }> = [
    { label: 'Campaign name', value: detail.campaignName },
    { label: 'Campaign ID', value: detail.campaignId, copyable: true },
    { label: 'Type / Purpose', value: detail.type },
    { label: 'Call direction', value: readField(raw, 'Call_Type', 'callType') },
    { label: 'Customer', value: item.customerName },
    { label: 'Customer ID', value: item.customerId ?? readField(raw, 'customerId') },
    { label: 'Service / SOP', value: [item.serviceType, item.subServiceName].filter(Boolean).join(' / ') },
    { label: 'Hangup cause', value: readField(raw, 'Hangup_Cause', 'hangupCause') },
  ]
  const networkFields: Array<{ label: string; value: string | number | null | undefined; copyable?: boolean }> = [
    { label: 'Conversation duration', value: talkDuration },
    { label: 'Billable duration', value: readField(raw, 'Billable_Duration') },
    { label: 'Waiting time', value: readField(raw, 'Caller_Waiting_Time') },
    { label: 'Caller operator', value: readField(raw, 'Caller_Operator_Name') },
    { label: 'Caller circle', value: readField(raw, 'Caller_Circle_Name') },
    { label: 'Session ID', value: item.sessionId || readField(raw, 'Session_ID', 'sessionId'), copyable: true },
    { label: 'Correlation ID', value: item.correlationId || readField(raw, 'Client_Correlation_Id', 'correlationId'), copyable: true },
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
      width={680}
      ariaLabel={detailTitle}
      header={
        <header className="ui-drawer__header border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <PhoneCall size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="ui-drawer__title truncate text-base font-bold text-slate-900">{detailTitle}</h2>
                <StatusPill status={detail.status} />
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{[detail.phone, detail.date, detail.time].filter(Boolean).join(' · ') || item.id}</span>
                {detail.phone && (
                  <button
                    type="button"
                    onClick={() => void copyText(detail.phone, 'Phone')}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Copy phone"
                    aria-label="Copy phone"
                  >
                    <Copy size={11} aria-hidden="true" />
                  </button>
                )}
              </p>
            </div>
          </div>
          <IconButton label="Close" icon={<X size={18} aria-hidden="true" />} onClick={onClose} />
        </header>
      }
    >
      <div className="space-y-4 p-5 bg-slate-50/40 min-h-full">
        {/* Quick KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Status</span>
            <div className="mt-1"><StatusPill status={detail.status} /></div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">DTMF Input</span>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {detail.dtmf ? <Pill tone="info" size="sm">DTMF {detail.dtmf}</Pill> : <span className="text-xs font-medium text-slate-400">None</span>}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Duration</span>
            <div className="mt-1 text-sm font-bold text-slate-900">{detail.duration || EMPTY}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Talk Time</span>
            <div className="mt-1 text-sm font-bold text-slate-900">{talkDuration || EMPTY}</div>
          </div>
        </div>

        <FilterTabs<DetailTab> tabs={detailTabs} value={tab} onChange={setTab} ariaLabel="Webhook details" />

        {tab === 'overview' && (
          <div role="tabpanel" aria-label="Overview" className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Campaign &amp; Call Summary</h3>
              <DetailFields
                fields={campaignFields.filter((f, i) => i < 4 || Boolean(f.value))}
                onCopy={(v, l) => void copyText(v, l)}
              />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Network &amp; Timing Metadata</h3>
              <DetailFields
                fields={networkFields.filter((f) => Boolean(f.value))}
                onCopy={(v, l) => void copyText(v, l)}
              />
            </section>
          </div>
        )}

        {tab === 'participants' && (
          <div role="tabpanel" aria-label="Participants & audio" className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Users size={14} aria-hidden="true" /> Participants ({participants.length})
              </h3>
              {participants.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No participant details were included in this webhook.</p>
              ) : (
                <div className="space-y-3">
                  {participants.map((participant, index) => (
                    <div key={index} className="rounded-xl border border-slate-200/80 p-3 space-y-2">
                      <div className="text-xs font-bold text-slate-700">Participant {index + 1}</div>
                      <DetailFields
                        fields={[
                          { label: 'Phone', value: readField(participant, 'participantAddress'), copyable: true },
                          { label: 'Role', value: readField(participant, 'participantType') },
                          { label: 'Status', value: readField(participant, 'status') },
                          { label: 'Hangup cause', value: readField(participant, 'hangupCause') },
                        ]}
                        onCopy={(v, l) => void copyText(v, l)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Audio References ({references.length})
              </h3>
              {references.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No audio reference was included.</p>
              ) : (
                <div className="space-y-2.5">
                  {references.map((reference) => (
                    <div key={reference} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <p className="break-all font-mono text-[11px] text-slate-700">{reference}</p>
                      {/^https?:\/\//i.test(reference) ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <audio controls preload="none" src={reference} className="h-8 flex-1 min-w-[200px]" />
                          <a className={buttonClass} href={reference} target="_blank" rel="noreferrer">
                            Open audio
                          </a>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">Playback is unavailable for this Airtel reference.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'json' && (
          <section role="tabpanel" aria-label="Raw JSON" className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
            {json ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Webhook Payload</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={buttonClass} onClick={() => void copyText(json, 'JSON')}>
                      <Copy size={14} aria-hidden="true" /> Copy JSON
                    </button>
                    <button type="button" className={buttonClass} onClick={exportJson}>
                      <Download size={14} aria-hidden="true" /> Export JSON
                    </button>
                  </div>
                </div>
                <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-100">
                  {json}
                </pre>
              </>
            ) : (
              <p className="text-xs text-slate-500 py-2">No raw webhook payload is available for this response.</p>
            )}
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
          <button
            type="button"
            onClick={() => void Promise.all([responses.refetch(), analytics.refetch()])}
            disabled={refreshing}
            className={'ml-auto ' + buttonClass}
          >
            <RefreshCw size={14} aria-hidden="true" className={refreshing ? 'animate-spin' : undefined} /> Refresh
          </button>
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
