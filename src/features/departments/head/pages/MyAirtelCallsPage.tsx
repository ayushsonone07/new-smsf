import { useState, useEffect } from 'react'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useDebounce } from '../../../../hooks/useDebounce'
import { getSession } from '../../../../app/auth/session'
import { RefreshButton } from '../../../../components/ui/RefreshButton'
import type { FeaturePermission } from '../../../permissions/types/permission.types'
import {
  getMyAirtelCalls,
  getMyAirtelAnalytics,
  getDepartmentAirtelCalls,
  getDepartmentAirtelAnalytics,
  getAirtelCallDetail,
  type AirtelCallDetail,
  type AirtelCallsQuery,
  type AirtelPagination,
} from '../../../../api/airtel.api'
import { DashHeader } from '../../../../components/dash/Dash'
import {
  AirtelCallDetailModal,
  AirtelCallsTable,
  AirtelFilters,
  AirtelKpis,
  AirtelOutcome,
} from '../../pages/airtel/AirtelCalls'
import { dateRangeLabel, toYmd } from '../../pages/airtel/airtelFormat'
import { isUserGoogle } from '../utils/routeUtils'
import { useLiveTopic } from '../../../../app/realtime/useLiveTopic'

const PAGE_SIZE_OPTIONS = [10, 20, 50]

const formatDepartmentLabel = (dept: string): string =>
  dept
    .replace(/_DEPARTMENT$/, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c: string) => c.toUpperCase())

const PAGE_SIZE_DEFAULT = 10

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  feature?: FeaturePermission
  /** Only the list, for these dates: the page around it has the dates and the totals. */
  dates?: { from?: string; to?: string }
}

export function MyAirtelCallsPage({ dates }: Props) {
  const session = getSession()
  const user = session?.user
  const isHead = user?.role === 'HEAD' || user?.role === 'ADMIN'
  const departmentType = isUserGoogle(user?.departmentType)
    ? 'GOOGLE_DEPARTMENT'
    : user?.departmentType || 'ONBOARDING_DEPARTMENT'

  // Live: reload when a call of this team starts or its record (status, recording) arrives.
  const queryClient = useQueryClient()
  const liveTeam = (user?.departmentType ?? '').trim().toUpperCase()
  useLiveTopic(
    user?.role === 'ADMIN'
      ? '/topic/calls/all'
      : /^[A-Z0-9_]+$/.test(liveTeam) ? `/topic/calls/department/${liveTeam}` : null,
    () => {
      void queryClient.invalidateQueries({ queryKey: ['my-airtel-calls'] })
      void queryClient.invalidateQueries({ queryKey: ['my-airtel-analytics'] })
    },
  )

  // Filters
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)
  const [status, setStatus] = useState('ALL')
  const [callType, setCallType] = useState('ALL')
  const [startDate, setStartDate] = useState<Date | undefined>()
  const [endDate, setEndDate] = useState<Date | undefined>()
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(PAGE_SIZE_DEFAULT)
  const fromDate = dates ? dates.from : toYmd(startDate)
  const toDate = dates ? dates.to : toYmd(endDate)

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState<AirtelCallDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)

  useEffect(() => {
    setPage((p) => (p === 0 ? p : 0))
  }, [debouncedSearch, status, callType, fromDate, toDate])

  const callsQuery = useQuery({
    queryKey: [
      'my-airtel-calls',
      isHead,
      departmentType,
      'DEPARTMENT',
      debouncedSearch,
      status,
      callType,
      fromDate,
      toDate,
      page,
      pageSize,
    ],
    queryFn: () => {
      const q: AirtelCallsQuery = {
        search: debouncedSearch.trim() || undefined,
        status: status === 'ALL' ? undefined : status,
        callType: callType === 'ALL' ? undefined : callType,
        fromDate,
        toDate,
        page,
        size: pageSize,
        sortBy: 'callTimestamp',
        sortDir: 'desc',
        contextType: 'DEPARTMENT',
      }
      return isHead && departmentType
        ? getDepartmentAirtelCalls(q, departmentType)
        : getMyAirtelCalls(q)
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })

  const analyticsQueryData = useQuery({
    queryKey: [
      'my-airtel-analytics',
      isHead,
      departmentType,
      'DEPARTMENT',
      debouncedSearch,
      status,
      callType,
      fromDate,
      toDate,
    ],
    queryFn: () => {
      const aq: AirtelCallsQuery = {
        search: debouncedSearch.trim() || undefined,
        status: status === 'ALL' ? undefined : status,
        callType: callType === 'ALL' ? undefined : callType,
        fromDate,
        toDate,
        contextType: 'DEPARTMENT',
      }
      return isHead && departmentType
        ? getDepartmentAirtelAnalytics(aq, departmentType)
        : getMyAirtelAnalytics(aq)
    },
    enabled: !dates,
    staleTime: 30_000,
  })

  const calls = callsQuery.data?.data ?? []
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
  const analytics = analyticsQueryData.data ?? null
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

  const prefix = isHead ? 'Department' : 'My'
  const scopeLabel = isHead ? `${formatDepartmentLabel(departmentType)} · non-ticket` : 'Direct & department · non-ticket'

  return (
    <div className={dates ? 'space-y-3' : 'dash-page airtel-page'}>
      {!dates && (<>
      <DashHeader
        title={isHead ? 'Department Airtel calls' : 'My Airtel calls'}
        meta={`${scopeLabel} · ${dateRangeLabel(startDate, endDate)}`}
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
      </DashHeader>

      <AirtelKpis analytics={analytics} loading={loading} totalLabel={`${prefix} calls`} />
      <AirtelOutcome analytics={analytics} loading={loading} />
      </>)}

      <AirtelFilters
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        callType={callType}
        onCallType={setCallType}
        startDate={startDate}
        endDate={endDate}
        onDates={dates ? undefined : (s, e) => {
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
