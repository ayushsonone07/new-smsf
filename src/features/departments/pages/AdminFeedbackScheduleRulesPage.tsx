import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  Loader2,
  MailCheck,
  Play,
  RefreshCw,
  Save,
  Settings,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import {
  fetchFeedbackConfig,
  updateFeedbackConfig,
  type ServiceFeedbackConfig,
} from '../../../api/feedback-calls.api'

export function AdminFeedbackScheduleRulesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [configForm, setConfigForm] = useState<ServiceFeedbackConfig>({
    enabled: true,
    callingWindowStart: '09:00',
    callingWindowEnd: '20:00',
    checkpointSchedule: '0d,5d,10d,20d,25d',
    missedRetrySchedule: '4h,1d',
    positiveDtmf: '1',
    negativeDtmf: '2',
    notifyOnNegativeFeedback: true,
  })

  const { data: configData, isLoading } = useQuery({
    queryKey: ['feedback-calls-config'],
    queryFn: fetchFeedbackConfig,
  })

  useEffect(() => {
    if (configData) setConfigForm(configData)
  }, [configData])

  const showToast = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text })
    window.setTimeout(() => setNotice(null), 4500)
  }

  const saveConfigMutation = useMutation({
    mutationFn: updateFeedbackConfig,
    onSuccess: (updated) => {
      setConfigForm(updated)
      queryClient.invalidateQueries({ queryKey: ['feedback-calls-config'] })
      queryClient.invalidateQueries({ queryKey: ['feedback-calls-cycles'] })
      queryClient.invalidateQueries({ queryKey: ['feedback-calls-analytics'] })
      showToast('ok', 'Feedback Call configuration & retry schedule saved.')
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to save configuration.')
    },
  })

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void navigate({ to: '/admin/feedback-calls' })}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Feedback Calls
          </button>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              Service Feedback — Schedule &amp; Rules
            </h1>
            <p className="text-[11px] text-slate-500">
              Review how feedback cycles work across all cases, then adjust your schedule and alert settings below.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold ${
            configForm.enabled
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-100 text-slate-600'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              configForm.enabled ? 'bg-emerald-500' : 'bg-slate-400'
            }`}
          />
          {configForm.enabled ? 'OBD Feedback: ON' : 'OBD Feedback: OFF'}
        </span>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* ── SECTION 1: RULES & INSTRUCTIONS ── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
            <BookOpen className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Rules &amp; How It Works</h2>
            <p className="text-xs text-slate-500">
              Step-by-step lifecycle of a feedback call cycle and how every outcome is handled.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Play className="h-4 w-4 text-purple-600" />
              1. How a Feedback Cycle Starts (T0)
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600 list-disc pl-4">
              <li>
                <strong>Master Switch:</strong> <code>OBD Feedback</code> must be <strong>ON</strong> for scheduled calls and new cycles to run.
              </li>
              <li>
                <strong>Manual Start:</strong> Click <strong>+ Start Feedback Call (T0)</strong> on the Feedback Calls page, select a customer &amp; service, and launch immediately.
              </li>
              <li>
                <strong>Calling Window:</strong> Calls only dial between <strong>{configForm.callingWindowStart} – {configForm.callingWindowEnd} IST</strong>; any call scheduled outside this window waits for the next open window.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Clock className="h-4 w-4 text-blue-600" />
              2. Recurring Checkpoint Timeline
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Each cycle automatically dials the customer at the configured offsets from start day <strong>T0</strong>:
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {(configForm.checkpointSchedule || '0d,5d,10d,20d,25d')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .map((step, idx, arr) => (
                  <span key={step + idx} className="inline-flex items-center gap-1.5">
                    <span className="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-purple-700">
                      {idx === 0 ? `T0 (${step})` : `+${step}`}
                    </span>
                    {idx < arr.length - 1 && <span className="text-slate-400 text-xs">→</span>}
                  </span>
                ))}
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            All Call Cases &amp; System Actions
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <ThumbsUp className="h-4 w-4" />
                Case 1: Positive (DTMF {configForm.positiveDtmf})
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-emerald-900/80">
                Customer presses <strong>{configForm.positiveDtmf}</strong>. Feedback is marked <strong>Positive</strong> and the cycle schedules the next checkpoint automatically.
              </p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                <ThumbsDown className="h-4 w-4" />
                Case 2: Negative (DTMF {configForm.negativeDtmf})
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-rose-900/80">
                Customer presses <strong>{configForm.negativeDtmf}</strong>. Feedback is marked <strong>Negative</strong>.{' '}
                {configForm.notifyOnNegativeFeedback
                  ? 'An alert email is automatically sent to the Department Head & Assigned User.'
                  : 'Email alerts are currently OFF.'}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                Case 3: Missed / No DTMF
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-amber-900/80">
                If the call is unanswered or no key is pressed, the system retries automatically using{' '}
                <strong>{configForm.missedRetrySchedule || '4h,1d'}</strong> inside the IST calling window.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <RefreshCw className="h-4 w-4 text-slate-600" />
                Case 4: Cycle States &amp; Controls
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
                <strong>ACTIVE</strong> runs checkpoints; <strong>COMPLETED</strong> means all checkpoints finished;{' '}
                <strong>CANCELLED</strong> stops future calls. Use <strong>▶</strong> to call now or <strong>👁</strong> for attempt logs.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 2: CONFIGURATION ── */}
      <section className="rounded-2xl border border-purple-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
            <Settings className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              SuperAdmin Service Feedback Configuration
            </h2>
            <p className="text-xs text-slate-500">
              Configure calling window, T0 checkpoint schedule, missed-call retries, and negative feedback email alerts.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-purple-600" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Checkpoint Schedule from T0
                </label>
                <input
                  type="text"
                  value={configForm.checkpointSchedule}
                  onChange={(e) => setConfigForm((p) => ({ ...p, checkpointSchedule: e.target.value }))}
                  placeholder="0d,5d,10d,20d,25d"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-purple-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Comma-separated days from start day T0 (e.g. 0d,5d,10d,20d,25d).
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Missed Call Retry Schedule
                </label>
                <input
                  type="text"
                  value={configForm.missedRetrySchedule}
                  onChange={(e) => setConfigForm((p) => ({ ...p, missedRetrySchedule: e.target.value }))}
                  placeholder="4h,1d"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-purple-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Retries if a call is missed/no DTMF (e.g. 4h,1d = 4 hours then 1 day).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Window Start (IST)
                  </label>
                  <input
                    type="time"
                    value={configForm.callingWindowStart}
                    onChange={(e) => setConfigForm((p) => ({ ...p, callingWindowStart: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Window End (IST)
                  </label>
                  <input
                    type="time"
                    value={configForm.callingWindowEnd}
                    onChange={(e) => setConfigForm((p) => ({ ...p, callingWindowEnd: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Positive DTMF Key
                </label>
                <input
                  type="text"
                  value={configForm.positiveDtmf}
                  onChange={(e) => setConfigForm((p) => ({ ...p, positiveDtmf: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Negative DTMF Key
                </label>
                <input
                  type="text"
                  value={configForm.negativeDtmf}
                  onChange={(e) => setConfigForm((p) => ({ ...p, negativeDtmf: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800"
                />
              </div>

              <div className="flex items-center pt-5">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/50 p-3 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={configForm.notifyOnNegativeFeedback}
                    onChange={(e) =>
                      setConfigForm((p) => ({ ...p, notifyOnNegativeFeedback: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span>
                    <span className="flex items-center gap-1 font-bold text-rose-700">
                      <MailCheck className="h-3.5 w-3.5" /> Shoot Email on Negative Feedback (DTMF {configForm.negativeDtmf})
                    </span>
                    <span className="block text-[11px] font-normal text-slate-500">
                      Notify Department Head &amp; Assigned Department User automatically.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                disabled={saveConfigMutation.isPending}
                onClick={() => saveConfigMutation.mutate(configForm)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50"
              >
                {saveConfigMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Configuration
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
