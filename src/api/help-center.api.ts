import { apiClient } from './axios'
import type {
  EmployeeTicketPageResponse,
  HelpCenterStatusSummary,
  HelpCenterDashboardAnalytics,
  AssignableUser,
  TicketStatus,
  HelpArticle,
  TicketHistoryPageResponse,
  TicketHistoryEntry,
  CustomerHistoryPageResponse,
  CustomerHistoryTicket,
} from '../features/departments/types/help-center.types'

interface CustomApiResponse<T> {
  status?: string | number
  statusCode?: number
  message?: string
  success?: boolean
  data: T
}

export interface AssignedTicketsFilterParams {
  page?: number
  size?: number
  status?: string
  priority?: string
  days?: number
  months?: string | number
  period?: string
  startDate?: string
  endDate?: string
  sortDirection?: 'asc' | 'desc'
  signal?: AbortSignal
}

export interface AnalyticsFilterParams {
  email?: string
  role?: string
  days?: number
  months?: string | number
  period?: string
  startDate?: string
  endDate?: string
  departmentId?: number
  signal?: AbortSignal
}

/**
 * Fetch paginated tickets assigned to an employee along with creator information.
 * Endpoint: GET /api/help-center/department_users/fetch_tickets_assigned_to_employee
 */
/**
 * A ticket list call must come back as JSON from the backend. A web page instead (for example the
 * app's own index.html when the host does not forward /api to the backend) means the request never
 * reached the backend: say so instead of showing an empty list.
 */
function ensureBackendAnswered(body: unknown): void {
  if (typeof body === 'string') {
    throw new Error(
      'Help Center did not answer (the request did not reach the server). Please try again in a minute.'
    )
  }
}

export async function fetchAssignedTickets(
  email: string,
  params?: AssignedTicketsFilterParams
): Promise<EmployeeTicketPageResponse> {
  const res = await apiClient.get<CustomApiResponse<EmployeeTicketPageResponse>>(
    '/api/help-center/department_users/fetch_tickets_assigned_to_employee',
    {
      params: {
        email,
        page: params?.page ?? 0,
        size: params?.size ?? 100,
        status: params?.status || undefined,
        priority: params?.priority || undefined,
        days: params?.days ?? undefined,
        months: params?.months !== undefined ? String(params.months) : undefined,
        period: params?.period || undefined,
        startDate: params?.startDate || undefined,
        endDate: params?.endDate || undefined,
        sortDirection: params?.sortDirection || undefined,
      },
      signal: params?.signal,
    }
  )

  ensureBackendAnswered(res.data)
  const data = res.data?.data
  if (!data) {
    return {
      content: [],
      currentPage: 0,
      pageSize: params?.size ?? 100,
      totalRecords: 0,
      totalPages: 0,
    }
  }

  // Ensure content is an array
  if (!Array.isArray(data.content)) {
    data.content = []
  }

  return data
}

/**
 * Head → "All Tickets": every ticket in the logged-in head's department in ONE call.
 * SMSB takes the department from the token; rows carry assignedToEmail / assignedToName / unassigned.
 * Endpoint: GET /api/help-center/department_users/fetch_department_tickets
 */
export async function fetchDepartmentTickets(
  params?: Omit<AssignedTicketsFilterParams, 'sortDirection'>
): Promise<EmployeeTicketPageResponse> {
  const size = params?.size ?? 200
  const res = await apiClient.get<CustomApiResponse<EmployeeTicketPageResponse>>(
    '/api/help-center/department_users/fetch_department_tickets',
    {
      params: {
        page: params?.page ?? 0,
        size,
        status: params?.status || undefined,
        priority: params?.priority || undefined,
        days: params?.days ?? undefined,
        months: params?.months !== undefined ? String(params.months) : undefined,
        period: params?.period || undefined,
        startDate: params?.startDate || undefined,
        endDate: params?.endDate || undefined,
      },
      signal: params?.signal,
    }
  )

  ensureBackendAnswered(res.data)
  const data = res.data?.data
  if (!data) {
    return { content: [], currentPage: 0, pageSize: size, totalRecords: 0, totalPages: 0 }
  }
  if (!Array.isArray(data.content)) data.content = []
  return data
}

/**
 * Fetch status summary counts for tickets (e.g. OPEN, IN_PROGRESS, etc.).
 * Endpoint: GET /api/help-center/tickets/status_summary?email=...
 */
