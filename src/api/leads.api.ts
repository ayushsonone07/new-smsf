import { getSession } from '../app/auth/session'
import { apiRequest, authedApiRequest } from './client'
import { isoDateTime } from '../utils/displayDate'
import type { GatewayId } from './payment-gateways.api'
import {
  isSalesFamilyDepartment,
  LEAD_ASSIGNABLE_SALES_DEPARTMENTS,
} from '../utils/departmentFamilies'

export interface LeadInfo {
  leadId: string
  ownerName: string
  businessName: string
  leadType: string
  leadStatus: string
  category: string
  city?: string
  createdAt?: string
  /** When the lead came into the system. `createdAt` is the text of the sheet, in many forms. */
  addedAt?: string | null
  businessEmail?: string
  updatedAt?: string
  assginedUser?: string
  contact?: string
  meetingLinks?: Record<string, string>
  leadTag?: string
  isPaymentDone?: boolean | string
  packageDescription?: string
  amountPaid?: string
  description?: string
  telecallerAssigned?: string | null
  telecallerStatus?: string
  funnelType?: string
  paymentLink?: string | null
  paymentStatus?: string | null
  paymentLinkExpire?: string | null
  meetingScheduledAt?: string | null
  interest?: string
  latestFollowUpCall?: string | null
  nextFollowUpCalls?: string[]
  leadPrice?: number | null
  leadGroup?: string | null
  webinarAttended?: boolean | null
  webinarMinutes?: number | null
  webinarWatchPct?: number | null
}

export interface LeadsPageResponse<T> {
  status?: string | number
  message?: string
  success?: boolean
  data?: T[]
  elementSize?: number
  totalElements?: number
  totalPage?: number
  totalPages?: number
  pageNumber?: number
  currentPage?: number
  pageSize?: number
  isFirst?: boolean
  isFirstPage?: boolean
  isLast?: boolean
  isLastPage?: boolean
  departmentUsers?: string[]
}

export interface LeadStatsSummary {
  total: number
  pending: number
  inProgress: number
  converted: number
}

export interface FetchLeadsParams {
  page?: number
  size?: number
  search?: string
  action?: string | null
  leadStatus?: string | null
  telecallerStatus?: string | null
  leadType?: string | null
  funnelType?: string | null
  startDate?: string | null
  endDate?: string | null
  assignedUser?: string | null
  leadGroup?: string
  category?: string
  view?: LeadTableView
  payment?: LeadPaymentFilter | ''
  sort?: LeadSort
  /** Highest or latest first. */
  down?: boolean
  /** Also ask how many leads each quick list has. */
  counts?: boolean
}

/** The quick lists of the leads table; each is a list the server knows. */
export type LeadTableView = 'ALL' | 'NOT_CALLED' | 'TODAY' | 'LATE' | 'UNASSIGNED' | 'LINK_SENT' | 'WON' | 'NOT_INTERESTED'
export type LeadPaymentFilter = 'PAID' | 'LINK_SENT' | 'NO_LINK' | 'NOT_COMPLETE'
export type LeadSort = 'CREATED' | 'NAME' | 'FUNNEL' | 'STATUS' | 'NEXT_CALL' | 'ASSIGNED'

export interface AssignableUser {
  id?: string | number
  username: string
  email: string
  departmentType?: string
  role?: string
}

export interface UpdateLeadStatusPayload {
  leadId: string
  newLeadStatus: string
  oldStatus?: string
  username?: string
  meetingLink?: string
  leadTag?: string
  isPaymentDone?: string | boolean
  packageDescription?: string
  amountPaid?: string
  plan?: string
  planIds?: string[]
  description?: string
  nextDate?: string
  paymentLinkSS?: string
  billingAddress?: string
  gstNumber?: string
  serviceExpiration?: string
  isWebsiteWithSEO?: 'YES' | 'NO'
  source?: string
}

export interface UpdateTelecallerStatusPayload {
  leadId: string
  status: string
  assignedSalesPerson?: string
  meetingScheduledAt?: string
}

export interface FunnelItem {
  id?: string | number
  funnelName?: string
  funnelType?: string
}

function unwrapPayload<T>(res: any): T {
  if (!res) return res
  if (typeof res === 'object' && 'data' in res && res.data !== null && res.data !== undefined) {
    return res.data as T
  }
  return res as T
}

/**
 * Fetch paginated leads from SMSB: GET /api/leads
 */
