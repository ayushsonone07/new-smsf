import { authedApiRequest } from './client'
import { getSession } from '../app/auth/session'

export interface AutowebsionCustomerLightDTO {
  customerId: number
  ownerName?: string
  businessName?: string
  email?: string
  phoneNumber?: string
  gstNumber?: string | null
  isWebsiteExists?: boolean
  hasDuplicateCustomer?: boolean
  duplicateCount?: number
  parentCustomerId?: number | null
  parentBusinessName?: string | null
  isLinkedBusiness?: boolean
  serviceTypes?: string[]
  mainStatus?: string
  assignedUserId?: number | null
  assignedUserName?: string
  assignedUserEmail?: string
  websiteAssignedUserName?: string
  websiteAssignedUserEmail?: string
  automationAssignedUserName?: string
  automationAssignedUserEmail?: string
  createdAt?: string
  updatedAt?: string
  serviceExpiration?: string
  internalRemark?: string
  clientRemark?: string
  isMailSent?: boolean
  draftStatus?: string
  subServiceInfo?: any[]
  services?: any[]
  serviceTags?: any
}

export interface AutowebsionPageResponse {
  success: boolean
  message?: string
  status?: string
  data: AutowebsionCustomerLightDTO[]
  pageNumber: number
  elementSize: number
  totalElements: number
  totalPage: number
  first: boolean
  last: boolean
  summary?: {
    total: number
    pending: number
    inProgress: number
    completed: number
    cancelled?: number
  }
}

export interface FetchAutowebsionParams {
  page?: number
  size?: number
  search?: string
  status?: string
  departmentType?: string
  phaseName?: string
  assignedUserEmail?: string
  startDate?: string
  endDate?: string
  completedStartDate?: string
  completedEndDate?: string
  isFollowUp?: number
}

/**
 * The Autowebsion endpoints bind date filters to Java LocalDateTime. The UI
 * date picker stores calendar-only values, so expand those values to the
 * complete selected day before adding them to the request.
 */
function toLocalDateTimeParam(value: string | undefined, endOfDay = false): string | undefined {
  if (!value) return undefined
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return `${value}T${endOfDay ? '23:59:59.999999999' : '00:00:00'}`
}

/**
 * Fetch lightweight customers list for Autowebsion (supports WEBSITE, AUTOMATION, or ALL filters).
 */
export async function fetchLightAutowebisionCustomers(
  params: FetchAutowebsionParams,
): Promise<AutowebsionPageResponse> {
  const search = new URLSearchParams()
  search.set('page', String(params.page ?? 0))
  search.set('size', String(params.size ?? 10))
  if (params.search) search.set('search', params.search)
  if (params.status && params.status !== 'ALL') search.set('status', params.status)
  if (params.departmentType) search.set('departmentType', params.departmentType)
  if (params.phaseName) search.set('phaseName', params.phaseName)
  if (params.assignedUserEmail) search.set('assignedUserEmail', params.assignedUserEmail)
  const startDate = toLocalDateTimeParam(params.startDate)
  const endDate = toLocalDateTimeParam(params.endDate, true)
  const completedStartDate = toLocalDateTimeParam(params.completedStartDate)
  const completedEndDate = toLocalDateTimeParam(params.completedEndDate, true)
  if (startDate) search.set('startDate', startDate)
  if (endDate) search.set('endDate', endDate)
  if (completedStartDate) search.set('completedStartDate', completedStartDate)
  if (completedEndDate) search.set('completedEndDate', completedEndDate)
  if (params.isFollowUp === 1 || params.isFollowUp === 2) search.set('isFollowUp', String(params.isFollowUp))

  return authedApiRequest<AutowebsionPageResponse>(
    `/api/autowebision/customers/light?${search.toString()}`,
  )
}

/**
 * Dual / Single department assignment for Autowebsion user.
 */
