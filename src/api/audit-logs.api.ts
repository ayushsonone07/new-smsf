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
  const payload = unwrap<Record<string, unknown>>(res)
  const content = (payload?.content ?? payload?.data ?? []) as AuditLogEntry[]
  const totalElements = Number(payload?.totalElements ?? content.length)
  const size = Number(payload?.size ?? payload?.elementSize ?? params.size ?? 20)
  const totalPages = Number(payload?.totalPages ?? payload?.totalPage ?? Math.max(1, Math.ceil(totalElements / size)))
  const number = Number(payload?.number ?? payload?.pageNumber ?? params.page ?? 0)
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
