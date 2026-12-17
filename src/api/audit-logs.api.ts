import { authedApiRequest } from './client'

const BASE = '/api/v1/admin/audit-logs'

export type AuditServiceTab = 'smsb' | 'help-center' | 'notifications'

export interface AuditLogEntry {
  id: string | number
  actorEmail?: string | null
  actorRole?: string | null
  actionType: string
  httpMethod?: string | null
  endpoint?: string | null
  entityType?: string | null
  entityId?: string | null
  summary?: string | null
  status: 'SUCCESS' | 'FAILED' | string
  httpStatus?: number | null
  durationMs?: number | null
  ipAddress?: string | null
  errorMessage?: string | null
  createdAt: string
}

export interface AuditLogPage {
  content: AuditLogEntry[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface AuditAnalytics {
  total: number
  today: number
  success: number
  failed: number
  retentionDays: number
}

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in (res as Record<string, unknown>)) {
    return (res as { data: T }).data
  }
  return res as T
}

export async function fetchAuditLogs(
  tab: AuditServiceTab,
  params: {
    search?: string
    status?: string
    actionType?: string
    fromDate?: string
    toDate?: string
    page?: number
    size?: number
  },
): Promise<AuditLogPage> {
  const q = new URLSearchParams()
  if (params.search) q.set('search', params.search)
  if (params.status && params.status !== 'ALL') q.set('status', params.status)
  if (params.actionType && params.actionType !== 'ALL') q.set('actionType', params.actionType)
  if (params.fromDate) q.set('fromDate', params.fromDate)
  if (params.toDate) q.set('toDate', params.toDate)
  q.set('page', String(params.page ?? 0))
  q.set('size', String(params.size ?? 20))

  const res = await authedApiRequest<Record<string, unknown>>(`${BASE}/${tab}?${q.toString()}`)
  const unwrapped = unwrap<unknown>(res)
  // Notification service returns CustomPageResponse { data: [...], pageNumber, elementSize, totalElements, totalPage }
  // SMSB and Help Center return CustomApiResponse<Page> { data: { content: [...], totalElements, totalPages, number, size } }
  if (Array.isArray(unwrapped)) {
    const content = unwrapped as AuditLogEntry[]
    const totalElements = Number(res?.totalElements ?? content.length)
    const size = Number(res?.elementSize ?? res?.size ?? params.size ?? 20)
    const totalPages = Number(res?.totalPage ?? res?.totalPages ?? Math.max(1, Math.ceil(totalElements / size)))
    const number = Number(res?.pageNumber ?? res?.number ?? params.page ?? 0)
    return { content, totalElements, totalPages, number, size }
  }
  const payload = (unwrapped && typeof unwrapped === 'object' ? unwrapped : res) as Record<string, unknown>
  const content = (payload?.content ?? payload?.data ?? []) as AuditLogEntry[]
  const totalElements = Number(payload?.totalElements ?? res?.totalElements ?? content.length)
  const size = Number(payload?.size ?? payload?.elementSize ?? res?.elementSize ?? params.size ?? 20)
  const totalPages = Number(payload?.totalPages ?? payload?.totalPage ?? res?.totalPage ?? Math.max(1, Math.ceil(totalElements / size)))
  const number = Number(payload?.number ?? payload?.pageNumber ?? res?.pageNumber ?? params.page ?? 0)
  return { content, totalElements, totalPages, number, size }
}

export async function fetchAuditAnalytics(tab: AuditServiceTab): Promise<AuditAnalytics> {
  const res = await authedApiRequest(`${BASE}/${tab}/analytics`)
  return unwrap<AuditAnalytics>(res)
}

export async function clearTabAuditLogs(tab: AuditServiceTab): Promise<void> {
  await authedApiRequest(`${BASE}/${tab}/clear`, { method: 'DELETE' })
}

export async function clearAllAuditLogs(): Promise<void> {
  await authedApiRequest(`${BASE}/clear-all`, { method: 'DELETE' })
}

function formatDateTimeISO(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  // Indian Standard Time (IST) offset +5:30
  const IST_OFFSET = 5.5 * 60
  const utc = d.getTime() + (d.getTimezoneOffset() * 60000)
  const ist = new Date(utc + (3600000 * IST_OFFSET))
  return ist.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export async function exportAuditLogsCsv(tab: AuditServiceTab, params: {
  search?: string
  status?: string
  actionType?: string
  fromDate?: string
  toDate?: string
}): Promise<{ blob: Blob; fileName?: string }> {
  const logsPage = await fetchAuditLogs(tab, params)
  const logs = logsPage.content

  // Build CSV columns based on AuditLogEntry fields
  const columns: Array<{
    heading: string
    value: (log: AuditLogEntry) => string | number | null
  }> = [
    { heading: 'Time (IST)', value: (log) => formatDateTimeISO(log.createdAt) },
    { heading: 'Actor & Role', value: (log) => `${log.actorEmail || 'system'} ${log.actorRole || ''}`.trim() },
    { heading: 'Action', value: (log) => log.actionType },
    { heading: 'Entity Type', value: (log) => log.entityType || '—' },
    { heading: 'Entity ID', value: (log) => log.entityId || '—' },
    { heading: 'Summary', value: (log) => log.summary || '—' },
    { heading: 'Status', value: (log) => log.status },
    { heading: 'HTTP Status', value: (log) => log.httpStatus ?? null },
    { heading: 'Duration (ms)', value: (log) => log.durationMs ?? null },
    { heading: 'IP Address', value: (log) => log.ipAddress || '—' },
  ]

  // CSV helper: properly escape values
  function csvCell(value: string | number | null | undefined): string {
    const text = value == null ? "" : String(value)
    return `"${text.replace(/"/g, '""')}"`
  }

  // Build rows: header + data
  const headerRow = columns.map(({ heading }) => csvCell(heading)).join(",")
  const dataRows = logs.map((log) =>
    columns.map(({ value }) => csvCell(value(log))).join(",")
  )

  const csvContent = [headerRow, ...dataRows].join("\n")
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" })

  const fileName = `audit-logs-${tab}-${new Date().toISOString().slice(0, 10)}.csv`
  return { blob, fileName }
}
