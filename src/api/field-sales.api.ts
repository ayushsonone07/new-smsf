import { ApiError, authedApiRequest } from './client'

/**
 * Field Sales / Lystloc field-tracking API (SMSB proxies Lystloc; the Lystloc
 * API key lives only on the backend).
 * Base: /api/field-sales — envelope `{ success, status, message, data }`.
 */
const FIELD_SALES_API = '/api/field-sales'

interface FieldSalesEnvelope<T> {
  success?: boolean
  status?: string
  message?: string
  data?: T
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface FieldSalesStatus {
  configured: boolean
  baseUrl: string
}

export interface FieldSalesSummary {
  totalEmployees: number
  present: number
  absent: number
  late: number
  totalCheckins: number
  totalDistanceKm: number
  totalWorkedMinutes: number
  leadsAssigned: number
  leadsConverted: number
  callsMade: number
}

export interface FieldSalesLastLocation {
  latitude: number
  longitude: number
  lastSeen: string | null
  address: string | null
}

export interface FieldSalesDashboardEmployee {
  empId: string
  name: string
  phone: string | null
  branch: string | null
  reportingManager: string | null
  attendance: 'P' | 'A' | (string & {})
  lateTime: string | null
  totalWorkedHours: string | null
  totalDistance: string | null
  distanceKm: number | null
  loginCount: number
  checkinCount: number
  firstLogin: string | null
  lastLogout: string | null
  crmUserId: number | null
  crmUserName: string | null
  crmUserEmail: string | null
  lastLocation: FieldSalesLastLocation | null
  leadsAssigned: number
  leadsConverted: number
  callsMade: number
}

export interface FieldSalesDashboard {
  date: string
  summary: FieldSalesSummary
  employees: FieldSalesDashboardEmployee[]
}

/** One Lystloc meeting-note field. Uploads carry a `value` object (or list of them). */
export interface LystlocUploadValue {
  file_name?: string
  file_url?: string
  [key: string]: unknown
}

export interface LystlocMeetingNote {
  field_name?: string
  field_type?: string
  field_value?: unknown
  value?: LystlocUploadValue | LystlocUploadValue[] | null
  [key: string]: unknown
}

export interface LystlocCheckin {
  in_location?: string | null
  out_location?: string | null
  in_latitude?: number | string | null
  in_longitude?: number | string | null
  in_time?: string | null
  out_time?: string | null
  in_meeting_notes?: LystlocMeetingNote[] | null
  out_meeting_notes?: LystlocMeetingNote[] | null
  customer_id?: number | null
  added_by?: string | null
  others?: string | null
  has_customer?: number | null
}

export interface LystlocLoginSession {
  in_location?: string | null
  out_location?: string | null
  in_latitude?: number | string | null
  in_longitude?: number | string | null
  out_latitude?: number | string | null
  out_longitude?: number | string | null
  in_time?: string | null
  out_time?: string | null
  in_meeting_notes?: LystlocMeetingNote[] | null
  out_meeting_notes?: LystlocMeetingNote[] | null
  checkins?: LystlocCheckin[] | null
}

export interface FieldSalesCheckins {
  empId?: string
  name?: string
  date?: string
  attendance?: string | null
  lateTime?: string | null
  totalWorkedHours?: string | null
  totalDistance?: string | null
  logins?: LystlocLoginSession[] | null
}

export interface FieldSalesAttendanceRow {
  date?: string
  first_name?: string
  last_name?: string
  phone_number?: string
  in_location?: string | null
  out_location?: string | null
  in_time?: string | null
  out_time?: string | null
  is_late?: boolean | number | string | null
  total_worked_minutes?: number | null
  in_latitude?: number | string | null
  in_longitude?: number | string | null
  out_latitude?: number | string | null
  out_longitude?: number | string | null
}

export interface FieldSalesLiveLocation {
  name?: string
  emp_id?: string
  latitude?: number | string | null
  longitude?: number | string | null
  last_seen_utc?: string | null
  short_address?: string | null
  long_address?: string | null
  /** 'checkins' when Lystloc live tracking is unavailable and the latest check-in point is used. */
  source?: string
}

export interface FieldSalesCustomerDetail {
  date?: string
  customer_id?: number | string
  customer_code?: string | null
  customer_name?: string | null
  customer_address?: string | null
  latitude?: number | string | null
  longitude?: number | string | null
  no_of_contacts?: number | null
  /** Present when built from check-in notes (Lystloc customer API unavailable). */
  contact_name?: string | null
  contact_phone?: string | null
  interested_in?: string | null
  check_in?: string | null
  check_out?: string | null
  image_url?: string | null
}

export interface FieldSalesCustomersItem {
  name?: string
  emp_id?: string
  phone?: string | null
  customer_details?: FieldSalesCustomerDetail[] | null
}

export interface FieldSalesCustomersPage {
  items: FieldSalesCustomersItem[]
  meta: {
    total_users?: number
    total_customers?: number
    total_pages?: number
    /** 'checkins' when built from check-in notes. */
    source?: string
  }
}

export interface FieldSalesContactDetail {
  customer_name?: string | null
  contact_name?: string | null
  contact_phone?: string | null
  contact_email?: string | null
  contact_address?: string | null
  contact_website?: string | null
  business_card_img?: string | null
  interested_in?: string | null
  visited_at?: string | null
}

export interface FieldSalesContactsItem {
  date?: string
  name?: string
  emp_id?: string
  phone?: string | null
  contact_details?: FieldSalesContactDetail[] | null
  source?: string
}

export interface ImportContactLeadPayload {
  contactName: string
  contactPhone: string
  contactEmail?: string
  businessName?: string
  address?: string
  empId?: string
  assignToEmail?: string
}

export interface ImportedLead {
  leadId: string
  [key: string]: unknown
}

export interface FieldSalesEmployee {
  empId: string
  name: string
  phone: string | null
  branch: string | null
  reportingManager: string | null
  crmUserId: number | null
  crmUserName: string | null
  crmUserEmail: string | null
  lastSyncedAt: string | null
}

export interface FieldSalesSyncResult {
  fetched: number
  created: number
  updated: number
  autoLinked: number
}

export interface CreateFieldSalesUserPayload {
  email: string
  password?: string
}

export interface CreatedFieldSalesUser {
  userId: number
  email: string
  username?: string
  passwordGenerated?: boolean
  /** Only present when the server generated the password; shown once, never stored. */
  temporaryPassword?: string
}

/** Latest Lystloc state of a field employee (Track / Map view). */
export type FieldTrackingStatus = 'LOGGED_IN' | 'CHECKED_IN' | 'CHECKED_OUT' | 'LOGGED_OUT' | 'ABSENT'

/** Event types that appear on a timeline / activity feed. */
export type FieldTrackingEventType = 'LOGGED_IN' | 'CHECKED_IN' | 'CHECKED_OUT' | 'LOGGED_OUT'

export interface FieldTrackingUser {
  empId: string
  name: string
  phone: string | null
  branch: string | null
  reportingManager: string | null
  attendance: 'P' | 'A' | (string & {})
  status: FieldTrackingStatus | (string & {})
  statusLabel: string
  statusTime: string | null
  latitude: number | null
  longitude: number | null
  address: string | null
  checkins: number
  workedHours: string | null
  distance: string | null
  crmUserId: number | null
}

export interface FieldTrackingCounts {
  all: number
  present: number
  absent: number
}

export interface FieldTrackingOverview {
  date: string
  counts: FieldTrackingCounts
  users: FieldTrackingUser[]
}

export interface FieldTrackingNote {
  label: string
  value: string
}

export interface FieldTimelineEvent {
  type: FieldTrackingEventType | (string & {})
  title: string
  time: string
  address: string | null
  latitude: number | null
  longitude: number | null
  durationMinutes?: number
  notes: FieldTrackingNote[]
  images: string[]
}

export interface FieldTimelinePoint {
  latitude: number
  longitude: number
  time: string
  type: FieldTrackingEventType | (string & {})
  label: string
}

export interface FieldTimelineSummary {
  duration: string | null
  workedMinutes: number
  distance: string | null
  distanceKm: number | null
  distanceApprox: boolean
  checkins: number
  attendance: string | null
  lateTime: string | null
}

export interface FieldTimeline {
  date: string
  empId: string
  name: string
  phone: string | null
  branch: string | null
  reportingManager: string | null
  status: FieldTrackingStatus | (string & {})
  statusTime: string | null
  dataSource: 'v1.0' | 'v1.1' | (string & {})
  summary: FieldTimelineSummary
  events: FieldTimelineEvent[]
  points: FieldTimelinePoint[]
}

export interface FieldActivityItem extends FieldTimelineEvent {
  empId: string
  name: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  })
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