export async function getLeads(params: FetchLeadsParams = {}): Promise<{
  leads: LeadInfo[]
  totalElements: number
  totalPages: number
  currentPage: number
  pageSize: number
  isFirstPage: boolean
  isLastPage: boolean
  departmentUsers?: string[]
  viewCounts?: Partial<Record<LeadTableView, number>>
}> {
  const query = new URLSearchParams()
  query.set('pageNumber', String(params.page ?? 0))
  query.set('pageSize', String(params.size ?? 10))
  if (params.search?.trim()) query.set('searchParam', params.search.trim())
  if (params.action) query.set('action', params.action)
  if (params.leadStatus && params.leadStatus !== 'all') query.set('leadStatus', params.leadStatus)
  if (params.telecallerStatus && params.telecallerStatus !== 'all') query.set('telecallerStatus', params.telecallerStatus)
  if (params.leadType && params.leadType !== 'all') query.set('leadType', params.leadType)
  if (params.leadGroup && params.leadGroup !== 'all') query.set('leadGroup', params.leadGroup)
  if (params.category && params.category !== 'all') query.set('category', params.category)
  if (params.funnelType && params.funnelType !== 'all') query.set('funnelType', params.funnelType)
  if (params.startDate) query.set('startDate', params.startDate)
  if (params.endDate) query.set('endDate', params.endDate)
  if (params.assignedUser && params.assignedUser !== 'all') query.set('assignedUser', params.assignedUser)
  if (params.view && params.view !== 'ALL') query.set('view', params.view)
  if (params.payment) query.set('payment', params.payment)
  if (params.sort) {
    query.set('sort', params.sort)
    query.set('down', String(params.down ?? false))
  }
  if (params.counts) query.set('counts', 'true')

  const res = await authedApiRequest<any>(`/api/leads?${query.toString()}`)
  const rawList = res?.data || []
  const totalElements = Number(
    res?.elementSize ?? res?.totalElements ?? (Array.isArray(rawList) ? rawList.length : 0),
  )
  const pageSize = Number(res?.pageSize ?? params.size ?? 10)
  const computedPages = pageSize > 0 && totalElements > 0 ? Math.ceil(totalElements / pageSize) : 1
  const backendPages =
    res?.totalPage !== undefined
      ? Number(res.totalPage)
      : res?.totalPages !== undefined
      ? Number(res.totalPages)
      : undefined
  const totalPages = Math.max(1, backendPages ?? computedPages)
  const currentPage = Number(res?.pageNumber ?? res?.currentPage ?? params.page ?? 0)

  return {
    leads: Array.isArray(rawList) ? rawList.map((lead) => ({ ...lead, latestFollowUpCall: isoDateTime(lead.latestFollowUpCall) })) : [],
    totalElements,
    totalPages,
    currentPage,
    pageSize,
    isFirstPage: Boolean(res?.isFirst ?? res?.isFirstPage ?? (currentPage === 0)),
    isLastPage: Boolean(res?.isLast ?? res?.isLastPage ?? (currentPage >= totalPages - 1)),
    departmentUsers: Array.isArray(res?.departmentUsers) ? res.departmentUsers : undefined,
    viewCounts: res?.viewCounts ?? undefined,
  }
}

export async function fetchPaidLeadPaymentLinks(paymentLinks: string[]): Promise<string[]> {
  const res = await authedApiRequest<{ data?: string[] }>('/api/leads/paid-payment-links', {
    method: 'POST',
    body: JSON.stringify(paymentLinks),
  })
  return res.data ?? []
}

export interface CreateLeadPayload {
  timeStamp?: string
  ownerName: string
  businessName: string
  email?: string
  platform: string
  leadStatus?: string
  category?: string
  city?: string
  contact: string
  assignedUser?: string
  telecallerUser?: string
  funnelType: string
  leadPrice?: number
  leadGroup?: string
}

/**
 * Add a single lead from the Add Lead form: POST /api/leads/create
 */
