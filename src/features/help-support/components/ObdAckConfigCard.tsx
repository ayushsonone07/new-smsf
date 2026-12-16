import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Grip,
  Info,
  Layers,
  Loader2,
  PhoneCall,
  Save,
  Ticket,
  Users,
  type LucideIcon,
} from 'lucide-react'
import {
  fetchObdAckConfig,
  updateObdAckConfig,
  type TicketObdAckConfig,
} from '../../../api/help-center-config.api'

const TARGET_STATUSES = [
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'ESCALATED', label: 'Escalated' },
]

const RETRY_PRESETS = ['4h', '5d', '10d', '15d', '25d']
const PANEL_STYLE = 'min-w-0 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm sm:px-5'
const FIELD_STYLE =
  'w-full min-w-0 rounded-lg border border-slate-300/80 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
const TIMELINE_ITEM_STYLE =
  'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 @min-[42rem]:min-w-24 @min-[42rem]:flex-1 @min-[42rem]:grid-cols-1 @min-[42rem]:justify-items-center'
const TIMELINE_LABEL_STYLE = 'w-fit rounded-lg px-2 py-1 text-xs font-bold whitespace-nowrap'
const TIMELINE_MARKER_STYLE =
  'relative hidden h-5 w-full items-center justify-center before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-blue-300 @min-[42rem]:flex'

function formatRetryOffset(offset: string) {
  const match = /^([+-]?\d+)\s*([hdm])?$/i.exec(offset)
  if (!match) return offset

  const [, amount, suffix] = match
  const unit = { h: 'hour', d: 'day', m: 'minute' }[suffix?.toLowerCase() ?? 'h']
  const prefix = /^[+-]/.test(amount) ? '' : '+'
  return `${prefix}${amount} ${unit}${Math.abs(Number(amount)) === 1 ? '' : 's'}`
}

interface PolicySectionProps {
  number: number
  title: string
  description: string
  icon?: LucideIcon
  summary?: ReactNode
  className?: string
  children: ReactNode
}

function PolicySection({ number, title, description, icon: Icon, summary, className = '', children }: PolicySectionProps) {
  const headingId = `obd-policy-section-${number}`

  return (
    <section aria-labelledby={headingId} className={`${PANEL_STYLE} ${className}`}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-100 text-base font-bold text-blue-700">
          {number}
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="text-base font-bold tracking-tight sm:text-lg">{title}</h3>
          <p className="text-sm leading-snug text-slate-600">{description}</p>
          {summary}
        </div>
        {Icon && (
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700 sm:grid">
            <Icon size={22} aria-hidden="true" />
          </span>
        )}
      </div>
      {children}
    </section>
  )
}

