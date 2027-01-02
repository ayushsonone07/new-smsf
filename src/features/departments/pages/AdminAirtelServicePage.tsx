import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useDebounce } from '../../../hooks/useDebounce'
import {
  ArrowLeft,
  Bot,
  Building2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileAudio,
  FileText,
  Globe,
  Headphones,
  Megaphone,
  Palette,
  PhoneCall,
  Search,
  Sliders,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  getAirtelCalls,
  getAirtelAnalytics,
  getDepartmentAirtelCalls,
  getDepartmentAirtelAnalytics,
  getAirtelCallDetail,
  getClickToCallAuditPermissions,
  getClickToCallPermissions,
  getClickToCallPrompts,
  testClickToCallAudit,
  updateClickToCallAuditPermissions,
  updateClickToCallPermissions,
  updateClickToCallPrompts,
  type AirtelCallDetail,
  type AirtelCallsQuery,
  type AirtelPagination,
  type CallAnalysis,
  type ClickToCallPromptsData,
} from '../../../api/airtel.api'
import { RefreshButton } from '../../../components/ui/RefreshButton'
import { Button } from '../../../components/ui/Button'
import { DashCard, DashHeader } from '../../../components/dash/Dash'
import { getDepartmentServiceStatuses } from '../../../api/departments.api'
import {
  AirtelCallDetailModal,
  AirtelCallsTable,
  AirtelFilters,
  AirtelKpis,
  AirtelOutcome,
} from './airtel/AirtelCalls'
import { CallReport } from './airtel/CallCheck'
import { dateRangeLabel, toYmd } from './airtel/airtelFormat'
import { useLiveTopic } from '../../../app/realtime/useLiveTopic'

const PAGE_SIZE_DEFAULT = 10
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]
const ALL_CALLS = 'ALL'

const formatDepartmentLabel = (dept: string): string =>
  dept
    .replace(/_DEPARTMENT$/, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c: string) => c.toUpperCase())

const DEPARTMENT_BOXES: {
  type: string
  label: string
  description: string
  icon: LucideIcon
  tone: string
}[] = [
  { type: 'ONBOARDING_DEPARTMENT', label: 'Onboarding', description: 'Welcome & setup calls', icon: ClipboardCheck, tone: 'blue' },
  { type: 'GOOGLE_DEPARTMENT', label: 'Google', description: 'GMB & profile calls', icon: Globe, tone: 'emerald' },
  { type: 'AUTOWEBSION_DEPARTMENT', label: 'Autowebsion', description: 'Automation & website calls', icon: Bot, tone: 'violet' },
  { type: 'ADVERTISEMENT_DEPARTMENT', label: 'Advertisement', description: 'Ads & campaign calls', icon: Megaphone, tone: 'amber' },
  { type: 'SMO_DEPARTMENT', label: 'Creative', description: 'SMO & creative calls', icon: Palette, tone: 'rose' },
  { type: 'SUPPORT_DEPARTMENT', label: 'Support', description: 'Customer help calls', icon: Headphones, tone: 'teal' },
]

const OTHER_DEPARTMENT_TYPES = [
  { type: 'AUTOMATION_DEPARTMENT', label: 'Automation' },
  { type: 'DELIVERY_DEPARTMENT', label: 'Delivery' },
  { type: 'SERVICE_EXPIRATION_DEPARTMENT', label: 'Service Expiration' },
  { type: 'QR_DEPARTMENT', label: 'QR' },
  { type: 'WEBSITE_DEPARTMENT', label: 'Website' },
  { type: 'SALES_DEPARTMENT', label: 'Sales' },
  { type: 'TELESALES_DEPARTMENT', label: 'Telesales' },
  { type: 'FIELD_SALES_DEPARTMENT', label: 'Field Sales' },
  { type: 'MARKETING_DEPARTMENT', label: 'Marketing' },
  { type: 'SEO_DEPARTMENT', label: 'SEO' },
  { type: 'BILLING_DEPARTMENT', label: 'Billing' },
  { type: 'RECURRING_DEPARTMENT', label: 'Recurring' },
]