export async function fetchTicketStatusSummary(
  email: string,
  signal?: AbortSignal
): Promise<HelpCenterStatusSummary | null> {
  try {
    const res = await apiClient.get<CustomApiResponse<HelpCenterStatusSummary>>(
      '/api/help-center/tickets/status_summary',
      {
        params: { email },
        signal,
      }
    )
    return res.data?.data ?? null
  } catch (err: any) {
    if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
      console.warn('Failed to fetch status summary from API:', err)
    }
    return null
  }
}

/**
 * Fetch Help Center dashboard analytics with optional time range filters.
 * Endpoint: GET /api/help-center/dashboard/analytics
 */
export async function fetchHelpCenterAnalytics(
  email?: string,
  role?: string,
  filterParams?: {
    days?: number
    months?: string | number
    period?: string
    startDate?: string
    endDate?: string
    departmentId?: number
    signal?: AbortSignal
  }
): Promise<HelpCenterDashboardAnalytics | null> {
  try {
    // The Help Center reads the caller's role from X-User-Role. SMSB sets it
    // when proxying, but in local dev Vite sends /api/help-center straight to the
    // Help Center — without it a SUPERADMIN is looked up as a user and gets 404.
    const isSuperAdmin = role === 'SUPERADMIN'
    const res = await apiClient.get<CustomApiResponse<HelpCenterDashboardAnalytics>>(
      '/api/help-center/dashboard/analytics',
      {
        params: {
          email: email || undefined,
          role: role || undefined,
          days: filterParams?.days ?? undefined,
          months: filterParams?.months !== undefined ? String(filterParams.months) : undefined,
          period: filterParams?.period || undefined,
          startDate: filterParams?.startDate || undefined,
          endDate: filterParams?.endDate || undefined,
          departmentId: filterParams?.departmentId ?? undefined,
        },
        headers: isSuperAdmin
          ? { 'X-User-Role': 'SUPER_ADMIN', ...(email ? { 'X-User-Email': email } : {}) }
          : undefined,
        signal: filterParams?.signal,
      }
    )
    return res.data?.data ?? null
  } catch (err: any) {
    if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
      console.warn('Failed to fetch help center analytics from API:', err)
    }
    return null
  }
}

export interface DailySummaryBreakdownRow {
  name: string
  active: number
  createdToday: number
  resolvedToday: number
  expiringSoon: number
  overdue: number
}

export interface DailyExecutiveSummary {
  date: string
  scope: 'ADMIN' | 'DEPARTMENT'
  departmentName?: string | null
  createdToday: number
  resolvedToday: number
  totalActive: number
  unassignedActive: number
  expiringSoon: number
  overdue: number
  breakdown: DailySummaryBreakdownRow[]
}

/**
 * Fetch 100% accurate daily executive summary directly from Help Center DB.
 * Endpoint: GET /api/help-center/dashboard/daily-summary
 */
export async function fetchDailyExecutiveSummary(
  email?: string,
  role?: string,
  signal?: AbortSignal
): Promise<DailyExecutiveSummary | null> {
  const isSuperAdmin = role === 'SUPERADMIN'
  const res = await apiClient.get<CustomApiResponse<DailyExecutiveSummary>>(
    '/api/help-center/dashboard/daily-summary',
    {
      params: {
        email: email || undefined,
        role: role || undefined,
      },
      headers: isSuperAdmin
        ? { 'X-User-Role': 'SUPER_ADMIN', ...(email ? { 'X-User-Email': email } : {}) }
        : undefined,
      signal,
    }
  )
  return res.data?.data ?? null
}

/**
 * Update the status of a ticket with remark.
 * Endpoint: PATCH /api/help-center/department_users/update_ticket_status?ticketNumber=...
 */
export async function updateTicketStatus(
  ticketNumber: string,
  status: TicketStatus,
  remark: string
): Promise<TicketStatus> {
  const res = await apiClient.patch<CustomApiResponse<TicketStatus>>(
    `/api/help-center/department_users/update_ticket_status`,
    {
      status,
      remark,
    },
    {
      params: { ticketNumber },
    }
  )
  return res.data?.data ?? status
}

/**
 * Reassign tickets to an employee.
 * Endpoint: POST /api/help-center/tickets/assign
 */
export async function assignTickets(
  assignments: { ticketNumber: string; email: string }[]
): Promise<boolean> {
  await apiClient.post<CustomApiResponse<unknown>>(
    '/api/help-center/tickets/assign',
    {
      assignments,
    }
  )
  return true
}