export function ObdAckConfigCard() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<TicketObdAckConfig>({
    enabled: true,
    protectedStatuses: 'RESOLVED,CLOSED,ESCALATED',
    retrySchedule: '4h,5d,10d,15d,25d',
    positiveDtmf: '1',
    negativeDtmf: '2',
    callingWindowStart: '09:00',
    callingWindowEnd: '20:00',
    notifyOnExhausted: true,
  })
  const [savedNotice, setSavedNotice] = useState('')
  const [isScheduleEditorOpen, setIsScheduleEditorOpen] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['help-center-obd-ack-config'],
    queryFn: fetchObdAckConfig,
    staleTime: 0,
  })

  useEffect(() => {
    if (data) {
      setForm({
        enabled: data.enabled ?? true,
        protectedStatuses: data.protectedStatuses || 'RESOLVED,CLOSED,ESCALATED',
        retrySchedule: data.retrySchedule || '4h,5d,10d,15d,25d',
        positiveDtmf: data.positiveDtmf || '1',
        negativeDtmf: data.negativeDtmf || '2',
        callingWindowStart: data.callingWindowStart || '09:00',
        callingWindowEnd: data.callingWindowEnd || '20:00',
        notifyOnExhausted: data.notifyOnExhausted ?? true,
      })
    }
  }, [data])

  const saveMutation = useMutation({
    mutationFn: updateObdAckConfig,
    onSuccess: (updated) => {
      queryClient.setQueryData(['help-center-obd-ack-config'], updated)
      setSavedNotice('OBD Acknowledgement & Retry Policy saved successfully.')
      setTimeout(() => setSavedNotice(''), 3500)
    },
  })

  const selectedStatuses = form.protectedStatuses
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)

  const toggleProtectedStatus = (status: string) => {
    const next = selectedStatuses.includes(status)
      ? selectedStatuses.filter((s) => s !== status)
      : [...selectedStatuses, status]
    setForm((prev) => ({ ...prev, protectedStatuses: next.join(',') }))
  }

  const parsedRetries = form.retrySchedule
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const totalCalls = 1 + parsedRetries.length

  const setRetryOffset = (index: number, offset: string) => {
    const nextRetries = parsedRetries.map((retry, retryIndex) => retryIndex === index ? offset : retry)
    setForm((prev) => ({ ...prev, retrySchedule: nextRetries.join(',') }))
  }

  if (isLoading) {
    return (
      <div role="status" className={`${PANEL_STYLE} flex items-center gap-2 text-sm text-slate-600`}>
        <Loader2 className="size-4 animate-spin text-blue-600" aria-hidden="true" />
        Loading OBD acknowledgement policy...
      </div>
    )
  }

  return (
    <div className="grid gap-3">
      <section aria-labelledby="obd-confirmation-title" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-blue-200/70 bg-[#e9f1fe] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-100 text-blue-600">
            <PhoneCall size={24} aria-hidden="true" />
          </span>
          <div>
            <h2 id="obd-confirmation-title" className="text-base font-bold tracking-tight sm:text-lg">Customer confirmation via OBD</h2>
            <p className="text-sm leading-snug text-slate-700">
              Hold ticket closure until the customer confirms via Airtel OBD DTMF. Retry offsets start from the first call (T0).
            </p>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-3 pl-14 text-sm font-bold @min-[64rem]:pl-0">
          <input
            type="checkbox"
            role="switch"
            aria-label="OBD gate"
            checked={form.enabled}
            onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="peer sr-only"
          />
          <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-slate-400 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-blue-600 peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600" />
          <span className={`border-l border-blue-200 pl-3 ${form.enabled ? 'text-green-800' : 'text-slate-600'}`}>
            {form.enabled ? 'OBD Gate Enabled' : 'OBD Gate Disabled'}
          </span>
        </label>
      </section>

      <div className="grid gap-3 @min-[51rem]:grid-cols-2">
        <PolicySection
          number={1}
          title="When to request confirmation"
          description={`The ticket waits for customer acknowledgement until it receives DTMF ${form.positiveDtmf}.`}
          icon={Ticket}
        >
          <div className="mt-3 flex flex-wrap gap-2 sm:pl-12">
            {TARGET_STATUSES.map(({ value, label }) => {
              const active = selectedStatuses.includes(value)
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleProtectedStatus(value)}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-blue-50'
                  }`}
                >
                  <span aria-hidden="true" className={`grid size-4 place-items-center rounded border ${active ? 'border-white bg-white text-blue-700' : 'border-slate-400'}`}>
                    {active && <Check size={12} strokeWidth={3} />}
                  </span>
                  {label}
                </button>
              )
            })}
          </div>
        </PolicySection>

        <PolicySection
          number={2}
          title="Calling hours (IST)"
          description="Calls outside this window move to the next allowed start time."
          icon={Clock}
        >
          <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-5 sm:pl-12">
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-semibold text-slate-600">Start Time</span>
              <input
                type="time"
                value={form.callingWindowStart}
                onChange={(e) => setForm((prev) => ({ ...prev, callingWindowStart: e.target.value }))}
                className={`${FIELD_STYLE} h-10 bg-white`}
              />
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-semibold text-slate-600">End Time</span>
              <input
                type="time"
                value={form.callingWindowEnd}
                onChange={(e) => setForm((prev) => ({ ...prev, callingWindowEnd: e.target.value }))}
                className={`${FIELD_STYLE} h-10 bg-white`}
              />
            </label>
          </div>
        </PolicySection>

        <PolicySection
          number={3}
          title="Retry schedule"
          description="Set when each retry is due using offsets from the first call (T0)."
          className="col-span-full relative"
          summary={
            <span className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-blue-100 px-3 py-1.5 text-xs font-bold text-blue-700 @min-[52rem]:absolute @min-[52rem]:right-5 @min-[52rem]:top-4 @min-[52rem]:mt-0">
              <Layers size={16} aria-hidden="true" />
              Total: {totalCalls} {totalCalls === 1 ? 'call' : 'calls'} (1 initial + {parsedRetries.length} {parsedRetries.length === 1 ? 'retry' : 'retries'})
            </span>
          }
        >
          <div className="mt-4 @min-[42rem]:flex @min-[42rem]:items-end @min-[42rem]:gap-3">
            <p className="mb-2 text-xs font-semibold text-slate-600 @min-[42rem]:mb-0 @min-[42rem]:flex @min-[42rem]:min-h-9 @min-[42rem]:shrink-0 @min-[42rem]:items-center">
              Offsets (from first call)
            </p>
            <ol className="m-0 flex min-w-0 flex-1 list-none flex-col gap-2 p-0 @min-[42rem]:flex-row @min-[42rem]:gap-0 @min-[42rem]:overflow-x-auto @min-[42rem]:py-1">
              <li className={TIMELINE_ITEM_STYLE}>
                <span className={`${TIMELINE_LABEL_STYLE} bg-blue-200 text-blue-950`}>Initial call (T0)</span>
                <span aria-hidden="true" className={`${TIMELINE_MARKER_STYLE} before:left-1/2`}>
                  <span className="z-10 size-4 rounded-full border-2 border-blue-600 bg-blue-600 ring-2 ring-white ring-inset" />
                </span>
                <span className="grid h-9 w-full max-w-36 place-items-center rounded-lg bg-slate-100 text-sm font-semibold text-slate-500 @min-[42rem]:w-[calc(100%_-_0.75rem)]">T0</span>
              </li>
              {parsedRetries.map((offset, index) => {
                const options = RETRY_PRESETS.includes(offset) ? RETRY_PRESETS : [...RETRY_PRESETS, offset]
                return (
                  <li key={index} className={TIMELINE_ITEM_STYLE}>
                    <label htmlFor={`obd-retry-${index}`} className={`${TIMELINE_LABEL_STYLE} bg-blue-100 text-blue-800`}>Retry {index + 1}</label>
                    <span aria-hidden="true" className={`${TIMELINE_MARKER_STYLE} ${index === parsedRetries.length - 1 ? 'before:right-1/2' : ''}`}>
                      <span className="z-10 size-4 rounded-full border-2 border-blue-600 bg-white" />
                    </span>
                    <div className="relative w-full max-w-36 @min-[42rem]:w-[calc(100%_-_0.75rem)]">
                      <select
                        id={`obd-retry-${index}`}
                        value={offset}
                        onChange={(e) => setRetryOffset(index, e.target.value)}
                        className={`${FIELD_STYLE} h-9 appearance-none bg-slate-50 pr-7`}
                      >
                        {options.map((option) => (
                          <option key={option} value={option}>{formatRetryOffset(option)}</option>
                        ))}
                      </select>
                      <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600" />
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-blue-50 px-3 py-2 text-sm">
            <p className="flex items-start gap-2">
              <Info size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-blue-600" />
              Each retry offset is measured from the first call (T0).
            </p>
            <button
              type="button"
              aria-expanded={isScheduleEditorOpen}
              aria-controls="obd-custom-schedule"
              onClick={() => setIsScheduleEditorOpen((open) => !open)}
              className="rounded font-semibold text-blue-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isScheduleEditorOpen ? 'Hide schedule editor' : 'Edit custom schedule'}
            </button>
          </div>
          <div id="obd-custom-schedule" hidden={!isScheduleEditorOpen} className="mt-3">
            <label htmlFor="obd-retry-schedule" className="block text-sm font-semibold">Custom retry offsets</label>
            <p id="obd-retry-schedule-hint" className="mb-1 text-xs text-slate-600">
              Separate offsets with commas. Use h for hours, d for days, or m for minutes.
            </p>
            <input
              id="obd-retry-schedule"
              type="text"
              aria-describedby="obd-retry-schedule-hint"
              value={form.retrySchedule}
              onChange={(e) => setForm((prev) => ({ ...prev, retrySchedule: e.target.value }))}
              placeholder={RETRY_PRESETS.join(',')}
              className={`${FIELD_STYLE} h-10 bg-white font-mono`}
            />
          </div>
        </PolicySection>

        <PolicySection
          number={4}
          title="Customer keypad response"
          description="Customers can respond on the call using DTMF keys."
        >
          <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:pl-12">
            <label className="flex min-w-0 items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-green-900">
              <Grip size={28} aria-hidden="true" className="shrink-0 text-green-600" />
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-base font-bold">
                  Press
                  <input
                    aria-label="DTMF key to confirm"
                    type="text"
                    maxLength={4}
                    value={form.positiveDtmf}
                    onChange={(e) => setForm((prev) => ({ ...prev, positiveDtmf: e.target.value }))}
                    className="w-[5ch] min-w-0 rounded border-b border-green-600/60 bg-transparent px-1 focus-visible:outline-2 focus-visible:outline-green-700"
                  />
                </span>
                <span className="block text-xs text-slate-800">Confirm (Acknowledge)</span>
              </span>
            </label>
            <label className="flex min-w-0 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-800">
              <Grip size={28} aria-hidden="true" className="shrink-0 text-red-600" />
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-base font-bold">
                  Press
                  <input
                    aria-label="DTMF key to reject"
                    type="text"
                    maxLength={4}
                    value={form.negativeDtmf}
                    onChange={(e) => setForm((prev) => ({ ...prev, negativeDtmf: e.target.value }))}
                    className="w-[5ch] min-w-0 rounded border-b border-red-600/60 bg-transparent px-1 focus-visible:outline-2 focus-visible:outline-red-700"
                  />
                </span>
                <span className="block text-xs text-slate-800">Reject (Do not confirm)</span>
              </span>
            </label>
          </div>
        </PolicySection>

        <PolicySection
          number={5}
          title="If no response after all attempts"
          description="When all retries finish with no customer response, raise a manual follow-up."
          icon={Users}
        >
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm sm:pl-12">
            <input
              type="checkbox"
              checked={form.notifyOnExhausted}
              onChange={(e) => setForm((prev) => ({ ...prev, notifyOnExhausted: e.target.checked }))}
              className="mt-0.5 size-4 shrink-0 accent-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            />
            Notify the department user and department head for manual follow-up.
          </label>
        </PolicySection>
      </div>

      <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-3">
        {saveMutation.isError && (
          <p role="alert" className="mr-auto rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
            {saveMutation.error instanceof Error ? saveMutation.error.message : 'Failed to save OBD acknowledgement policy.'}
          </p>
        )}
        {savedNotice && (
          <p role="status" className="mr-auto flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
            <CheckCircle2 size={16} aria-hidden="true" /> {savedNotice}
          </p>
        )}
        <button
          type="button"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate(form)}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
        >
          {saveMutation.isPending ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
          {saveMutation.isPending ? 'Saving...' : 'Save OBD Policy'}
        </button>
      </footer>
    </div>
  )
}
