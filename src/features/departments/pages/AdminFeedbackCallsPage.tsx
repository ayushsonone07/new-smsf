import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  MailCheck,
  PhoneCall,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ThumbsDown,
  ThumbsUp,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'
import {
  cancelFeedbackCycle,
  fetchFeedbackAnalytics,
  fetchFeedbackAttempts,
  fetchFeedbackConfig,
  fetchFeedbackCycles,
  searchFeedbackCustomers,
  triggerAllFeedbackCycles,
  triggerFeedbackCallNow,
  triggerFeedbackCycle,
  updateFeedbackConfig,
  type FeedbackCustomerOption,
  type ServiceFeedbackConfig,
  type ServiceFeedbackCycle,
} from '../../../api/feedback-calls.api'
import { RefreshButton } from '../../../components/ui/RefreshButton'

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function FeedbackBadge({ feedback }: { feedback: string }) {
  const f = (feedback || 'PENDING').toUpperCase()
  if (f === 'POSITIVE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
        <ThumbsUp className="h-3 w-3" /> Positive
      </span>
    )
  }
  if (f === 'NEGATIVE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
        <ThumbsDown className="h-3 w-3" /> Negative
      </span>
    )
  }
  if (f === 'NO_RESPONSE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
        <XCircle className="h-3 w-3" /> No Response
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
      <Clock className="h-3 w-3" /> Pending
    </span>
  )
}

function CycleStatusBadge({ status }: { status: string }) {
  const s = (status || 'ACTIVE').toUpperCase()
  if (s === 'COMPLETED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" /> COMPLETED
      </span>
    )
  }
  if (s === 'CANCELLED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
        CANCELLED
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
      ACTIVE
    </span>
  )
}