/**
 * Fetch assignable team members for this department.
 * Endpoint: GET /api/meetings/users/assigning-list?departmentType=...
 */
// The member list rarely changes; share one request between screens (and React StrictMode's
// double effect run in dev). Pass { force: true } from Refresh buttons to bypass it.
const ASSIGNABLE_USERS_TTL_MS = 60_000
const assignableUsersCache = new Map<string, { at: number; promise: Promise<AssignableUser[]> }>()

export function fetchAssignableDepartmentUsers(
  departmentType?: string,
  options?: { force?: boolean }
): Promise<AssignableUser[]> {
  const key = departmentType || ''
  const cached = assignableUsersCache.get(key)
  if (!options?.force && cached && Date.now() - cached.at < ASSIGNABLE_USERS_TTL_MS) {
    return cached.promise
  }
  const promise = loadAssignableDepartmentUsers(departmentType)
  assignableUsersCache.set(key, { at: Date.now(), promise })
  // Don't keep an empty/failed result around
  promise.then((list) => {
    if (list.length === 0 && assignableUsersCache.get(key)?.promise === promise) assignableUsersCache.delete(key)
  })
  return promise
}

async function loadAssignableDepartmentUsers(departmentType?: string): Promise<AssignableUser[]> {
  try {
    const res = await apiClient.get<CustomApiResponse<AssignableUser[]>>(
      '/api/meetings/users/assigning-list',
      {
        params: {
          departmentType: departmentType || undefined,
          helpCenterOnly: true,
        },
      }
    )
    const list = res.data?.data
    if (Array.isArray(list)) {
      return list
    }
  } catch {
    // If user lacks permission (e.g. non-head user) or endpoint fails, return empty list
  }

  return []
}

/**
 * Fetch status change history for a specific ticket.
 * Endpoint: GET /api/help-center/department_users/ticket_history?ticketNumber=...&page=...&size=...
 * Fallback: GET /api/help-center/tickets/{ticketNumber}/status-history
 */
export async function fetchTicketHistory(
  ticketNumber: string,
  page = 0,
  size = 10
): Promise<TicketHistoryPageResponse> {
  try {
    const res = await apiClient.get<CustomApiResponse<TicketHistoryPageResponse>>(
      '/api/help-center/department_users/ticket_history',
      {
        params: {
          ticketNumber,
          page,
          size,
        },
      }
    )

    if (res.data?.data && Array.isArray(res.data.data.entries)) {
      return res.data.data
    }
  } catch (err) {
    console.warn('Proxy ticket_history failed, trying status-history fallback:', err)
  }

  // Fallback to /api/help-center/tickets/{ticketNumber}/status-history
  try {
    const fallbackRes = await apiClient.get<CustomApiResponse<Record<string, unknown>[]>>(
      `/api/help-center/tickets/${encodeURIComponent(ticketNumber)}/status-history`
    )

    const list = fallbackRes.data?.data || []
    const entries: TicketHistoryEntry[] = list.map((item) => ({
      ticketNumber,
      id: item.id as string | number,
      status: (item.newStatus || item.status || 'UPDATED') as string,
      previousStatus: (item.oldStatus || item.previousStatus) as string | undefined,
      remark: (item.newStatusDescription || item.remark || '') as string,
      updatedBy: (item.updatedBy || item.userId || '') as string,
      updatedAt: (item.updatedAt || item.createdAt || new Date().toISOString()) as string,
    }))

    return {
      entries,
      currentPage: 0,
      pageSize: size,
      totalRecords: entries.length,
      totalPages: Math.ceil(entries.length / size) || 1,
      hasNext: false,
      hasPrevious: false,
    }
  } catch (err) {
    console.error('Both ticket history endpoints failed:', err)
    return {
      entries: [],
      currentPage: 0,
      pageSize: size,
      totalRecords: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    }
  }
}

export interface AllTicketsRow {
  ticketNumber: string
  subject: string
  department: string
  businessName?: string
  customerName?: string
  status?: string
  priority?: string
  createdAt?: string
}

export interface AllTicketsPage {
  rows: AllTicketsRow[]
  currentPage: number
  pageSize: number
  totalRecords: number
  totalPages: number
}

/**
 * Every ticket across all departments (SUPERADMIN only).
 * Endpoint: GET /api/help-center/tickets/fetch_all
 */
