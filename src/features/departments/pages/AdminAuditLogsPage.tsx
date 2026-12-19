import { useState } from 'react'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import {
  ShieldAlert,
  Search,
  Trash2,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  ChevronLeft,
  ChevronRight,
  X,
  Database,
  LifeBuoy,
  Bell,
  Download,
} from 'lucide-react'
import {
  clearAllAuditLogs,
  clearTabAuditLogs,
  exportAuditLogsCsv,
  fetchAuditAnalytics,
  fetchAuditLogs,
  type AuditLogEntry,
  type AuditServiceTab,
} from '../../../api/audit-logs.api'
import { RefreshButton } from '../../../components/ui/RefreshButton'
import { DepartmentDateRangePicker } from './components/DepartmentDateRangePicker'

const toYmd = (date?: Date): string => {
  if (!date) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const fromYmd = (value: string): Date | undefined => (value ? new Date(`${value}T00:00:00`) : undefined)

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
    second: '2-digit',
  })
}

const TABS: Array<{ id: AuditServiceTab; label: string; icon: typeof Database }> = [
  { id: 'smsb', label: 'SMSB Audit', icon: Database },
  { id: 'help-center', label: 'Help Center Audit', icon: LifeBuoy },
  { id: 'notifications', label: 'Notification Audit', icon: Bell },
]