export async function createLead(payload: CreateLeadPayload): Promise<{ success: boolean; message: string }> {
  const res = await authedApiRequest<any>('/api/leads/create', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return {
    success: Boolean(res?.success ?? true),
    message: res?.message || 'Lead added successfully',
  }
}

/**
 * Delete selected leads or all: DELETE /api/leads/delete
 */
export async function deleteLeads(leadIds: string[], deleteAll: boolean = false): Promise<any> {
  return authedApiRequest<any>('/api/leads/delete', {
    method: 'DELETE',
    body: JSON.stringify({
      leadIds,
      isDeleteAll: deleteAll,
    }),
  })
}

/**
 * Assign single lead to user: PATCH /api/leads/assign/user
 */
export async function assignLeadToUser(
  leadId: string,
  assignedUser: string,
  assignmentType: string = 'sales',
): Promise<any> {
  return authedApiRequest<any>('/api/leads/assign/user', {
    method: 'PATCH',
    body: JSON.stringify({
      leadId,
      assignedUser,
      assignmentType,
    }),
  })
}

/**
 * Update lead sales status: PATCH /api/leads/update/status
 */

export interface BulkAssignLeadsPayload {
  leadIds: string[]
  salesMembers: string[]
  assignmentType?: string
  roundrobinStatus?: boolean
}

/**
 * Bulk assign / transfer multiple leads: PATCH /api/leads/assign
 */
export async function bulkAssignLeads(payload: BulkAssignLeadsPayload): Promise<void> {
  const res = await authedApiRequest<{ success?: boolean; message?: string }>('/api/leads/assign', {
    method: 'PATCH',
    body: JSON.stringify({
      leadIds: payload.leadIds,
      salesMembers: payload.salesMembers,
      assignmentType: payload.assignmentType || 'manual',
      roundrobinStatus: payload.roundrobinStatus,
    }),
  })
  // This endpoint answers 200 even when it refuses.
  if (res?.success === false) throw new Error(res.message || 'The leads could not be assigned.')
}

/** Only the given fields change. */
export async function updateLeadDetails(details: { leadId: string; ownerName?: string; businessName?: string; city?: string }) {
  const res = await authedApiRequest<{ success?: boolean; message?: string }>('/api/leads/update/lead', {
    method: 'POST',
    body: JSON.stringify(details),
  })
  if (res?.success === false) throw new Error(res.message || 'The lead could not be saved.')
}

export async function updateLeadStatus(payload: UpdateLeadStatusPayload): Promise<any> {
  return authedApiRequest<any>('/api/leads/update/status', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

/**
 * Update telecaller status: PATCH /api/leads/telecaller/status/update
 */
export async function updateTelecallerStatus(payload: UpdateTelecallerStatusPayload): Promise<any> {
  return authedApiRequest<any>('/api/leads/telecaller/status/update', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

/**
 * Fetch funnels list: POST /api/leads/Funnel?action=fetch
 */
export async function fetchFunnels(): Promise<FunnelItem[]> {
  try {
    const res = await authedApiRequest<any>('/api/leads/Funnel?action=fetch', {
      method: 'POST',
      body: JSON.stringify({}),
    })
    const data = unwrapPayload<any>(res)
    return Array.isArray(data) ? data : []
  } catch (err) {
    console.warn('[leads.api] fetchFunnels error:', err)
    return []
  }
}

/**
 * Fetch assignable sales & department members
 */
export async function fetchAssignableUsers(departmentType?: string): Promise<AssignableUser[]> {
  // Query the sales-user departments (SALES + FIELD_SALES) and merge them,
  // or only the requested department when one is passed.
  try {
    const depts: string[] = departmentType
      ? [departmentType]
      : [...LEAD_ASSIGNABLE_SALES_DEPARTMENTS]
    const results = await Promise.allSettled(
      depts.map(async (dept) => {
        const res = await authedApiRequest<any>(
          `/api/meetings/users/assigning-list?departmentType=${encodeURIComponent(dept)}`,
        )
        const data = unwrapPayload<any>(res)
        return (Array.isArray(data) ? data : []).map((u: any) => ({
          username: u.username || u.name || (u.email ? u.email.split("@")[0] : ""),
          email: u.email || u.username,
          departmentType: dept,
        }))
      }),
    )
    const seen = new Set<string>()
    const merged: AssignableUser[] = []
    for (const result of results) {
      if (result.status !== 'fulfilled') continue
      for (const user of result.value) {
        const key = String(user.email || user.username || '').toLowerCase()
        if (!key || seen.has(key)) continue
        seen.add(key)
        merged.push(user)
      }
    }
    if (merged.length > 0) {
      return merged
    }
  } catch {
    // fallback
  }

  // 3. Query TELESALES_DEPARTMENT
  try {
    const res = await authedApiRequest<any>(
      '/api/meetings/users/assigning-list?departmentType=TELESALES_DEPARTMENT',
    )
    const data = unwrapPayload<any>(res)
    if (Array.isArray(data) && data.length > 0) {
      return data.map((u: any) => ({
        username: u.username || u.email,
        email: u.email || u.username,
        departmentType: 'TELESALES_DEPARTMENT',
      }))
    }
  } catch {
    // fallback
  }

  // 4. Admin departments directory fallback
  try {
    const res = await authedApiRequest<any>('/api/auth/admin/departments?size=100')
    const items = res?.data || unwrapPayload<any>(res)
    if (Array.isArray(items) && items.length > 0) {
      const salesOrTele = items.filter((u: any) =>
        isSalesFamilyDepartment(u.departmentType),
      )
      const list = salesOrTele.length > 0 ? salesOrTele : items
      return list.map((u: any) => ({
        id: u.departmentId || u.id,
        username: u.username || u.email,
        email: u.email,
        departmentType: u.departmentType,
        role: u.role,
      }))
    }
  } catch {
    // all fallbacks exhausted
  }

  return []
}

export interface PaymentLinkGeneratePayload {
  amount: number // in INR rupees
  leadId: string
  customerName: string
  customerEmail?: string
  customerPhone: string
  description?: string
  expireInHours?: number
  plan?: string
}

/** The 10 digits every gateway wants. */
const tenDigits = (phone: string) => String(phone || '').replace(/\D/g, '').slice(-10)

/** Each gateway has its own endpoint, its own field names and its own way to write amount and time. */
export function paymentLinkRequest(
  gateway: GatewayId,
  payload: PaymentLinkGeneratePayload,
  seller: string,
  now = Date.now(),
): { path: string; body: Record<string, unknown> } {
  const phone = tenDigits(payload.customerPhone)
  const name = payload.customerName || 'Customer'
  const email = payload.customerEmail || ''
  const description = payload.description || `Payment for ${payload.plan || 'Service Plan'}`
  const hours = payload.expireInHours || 24
  const minutes = Math.max(1, Math.round(hours * 60))
  const rupees = payload.amount.toFixed(2)

  switch (gateway) {
    case 'PAYU':
      return {
        path: '/api/payu/create',
        body: {
          leadId: payload.leadId, amount: rupees, customerName: name, email, phone,
          linkExpiryMinutes: minutes, productInfo: description,
        },
      }
    case 'EASEBUZZ':
      return {
        path: '/api/easebuzz/initiatePayment',
        body: {
          leadId: payload.leadId, amount: rupees, customerName: name, customerEmail: email, customerMobile: phone,
          productName: description, purpose: payload.plan || '', linkExpireAt: String(hours),
        },
      }
    case 'CASHFREE':
      return {
        path: '/api/cashfree/createLink',
        body: {
          leadId: payload.leadId, amount: Number(rupees), currency: 'INR', customerName: name, customerEmail: email,
          customerPhone: phone, linkExpiryMinutes: String(minutes), description,
        },
      }
    default:
      return {
        path: '/api/payment/generatePaymentLink',
        body: {
          amount: Math.round(payload.amount * 100), // paise
          lead_id: payload.leadId,
          customer_name: name,
          customer_email: email,
          customer_phone: phone.length === 10 ? `+91${phone}` : payload.customerPhone,
          description,
          reference_id: `LEAD_${payload.leadId.substring(0, 8)}_${now}`,
          expire_in_hours: hours,
          payment_reference: seller,
          notes: { business_name: name, customer_name: name },
        },
      }
  }
}

/** Creates the link at the chosen gateway. The sale counts for the person who makes the link. */
export async function generateLeadPaymentLink(
  gateway: GatewayId,
  payload: PaymentLinkGeneratePayload,
): Promise<{ shortUrl: string; id?: string }> {
  const { path, body } = paymentLinkRequest(gateway, payload, getSession()?.user.email || '')
  const res = await authedApiRequest<any>(path, { method: 'POST', body: JSON.stringify(body) })
  const data = res?.data || res
  const shortUrl = data?.short_url || data?.shortUrl || data?.paymentLink || data?.paymentUrl
  if (!shortUrl) throw new Error(res?.message || 'The payment link could not be made.')
  return { shortUrl, id: data?.id }
}

export interface SalesPackageOption {
  key: string
  label: string
}

export interface BuyLeadPlanPayload {
  leadId: string
  packageKey: string
  dynamicPlanId?: string
  couponCode?: string
  secretKey?: string
  ownerName: string
  businessName?: string
  customerEmail: string
  customerPhone: string
  funnelType?: string
  leadType?: string
  salesName: string
  salesEmail?: string
  salesPhone?: string
  ccEmail?: string
  ccType?: 'cc' | 'bcc'
  designation?: string
  /** Amount in INR rupees (backend converts rupees to paise for Razorpay & DB). */
  amount: number
  sendProposalEmail?: boolean
}

type BuyLeadProposalPayload = Pick<BuyLeadPlanPayload, 'salesName' | 'salesEmail' | 'salesPhone' | 'ccType'> & {
  paymentLink: string
}

export interface BuyLeadPlanResult {
  paymentLink: string
  leadId: string
  packageKey: string
  packageLabel: string
  amount: number
  emailSent: boolean
  emailMessage?: string
}

const FALLBACK_SALES_PACKAGES: SalesPackageOption[] = [
  { key: 'FIFTEEN_MONTH54', label: 'Automation + 54000 — 15-Month (₹54,000)' },
  { key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' },
  { key: 'GOOGLE', label: 'Google (₹17,700)' },
  { key: 'AUTOMATION', label: 'Automation (₹46,000)' },
  { key: 'THREE_MONTH', label: '3-Month Plan (₹25,000)' },
  { key: 'WEBSITE_GOOGLE', label: 'Website + Google (₹29,500)' },
  { key: 'FIFTEEN_MONTH', label: 'Automation + 36000 — 15-Month (₹36,000)' },
  { key: 'AUTOMATION_WEBSITE', label: 'Automation + Website (₹25,000)' },
  { key: 'GMB', label: 'GMB Optimisation Plans (from ₹5,000)' },
  { key: 'FULL_MBG_COMBO', label: 'Full-GMB-Combo (₹11,800)' },
  { key: 'GMB_AUTO_POSTING', label: 'GMB Auto Posting Plans (₹5,000)' },
  { key: 'WEBSITE_LOCAL_SEO_LANDING_PAGES', label: 'Website + Local SEO Landing Pages Plans (₹10,000)' },
  { key: 'PLATINUM_WEBSITE_FULL_GMB', label: 'Platinum Website + Full GMB Plans (₹21,000)' },
  { key: 'REVIEW_MANAGEMENT', label: 'Review Management Plans (₹5,000)' },
]

interface SalesPackageApiEnvelope {
  success?: boolean
  data?: unknown
}

interface BuyLeadPlanApiResponse {
  success?: boolean
  message?: string
  data?: {
    paymentLink?: string
    leadId?: string
    packageKey?: string
    packageLabel?: string
    amount?: number
    emailSent?: boolean
    emailMessage?: string
  }
}

/**
 * Fetch the /sales package catalogue for the Buy Plan dropdown.
 */
export async function fetchSalesPackages(): Promise<SalesPackageOption[]> {
  try {
    const res = await apiRequest<SalesPackageApiEnvelope>('/api/sales/packages')
    const data = unwrapPayload<unknown>(res)
    if (Array.isArray(data) && data.length > 0) {
      return data
        .filter(
          (item): item is { key: string; label: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as { key?: unknown }).key === 'string' &&
            typeof (item as { label?: unknown }).label === 'string',
        )
        .map((item) => ({ key: item.key, label: item.label }))
    }
  } catch {
    // fall back to static catalogue if offline/unreachable
  }
  return FALLBACK_SALES_PACKAGES
}

/**
 * Generate a Buy Plan Razorpay payment link for a lead.
 * Sends amount in INR rupees; SMSB converts to paise for Razorpay & DB storage.
 */
export async function buyLeadPlan(payload: BuyLeadPlanPayload): Promise<BuyLeadPlanResult> {
  const res = await authedApiRequest<BuyLeadPlanApiResponse>('/api/leads/buy-plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const data = unwrapPayload<BuyLeadPlanApiResponse['data']>(res)
  if (!res?.success || !data?.paymentLink) {
    throw new Error(res?.message || 'Failed to generate Buy Plan payment link')
  }
  return {
    paymentLink: String(data.paymentLink),
    leadId: String(data.leadId || payload.leadId),
    packageKey: String(data.packageKey || payload.packageKey),
    packageLabel: String(data.packageLabel || ''),
    amount: Number(data.amount ?? payload.amount),
    emailSent: Boolean(data.emailSent),
    emailMessage: typeof data.emailMessage === 'string' ? data.emailMessage : undefined,
  }
}

export async function sendBuyLeadProposal(leadId: string, payload: BuyLeadProposalPayload): Promise<string> {
  const res = await authedApiRequest<{ success?: boolean; message?: string }>(
    '/api/leads/' + encodeURIComponent(leadId) + '/buy-plan/proposal',
    { method: 'POST', body: JSON.stringify(payload) },
  )
  if (!res?.success) throw new Error(res?.message || 'Failed to send the package template')
  return res.message || 'Package template emailed.'
}