export function AdminFeedbackCallsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Filters & Pagination
  const [search, setSearch] = useState('')
  const [feedbackFilter, setFeedbackFilter] = useState('ALL')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [cycleStatusFilter, setCycleStatusFilter] = useState('ALL')
  const [page, setPage] = useState(0)

  // Settings Panel
  const [showSettings, setShowSettings] = useState(false)
  const [settingsTab, setSettingsTab] = useState<'config' | 'rules'>('config')
  const [configForm, setConfigForm] = useState<ServiceFeedbackConfig>({
    enabled: true,
    checkpointSchedule: '0d,5d,10d,20d,25d',
    missedRetrySchedule: '4h,1d',
    positiveDtmf: '1',
    negativeDtmf: '2',
    callingWindowStart: '09:00',
    callingWindowEnd: '20:00',
    notifyOnNegativeFeedback: true,
  })
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Manual Trigger Modal
  const [triggerOpen, setTriggerOpen] = useState(false)
  const [triggerMode, setTriggerMode] = useState<'ALL' | 'SINGLE'>('ALL')
  const [triggerDepartment, setTriggerDepartment] = useState('ALL')
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<FeedbackCustomerOption | null>(null)
  const [selectedServiceType, setSelectedServiceType] = useState('')
  const [triggerWinStart, setTriggerWinStart] = useState('09:00')
  const [triggerWinEnd, setTriggerWinEnd] = useState('20:00')

  // History Modal
  const [historyCycle, setHistoryCycle] = useState<ServiceFeedbackCycle | null>(null)

  const showToast = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text })
    setTimeout(() => setNotice(null), 4000)
  }

  const { data: configData } = useQuery({
    queryKey: ['feedback-calls-config'],
    queryFn: fetchFeedbackConfig,
  })

  useEffect(() => {
    if (configData) {
      setConfigForm(configData)
      setTriggerWinStart(configData.callingWindowStart || '09:00')
      setTriggerWinEnd(configData.callingWindowEnd || '20:00')
    }
  }, [configData])

  const { data: analytics } = useQuery({
    queryKey: ['feedback-calls-analytics'],
    queryFn: fetchFeedbackAnalytics,
  })

  const {
    data: cyclesPage,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['feedback-calls-cycles', search, feedbackFilter, departmentFilter, cycleStatusFilter, page],
    queryFn: () =>
      fetchFeedbackCycles({
        search,
        feedback: feedbackFilter,
        department: departmentFilter,
        cycleStatus: cycleStatusFilter,
        page,
        size: 15,
      }),
    placeholderData: keepPreviousData,
  })

  const { data: customerOptions = [], isFetching: searchingCustomers } = useQuery({
    queryKey: ['feedback-calls-customers', customerSearch],
    queryFn: () => searchFeedbackCustomers(customerSearch),
    enabled: triggerOpen,
  })

  const { data: attempts = [], isLoading: loadingAttempts } = useQuery({
    queryKey: ['feedback-calls-attempts', historyCycle?.id],
    queryFn: () => fetchFeedbackAttempts(historyCycle!.id),
    enabled: Boolean(historyCycle?.id),
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['feedback-calls-cycles'] })
    queryClient.invalidateQueries({ queryKey: ['feedback-calls-analytics'] })
    queryClient.invalidateQueries({ queryKey: ['feedback-calls-config'] })
  }

  const saveConfigMutation = useMutation({
    mutationFn: updateFeedbackConfig,
    onSuccess: (updated) => {
      setConfigForm(updated)
      invalidateAll()
      showToast('ok', 'Feedback Call configuration & retry schedule saved.')
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to save configuration.')
    },
  })

  const toggleEnabledMutation = useMutation({
    mutationFn: (enabled: boolean) => updateFeedbackConfig({ enabled }),
    onSuccess: (updated) => {
      setConfigForm(updated)
      invalidateAll()
      showToast('ok', `Service Feedback Calls ${updated.enabled ? 'Enabled' : 'Disabled'}.`)
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to toggle feature.')
    },
  })

  const triggerMutation = useMutation({
    mutationFn: triggerFeedbackCycle,
    onSuccess: () => {
      invalidateAll()
      setTriggerOpen(false)
      setSelectedCustomer(null)
      setSelectedServiceType('')
      showToast('ok', 'Feedback Call cycle (T0) started successfully!')
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to start feedback cycle.')
    },
  })

  const triggerAllMutation = useMutation({
    mutationFn: triggerAllFeedbackCycles,
    onSuccess: (summary) => {
      invalidateAll()
      setTriggerOpen(false)
      showToast(
        'ok',
        `Started Feedback Call (T0) for ${summary.startedCount} customer(s)` +
          (summary.skippedActiveCount > 0 ? ` • ${summary.skippedActiveCount} already active` : '') +
          (summary.skippedNoPhoneCount > 0 ? ` • ${summary.skippedNoPhoneCount} no phone` : ''),
      )
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to start feedback cycles.')
    },
  })

  const callNowMutation = useMutation({
    mutationFn: triggerFeedbackCallNow,
    onSuccess: () => {
      invalidateAll()
      showToast('ok', 'Manual feedback OBD call dispatched.')
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to dispatch call.')
    },
  })

  const cancelMutation = useMutation({
    mutationFn: cancelFeedbackCycle,
    onSuccess: () => {
      invalidateAll()
      showToast('ok', 'Feedback cycle cancelled.')
    },
  })

  const selectedServiceObj = selectedCustomer?.services.find(
    (s) => s.serviceType === selectedServiceType,
  ) ?? selectedCustomer?.services[0]

  const cycles = cyclesPage?.content ?? []
  const totalPages = cyclesPage?.totalPages ?? 0

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
            <PhoneCall size={18} />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 tracking-tight">
              Service Feedback Calls (OBD)
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              Checkpoints: {configForm.checkpointSchedule} · Retries: {configForm.missedRetrySchedule} · Window: {configForm.callingWindowStart}–{configForm.callingWindowEnd} IST
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick ON/OFF Toggle */}
          <button
            type="button"
            disabled={toggleEnabledMutation.isPending}
            onClick={() => toggleEnabledMutation.mutate(!configForm.enabled)}
            className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition ${
              configForm.enabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                configForm.enabled ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {configForm.enabled ? 'OBD Feedback: ON' : 'OBD Feedback: OFF'}
          </button>

          <button
            type="button"
            onClick={() => void navigate({ to: '/admin/feedback-calls/schedule-rules' })}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <Settings className="h-3.5 w-3.5" />
            Schedule &amp; Rules
          </button>

          <button
            type="button"
            disabled={!configForm.enabled}
            onClick={() => {
              setTriggerWinStart(configForm.callingWindowStart || '09:00')
              setTriggerWinEnd(configForm.callingWindowEnd || '20:00')
              setTriggerOpen(true)
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Start Feedback Call (T0)
          </button>

          <RefreshButton onRefresh={() => refetch()} isRefreshing={isFetching} />
        </div>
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

      {/* Analytics Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Total Cycles</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{analytics?.total ?? 0}</div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-blue-600">Active</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-700">{analytics?.active ?? 0}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">Positive (DTMF 1)</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">{analytics?.positive ?? 0}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-rose-600">Negative (DTMF 2)</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700">{analytics?.negative ?? 0}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-amber-600">Pending / No Resp</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">
            {(analytics?.pending ?? 0) + (analytics?.noResponse ?? 0)}
          </div>
        </div>
      </div>

      {/* SuperAdmin Configuration & Rules Panel */}
      {showSettings && (
        <div className="rounded-2xl border border-purple-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Schedule &amp; Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Manage calling windows, checkpoints, retries, and review how each feedback case works.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setSettingsTab('config')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    settingsTab === 'config'
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                  Configuration
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('rules')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    settingsTab === 'rules'
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Rules &amp; How It Works
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close Schedule & Rules"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {settingsTab === 'config' ? (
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

              <div className="mt-4 flex justify-end">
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
          ) : (
            <div className="space-y-4">
              {/* How a cycle starts + Checkpoint timeline */}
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
                      <strong>Manual Start:</strong> Click <strong>+ Start Feedback Call (T0)</strong>, pick a customer &amp; service, and launch immediately.
                    </li>
                    <li>
                      <strong>Calling Window:</strong> Calls only dial between <strong>{configForm.callingWindowStart} – {configForm.callingWindowEnd} IST</strong>; calls outside this window wait for the next open window.
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Clock className="h-4 w-4 text-blue-600" />
                    2. Recurring Checkpoint Timeline
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    Each cycle dials automatically at the configured offsets from start day <strong>T0</strong>:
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

              {/* All Call Cases */}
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
            </div>
          )}
        </div>
      )}

      {/* Feedback Calls Table (with integrated Search & Filters) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/50 p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              placeholder="Search customer, business, phone, department, assigned user, or head..."
              className="w-full h-9 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 focus:border-purple-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={feedbackFilter}
              onChange={(e) => {
                setFeedbackFilter(e.target.value)
                setPage(0)
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Feedback</option>
              <option value="POSITIVE">Positive (DTMF 1)</option>
              <option value="NEGATIVE">Negative (DTMF 2)</option>
              <option value="PENDING">Pending</option>
              <option value="NO_RESPONSE">No Response</option>
            </select>

            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value)
                setPage(0)
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Departments</option>
              {(analytics?.departments ?? []).map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              value={cycleStatusFilter}
              onChange={(e) => {
                setCycleStatusFilter(e.target.value)
                setPage(0)
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Cycle Status</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Department &amp; Assigned User</th>
                <th className="px-4 py-3">Checkpoint &amp; Calls</th>
                <th className="px-4 py-3">Feedback</th>
                <th className="px-4 py-3">Cycle &amp; Next Call</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-purple-600" />
                  </td>
                </tr>
              ) : cycles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No service feedback call cycles found. Click &ldquo;Start Feedback Call (T0)&rdquo; to begin.
                  </td>
                </tr>
              ) : (
                cycles.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">
                        {c.businessName || c.customerName || 'Customer'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.customerName} • {c.customerPhone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 font-semibold text-slate-800">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {c.departmentName || c.serviceType || '—'}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <UserCheck className="h-3 w-3 text-slate-400" />
                        User: {c.assignedUserName || c.assignedUserEmail || 'Unassigned'}
                      </div>
                      {c.departmentHeadEmail && (
                        <div className="text-[11px] text-slate-400">
                          Head: {c.departmentHeadName || c.departmentHeadEmail}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800">
                        {c.currentCheckpointLabel || `Checkpoint #${c.currentCheckpointIndex + 1}`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Calls: {c.totalCallsMade} • Retry: {c.checkpointRetryCount}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Window: {c.callingWindowStart || '09:00'}–{c.callingWindowEnd || '20:00'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <FeedbackBadge feedback={c.latestFeedback} />
                      {c.latestDtmf && (
                        <div className="mt-1 text-[11px] font-medium text-slate-500">
                          DTMF: {c.latestDtmf}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <CycleStatusBadge status={c.cycleStatus} />
                      <div className="mt-1 text-[11px] text-slate-500">
                        Next: {formatDateTime(c.nextCallAt)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        T0: {formatDateTime(c.t0AnchorAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryCycle(c)}
                          title="View Attempt History"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {c.cycleStatus === 'ACTIVE' && (
                          <>
                            <button
                              type="button"
                              disabled={callNowMutation.isPending}
                              onClick={() => callNowMutation.mutate(c.id)}
                              title="Trigger Call Now"
                              className="rounded-lg border border-purple-200 bg-purple-50 p-1.5 text-purple-700 hover:bg-purple-100"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={cancelMutation.isPending}
                              onClick={() => cancelMutation.mutate(c.id)}
                              title="Cancel Cycle"
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page + 1} of {totalPages} ({cyclesPage?.totalElements ?? 0} total)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Start Feedback Call (T0) Modal */}
      {triggerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Start Service Feedback Call (T0)
                </h3>
                <p className="text-xs text-slate-500">
                  Start T0 + scheduled feedback calls ({configForm.checkpointSchedule}) within the calling window.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTriggerOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Mode Switch: All Customers (Default) vs Single Customer */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTriggerMode('ALL')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    triggerMode === 'ALL' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  All Customers
                </button>
                <button
                  type="button"
                  onClick={() => setTriggerMode('SINGLE')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    triggerMode === 'SINGLE' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Single Customer
                </button>
              </div>

              {triggerMode === 'ALL' ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-3 text-xs text-purple-900">
                    Clicking <strong>Start Feedback Call for All</strong> will start the T0 feedback cycle for every eligible customer (skipping customers who already have an ACTIVE cycle or no valid phone number).
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Department Filter (Optional)
                    </label>
                    <select
                      value={triggerDepartment}
                      onChange={(e) => setTriggerDepartment(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                    >
                      <option value="ALL">All Departments</option>
                      {(analytics?.departments ?? []).map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Search Customer (Name, Business, Phone)
                  </label>
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Type customer name or phone..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-purple-500 focus:outline-none"
                  />
                  <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {searchingCustomers ? (
                    <div className="p-3 text-center text-xs text-slate-400">Searching...</div>
                  ) : customerOptions.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">No customers found</div>
                  ) : (
                    customerOptions.map((cust) => {
                      const isSelected = selectedCustomer?.customerId === cust.customerId
                      return (
                        <button
                          key={cust.customerId}
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(cust)
                            setSelectedServiceType(cust.services[0]?.serviceType || '')
                          }}
                          className={`w-full px-3 py-2 text-left text-xs transition ${
                            isSelected ? 'bg-purple-50 font-semibold text-purple-900' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="font-bold">
                            {cust.businessName || cust.customerName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {cust.customerName} • {cust.phoneNumber} • {cust.services.length} service(s)
                          </div>
                        </button>
                      )
                    })
                  )}
                  </div>
                </div>
              )}

              {triggerMode === 'SINGLE' && selectedCustomer && (
                <>
                  {selectedCustomer.services.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Service / Department
                      </label>
                      <select
                        value={selectedServiceType}
                        onChange={(e) => setSelectedServiceType(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      >
                        {selectedCustomer.services.map((s, idx) => (
                          <option key={idx} value={s.serviceType || ''}>
                            {s.departmentName || s.serviceType} — Assigned: {s.assignedUserName || s.assignedUserEmail || 'N/A'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedServiceObj && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      <div>
                        <strong>Department:</strong> {selectedServiceObj.departmentName || selectedServiceObj.serviceType || '—'}
                      </div>
                      <div>
                        <strong>Assigned User:</strong> {selectedServiceObj.assignedUserName || selectedServiceObj.assignedUserEmail || '—'}
                      </div>
                      <div>
                        <strong>Department Head:</strong> {selectedServiceObj.departmentHeadEmail || '—'}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Call Window Start (IST)
                  </label>
                  <input
                    type="time"
                    value={triggerWinStart}
                    onChange={(e) => setTriggerWinStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Call Window End (IST)
                  </label>
                  <input
                    type="time"
                    value={triggerWinEnd}
                    onChange={(e) => setTriggerWinEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTriggerOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              {triggerMode === 'ALL' ? (
                <button
                  type="button"
                  disabled={triggerAllMutation.isPending}
                  onClick={() =>
                    triggerAllMutation.mutate({
                      department: triggerDepartment !== 'ALL' ? triggerDepartment : undefined,
                      callingWindowStart: triggerWinStart,
                      callingWindowEnd: triggerWinEnd,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  {triggerAllMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Start Feedback Call for All
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selectedCustomer || triggerMutation.isPending}
                  onClick={() =>
                    selectedCustomer &&
                    triggerMutation.mutate({
                      customerId: selectedCustomer.customerId,
                      serviceType: selectedServiceType || undefined,
                      callingWindowStart: triggerWinStart,
                      callingWindowEnd: triggerWinEnd,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  {triggerMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Start Feedback Call (T0)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Attempt History Modal */}
      {historyCycle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Call Attempts — {historyCycle.businessName || historyCycle.customerName} ({historyCycle.customerPhone})
                </h3>
                <p className="text-xs text-slate-500">
                  Department: {historyCycle.departmentName || '—'} • Assigned: {historyCycle.assignedUserName || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryCycle(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto">
              {loadingAttempts ? (
                <div className="py-8 text-center text-xs text-slate-400">Loading attempts...</div>
              ) : attempts.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">No attempts recorded yet.</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Checkpoint</th>
                      <th className="px-3 py-2">Attempt</th>
                      <th className="px-3 py-2">Call Status</th>
                      <th className="px-3 py-2">DTMF / Result</th>
                      <th className="px-3 py-2">Called At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attempts.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2 font-semibold">{a.checkpointLabel}</td>
                        <td className="px-3 py-2">
                          {a.retryNumber === 0 ? 'Initial Call' : `Retry #${a.retryNumber}`}
                        </td>
                        <td className="px-3 py-2">{a.callStatus || '—'}</td>
                        <td className="px-3 py-2">
                          <FeedbackBadge feedback={a.feedbackResult || 'PENDING'} />
                          {a.dtmfResponse && (
                            <span className="ml-1.5 text-[11px] text-slate-500">
                              (DTMF: {a.dtmfResponse})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-500">{formatDateTime(a.calledAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
