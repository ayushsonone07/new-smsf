import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PhoneCall, Clock, Save, Loader2, CheckCircle2, BellRing } from 'lucide-react'
import {
  fetchObdAckConfig,
  updateObdAckConfig,
  type TicketObdAckConfig,
} from '../../../api/help-center-config.api'
import { Card } from '../../../components/ui/Card'

const ALL_TARGET_STATUSES = ['RESOLVED', 'CLOSED', 'ESCALATED']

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

  if (isLoading) {
    return (
      <Card className="mt-6 p-6">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading OBD Acknowledgement Policy...
        </div>
      </Card>
    )
  }

  return (
    <Card className="mt-6 p-6">
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
            <PhoneCall size={18} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Customer OBD Acknowledgement &amp; Retry Policy
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Hold ticket closure until customer confirms via Airtel OBD DTMF. Retries calculate from 1st call (T0).
            </p>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
          />
          {form.enabled ? 'OBD Gate Enabled' : 'OBD Gate Disabled'}
        </label>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {/* Protected Statuses */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <span className="block text-xs font-bold text-slate-800">
            Statuses Requiring Customer OBD Confirmation
          </span>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Status stays in &ldquo;Waiting for Customer Acknowledgement&rdquo; until DTMF {form.positiveDtmf} is received.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {ALL_TARGET_STATUSES.map((st) => {
              const active = selectedStatuses.includes(st)
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => toggleProtectedStatus(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              )
            })}
          </div>
        </div>

        {/* Calling Window (IST) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Clock size={14} className="text-purple-600" />
            Allowed Calling Window (IST)
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Retries falling outside this window automatically shift to the next window start.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">Start Time</span>
              <input
                type="time"
                value={form.callingWindowStart}
                onChange={(e) => setForm((prev) => ({ ...prev, callingWindowStart: e.target.value }))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">End Time</span>
              <input
                type="time"
                value={form.callingWindowEnd}
                onChange={(e) => setForm((prev) => ({ ...prev, callingWindowEnd: e.target.value }))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800"
              />
            </label>
          </div>
        </div>

        {/* Retry Schedule */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-bold text-slate-800">
                Retry Schedule Offsets from 1st Call (T0)
              </span>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Comma-separated offsets using <code className="rounded bg-slate-200 px-1">h</code> (hours) or{' '}
                <code className="rounded bg-slate-200 px-1">d</code> (days). Example: <code>4h,5d,10d,15d,25d</code>
              </p>
            </div>
            <span className="rounded-full bg-purple-100 px-2.5 py-1 text-[11px] font-bold text-purple-800">
              Total Calls: {totalCalls} (1 Initial + {parsedRetries.length} Retries)
            </span>
          </div>

          <input
            type="text"
            value={form.retrySchedule}
            onChange={(e) => setForm((prev) => ({ ...prev, retrySchedule: e.target.value }))}
            placeholder="4h,5d,10d,15d,25d"
            className="mt-3 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs font-semibold text-slate-800 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
          />

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
              #1: Immediate (T0)
            </span>
            {parsedRetries.map((offset, idx) => (
              <span
                key={`${offset}-${idx}`}
                className="rounded-md bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200"
              >
                #{idx + 2}: T0 + {offset}
              </span>
            ))}
          </div>
        </div>

        {/* DTMF + Exhausted Notification */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <span className="block text-xs font-bold text-slate-800">DTMF Key Mapping</span>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-emerald-700">Positive (Confirm)</span>
              <input
                type="text"
                maxLength={4}
                value={form.positiveDtmf}
                onChange={(e) => setForm((prev) => ({ ...prev, positiveDtmf: e.target.value }))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-center font-mono text-xs font-bold text-slate-800"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-red-700">Negative (Reject)</span>
              <input
                type="text"
                maxLength={4}
                value={form.negativeDtmf}
                onChange={(e) => setForm((prev) => ({ ...prev, negativeDtmf: e.target.value }))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-center font-mono text-xs font-bold text-slate-800"
              />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <BellRing size={14} className="text-amber-600" />
              Max Retries Exhausted Alert
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Notify Department User &amp; Department Head when all attempts complete with no customer response so they can trigger a manual call.
            </p>
          </div>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={form.notifyOnExhausted}
              onChange={(e) => setForm((prev) => ({ ...prev, notifyOnExhausted: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
            />
            Notify Department User &amp; Head on Exhausted
          </label>
        </div>
      </div>

      {saveMutation.isError && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {saveMutation.error instanceof Error ? saveMutation.error.message : 'Failed to save OBD acknowledgement policy.'}
        </p>
      )}
      {savedNotice && (
        <p className="mt-4 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 size={14} /> {savedNotice}
        </p>
      )}

      <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
        <button
          type="button"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate(form)}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-purple-600 px-5 text-xs font-bold text-white shadow-sm transition hover:bg-purple-700 disabled:opacity-60"
        >
          {saveMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          {saveMutation.isPending ? 'Saving...' : 'Save OBD Policy'}
        </button>
      </div>
    </Card>
  )
}