export function AdminAuditLogsPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<AuditServiceTab>('smsb')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [actionFilter, setActionFilter] = useState('ALL')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(0)

  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null)
  const [confirmClear, setConfirmClear] = useState<'TAB' | 'ALL' | null>(null)
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const showToast = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text })
    setTimeout(() => setNotice(null), 4000)
  }

  const { data: analytics } = useQuery({
    queryKey: ['audit-logs-analytics', activeTab],
    queryFn: () => fetchAuditAnalytics(activeTab),
  })

  const {
    data: logsPage,
    error: logsError,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['audit-logs', activeTab, search, statusFilter, actionFilter, fromDate, toDate, page],
    queryFn: () =>
      fetchAuditLogs(activeTab, {
        search,
        status: statusFilter,
        actionType: actionFilter,
        fromDate,
        toDate,
        page,
        size: 20,
      }),
    placeholderData: keepPreviousData,
  })

  const clearTabMutation = useMutation({
    mutationFn: () => clearTabAuditLogs(activeTab),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] })
      queryClient.invalidateQueries({ queryKey: ['audit-logs-analytics'] })
      setConfirmClear(null)
      showToast('ok', `Cleared all ${activeTab.toUpperCase()} audit logs.`)
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to clear logs.')
    },
  })

  const clearAllMutation = useMutation({
    mutationFn: clearAllAuditLogs,
    onSuccess: (failed) => {
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] })
      queryClient.invalidateQueries({ queryKey: ['audit-logs-analytics'] })
      setConfirmClear(null)
      if (failed.length > 0) {
        showToast('err', `Some logs were not cleared: ${failed.join(' and ')}. The others are cleared.`)
      } else {
        showToast('ok', 'Cleared all audit logs across SMSB, Help Center, and Notification.')
      }
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to clear all logs.')
    },
  })

  const exportCsvMutation = useMutation({
    mutationFn: ({ tab, params }: { tab: AuditServiceTab; params: Parameters<typeof exportAuditLogsCsv>[1] }) =>
      exportAuditLogsCsv(tab, params),
    onSuccess: ({ blob, fileName, rowCount, truncated }) => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName ?? `audit-logs-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
      const rows = rowCount.toLocaleString('en-IN')
      showToast(
        'ok',
        truncated
          ? `Exported the newest ${rows} logs. Choose a shorter date range to get the older ones.`
          : `Exported ${rows} audit logs.`,
      )
    },
    onError: (err: unknown) => {
      showToast('err', err instanceof Error ? err.message : 'Failed to export audit logs.')
    },
  })

  const logs = logsPage?.content ?? []
  const totalPages = logsPage?.totalPages ?? 1

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ShieldAlert size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900">
                System Audit Logs
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                <Clock className="h-3 w-3" /> Retention: {analytics?.retentionDays ?? 60} Days
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Separate immutable audit trails for SMSB, Help Center, and Notification services.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmClear('TAB')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear {TABS.find((t) => t.id === activeTab)?.label}
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear('ALL')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All (3 Services)
          </button>
          <button
            type="button"
            onClick={() => exportCsvMutation.mutate({ tab: activeTab, params: { search, status: statusFilter, actionType: actionFilter, fromDate, toDate } })}
            disabled={exportCsvMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {exportCsvMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {exportCsvMutation.isPending ? 'Exporting…' : 'Export CSV'}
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

      {/* 3 Service Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {TABS.map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id)
                setPage(0)
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Analytics Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Total Logs</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{analytics?.total ?? 0}</div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-blue-600">Today</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-700">{analytics?.today ?? 0}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">Success</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">{analytics?.success ?? 0}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-rose-600">Failed</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700">{analytics?.failed ?? 0}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            placeholder="Search actor email, endpoint, entity, ticket #, or summary..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(0)
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Status</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value)
              setPage(0)
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">All Actions</option>
            <option value="LOGIN">Login</option>
            <option value="CREATE">Create</option>
            <option value="UPDATE">Update</option>
            <option value="DELETE">Delete</option>
            <option value="STATUS_CHANGE">Status Change</option>
            <option value="CONFIG_CHANGE">Config Change</option>
            <option value="CALL_TRIGGER">Call Trigger</option>
            <option value="OBD_ACK">OBD Ack</option>
            <option value="EMAIL_SENT">Email</option>
            <option value="WHATSAPP_SENT">WhatsApp</option>
            <option value="WEBHOOK">Webhook</option>
          </select>

          <DepartmentDateRangePicker
            startDate={fromYmd(fromDate)}
            endDate={fromYmd(toDate)}
            onDateChange={(start, end) => {
              setFromDate(toYmd(start))
              setToDate(toYmd(end))
              setPage(0)
            }}
            onReset={() => {
              setFromDate('')
              setToDate('')
              setPage(0)
            }}
            placeholder="Filter by date range"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Time (IST)</th>
                <th className="px-4 py-3">Actor &amp; Role</th>
                <th className="px-4 py-3">Action &amp; Entity</th>
                <th className="px-4 py-3">Summary</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                  </td>
                </tr>
              ) : logsError ? (
                <tr>
                  <td colSpan={6} role="alert" className="px-4 py-10 text-center text-rose-700">
                    Could not load the audit logs. {logsError.message}
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No audit logs found for this filter.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={String(log.id)} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-[11px] text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800">{log.actorEmail || 'system'}</div>
                      <div className="text-[11px] text-slate-500">{log.actorRole || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                        {log.actionType}
                      </span>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {log.entityType || '—'} {log.entityId ? `#${log.entityId}` : ''}
                      </div>
                    </td>
                    <td className="max-w-sm truncate px-4 py-3 text-slate-700" title={log.summary || ''}>
                      {log.summary || `${log.httpMethod || ''} ${log.endpoint || ''}`}
                    </td>
                    <td className="px-4 py-3">
                      {log.status === 'FAILED' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          <XCircle className="h-3 w-3" /> FAILED ({log.httpStatus ?? '—'})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> SUCCESS ({log.httpStatus ?? 200})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page + 1} of {totalPages} ({logsPage?.totalElements ?? 0} total)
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

      {/* Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Audit Log Details</h3>
              <button type="button" onClick={() => setSelectedLog(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <div><strong>Time:</strong> {formatDateTime(selectedLog.createdAt)}</div>
              <div><strong>Actor:</strong> {selectedLog.actorEmail || '—'} ({selectedLog.actorRole || '—'})</div>
              <div><strong>Action:</strong> {selectedLog.actionType} • <strong>Entity:</strong> {selectedLog.entityType || '—'} {selectedLog.entityId ? `#${selectedLog.entityId}` : ''}</div>
              <div><strong>Request:</strong> {selectedLog.httpMethod} <code>{selectedLog.endpoint}</code></div>
              <div><strong>Status:</strong> {selectedLog.status} (HTTP {selectedLog.httpStatus ?? '—'}) • <strong>Duration:</strong> {selectedLog.durationMs ?? 0} ms</div>
              <div><strong>IP Address:</strong> {selectedLog.ipAddress || '—'}</div>
              <div><strong>Summary:</strong> {selectedLog.summary || '—'}</div>
              {selectedLog.errorMessage && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
                  <strong>Error:</strong> {selectedLog.errorMessage}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear Modal */}
      {confirmClear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-sm font-bold text-rose-700">
              {confirmClear === 'ALL'
                ? 'Erase ALL Audit Logs (SMSB + Help Center + Notification)?'
                : `Erase all ${TABS.find((t) => t.id === activeTab)?.label} logs?`}
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              This action cannot be undone. All stored audit log entries will be permanently deleted.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearTabMutation.isPending || clearAllMutation.isPending}
                onClick={() =>
                  confirmClear === 'ALL' ? clearAllMutation.mutate() : clearTabMutation.mutate()
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {(clearTabMutation.isPending || clearAllMutation.isPending) && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Yes, Erase All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
