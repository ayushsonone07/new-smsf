import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useDebounce } from '../../../hooks/useDebounce'
import {
  ArrowLeft,
  Bot,
  Building2,
  ChevronRight,
  ClipboardCheck,
  Globe,
  Headphones,
  Megaphone,
  Palette,
  PhoneCall,
  type LucideIcon,
} from 'lucide-react'
import { ArrowLeft, ChevronRight, PhoneCall, Sliders } from 'lucide-react'
import {
  getAirtelCalls,
  getAirtelAnalytics,
  getDepartmentAirtelCalls,
  getDepartmentAirtelAnalytics,
  getAirtelCallDetail,
  getClickToCallPermissions,
  updateClickToCallPermissions,
  type AirtelCallDetail,
  type AirtelCallsQuery,
  type AirtelPagination,
} from '../../../api/airtel.api'
import { RefreshButton } from '../../../components/ui/RefreshButton'
import { Button } from '../../../components/ui/Button'
import { DashCard, DashHeader } from '../../../components/dash/Dash'
import {
  AirtelCallDetailModal,
  AirtelCallsTable,
  AirtelFilters,
  AirtelKpis,
  AirtelOutcome,
} from './airtel/AirtelCalls'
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

export function AdminAirtelServicePage() {
  const [selectedScope, setSelectedScope] = useState<string | null>(null)
  const [activeMainTab, setActiveMainTab] = useState<'calls' | 'c2c-settings'>('calls')
  const [permDraft, setPermDraft] = useState<Record<string, boolean> | null>(null)
  const [permMessage, setPermMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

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

  const savePermissionsMutation = useMutation({
    mutationFn: updateClickToCallPermissions,
    onSuccess: (res) => {
      queryClient.setQueryData(['airtel-c2c-permissions'], res)
      setPermDraft(null)
      setPermMessage({ type: 'success', text: 'Click-to-Call department permissions saved.' })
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
    for (const d of ALL_DEPARTMENTS) {
      out[d.type] = permDraft?.[d.type] ?? server[d.type] ?? true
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
    return (
      <div className="dash-page airtel-page">
        <DashHeader
          title="Airtel Service"
          meta={activeMainTab === 'c2c-settings' ? 'Click-to-Call Department Permissions' : 'Pick a department'}
        >
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveMainTab('calls')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                activeMainTab === 'calls'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <PhoneCall size={14} aria-hidden="true" />
              Airtel Calls
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveMainTab('c2c-settings')
                setPermMessage(null)
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                activeMainTab === 'c2c-settings'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Sliders size={14} aria-hidden="true" />
              Click to Call Setting
            </button>
          </div>
        </DashHeader>

        {activeMainTab === 'c2c-settings' ? (
          <DashCard title="Department Click-to-Call Permissions">
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Enable or disable Click-to-Call for each department. When turned OFF, users in that department cannot initiate Click-to-Call calls.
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
                {ALL_DEPARTMENTS.map((dept) => {
                  const enabled = resolvedPermissions[dept.type] ?? true
                  return (
                    <div
                      key={dept.type}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800 truncate">{dept.label}</div>
                        <div className="text-[11px] text-slate-500 truncate">{dept.type}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Toggle Click-to-Call for ${dept.label}`}
                        onClick={() => {
                          setPermMessage(null)
                          setPermDraft({ ...resolvedPermissions, [dept.type]: !enabled })
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          enabled ? 'bg-indigo-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={savePermissionsMutation.isPending || permissionsQuery.isLoading}
                  onClick={() => savePermissionsMutation.mutate(resolvedPermissions)}
                >
                  {savePermissionsMutation.isPending ? 'Saving...' : 'Save Permissions'}
                </Button>
              </div>
            </div>
          </DashCard>
        ) : (
          <>
            <button
              type="button"
              onClick={() => selectScope(ALL_CALLS)}
              className="airtel-scope__btn airtel-scope__btn--all"
            >
              <PhoneCall size={18} aria-hidden="true" />
              <span>
                All calls
                <span className="airtel-scope__sub">Every department</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>

            <DashCard title="Departments">
              <div className="airtel-scope">
                {DEPARTMENT_BOXES.map(({ type, label }) => (
                  <button key={type} type="button" onClick={() => selectScope(type)} className="airtel-scope__btn">
                    <span>{label}</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </DashCard>

            <DashCard>
              <div className="airtel-scope__other">
                <label htmlFor="airtel-other-dept">Other departments</label>
                <select
                  id="airtel-other-dept"
                  className="airtel-filters__select"
                  onChange={(e) => {
                    if (e.target.value) selectScope(e.target.value)
                  }}
                  defaultValue=""
                >
                  <option value="" disabled>
                    Select a department…
                  </option>
                  {OTHER_DEPARTMENT_TYPES.map((d) => (
                    <option key={d.type} value={d.type}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </DashCard>
          </>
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