/** Calls the endpoint, throws `ApiError` on `success: false`, returns `data`. */
async function request<T>(
  path: string,
  fallbackError: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await authedApiRequest<FieldSalesEnvelope<T> | undefined>(
    `${FIELD_SALES_API}${path}`,
    options,
  )
  if (response && response.success === false) {
    throw new ApiError(response.message || fallbackError, 0)
  }
  return response?.data as T
}

function asArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

function normalizeEvent<T extends FieldTimelineEvent>(event: T): T {
  return {
    ...event,
    notes: asArray(event?.notes),
    images: asArray(event?.images),
  }
}

// ── Endpoints ─────────────────────────────────────────────────────────────────

/** `GET /api/field-sales/status` */
export async function getFieldSalesStatus(): Promise<FieldSalesStatus> {
  const data = await request<FieldSalesStatus>('/status', 'Failed to load Lystloc status')
  return { configured: Boolean(data?.configured), baseUrl: data?.baseUrl ?? '' }
}

/** `GET /api/field-sales/dashboard?date=YYYY-MM-DD` */
export async function getFieldSalesDashboard(date: string): Promise<FieldSalesDashboard> {
  const data = await request<FieldSalesDashboard>(
    `/dashboard${buildQuery({ date })}`,
    'Failed to load field tracking dashboard',
  )
  return {
    date: data?.date ?? date,
    summary: {
      totalEmployees: data?.summary?.totalEmployees ?? 0,
      present: data?.summary?.present ?? 0,
      absent: data?.summary?.absent ?? 0,
      late: data?.summary?.late ?? 0,
      totalCheckins: data?.summary?.totalCheckins ?? 0,
      totalDistanceKm: data?.summary?.totalDistanceKm ?? 0,
      totalWorkedMinutes: data?.summary?.totalWorkedMinutes ?? 0,
      leadsAssigned: data?.summary?.leadsAssigned ?? 0,
      leadsConverted: data?.summary?.leadsConverted ?? 0,
      callsMade: data?.summary?.callsMade ?? 0,
    },
    employees: asArray(data?.employees),
  }
}