const getDepartmentInfo = (departmentType: string) =>
  DEPARTMENT_BOXES.find((box) => box.type === departmentType) ??
  OTHER_DEPARTMENT_TYPES.find((d) => d.type === departmentType) ?? {
    type: departmentType,
    label: formatDepartmentLabel(departmentType),
  }

const ALL_DEPARTMENTS = [...DEPARTMENT_BOXES, ...OTHER_DEPARTMENT_TYPES]

type SettingTabKey = 'permissions' | 'prompts' | 'test'
const SETTING_TABS: { key: SettingTabKey; label: string }[] = [
  { key: 'permissions', label: 'Department Click-to-Call Permissions' },
  { key: 'prompts', label: 'Click-to-Call AI Audit Prompts (Global & Per-Department)' },
  { key: 'test', label: 'Test AI Prompt & Audio / Script Audit' },
]

export function AdminAirtelServicePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const activeMainTab: 'calls' | 'c2c-settings' = location.pathname.startsWith('/admin/airtel-service/call-setting')
    ? 'c2c-settings'
    : 'calls'
  const [selectedScope, setSelectedScope] = useState<string | null>(null)
  const [deptSearch, setDeptSearch] = useState('')
  const [moreDeptOpen, setMoreDeptOpen] = useState(false)
  const moreDeptRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!moreDeptOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (moreDeptRef.current && !moreDeptRef.current.contains(e.target as Node)) {
        setMoreDeptOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreDeptOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [moreDeptOpen])
  const [openTabs, setOpenTabs] = useState<Record<SettingTabKey, boolean>>({
    permissions: true,
    prompts: true,
    test: true,
  })
  useEffect(() => {
    if (activeMainTab === 'c2c-settings') setSelectedScope(null)
  }, [activeMainTab])
  const [permDraft, setPermDraft] = useState<Record<string, boolean> | null>(null)
  const [auditPermDraft, setAuditPermDraft] = useState<Record<string, boolean> | null>(null)
  const [permMessage, setPermMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [promptDraft, setPromptDraft] = useState<ClickToCallPromptsData | null>(null)
  const [promptMessage, setPromptMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const { data: deptServiceStatuses = [] } = useQuery({
    queryKey: ['department-service-statuses'],
    queryFn: () => getDepartmentServiceStatuses().catch(() => []),
    staleTime: 120_000,
  })

  const inactiveDepts = useMemo(() => {
    const deptMap = new Map<string, boolean>()
    for (const item of deptServiceStatuses) {
      const key = (item.departmentType ?? '').trim().toUpperCase()
      if (!key) continue
      deptMap.set(key, (deptMap.get(key) ?? false) || item.isActive)
    }
    return new Set(
      Array.from(deptMap.entries())
        .filter(([, anyActive]) => !anyActive)
        .map(([key]) => key),
    )
  }, [deptServiceStatuses])

  const activeDepartmentBoxes = useMemo(
    () => DEPARTMENT_BOXES.filter((d) => !inactiveDepts.has(d.type)),
    [inactiveDepts],
  )
  const activeOtherDepartments = useMemo(
    () => OTHER_DEPARTMENT_TYPES.filter((d) => !inactiveDepts.has(d.type)),
    [inactiveDepts],
  )
  const activeAllDepartments = useMemo(
    () => [...activeDepartmentBoxes, ...activeOtherDepartments],
    [activeDepartmentBoxes, activeOtherDepartments],
  )
  const filteredDepartmentBoxes = useMemo(() => {
    const q = deptSearch.trim().toLowerCase()
    if (!q) return activeDepartmentBoxes
    return activeDepartmentBoxes.filter((d) => d.label.toLowerCase().includes(q))
  }, [activeDepartmentBoxes, deptSearch])
  const filteredOtherDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase()
    if (!q) return activeOtherDepartments
    return activeOtherDepartments.filter((d) => d.label.toLowerCase().includes(q))
  }, [activeOtherDepartments, deptSearch])

  const [testDept, setTestDept] = useState<string>(ALL_DEPARTMENTS[0]?.type ?? 'SALES_DEPARTMENT')
  const [testMode, setTestMode] = useState<'audio' | 'script'>('audio')
  const [testPrompt, setTestPrompt] = useState('')
  const [testTranscript, setTestTranscript] = useState('')
  const [testFile, setTestFile] = useState<File | null>(null)
  const [testResult, setTestResult] = useState<CallAnalysis | null>(null)
  const [testError, setTestError] = useState<string | null>(null)

  // Live: reload when any call starts or its record (status, recording) arrives.
  const queryClient = useQueryClient()
  useLiveTopic('/topic/calls/all', () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-airtel-calls'] })
    void queryClient.invalidateQueries({ queryKey: ['admin-airtel-analytics'] })
  })

  // Filters
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState('ALL')
  const [callType, setCallType] = useState('ALL')
  const [startDate, setStartDate] = useState<Date | undefined>()
  const [endDate, setEndDate] = useState<Date | undefined>()
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(PAGE_SIZE_DEFAULT)

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState<AirtelCallDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)

  const isAllCalls = selectedScope === ALL_CALLS
  const selectedDepartmentInfo = selectedScope && !isAllCalls ? getDepartmentInfo(selectedScope) : null

  const permissionsQuery = useQuery({
    queryKey: ['airtel-c2c-permissions'],
    queryFn: getClickToCallPermissions,
    staleTime: 30_000,
  })

  const auditPermissionsQuery = useQuery({
    queryKey: ['airtel-c2c-audit-permissions'],
    queryFn: getClickToCallAuditPermissions,
    staleTime: 30_000,
  })

  const promptsQuery = useQuery({
    queryKey: ['airtel-c2c-prompts'],
    queryFn: getClickToCallPrompts,
    staleTime: 30_000,
  })

  const savePromptsMutation = useMutation({
    mutationFn: updateClickToCallPrompts,
    onSuccess: (res) => {
      queryClient.setQueryData(['airtel-c2c-prompts'], res)
      setPromptDraft(null)
      setPromptMessage({ type: 'success', text: 'Click-to-Call AI prompts saved and synced.' })
    },
    onError: (err: unknown) => {
      setPromptMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update Click-to-Call prompts.',
      })
    },
  })

  const resolvedPrompts: ClickToCallPromptsData = {
    defaultPrompt: promptDraft?.defaultPrompt ?? promptsQuery.data?.defaultPrompt ?? '',
    departmentPrompts: promptDraft?.departmentPrompts ?? promptsQuery.data?.departmentPrompts ?? {},
  }

  const testAuditMutation = useMutation({
    mutationFn: () =>
      testClickToCallAudit({
        departmentType: testDept,
        prompt:
          testPrompt.trim() ||
          resolvedPrompts.departmentPrompts[testDept] ||
          resolvedPrompts.defaultPrompt ||
          undefined,
        transcript: testMode === 'script' ? testTranscript : undefined,
        file: testMode === 'audio' ? testFile : null,
      }),
    onSuccess: (res) => {
      setTestError(null)
      setTestResult(res)
    },
    onError: (err: unknown) => {
      setTestResult(null)
      setTestError(err instanceof Error ? err.message : 'Test audit failed.')
    },
  })

  const savePermissionsMutation = useMutation({
    mutationFn: async (payload: { call: Record<string, boolean>; audit: Record<string, boolean> }) => {
      const [callRes, auditRes] = await Promise.all([
        updateClickToCallPermissions(payload.call),
        updateClickToCallAuditPermissions(payload.audit),
      ])
      return { callRes, auditRes }
    },
    onSuccess: ({ callRes, auditRes }) => {
      queryClient.setQueryData(['airtel-c2c-permissions'], callRes)
      queryClient.setQueryData(['airtel-c2c-audit-permissions'], auditRes)
      setPermDraft(null)
      setAuditPermDraft(null)
      setPermMessage({ type: 'success', text: 'Click-to-Call & AI Audit department permissions saved.' })
    },
    onError: (err: unknown) => {
      setPermMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update Click-to-Call permissions.',
      })
    },
  })

  const resolvedPermissions: Record<string, boolean> = (() => {
    const server = permissionsQuery.data?.permissions ?? {}
    const out: Record<string, boolean> = {}
    for (const d of activeAllDepartments) {
      out[d.type] = permDraft?.[d.type] ?? server[d.type] ?? true
    }
    return out
  })()

  const resolvedAuditPermissions: Record<string, boolean> = (() => {
    const server = auditPermissionsQuery.data ?? {}
    const out: Record<string, boolean> = {}
    for (const d of activeAllDepartments) {
      out[d.type] = auditPermDraft?.[d.type] ?? server[d.type] ?? true
    }
    return out
  })()

  useEffect(() => {
    setPage((p) => (p === 0 ? p : 0))
  }, [debouncedSearch, status, callType, startDate, endDate, selectedScope])

  const callsQuery = useQuery({
    queryKey: [
      'admin-airtel-calls',
      selectedScope,
      isAllCalls,
      debouncedSearch,
      status,
      callType,
      toYmd(startDate),
      toYmd(endDate),
      page,
      pageSize,
    ],
    queryFn: () => {
      const q: AirtelCallsQuery = {
        search: debouncedSearch.trim() || undefined,
        status: status === 'ALL' ? undefined : status,
        callType: callType === 'ALL' ? undefined : callType,
        fromDate: toYmd(startDate),
        toDate: toYmd(endDate),
        page,
        size: pageSize,
        sortBy: 'callTimestamp',
        sortDir: 'desc',
      }
      return isAllCalls ? getAirtelCalls(q) : getDepartmentAirtelCalls(q, selectedScope!)
    },
    enabled: Boolean(selectedScope),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })

  const analyticsQueryData = useQuery({
    queryKey: [
      'admin-airtel-analytics',
      selectedScope,
      isAllCalls,
      debouncedSearch,
      status,
      callType,
      toYmd(startDate),
      toYmd(endDate),
    ],
    queryFn: () => {
      const aq: AirtelCallsQuery = {
        search: debouncedSearch.trim() || undefined,
        status: status === 'ALL' ? undefined : status,
        callType: callType === 'ALL' ? undefined : callType,
        fromDate: toYmd(startDate),
        toDate: toYmd(endDate),
      }
      return isAllCalls ? getAirtelAnalytics(aq) : getDepartmentAirtelAnalytics(aq, selectedScope!)
    },
    enabled: Boolean(selectedScope),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })

  const calls = callsQuery.data?.data ?? []
  const analytics = analyticsQueryData.data ?? null
  const pagination: AirtelPagination | null = callsQuery.data
    ? {
        pageNumber: callsQuery.data.pageNumber ?? page,
        elementSize: callsQuery.data.elementSize ?? pageSize,
        totalElements: callsQuery.data.totalElements ?? 0,
        totalPage: callsQuery.data.totalPage ?? 0,
        first: callsQuery.data.first ?? true,
        last: callsQuery.data.last ?? true,
      }
    : null
  const loading = callsQuery.isLoading || analyticsQueryData.isLoading
  const isFetching = callsQuery.isFetching || analyticsQueryData.isFetching
  const error = callsQuery.error instanceof Error ? callsQuery.error.message : callsQuery.isError ? 'Failed to fetch calls' : null

  const loadDetail = (id: number) => {
    setDetailLoading(true)
    setDetail(null)
    return getAirtelCallDetail(id)
      .then((res) => setDetail(res))
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false))
  }

  const openDetail = (id: number) => {
    setDetailOpen(true)
    setDetailId(id)
    void loadDetail(id)
  }

  const resetFilters = () => {
    setSearch('')
    setStatus('ALL')
    setCallType('ALL')
    setStartDate(undefined)
    setEndDate(undefined)
  }

  const selectScope = (scope: string) => {
    setSelectedScope(scope)
    setPage(0)
    resetFilters()
  }

  const backToDepartments = () => {
    setSelectedScope(null)
    setPage(0)
    resetFilters()
  }

  // ── Step 1: pick a department (or every call) / Click-to-Call Setting ─────
  if (!selectedScope) {
    const modeSwitcher = (
      <nav className="airtel-seg" aria-label="Airtel sections">
        <button
          type="button"
          onClick={() => void navigate({ to: '/admin/airtel-service' })}
          className={activeMainTab === 'calls' ? 'is-on' : ''}
          aria-current={activeMainTab === 'calls' ? 'page' : undefined}
        >
          <PhoneCall size={15} aria-hidden="true" />
          Airtel Calls
        </button>
        <button
          type="button"
          onClick={() => {
            setPermMessage(null)
            void navigate({ to: '/admin/airtel-service/call-setting' })
          }}
          className={activeMainTab === 'c2c-settings' ? 'is-on' : ''}
          aria-current={activeMainTab === 'c2c-settings' ? 'page' : undefined}
        >
          <Sliders size={15} aria-hidden="true" />
          Call Setting
        </button>
      </nav>
    )

    return (
      <div className="dash-page airtel-page">
        {activeMainTab === 'c2c-settings' && <div className="airtel-ph">{modeSwitcher}</div>}

        {activeMainTab === 'c2c-settings' ? (
          <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Departments</span>
              <div className="mt-1 text-2xl font-bold text-slate-900">{activeAllDepartments.length}</div>
              <span className="text-[11px] text-slate-500">Configured for Click-to-Call</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Click-to-Call ON</span>
              <div className="mt-1 text-2xl font-bold text-indigo-600">
                {activeAllDepartments.filter((d) => resolvedPermissions[d.type] ?? true).length}
              </div>
              <span className="text-[11px] text-slate-500">Calling active</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">AI Call Audit ON</span>
              <div className="mt-1 text-2xl font-bold text-emerald-600">
                {activeAllDepartments.filter((d) => resolvedAuditPermissions[d.type] ?? true).length}
              </div>
              <span className="text-[11px] text-slate-500">Transcription &amp; AI scoring</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Custom AI Prompts</span>
              <div className="mt-1 text-2xl font-bold text-amber-600">
                {activeAllDepartments.filter((d) => Boolean(resolvedPrompts.departmentPrompts[d.type]?.trim())).length}
              </div>
              <span className="text-[11px] text-slate-500">
                {resolvedPrompts.defaultPrompt.trim() ? 'Global fallback set' : 'Built-in rules fallback'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              {SETTING_TABS.map((tab) => {
                const isOpen = openTabs[tab.key]
                return (
                  <div
                    key={tab.key}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      isOpen
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenTabs((prev) => ({ ...prev, [tab.key]: true }))}
                      className="cursor-pointer text-left"
                    >
                      {tab.label}
                    </button>
                    {isOpen && (
                      <button
                        type="button"
                        aria-label={`Close ${tab.label}`}
                        onClick={() => setOpenTabs((prev) => ({ ...prev, [tab.key]: false }))}
                        className="cursor-pointer rounded p-0.5 text-indigo-500 hover:bg-indigo-100 hover:text-indigo-800"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            {Object.values(openTabs).some((v) => !v) && (
              <button
                type="button"
                onClick={() => setOpenTabs({ permissions: true, prompts: true, test: true })}
                className="cursor-pointer text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open all
              </button>
            )}
          </div>

          {openTabs.permissions && (
          <DashCard
            title="Department Click-to-Call Permissions"
            aside={
              <button
                type="button"
                aria-label="Close Department Click-to-Call Permissions"
                onClick={() => setOpenTabs((prev) => ({ ...prev, permissions: false }))}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={15} aria-hidden="true" />
              </button>
            }
          >
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Control <b>Click-to-Call</b> (calling) and <b>AI Call Audit</b> (transcription &amp; AI scoring) independently per department. Departments with AI Call Audit OFF can still make calls without generating audit reports.
              </p>

              {permMessage && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    permMessage.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {permMessage.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeAllDepartments.map((dept) => {
                  const enabled = resolvedPermissions[dept.type] ?? true
                  const auditEnabled = resolvedAuditPermissions[dept.type] ?? true
                  return (
                    <div
                      key={dept.type}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800 truncate">{dept.label}</div>
                        <div className="text-[11px] text-slate-500 truncate">{dept.type}</div>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                        <span className="text-xs font-medium text-slate-700">Click-to-Call</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle Click-to-Call for ${dept.label}`}
                          onClick={() => {
                            setPermMessage(null)
                            setPermDraft({ ...resolvedPermissions, [dept.type]: !enabled })
                          }}
                          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            enabled ? 'bg-indigo-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              enabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700">AI Call Audit</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={auditEnabled}
                          aria-label={`Toggle AI Call Audit for ${dept.label}`}
                          onClick={() => {
                            setPermMessage(null)
                            setAuditPermDraft({ ...resolvedAuditPermissions, [dept.type]: !auditEnabled })
                          }}
                          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            auditEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              auditEnabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={savePermissionsMutation.isPending || permissionsQuery.isLoading || auditPermissionsQuery.isLoading}
                  onClick={() =>
                    savePermissionsMutation.mutate({
                      call: resolvedPermissions,
                      audit: resolvedAuditPermissions,
                    })
                  }
                >
                  {savePermissionsMutation.isPending ? 'Saving...' : 'Save Permissions'}
                </Button>
              </div>
            </div>
          </DashCard>
          )}

          {openTabs.prompts && (
          <DashCard
            title="Click-to-Call AI Audit Prompts (Global & Per-Department)"
            aside={
              <button
                type="button"
                aria-label="Close Click-to-Call AI Audit Prompts"
                onClick={() => setOpenTabs((prev) => ({ ...prev, prompts: false }))}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={15} aria-hidden="true" />
              </button>
            }
          >
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Set a custom AI judging prompt per department (e.g. Sales, Onboarding, Support). Leave a department blank to use the Global Default Prompt, or leave both blank to use the built-in call check rules.
              </p>

              {promptMessage && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    promptMessage.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {promptMessage.text}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <label className="block text-xs font-semibold text-slate-800">
                  Global Default Prompt (Fallback for all departments)
                  <textarea
                    rows={3}
                    value={resolvedPrompts.defaultPrompt}
                    onChange={(e) => {
                      setPromptMessage(null)
                      setPromptDraft({ ...resolvedPrompts, defaultPrompt: e.target.value })
                    }}
                    placeholder="Optional: default instructions used when a department has no custom prompt..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {activeAllDepartments.map((dept) => (
                  <div key={dept.type} className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <label className="block text-xs font-semibold text-slate-800">
                      <span>{dept.label}</span>
                      <span className="ml-1.5 text-[10px] font-normal text-slate-400">({dept.type})</span>
                      <textarea
                        rows={3}
                        value={resolvedPrompts.departmentPrompts[dept.type] ?? ''}
                        onChange={(e) => {
                          setPromptMessage(null)
                          setPromptDraft({
                            ...resolvedPrompts,
                            departmentPrompts: {
                              ...resolvedPrompts.departmentPrompts,
                              [dept.type]: e.target.value,
                            },
                          })
                        }}
                        placeholder={`Optional custom AI audit prompt for ${dept.label}...`}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                      />
                    </label>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={savePromptsMutation.isPending || promptsQuery.isLoading}
                  onClick={() => savePromptsMutation.mutate(resolvedPrompts)}
                >
                  {savePromptsMutation.isPending ? 'Saving...' : 'Save AI Prompts'}
                </Button>
              </div>
            </div>
          </DashCard>
          )}

          {openTabs.test && (
          <DashCard
            title="Test AI Prompt & Audio / Script Audit"
            aside={
              <button
                type="button"
                aria-label="Close Test AI Prompt & Audio / Script Audit"
                onClick={() => setOpenTabs((prev) => ({ ...prev, test: false }))}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={15} aria-hidden="true" />
              </button>
            }
          >
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Verify your department prompt before going live. Upload a call recording or paste a script to preview the exact AI audit report (test runs are not saved to history).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-800">
                  Department
                  <select
                    value={testDept}
                    onChange={(e) => {
                      setTestDept(e.target.value)
                      setTestError(null)
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    {activeAllDepartments.map((d) => (
                      <option key={d.type} value={d.type}>
                        {d.label} ({d.type})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="block text-xs font-semibold text-slate-800">
                  Input Mode
                  <div className="mt-1.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTestMode('audio')
                        setTestError(null)
                      }}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                        testMode === 'audio'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <FileAudio size={14} aria-hidden="true" />
                      Upload Audio
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTestMode('script')
                        setTestError(null)
                      }}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                        testMode === 'script'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <FileText size={14} aria-hidden="true" />
                      Paste Script
                    </button>
                  </div>
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-800">
                Test Prompt (optional override — leave blank to use selected department / global prompt)
                <textarea
                  rows={2}
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  placeholder={
                    resolvedPrompts.departmentPrompts[testDept]
                      ? `Using ${testDept} prompt (${resolvedPrompts.departmentPrompts[testDept].slice(0, 60)}...)`
                      : resolvedPrompts.defaultPrompt
                        ? `Using Global Default prompt (${resolvedPrompts.defaultPrompt.slice(0, 60)}...)`
                        : 'Using built-in call check rules...'
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>

              {testMode === 'audio' ? (
                <label className="block text-xs font-semibold text-slate-800">
                  Call Recording Audio (.mp3, .wav, .m4a, .ogg, .webm, .mp4, .flac)
                  <input
                    type="file"
                    accept=".mp3,.wav,.m4a,.ogg,.webm,.mp4,.flac,audio/*"
                    onChange={(e) => {
                      setTestError(null)
                      setTestFile(e.target.files?.[0] ?? null)
                    }}
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-indigo-700"
                  />
                </label>
              ) : (
                <label className="block text-xs font-semibold text-slate-800">
                  Call Script / Transcript
                  <textarea
                    rows={5}
                    value={testTranscript}
                    onChange={(e) => {
                      setTestError(null)
                      setTestTranscript(e.target.value)
                    }}
                    placeholder={'Agent: Good afternoon sir, Rahul bol raha hoon MBG Card se...\nCustomer: Haan boliye...'}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
              )}

              {testError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                  {testError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  leftIcon={<Sparkles size={14} aria-hidden="true" />}
                  disabled={
                    testAuditMutation.isPending ||
                    (testMode === 'audio' ? !testFile : !testTranscript.trim())
                  }
                  onClick={() => testAuditMutation.mutate()}
                >
                  {testAuditMutation.isPending ? 'Running AI Audit...' : 'Run Test Audit'}
                </Button>
              </div>

              {testResult && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <CallReport analysis={testResult} />
                </div>
              )}
            </div>
          </DashCard>
          )}
          </div>
        ) : (
          <section className="airtel-pick" aria-label="Pick a department">
            <div className="airtel-pick__head">
              <h2>Select a department</h2>
              <div className="airtel-pick__actions">
                <label className="airtel-pick__find">
                  <Search size={17} aria-hidden="true" />
                  <input
                    type="text"
                    value={deptSearch}
                    onChange={(e) => setDeptSearch(e.target.value)}
                    placeholder="Find a department"
                    aria-label="Find a department"
                  />
                </label>
                {modeSwitcher}
              </div>
            </div>

            <button
              type="button"
              onClick={() => selectScope(ALL_CALLS)}
              className="airtel-all"
            >
              <span className="airtel-all__ico">
                <PhoneCall size={22} aria-hidden="true" />
              </span>
              <span className="airtel-all__text">
                <b>All calls</b>
                <small>Every department</small>
              </span>
              <span className="airtel-all__go">
                <span>Open</span>
                <ChevronRight size={18} aria-hidden="true" />
              </span>
            </button>

            <div className="airtel-lab">
              Departments <i>{filteredDepartmentBoxes.length}</i>
            </div>

            {filteredDepartmentBoxes.length > 0 ? (
              <div className="airtel-grid">
                {filteredDepartmentBoxes.map(({ type, label, tone }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => selectScope(type)}
                    className="airtel-dep"
                  >
                    <span className={`airtel-dep__badge airtel-dep__badge--${tone}`}>
                      {label.charAt(0).toUpperCase()}
                    </span>
                    <b>{label}</b>
                    <span className="airtel-dep__chev">
                      <ChevronRight size={18} aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="airtel-dep-empty">No matching departments found.</div>
            )}

            <div className="airtel-more">
              <label htmlFor="airtel-other-dept-btn">More departments</label>
              <div className="airtel-more__dropdown" ref={moreDeptRef}>
                <button
                  id="airtel-other-dept-btn"
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={moreDeptOpen}
                  onClick={() => setMoreDeptOpen((o) => !o)}
                  className={`airtel-more__trigger${moreDeptOpen ? ' is-open' : ''}`}
                >
                  <span>Select a department…</span>
                  <ChevronDown size={16} aria-hidden="true" className={moreDeptOpen ? 'is-rotated' : ''} />
                </button>
                {moreDeptOpen && (
                  <div className="airtel-more__menu" role="listbox" aria-label="More departments">
                    {filteredOtherDepartments.length === 0 ? (
                      <div className="airtel-more__empty">No matching departments</div>
                    ) : (
                      filteredOtherDepartments.map((d) => (
                        <button
                          key={d.type}
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="airtel-more__option"
                          onClick={() => {
                            setMoreDeptOpen(false)
                            selectScope(d.type)
                          }}
                        >
                          <span className="airtel-more__dot" aria-hidden="true">
                            {d.label.charAt(0).toUpperCase()}
                          </span>
                          <span>{d.label}</span>
                          <ChevronRight size={14} aria-hidden="true" className="airtel-more__opt-chev" />
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              <span>Departments that are not listed above</span>
            </div>
          </section>
        )}
      </div>
    )
  }

  // ── Step 2: calls and analytics for the selected scope ─────────────────────
  return (
    <div className="dash-page airtel-page">
      <Button
        variant="ghost"
        size="md"
        className="airtel-back"
        leftIcon={<ArrowLeft size={16} aria-hidden="true" />}
        onClick={backToDepartments}
      >
        Departments
      </Button>

      <DashHeader
        title={isAllCalls ? 'All Airtel calls' : `${selectedDepartmentInfo?.label ?? 'Department'} Airtel calls`}
        meta={isAllCalls ? `All departments · ${dateRangeLabel(startDate, endDate)}` : dateRangeLabel(startDate, endDate)}
      >
        <RefreshButton
          onRefresh={() => {
            void callsQuery.refetch()
            void analyticsQueryData.refetch()
          }}
          isRefreshing={isFetching}
          label="calls"
          size={16}
          className="airtel-refresh"
        />
        {!isAllCalls && (
          <Button
            variant="secondary"
            size="md"
            leftIcon={<PhoneCall size={15} aria-hidden="true" />}
            onClick={() => selectScope(ALL_CALLS)}
          >
            All calls
          </Button>
        )}
      </DashHeader>

      <AirtelKpis analytics={analytics} loading={loading} />
      <AirtelOutcome analytics={analytics} loading={loading} />

      <AirtelFilters
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        callType={callType}
        onCallType={setCallType}
        startDate={startDate}
        endDate={endDate}
        onDates={(s, e) => {
          setStartDate(s)
          setEndDate(e)
        }}
        onReset={resetFilters}
      />

      <AirtelCallsTable
        calls={calls}
        loading={loading}
        error={error}
        page={page}
        pageSize={pageSize}
        totalElements={pagination?.totalElements ?? null}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(0)
        }}
        onView={openDetail}
      />

      <AirtelCallDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        detail={detail}
        loading={detailLoading}
        onRefresh={detailId !== null ? () => loadDetail(detailId) : undefined}
      />
    </div>
  )
}