export async function fetchAllTickets(params: {
  page?: number
  size?: number
  status?: string
  priority?: string
  departmentId?: number
  search?: string
}): Promise<AllTicketsPage> {
  const size = params.size ?? 20
  const res = await apiClient.get<
    CustomApiResponse<{
      tickets?: Record<string, string>
      departments?: Record<string, string>
      businessNames?: Record<string, string>
      customerNames?: Record<string, string>
      statuses?: Record<string, string>
      priorities?: Record<string, string>
      createdAts?: Record<string, string>
      currentPage?: number
      pageSize?: number
      totalRecords?: number
      totalPages?: number
    }>
  >('/api/help-center/tickets/fetch_all', {
    params: {
      page: params.page ?? 0,
      size,
      status: params.status || undefined,
      priority: params.priority || undefined,
      departmentId: params.departmentId ?? undefined,
      search: params.search?.trim() || undefined,
    },
  })

  const data = res.data?.data
  const tickets = data?.tickets ?? {}
  const departments = data?.departments ?? {}
  const businessNames = data?.businessNames ?? {}
  const customerNames = data?.customerNames ?? {}
  const statuses = data?.statuses ?? {}
  const priorities = data?.priorities ?? {}
  const createdAts = data?.createdAts ?? {}

  return {
    rows: Object.entries(tickets).map(([ticketNumber, subject]) => ({
      ticketNumber,
      subject,
      department: departments[ticketNumber] ?? '',
      businessName: businessNames[ticketNumber] || undefined,
      customerName: customerNames[ticketNumber] || undefined,
      status: statuses[ticketNumber] || undefined,
      priority: priorities[ticketNumber] || undefined,
      createdAt: createdAts[ticketNumber] || undefined,
    })),
    currentPage: data?.currentPage ?? 0,
    pageSize: data?.pageSize ?? size,
    totalRecords: data?.totalRecords ?? 0,
    totalPages: data?.totalPages ?? 0,
  }
}

export type TicketsExportFormat = 'csv' | 'xls' | 'pdf' | 'json'

const TICKETS_EXPORT_PAGE_SIZE = 100
export const TICKETS_EXPORT_MAX_ROWS = 10_000

function formatExportDate(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface TicketExportColumn {
  heading: string
  width: number
  value: (row: AllTicketsRow) => string
}

const TICKET_EXPORT_COLUMNS: TicketExportColumn[] = [
  { heading: 'Ticket Number', width: 82, value: (row) => row.ticketNumber },
  { heading: 'Subject', width: 168, value: (row) => row.subject || '—' },
  { heading: 'Department', width: 96, value: (row) => row.department || '—' },
  { heading: 'Business Name', width: 118, value: (row) => row.businessName || '—' },
  { heading: 'Customer Name', width: 110, value: (row) => row.customerName || '—' },
  { heading: 'Status', width: 82, value: (row) => row.status || '—' },
  { heading: 'Priority', width: 50, value: (row) => row.priority || '—' },
  { heading: 'Created At', width: 80, value: (row) => formatExportDate(row.createdAt) || '—' },
]

function csvSafeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value.trimStart()) ? `'${value}` : value
}

function csvCell(value: string): string {
  return `"${csvSafeText(value).replace(/"/g, '""')}"`
}