/** `GET /api/field-sales/checkins?date=&empId=` */
export async function getFieldSalesCheckins(date: string, empId: string): Promise<FieldSalesCheckins> {
  const data = await request<FieldSalesCheckins>(
    `/checkins${buildQuery({ date, empId })}`,
    'Failed to load check-ins',
  )
  return data ?? {}
}

/** `GET /api/field-sales/attendance?date=` */
export async function getFieldSalesAttendance(date: string): Promise<FieldSalesAttendanceRow[]> {
  const data = await request<FieldSalesAttendanceRow[]>(
    `/attendance${buildQuery({ date })}`,
    'Failed to load attendance',
  )
  return asArray(data)
}

/** `GET /api/field-sales/live-location?empId=` (empId optional) */
export async function getFieldSalesLiveLocation(empId?: string): Promise<FieldSalesLiveLocation[]> {
  const data = await request<FieldSalesLiveLocation[]>(
    `/live-location${buildQuery({ empId })}`,
    'Failed to load live locations',
  )
  return asArray(data)
}

/** `GET /api/field-sales/customers?date=&empId=&page=` */
export async function getFieldSalesCustomers(params: {
  date: string
  empId?: string
  page?: number
}): Promise<FieldSalesCustomersPage> {
  const data = await request<FieldSalesCustomersPage>(
    `/customers${buildQuery({ date: params.date, empId: params.empId, page: params.page })}`,
    'Failed to load customers visited',
  )
  return { items: asArray(data?.items), meta: data?.meta ?? {} }
}

/** `GET /api/field-sales/contacts?date=&empId=` */
export async function getFieldSalesContacts(params: {
  date: string
  empId?: string
}): Promise<FieldSalesContactsItem[]> {
  const data = await request<FieldSalesContactsItem[]>(
    `/contacts${buildQuery({ date: params.date, empId: params.empId })}`,
    'Failed to load contacts collected',
  )
  return asArray(data)
}