export async function assignAutowebisionUser(payload: {
  customerIds: number[]
  assignedUserEmail: string
  phaseName?: string
  departmentType?: string
  completedAssignmentPassword?: string
}): Promise<any> {
  return authedApiRequest('/api/auth/customer-service/assign-autowebision-user', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * Updates isWebsiteExists boolean flag for a customer.
 */
export async function updateWebsiteExistsStatus(
  customerId: number | string,
  isWebsiteExists: boolean,
): Promise<any> {
  return authedApiRequest(`/api/autowebision/customers/${customerId}/website-exists`, {
    method: 'POST',
    body: JSON.stringify({ isWebsiteExists }),
  })
}

/**
 * Fetch merged department head summary metrics (Website + Automation combined).
 */
export async function fetchAutowebsionMergedSummary(
  startDate?: string,
  endDate?: string,
): Promise<any> {
  const search = new URLSearchParams()
  const normalizedStartDate = toLocalDateTimeParam(startDate)
  const normalizedEndDate = toLocalDateTimeParam(endDate, true)
  if (normalizedStartDate) search.set('startDate', normalizedStartDate)
  if (normalizedEndDate) search.set('endDate', normalizedEndDate)
  return authedApiRequest(`/api/autowebision/departmentHead/merged/summary?${search.toString()}`)
}

/**
 * Fetch combined statistics for Website & Automation in a single call.
 */
export async function fetchAutowebsionCombinedStatistics(): Promise<any> {
  return authedApiRequest('/api/autowebision/statistics/combined')
}

/**
 * Updates customer service status specifically for AUTOWEBSION / WEBSITE / AUTOMATION.
 */
export async function updateAutowebisionStatus(params: {
  customerId: string | number
  updatedStatus: string
  departmentType?: string
  serviceType?: string
}): Promise<any> {
  const session = getSession()
  const username = session?.user?.email || session?.user?.username || ''
  const search = new URLSearchParams()
  search.set('updatedStatus', params.updatedStatus.toUpperCase().replace(/-/g, '_'))
  if (params.departmentType) search.set('departmentType', params.departmentType)
  if (params.serviceType) search.set('serviceType', params.serviceType)

  return authedApiRequest(`/api/autowebision/update/${encodeURIComponent(String(params.customerId))}?${search.toString()}`, {
    method: 'PUT',
    headers: {
      username,
    },
  })
}

export interface AutowebsionCategoryCounts {
  total: number
  pending: number
  inProgress: number
  completed: number
}

export interface AutowebsionSummaryCounts {
  all: AutowebsionCategoryCounts
  website: AutowebsionCategoryCounts
  automation: AutowebsionCategoryCounts
}

function normalizeCategoryCounts(value: any): AutowebsionCategoryCounts {
  const source = value || {}
  return {
    total: Number(source.total ?? source.totalCustomers ?? 0),
    pending: Number(source.pending ?? source.pendingCustomers ?? 0),
    inProgress: Number(source.inProgress ?? source.inProgressCustomers ?? 0),
    completed: Number(source.completed ?? source.completedCustomers ?? 0),
  }
}

/**
 * Fetch combined statistics for Website & Automation in a single call,
 * aggregated across the department without individual user email bottlenecks.
 */
export async function fetchAutowebsionSummaryCounts(): Promise<AutowebsionSummaryCounts> {
  try {
    const res = await authedApiRequest<any>('/api/autowebision/statistics/combined')
    const data = res?.data || res || {}
    const web = normalizeCategoryCounts(data.website)
    const auto = normalizeCategoryCounts(data.automation)
    const all: AutowebsionCategoryCounts = {
      total: web.total + auto.total,
      pending: web.pending + auto.pending,
      inProgress: web.inProgress + auto.inProgress,
      completed: web.completed + auto.completed,
    }
    return { all, website: web, automation: auto }
  } catch (err) {
    console.warn('Failed to fetch combined autowebsion counts, using fallback:', err)
    return {
      all: { total: 0, pending: 0, inProgress: 0, completed: 0 },
      website: { total: 0, pending: 0, inProgress: 0, completed: 0 },
      automation: { total: 0, pending: 0, inProgress: 0, completed: 0 },
    }
  }
}

/**
 * Fetch service flow detail for a specific customer and serviceType (WEBSITE / AUTOMATION).
 */
export async function fetchCustomerServiceFlowDetail(
  customerId: number | string,
  serviceType: string = 'WEBSITE',
): Promise<any> {
  const normType = serviceType.toUpperCase().includes('AUTO') ? 'AUTOMATION' : 'WEBSITE'
  return authedApiRequest(
    `/api/autowebision/customers/${encodeURIComponent(String(customerId))}/services/${encodeURIComponent(normType)}/flow`,
  )
}

/**
 * Fetch users belonging to a specific department type (e.g. AUTOWEBSION_DEPARTMENT, WEBSITE_DEPARTMENT, AUTOMATION_DEPARTMENT)
 */
export async function fetchUsersByDepartmentType(
  departmentType: string = 'AUTOWEBSION_DEPARTMENT',
  page: number = 0,
  size: number = 10,
  search?: string,
  isEmployeeActive?: boolean,
): Promise<any> {
  const q = new URLSearchParams()
  q.set('page', String(page))
  q.set('size', String(size))
  if (search) q.set('search', search)
  if (isEmployeeActive !== undefined) q.set('isEmployeeActive', String(isEmployeeActive))
  return authedApiRequest(`/api/autowebision/users/department/${encodeURIComponent(departmentType)}?${q.toString()}`)
}

export interface EmployeeOffboardingBlocker {
  customerId: number | null
  businessName: string
  serviceType: string
  status: string
}

export interface EmployeeOffboardingCheck {
  userId: number
  isEmployeeActive: boolean
  eligible: boolean
  incompleteCustomerCount: number
  incompleteServiceCount: number
  blockers: EmployeeOffboardingBlocker[]
}

export async function fetchAutowebEmployeeOffboardingCheck(userId: number): Promise<any> {
  return authedApiRequest(`/api/auth/department/users/${encodeURIComponent(String(userId))}/employment-status`)
}

export async function updateAutowebEmployeeStatus(
  userId: number,
  isEmployeeActive: boolean,
): Promise<any> {
  return authedApiRequest(`/api/auth/department/users/${encodeURIComponent(String(userId))}/employment-status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isEmployeeActive }),
  })
}

/**
 * Fetch all AUTOWEBSION users (used for assigning dropdown and general list).
 */
export async function fetchAutowebsionUsers(
  page: number = 0,
  size: number = 100,
  search?: string,
): Promise<any> {
  const q = new URLSearchParams()
  q.set('page', String(page))
  q.set('size', String(size))
  if (search) q.set('search', search)
  return authedApiRequest(`/api/autowebision/users?${q.toString()}`)
}

/**
 * Fetch assigning list from meetings module for a department type.
 */
export async function fetchMeetingsAssigningList(
  departmentType: string = 'AUTOWEBSION_DEPARTMENT',
): Promise<any> {
  return authedApiRequest(
    `/api/meetings/users/assigning-list?departmentType=${encodeURIComponent(departmentType)}`,
  )
}

export interface ServiceStatusCount {
  serviceCategory: string
  total: number
  pending: number
  inProgress: number
  completed: number
}

/**
 * Fetch counts of customers assigned to a specific department user:
 * GET /api/auth/automation-count/{email}
 * Returns counts grouped by WEBSITE, AUTOMATION, and AUTOWEBSION total.
 */
export async function fetchAutomationCount(email?: string): Promise<ServiceStatusCount[]> {
  const session = getSession()
  const resolvedEmail = (email || session?.user?.email || session?.user?.username || '').trim()
  if (!resolvedEmail) return []

  try {
    const res = await authedApiRequest<ServiceStatusCount[]>(
      `/api/auth/automation-count/${encodeURIComponent(resolvedEmail)}`,
    )
    return Array.isArray(res) ? res : []
  } catch (err) {
    console.warn('Failed to fetch automation count for user:', resolvedEmail, err)
    return []
  }
}

export interface AutomationDetailsData {
  status?: 'WAITING_FOR_DETAILS' | 'SUBMITTED' | string
  detailsSubmitted?: boolean
  apiLink?: string
  email?: string
  password?: string
  chatBot?: boolean
  businessVerified?: boolean
  commentAutomation?: boolean
  submittedBy?: string
  submittedByEmail?: string
  submittedAt?: string
}

export async function saveAutomationDetails(
  customerId: number | string,
  payload: {
    apiLink: string
    email: string
    password: string
    chatBot: boolean
    businessVerified: boolean
    commentAutomation: boolean
  },
): Promise<AutomationDetailsData> {
  const res = await authedApiRequest<{
    success?: boolean
    message?: string
    data?: AutomationDetailsData
  }>(`/api/autowebision/customers/${encodeURIComponent(String(customerId))}/automation-details`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return res?.data ?? payload
}

