import { useQuery } from '@tanstack/react-query'
import {
  getCustomerProfileDetails,
  getCustomerRemarks,
  getCustomerInternalRemarks,
  getCustomerReviewReplies,
  getCustomerServiceRowById,
  getCustomerServiceRows,
  getSuperAdminCustomerRemarks,
} from '../../../api/customer-drawer.api'
import { LEGACY_CUSTOMER_ROWS_DEPARTMENTS } from '../../../api/department-users.api'
import type { CustomerDrawerApiDetails } from '../../../api/customer-drawer.api'
import type { OnboardingCustomer } from '../../../components/head/customers-list/CustomersList'
import { getSession } from '../../../app/auth/session'

// Saving a remark refreshes these at once; this only spares repeat opens of the same customer.
const DRAWER_REMARKS_STALE_MS = 30_000

export function useCustomerDrawerDetails(
  customer: OnboardingCustomer | null,
  options: {
    profileOnly?: boolean
    departmentType?: string
    requestUsername?: string
  } = {},
): CustomerDrawerApiDetails {
  const profileOnly = options.profileOnly ?? false
  const session = getSession()
  const isSuperAdmin = session?.user.role === 'ADMIN'
  const rawDept = session?.user.departmentType || ''
  const isGoogle =
    rawDept.toUpperCase().includes('GOOGLE') ||
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/google-head'))
  const customerDepartment = options.departmentType !== undefined
    ? options.departmentType
    : isGoogle
      ? 'GOOGLE_DEPARTMENT'
      : (rawDept || 'ONBOARDING_DEPARTMENT')

  const customerId = Number(customer?.id)
  const hasCustomerId = Number.isInteger(customerId) && customerId > 0
  const contact = customer?.phone.trim() ?? ''
  const isOpen = customer !== null

  const profileQuery = useQuery({
    queryKey: ['customer-drawer-profile', customer?.id ?? 'no-id', contact],
    queryFn: () => getCustomerProfileDetails(contact, hasCustomerId ? customerId : undefined),
    enabled: isOpen && (contact.length > 0 || hasCustomerId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: 5_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  })

  const reviewRepliesQuery = useQuery({
    queryKey: ['customer-drawer-review-replies', customerId, customerDepartment],
    queryFn: () => getCustomerReviewReplies(customerId, customerDepartment),
    enabled:
      isOpen &&
      hasCustomerId &&
      !profileOnly &&
      !isSuperAdmin &&
      customerDepartment.length > 0,
    staleTime: DRAWER_REMARKS_STALE_MS,
  })

  const remarksQuery = useQuery({
    queryKey: ['customer-drawer-remarks', customerId, customerDepartment, options.requestUsername],
    queryFn: () => getCustomerRemarks(customerId, customerDepartment, options.requestUsername),
    enabled: isOpen && hasCustomerId && !profileOnly && !isSuperAdmin,
    staleTime: DRAWER_REMARKS_STALE_MS,
  })

  const internalRemarksQuery = useQuery({
    queryKey: ['customer-drawer-internal-remarks', customerId, customerDepartment, options.requestUsername],
    queryFn: () => getCustomerInternalRemarks(customerId, customerDepartment, options.requestUsername),
    enabled: isOpen && hasCustomerId && !profileOnly && !isSuperAdmin,
    staleTime: DRAWER_REMARKS_STALE_MS,
  })

  const superAdminRemarksQuery = useQuery({
    queryKey: ['customer-drawer-superadmin-remarks', customerId],
    queryFn: () => getSuperAdminCustomerRemarks(customerId),
    enabled: isOpen && hasCustomerId && !profileOnly && isSuperAdmin,
    staleTime: 0,
  })

  // By customer id (one small row, cached 60s). Automation / Website keep the
  // old phone search on /department/customer/rows.
  const rowsById = hasCustomerId && !LEGACY_CUSTOMER_ROWS_DEPARTMENTS.has(customerDepartment)
  const rowsQuery = useQuery({
    queryKey: rowsById
      ? ['customer-drawer-rows', customerId]
      : ['customer-drawer-rows', contact, options.requestUsername],
    queryFn: () =>
      (rowsById
        ? getCustomerServiceRowById(customerId)
        : getCustomerServiceRows(contact, options.requestUsername)
      ).catch(() => []),
    enabled: isOpen && !profileOnly && (rowsById || contact.length > 0),
    staleTime: rowsById ? 60_000 : 0,
  })

  return {
    profile: profileQuery.data,
    serviceRows: rowsQuery.data ?? [],
    serviceRowsLoading: rowsQuery.isLoading,
    remarks: remarksQuery.data,
    internalRemarks: internalRemarksQuery.data ?? [],
    superAdminRemarks: superAdminRemarksQuery.data,
    reviewReplies: reviewRepliesQuery.data ?? [],
    isLoading:
      profileQuery.isLoading ||
      reviewRepliesQuery.isLoading ||
      remarksQuery.isLoading ||
      internalRemarksQuery.isLoading ||
      superAdminRemarksQuery.isLoading ||
      rowsQuery.isLoading,
    errors: [
      profileQuery.error,
      reviewRepliesQuery.error,
      remarksQuery.error,
      internalRemarksQuery.error,
      superAdminRemarksQuery.error,
      rowsQuery.error,
    ]
      .filter((error): error is Error => error instanceof Error)
      .map((error) => {
        const msg = error.message || ''
        const createdRaw = (customer as any)?.createdAt
        const is2025 =
          (createdRaw &&
            (new Date(createdRaw).getFullYear() <= 2025 ||
              String(createdRaw).includes('2025'))) ||
          msg.includes('2025')
        if (
          msg.includes('Customer Service not found') ||
          msg.includes('not found in your department') ||
          msg.includes('2025')
        ) {
          return is2025
            ? 'This customer was created in 2025, so no services were live at that time.'
            : 'Customer has no active service in this department.'
        }
        return msg
      })
      .concat(
        isOpen && !contact
          ? ['Customer contact number is unavailable; contact-based details were not requested.']
          : [],
        isOpen && !hasCustomerId && !profileOnly
          ? ['Customer ID is unavailable; remarks and review replies were not requested.']
          : [],
      ),
  }
}