/** `POST /api/field-sales/contacts/import-lead` */
export async function importFieldSalesContactAsLead(
  payload: ImportContactLeadPayload,
): Promise<ImportedLead> {
  return request<ImportedLead>('/contacts/import-lead', 'Failed to create lead', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** `GET /api/field-sales/employees` */
export async function getFieldSalesEmployees(): Promise<FieldSalesEmployee[]> {
  const data = await request<FieldSalesEmployee[]>('/employees', 'Failed to load employees')
  return asArray(data)
}

/** `POST /api/field-sales/employees/sync?days=7` */
export async function syncFieldSalesEmployees(days = 7): Promise<FieldSalesSyncResult> {
  const data = await request<FieldSalesSyncResult>(
    `/employees/sync${buildQuery({ days })}`,
    'Failed to sync employees from Lystloc',
    { method: 'POST' },
  )
  return {
    fetched: data?.fetched ?? 0,
    created: data?.created ?? 0,
    updated: data?.updated ?? 0,
    autoLinked: data?.autoLinked ?? 0,
  }
}

/** `POST /api/field-sales/employees/{empId}/link` body `{ userId }` */
export async function linkFieldSalesEmployee(empId: string, userId: number): Promise<unknown> {
  return request<unknown>(
    `/employees/${encodeURIComponent(empId)}/link`,
    'Failed to link employee to CRM user',
    { method: 'POST', body: JSON.stringify({ userId }) },
  )
}

/** `DELETE /api/field-sales/employees/{empId}/link` */
export async function unlinkFieldSalesEmployee(empId: string): Promise<unknown> {
  return request<unknown>(
    `/employees/${encodeURIComponent(empId)}/link`,
    'Failed to unlink employee',
    { method: 'DELETE' },
  )
}

/** `GET /api/field-sales/tracking?date=` → latest status of every field employee (newest first). */
export async function getFieldSalesTracking(date: string): Promise<FieldTrackingOverview> {
  const data = await request<FieldTrackingOverview>(
    `/tracking${buildQuery({ date })}`,
    'Failed to load field tracking',
  )
  const users = asArray(data?.users)
  return {
    date: data?.date ?? date,
    counts: {
      all: data?.counts?.all ?? users.length,
      present: data?.counts?.present ?? 0,
      absent: data?.counts?.absent ?? 0,
    },
    users,
  }
}

/** `GET /api/field-sales/timeline?date=&empId=` → one employee's day (events in time order). */
export async function getFieldSalesTimeline(date: string, empId: string): Promise<FieldTimeline> {
  const data = await request<FieldTimeline>(
    `/timeline${buildQuery({ date, empId })}`,
    'Failed to load timeline',
  )
  return {
    date: data?.date ?? date,
    empId: data?.empId ?? empId,
    name: data?.name ?? '',
    phone: data?.phone ?? null,
    branch: data?.branch ?? null,
    reportingManager: data?.reportingManager ?? null,
    status: data?.status ?? '',
    statusTime: data?.statusTime ?? null,
    dataSource: data?.dataSource ?? '',
    summary: {
      duration: data?.summary?.duration ?? null,
      workedMinutes: data?.summary?.workedMinutes ?? 0,
      distance: data?.summary?.distance ?? null,
      distanceKm: data?.summary?.distanceKm ?? null,
      distanceApprox: Boolean(data?.summary?.distanceApprox),
      checkins: data?.summary?.checkins ?? 0,
      attendance: data?.summary?.attendance ?? null,
      lateTime: data?.summary?.lateTime ?? null,
    },
    events: asArray(data?.events).map(normalizeEvent),
    points: asArray(data?.points),
  }
}

/** `GET /api/field-sales/activity?date=` → all employees' events, newest first. */
export async function getFieldSalesActivity(date: string): Promise<FieldActivityItem[]> {
  const data = await request<FieldActivityItem[]>(
    `/activity${buildQuery({ date })}`,
    'Failed to load activity',
  )
  return asArray(data).map(normalizeEvent)
}

/** `POST /api/field-sales/employees/{empId}/create-user` → creates a FIELD_SALES_DEPARTMENT user. */
export async function createFieldSalesUser(
  empId: string,
  payload: CreateFieldSalesUserPayload,
): Promise<CreatedFieldSalesUser> {
  const body: CreateFieldSalesUserPayload = { email: payload.email }
  if (payload.password) body.password = payload.password
  return request<CreatedFieldSalesUser>(
    `/employees/${encodeURIComponent(empId)}/create-user`,
    'Failed to create CRM user',
    { method: 'POST', body: JSON.stringify(body) },
  )
}
