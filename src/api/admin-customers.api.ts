import { authedApiRequest } from './client'
import { getSession } from '../app/auth/session'

export interface AdminCustomer {
  id?: string | number
  username?: string
  name?: string
  customerName?: string
  fullName?: string
  contactName?: string
  contactPersonName?: string
  clientName?: string
  leadName?: string
  ownerName?: string
  firstName?: string
  lastName?: string
  email?: string
  phoneNumber?: string
  phone?: string
  contact?: string
  businessName?: string
  companyName?: string
  business?: string
  status?: string
  role?: string
  createdAt?: string
  /** Shared business model: a linked (duplicate) business points at its main business. */
  isLinkedBusiness?: boolean
  parentCustomerId?: number | null
  parentBusinessName?: string | null
  /** Main business: linked businesses + old-style duplicates. */
  duplicateCount?: number
  hasDuplicateCustomers?: boolean
  /** Old-style duplicates (separate table, no customer id of their own). */
  duplicateCustomers?: Array<{ customerId?: string; businessName?: string; contact?: string; email?: string }>
  [key: string]: unknown
}

export interface AdminCustomersPage {
  data: AdminCustomer[]
  totalElements: number
  totalPage: number
  pageNumber: number
  elementSize: number
}

export interface UpdateAdminCustomerPayload {
  customerId: string
  ownerName?: string
  businessName?: string
  email?: string
  phoneNumber?: string
  address?: string
  zipCode?: string
  salesPerson?: string
  remark?: string
  customerSegmentation?: string
  whatsappLink?: string
  amountPaid?: string
  amountPending?: string
}

export async function updateAdminCustomer(
  payload: UpdateAdminCustomerPayload,
): Promise<UpdateAdminCustomerPayload> {
  const response = await authedApiRequest<{
    success?: boolean
    message?: string
    data?: UpdateAdminCustomerPayload
  }>('/api/customer/update/customerInfo', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return response.data ?? payload
}

export async function updateAdminCustomerPlanExpiration(
  customerId: string | number,
  expirationDate: string,
): Promise<{ customerId: number; newExpiration: string; servicesUpdated: number }> {
  const response = await authedApiRequest<{
    data?: { customerId: number; newExpiration: string; servicesUpdated: number }
  }>(`/api/auth/customer/${encodeURIComponent(String(customerId))}/plan-expiration`, {
    method: 'PUT',
    body: JSON.stringify({ expirationDate }),
  })
  if (!response.data) throw new Error('Plan duration update returned no data')
  return response.data
}

type PageLike = {
  data?: unknown
  content?: unknown
  customers?: unknown
  totalElements?: number
  totalPage?: number
  totalPages?: number
  pageNumber?: number
  number?: number
  elementSize?: number
  size?: number
}

export async function getAdminCustomers(
  page = 0,
  size = 10,
  search = '',
): Promise<AdminCustomersPage> {
  const session = getSession()
  const adminUsername =
    session?.user.email ||
    session?.user.username ||
    session?.user.name ||
    ''

  const query = new URLSearchParams({
    page: String(page),
    size: String(size),
  })
  if (search.trim()) query.set('searchParam', search.trim())

  const response = await authedApiRequest<PageLike>(
    `/api/auth/admin/customers?${query.toString()}`,
    {
      headers: {
        adminUsername,
      },
    },
  )

  const nested = response?.data && !Array.isArray(response.data)
    ? response.data as PageLike
    : response
  const itemsSource = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(nested?.data)
      ? nested.data
      : Array.isArray(nested?.content)
        ? nested.content
        : Array.isArray(nested?.customers)
          ? nested.customers
          : []
  const items = itemsSource as AdminCustomer[]

  return {
    data: items,
    totalElements: nested?.totalElements ?? response?.totalElements ?? items.length,
    totalPage: nested?.totalPage ?? nested?.totalPages ?? response?.totalPage ?? response?.totalPages ?? 1,
    pageNumber: nested?.pageNumber ?? nested?.number ?? response?.pageNumber ?? response?.number ?? page,
    elementSize: nested?.elementSize ?? nested?.size ?? response?.elementSize ?? response?.size ?? size,
  }
}