function htmlCell(value: string): string {
  return csvSafeText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function pdfSafeText(value: string): string {
  const normalized = value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
  let out = ''
  for (const ch of normalized) {
    const code = ch.charCodeAt(0)
    if (ch === '\n' || ch === '\r' || ch === '\t') out += ' '
    else if (code >= 32 && code <= 126) out += ch
    else out += '?'
  }
  return out
}

function escapePdfText(value: string): string {
  return pdfSafeText(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function truncateToWidth(text: string, width: number, charWidth: number): string {
  const maxChars = Math.max(1, Math.floor((width - 6) / charWidth))
  if (text.length <= maxChars) return text
  return maxChars <= 1 ? text.slice(0, 1) : `${text.slice(0, maxChars - 1)}.`
}

/** Builds a simple, dependency-free multi-page landscape PDF table. */
function buildTicketsPdf(rows: AllTicketsRow[], generatedAt: string): Blob {
  const pageWidth = 842
  const pageHeight = 595
  const margin = 28
  const tableFontSize = 7
  const charWidth = tableFontSize * 0.6
  const rowHeight = 12
  const usableWidth = pageWidth - margin * 2
  const totalColumnWidth = TICKET_EXPORT_COLUMNS.reduce((sum, c) => sum + c.width, 0)
  const widths = TICKET_EXPORT_COLUMNS.map((c) => (c.width / totalColumnWidth) * usableWidth)

  const titleBaseline = pageHeight - margin
  const metaBaseline = titleBaseline - 16
  const headerBaseline = metaBaseline - 22
  const bottomLimit = margin + 8
  const rowsPerPage = Math.max(1, Math.floor((headerBaseline - rowHeight - bottomLimit) / rowHeight))

  const pageChunks: AllTicketsRow[][] = []
  for (let i = 0; i < rows.length; i += rowsPerPage) {
    pageChunks.push(rows.slice(i, i + rowsPerPage))
  }
  if (pageChunks.length === 0) pageChunks.push([])

  const contents = pageChunks.map((chunk, pageIndex) => {
    const parts: string[] = []
    parts.push(
      `BT\n/F2 13 Tf\n${margin} ${titleBaseline} Td\n(${escapePdfText('Help & Support - All Tickets')}) Tj\nET`,
    )
    const meta = `Generated: ${generatedAt}  |  ${rows.length} ticket${rows.length === 1 ? '' : 's'}  |  Page ${pageIndex + 1} of ${pageChunks.length}`
    parts.push(`BT\n/F1 8 Tf\n${margin} ${metaBaseline} Td\n(${escapePdfText(meta)}) Tj\nET`)
    parts.push(
      `0.93 0.95 0.99 rg\n${margin} ${headerBaseline - 2} ${usableWidth} ${rowHeight + 2} re f\n0 0 0 rg`,
    )

    let x = margin
    TICKET_EXPORT_COLUMNS.forEach((column, idx) => {
      parts.push(
        `BT\n/F2 ${tableFontSize} Tf\n${(x + 3).toFixed(2)} ${headerBaseline} Td\n(${escapePdfText(column.heading)}) Tj\nET`,
      )
      x += widths[idx]
    })

    let y = headerBaseline - rowHeight
    for (const row of chunk) {
      x = margin
      TICKET_EXPORT_COLUMNS.forEach((column, idx) => {
        const text = truncateToWidth(pdfSafeText(column.value(row)), widths[idx], charWidth)
        parts.push(
          `BT\n/F3 ${tableFontSize} Tf\n${(x + 3).toFixed(2)} ${y} Td\n(${escapePdfText(text)}) Tj\nET`,
        )
        x += widths[idx]
      })
      y -= rowHeight
    }

    return parts.join('\n')
  })

  const objects: string[] = []
  const pageObjectNumbers = contents.map((_, idx) => 6 + idx * 2)
  objects.push('<< /Type /Catalog /Pages 2 0 R >>')
  objects.push(
    `<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${contents.length} >>`,
  )
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>')

  contents.forEach((stream, idx) => {
    const contentObjNum = 7 + idx * 2
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    )
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, idx) => {
    offsets.push(pdf.length)
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefOffset = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  return new Blob([pdf], { type: 'application/pdf' })
}

/**
 * Exports every ticket matching the selected filters as CSV, XLS, PDF or JSON (SUPERADMIN only).
 * The backend does not support date filtering, so date range is applied client-side
 * after paging through all matching tickets.
 */
export async function exportAllTickets(params: {
  departmentId?: number
  status?: string
  priority?: string
  search?: string
  fromDate?: string
  toDate?: string
  format?: TicketsExportFormat
}): Promise<{ blob: Blob; fileName: string; rowCount: number; truncated: boolean }> {
  const format = params.format ?? 'csv'
  const byTicket = new Map<string, AllTicketsRow>()
  let truncated = false

  for (let page = 0; page < 500; page += 1) {
    const result = await fetchAllTickets({
      page,
      size: TICKETS_EXPORT_PAGE_SIZE,
      departmentId: params.departmentId,
      status: params.status || undefined,
      priority: params.priority || undefined,
      search: params.search || undefined,
    })
    for (const row of result.rows) byTicket.set(row.ticketNumber, row)

    const isLast = result.rows.length === 0 || page + 1 >= result.totalPages
    if (isLast) break
    if (byTicket.size >= TICKETS_EXPORT_MAX_ROWS) {
      truncated = true
      break
    }
  }

  const from = params.fromDate ? new Date(`${params.fromDate}T00:00:00`) : undefined
  const to = params.toDate ? new Date(`${params.toDate}T23:59:59.999`) : undefined

  const rows = [...byTicket.values()]
    .filter((row) => {
      if (!from && !to) return true
      if (!row.createdAt) return false
      const created = new Date(row.createdAt)
      if (Number.isNaN(created.getTime())) return false
      if (from && created < from) return false
      if (to && created > to) return false
      return true
    })
    .slice(0, TICKETS_EXPORT_MAX_ROWS)

  const generatedAt = formatExportDate(new Date().toISOString())
  const baseName = `tickets-export-${new Date().toISOString().slice(0, 10)}`
  let blob: Blob

  if (format === 'json') {
    const payload = rows.map((row) => ({
      ticketNumber: row.ticketNumber,
      subject: row.subject || '',
      department: row.department || '',
      businessName: row.businessName || '',
      customerName: row.customerName || '',
      status: row.status || '',
      priority: row.priority || '',
      createdAt: row.createdAt || '',
    }))
    blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  } else if (format === 'xls') {
    const headerHtml = TICKET_EXPORT_COLUMNS.map((c) => `<th>${htmlCell(c.heading)}</th>`).join('')
    const bodyHtml = rows
      .map(
        (row) =>
          `<tr>${TICKET_EXPORT_COLUMNS.map((c) => `<td>${htmlCell(c.value(row))}</td>`).join('')}</tr>`,
      )
      .join('')
    const xlsHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8" /><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Tickets</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1"><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></body></html>`
    blob = new Blob(['\uFEFF', xlsHtml], { type: 'application/vnd.ms-excel;charset=utf-8' })
  } else if (format === 'pdf') {
    blob = buildTicketsPdf(rows, generatedAt)
  } else {
    const headerRow = TICKET_EXPORT_COLUMNS.map((c) => csvCell(c.heading)).join(',')
    const dataRows = rows.map((row) =>
      TICKET_EXPORT_COLUMNS.map((c) => csvCell(c.value(row))).join(','),
    )
    const csvContent = [headerRow, ...dataRows].join('\n')
    blob = new Blob(['\uFEFF', csvContent], { type: 'text/csv;charset=utf-8' })
  }

  return { blob, fileName: `${baseName}.${format}`, rowCount: rows.length, truncated }
}

import type { TicketAttachment } from '../components/customers-dashboard/TicketAttachmentsView'

export interface HelpCenterTicketDetails {
  ticketNumber: string
  subject: string
  description?: string
  status: string
  priority: string
  departmentName?: string
  department?: { id?: string | number; name?: string }
  userDto?: { name?: string; email?: string }
  assignedToName?: string
  assignedTo?: string
  createdAt?: string
  updatedAt?: string
  resolvedAt?: string
  latestRemark?: string
  businessName?: string
  smsbCustomerId?: number
  attachments?: TicketAttachment[]
}

/**
 * Full details of one ticket.
 * Endpoint: GET /api/help-center/tickets/fetchTicket?ticketNumber=...
 */
export async function fetchTicketDetails(ticketNumber: string): Promise<HelpCenterTicketDetails | null> {
  const res = await apiClient.get<CustomApiResponse<HelpCenterTicketDetails>>(
    '/api/help-center/tickets/fetchTicket',
    { params: { ticketNumber } }
  )
  return res.data?.data ?? null
}

/**
 * Legacy mock articles function kept for backward compatibility.
 */
export async function getHelpArticles(
  _departmentId: string
): Promise<HelpArticle[]> {
  return []
}

export interface CustomerTicketHistoryParams {
  excludeTicket?: string
  status?: string
  priority?: string
  page?: number
  size?: number
  signal?: AbortSignal
}

/**
 * Fetch a customer's previous tickets on demand ("View All").
 * Endpoint: GET /api/help-center/tickets/customer-history
 */
export async function fetchCustomerTicketHistory(
  creatorId: number,
  params?: CustomerTicketHistoryParams
): Promise<CustomerHistoryPageResponse> {
  const res = await apiClient.get<CustomApiResponse<CustomerHistoryPageResponse>>(
    '/api/help-center/tickets/customer-history',
    {
      params: {
        creatorId,
        excludeTicket: params?.excludeTicket || undefined,
        status: params?.status || undefined,
        priority: params?.priority || undefined,
        page: params?.page ?? 0,
        size: params?.size ?? 10,
      },
      signal: params?.signal,
    }
  )

  const data = res.data?.data
  if (!data) {
    return {
      creatorId,
      content: [],
      currentPage: 0,
      pageSize: params?.size ?? 10,
      totalRecords: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    }
  }

  if (!Array.isArray(data.content)) {
    data.content = []
  }

  return data
}
