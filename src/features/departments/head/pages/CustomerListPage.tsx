import { useMemo, useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useDebounce } from '../../../../hooks/useDebounce'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { ErrorState } from '../../../../components/ui/ErrorState'
import {
  CustomersList,
  type OnboardingAssignee,
  type OnboardingCustomer,
  type OnboardingStatus,
} from '../../../../components/head/customers-list/CustomersList'
import {
  CustomersListFilters,
  type CustomerTab,
} from '../../../../components/head/customers-list/CustomersListFilters'
import { CustomersListSearchBar } from '../../../../components/head/customers-list/CustomersListSearchBar'
import { CustomersListModal } from '../../../../components/head/customers-list/CustomersListModal'
import { OnboardingConfirmationModal } from '../../../../components/head/customers-list/OnboardingConfirmationModal'
import { ServiceFlowModal } from '../../../../components/head/customers-list/ServiceFlowModal'
import { GoogleInfoModal } from '../../../../components/head/customers-list/GoogleInfoModal'
import { ServiceTagsModal } from '../../../../components/head/customers-list/ServiceTagsModal'
import { DeliveryConfirmationModal } from '../components/DeliveryConfirmationModal'
import { ServiceDeliveryHistoryModal } from '../components/ServiceDeliveryHistoryModal'
import { fetchWebsiteDraftHistory } from '../../../../api/website-draft.api'
import {
  getCustomerDeliveryLinks,
  getServiceDeliveryHistory,
  type DeliveryConfirmationData,
  type OnboardedCustomersSummary,
} from '../../../../api/department-users.api'
import {
  SubServiceValidationModal,
  type SubServiceStatusItem,
} from '../../../../components/head/customers-list/SubServiceValidationModal'
import {
  updateDepartmentServiceStatus,
  extractServiceTags,
  getServiceFlows,
} from '../../../../api/service-flow.api'
import '../../../../components/head/customers-list/CustomersList.css'
import { useDepartmentCustomers } from '../../hooks/useDepartmentCustomers'
import { useUpdateCustomer } from '../../hooks/useUpdateCustomer'
import { useColumnFeatures } from '../../../permissions/hooks/useColumnFeatures'
import { useHeadDepartmentId } from '../hooks/useHeadDepartmentId'
import { resolveDeptFromPath, resolveSlugFromPath } from '../utils/routeUtils'
import { normalizeDepartmentTypeName } from '../../../../api/dynamic-permission.api'
import { useAssigningUsers } from '../../hooks/useAssigningUsers'
import {
  useOnboardingCustomersList,
  useCustomerList,
  useDepartmentCustomerRows,
} from '../../hooks/useDepartmentUsersList'
import { useDepartmentColumnPermissions } from '../../../permissions/hooks/useDepartmentColumnPermissions'
import { getSession } from '../../../../app/auth/session'
import {
  assignCustomerUser,
  getCustomerList,
  getDepartmentCustomerRows,
  getOnboardingCustomers,
  LEGACY_CUSTOMER_ROWS_DEPARTMENTS,
  updateOnboardingStatus,
} from '../../../../api/department-users.api'
import { useRoundRobinStatus, useUpdateRoundRobinStatus } from '../../hooks/useRoundRobin'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { notifyCustomerAssigned, notifyServiceCompleted } from '../../../../api/notification-factory'
import { notify } from '../../../../components/ui/Toaster'
import { showToast } from '../../../../components/ui/showToast'
import { TablePagination } from '../../../../components/ui/TablePagination'
import { getLatestInternalRemark } from '../../../../utils/internalRemarkUtils'
import { getCustomerFormUrl } from '../../../../utils/urlEncryption'
import type { UpdateCustomerRequest } from '../../types/customer.types'
import { initiateAirtelClickToCall } from '../../../../api/airtel.api'
import { recordCustomerActivity } from '../../../../utils/customerActivity'
import { ExportDropdownButton } from '../../../../components/head/customers-list/ExportDropdownButton'
import { OnboardingCustomerUploadModal } from '../../../../components/head/customers-list/OnboardingCustomerUploadModal'

/**
 * Head panel â€” Customer List. Renders the customers-list UI
 * composed from components/head/customers-list, wired to:
 * - Onboarding dept: GET /api/auth/onboarding/customers?page=0&size=10
 * - Any other (dynamic) department: GET
 *   /api/auth/department/customer/rows?page=0&size=10&compatible=true
 *   (used whenever the admin picks customer columns for the dept)
 * - Sub-service flows: GET /api/service/flows?page=0&size=100 (on demand, when marking Completed)
 * - Round robin: GET/PUT /api/round-robin/department?departmentType=X
 * - GET /api/meetings/users/assigning-list?departmentType=X
 */
export function CustomerListPage() {
  const departmentId = useHeadDepartmentId()
  const session = getSession()
  const deptFromUrl = typeof window !== 'undefined' ? resolveDeptFromPath(window.location.pathname) : null
  const resolvedDept = deptFromUrl
    ? normalizeDepartmentTypeName(deptFromUrl)
    : (session?.user.departmentType ? normalizeDepartmentTypeName(session.user.departmentType) : '')
  const isGoogle =
    resolvedDept.toUpperCase().includes('GOOGLE') ||
    (typeof window !== 'undefined' && (
      window.location.pathname.startsWith('/google-head') ||
      window.location.pathname.startsWith('/google-user') ||
      window.location.pathname.startsWith('/google')
    ))
  const isSupport =
    resolvedDept.toUpperCase().includes('SUPPORT') ||
    (typeof window !== 'undefined' && (
      window.location.pathname.startsWith('/support-head') ||
      window.location.pathname.startsWith('/support-user') ||
      window.location.pathname.startsWith('/support')
    ))
  const currentDepartment = isGoogle ? 'GOOGLE_DEPARTMENT' : (resolvedDept || 'ONBOARDING_DEPARTMENT')
  const isOnboardingDept = currentDepartment === 'ONBOARDING_DEPARTMENT'
  // Any non-onboarding (incl. dynamically added) department drives its
  // customer table from the generic rows endpoint once columns are picked.
  const useRowsEndpoint = !isOnboardingDept

  const customersQuery = useDepartmentCustomers(departmentId, { enabled: isOnboardingDept })
  const updateMutation = useUpdateCustomer(departmentId)
  const columnFeatures = useColumnFeatures(
    departmentId,
    'customers',
    currentDepartment,
  )

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [activeTab, setActiveTab] = useState<CustomerTab>('all')
  const [selectedAssigneeId, setSelectedAssigneeId] =
    useState<string | null | 'all'>('all')
  const [followUpFilter, setFollowUpFilter] = useState<0 | 1 | 2>(0)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  // "Completed between" â€” only the onboarding list API (/api/auth/onboarding/customers) accepts it.
  const [completedFrom, setCompletedFrom] = useState('')
  const [completedTo, setCompletedTo] = useState('')
  const [selectedCustomer, setSelectedCustomer] =
    useState<OnboardingCustomer | null>(null)
  const [modalTab, setModalTab] = useState<any>(undefined)
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const [localAssigneeMap, setLocalAssigneeMap] = useState<Record<string, string | null>>({})
  const [localStatusMap, setLocalStatusMap] = useState<Record<string, OnboardingStatus>>({})
  const [localSubServiceMap, setLocalSubServiceMap] = useState<Record<string, Record<string, string>>>({})
  const [confirmingCustomer, setConfirmingCustomer] = useState<OnboardingCustomer | null>(null)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [validationModal, setValidationModal] = useState<{
    open: boolean
    type: 'incomplete' | 'acknowledgment'
    message: string
    detail?: string
    subServices?: SubServiceStatusItem[]
    customer?: OnboardingCustomer
  } | null>(null)
  const [serviceFlowCustomer, setServiceFlowCustomer] = useState<OnboardingCustomer | null>(null)
  const [selectedSubServiceName, setSelectedSubServiceName] = useState<string | undefined>(undefined)
  const [serviceTagsCustomer, setServiceTagsCustomer] = useState<OnboardingCustomer | null>(null)
  const [googleInfoCustomer, setGoogleInfoCustomer] = useState<OnboardingCustomer | null>(null)
  // Messages go to the app-wide toaster (components/ui/Toaster).
  const setToast = showToast
  const [callingCustomerId, setCallingCustomerId] = useState<string | null>(null)
  const [deliveryModalCustomer, setDeliveryModalCustomer] = useState<{
    customer: OnboardingCustomer
    initialData: Partial<DeliveryConfirmationData> | null
  } | null>(null)
  const [deliveryHistoryCustomer, setDeliveryHistoryCustomer] = useState<OnboardingCustomer | null>(null)
  const [deliveryCompletionMap, setDeliveryCompletionMap] = useState<Record<string, number | null>>({})
  const [deliveryStatusMap, setDeliveryStatusMap] = useState<Record<string, boolean>>({})
  const [loadingDeliveryLinksForCustId, setLoadingDeliveryLinksForCustId] = useState<string | null>(null)

  /**
   * After a delivery save, re-reads only this customer's delivery state (one light
   * call) instead of reloading the whole customer list.
   */
  async function refreshDeliveryFor(custId: string) {
    try {
      const hist = await getServiceDeliveryHistory(custId)
      const pct = typeof hist?.completionPercentage === 'number' ? hist.completionPercentage : null
      const sent = Boolean(hist?.isSent?.email || hist?.isSent?.whatsapp)
      setDeliveryCompletionMap((prev) => ({ ...prev, [custId]: pct }))
      setDeliveryStatusMap((prev) => ({ ...prev, [custId]: sent }))
    } catch {
      // The row keeps what it showed; the next list load corrects it.
    }
  }

  async function handleOpenDeliveryConfirmation(customer: OnboardingCustomer) {
    const custId = customer.id
    setLoadingDeliveryLinksForCustId(custId)
    let initialData: Partial<DeliveryConfirmationData> | null = null
    try {
      if (customer.email) {
        try {
          initialData = await getCustomerDeliveryLinks(custId, customer.email)
        } catch {
          initialData = null
        }
      }
      try {
        const hist = await getServiceDeliveryHistory(custId)
        if (hist) {
          if (typeof hist.completionPercentage === 'number') {
            setDeliveryCompletionMap((prev) => ({ ...prev, [custId]: hist.completionPercentage! }))
          }
          const emailSent = Boolean(hist.isSent?.email)
          const whatsappSent = Boolean(hist.isSent?.whatsapp)
          if (emailSent || whatsappSent) {
            setDeliveryStatusMap((prev) => ({ ...prev, [custId]: true }))
          }
          if (hist.Data && Object.keys(hist.Data).length > 0) {
            initialData = {
              ...(initialData || {}),
              ...(hist.Data as any),
              profileLink:
                (hist.Data as any).profileLink ||
                (hist.Data as any).googleBusinessProfileLink ||
                initialData?.profileLink ||
                '',
              positiveReviewQrUsername:
                (hist.Data as any).positiveReviewQrUsername ||
                (hist.Data as any).reviewUsUsername ||
                initialData?.positiveReviewQrUsername ||
                '',
            }
          }
        }
      } catch {
        // ignore
      }
      if (!initialData?.website || initialData.website.trim() === '') {
        try {
          const drafts = await fetchWebsiteDraftHistory({
            customerId: custId,
            clientEmail: customer.email,
          })
          if (drafts && drafts.length > 0) {
            const latest = drafts[drafts.length - 1]
            if (latest?.draftLink) {
              initialData = {
                ...(initialData || {}),
                website: latest.draftLink,
              }
            }
          }
        } catch {
          // ignore
        }
      }
      setDeliveryModalCustomer({ customer, initialData })
    } finally {
      setLoadingDeliveryLinksForCustId(null)
    }
  }


  const role = (session?.user?.role || '').toUpperCase()

  // 2. Sub-service flows: GET /api/service/flows is NOT called on page load â€”
  // fetched on demand (and cached) only when a status is set to Completed.
  const queryClient = useQueryClient()
  const fetchHasSubServiceFlow = async () => {
    if (isSupport) return false
    const flows = await queryClient.fetchQuery({
      queryKey: ['serviceFlows', currentDepartment],
      queryFn: () =>
        getServiceFlows({
          page: 0,
          size: 100,
          departmentType: currentDepartment,
        }),
      staleTime: 5 * 60_000,
    })
    return (flows?.data.length ?? 0) > 0
  }

  // 4. Round robin status: GET /api/round-robin/department?departmentType=X
  const roundRobinQuery = useRoundRobinStatus(currentDepartment, {
    // The endpoint is head-only: don't call it for team members.
    enabled: role !== 'DEPARTMENT_USER' && role !== 'DEPARTMENT_SUB_USER',
  })
  const roundRobinMutation = useUpdateRoundRobinStatus(currentDepartment)
  const roundRobinEnabled = roundRobinQuery.data ?? false
  const [roundRobinDialogOpen, setRoundRobinDialogOpen] = useState(false)
  const [roundRobinError, setRoundRobinError] = useState<string | null>(null)

  const canEdit = columnFeatures.canEdit('actions')
  const currentPath = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : ''
  const isUserPath =
    currentPath.includes('departmentuser') ||
    currentPath.includes('/google-user') ||
    currentPath.includes('/onboarding-user') ||
    currentPath.includes('/user/') ||
    currentPath.endsWith('/user') ||
    currentPath.includes('/users')

  const isDeptUser =
    role === 'USER' ||
    role === 'DEPARTMENT_USER' ||
    role === 'DEPARTMENT USER' ||
    role === 'DEPARTMENT_SUB_USER' ||
    (session?.user as any)?.isHead === false ||
    isUserPath

  const isHead = !isDeptUser && role !== 'ADMIN' && role !== 'SUPERADMIN'

  const permissionRouteName = typeof window !== 'undefined'
    ? resolveSlugFromPath(window.location.pathname) || window.location.pathname.replace(/^\/+|\/+$/g, '')
    : 'customers'
  const { isColumnEnabled } =
    useDepartmentColumnPermissions(currentDepartment, permissionRouteName)
  const isStatusVisible = isColumnEnabled('Status', 'customer')
  const canEditStatus = isDeptUser

  // Department users never see the Assign To column, even if it is configured.
  const isAssignToVisible =
    !isDeptUser &&
    (isColumnEnabled('Assigned To', 'customer') ||
      isColumnEnabled('Assign To', 'customer') ||
      isColumnEnabled('Assign', 'customer') ||
      isColumnEnabled('Assignee', 'customer'))
  const canEditAssignTo = !isDeptUser && columnFeatures.canEdit('Assign To', true)

  const isRemarkVisible =
    isColumnEnabled('Internal Remark', 'customer') ||
    isColumnEnabled('Remark', 'customer')
  const canEditRemark = isDeptUser ? true : columnFeatures.canEdit('Remark', true)

  const isContactVisible = isColumnEnabled('Contact', 'customer')
  const canEditContact = columnFeatures.canEdit('Contact', true)

  const isBusinessVisible =
    isColumnEnabled('Business', 'customer') ||
    isColumnEnabled('Company', 'customer')

  const isServiceTypeVisible =
    isColumnEnabled('Service Type', 'customer') ||
    isColumnEnabled('Service', 'customer') ||
    isColumnEnabled('Services', 'customer')
  const canEditServiceType = columnFeatures.canEdit('Service Type', true)

  useEffect(() => {
    if (!isStatusVisible && activeTab !== 'all') {
      setActiveTab('all')
    }
  }, [isStatusVisible, activeTab])

  const isUser = session?.user?.role === 'USER'
  const userEmail = session?.user?.email || session?.user?.username || ''

  // 1. Assigning users API - for Onboarding: ONBOARDING_DEPARTMENT, for Google: GOOGLE_DEPARTMENT
  const assigningUsersQuery = useAssigningUsers(currentDepartment, {
    enabled: !isUser,
    startDate: dateFrom || undefined,
    endDate: dateTo || undefined,
  })

  const assignees: OnboardingAssignee[] = useMemo(() => {
    if (isUser) {
      return [
        {
          id: userEmail,
          name: session?.user?.name || userEmail,
        },
      ]
    }
    const list = assigningUsersQuery.data
    if (list && list.length > 0) {
      return list.map((u) => ({
        id: u.email,
        name: u.username ? `${u.username} (${u.email})` : u.email,
        count: typeof u.customerCount === 'number' ? u.customerCount : undefined,
      }))
    }
    return []
  }, [isUser, userEmail, session?.user?.name, assigningUsersQuery.data])

  // Reset page when filters/search change
  const handleSearchChange = (value: string) => {
    setSearch(value)
    setPage(0)
  }
  const handleTabChange = (tab: CustomerTab) => {
    setActiveTab(tab)
    setPage(0)
  }
  const handleAssigneeChange = (id: string | null | 'all') => {
    setSelectedAssigneeId(id)
    setPage(0)
  }
  const handleDateChange = (from: string, to: string) => {
    setDateFrom(from)
    setDateTo(to)
    setPage(0)
  }
  const handleCompletedChange = (from: string, to: string) => {
    setCompletedFrom(from)
    setCompletedTo(to)
    setPage(0)
  }
  const handleResetFilters = () => {
    setSearch('')
    setActiveTab('all')
    setSelectedAssigneeId('all')
    setFollowUpFilter(0)
    setDateFrom('')
    setDateTo('')
    setCompletedFrom('')
    setCompletedTo('')
    setPage(0)
  }

  // 3a. Onboarding customers live API: /api/auth/onboarding/customers?page=0&size=10
  const onboardingApiQuery = useOnboardingCustomersList({
    page,
    size,
    searchParam: debouncedSearch.trim() || undefined,
    startDate: dateFrom || undefined,
    endDate: dateTo || undefined,
    completionStartDate: completedFrom || undefined,
    completionEndDate: completedTo || undefined,
    status:
      activeTab === 'all'
        ? undefined
        : activeTab === 'in-progress'
          ? 'IN_PROGRESS'
          : activeTab.toUpperCase(),
    filteredUser:
      selectedAssigneeId && selectedAssigneeId !== 'all' && selectedAssigneeId !== 'assigned' && selectedAssigneeId !== 'unassigned'
        ? selectedAssigneeId
        : undefined,
    isFollowUp: followUpFilter || undefined,
  }, { enabled: isOnboardingDept })

  // 3b. Department customer rows (any non-onboarding dept):
  // - slim list:  /api/auth/department/customers/list (new-smsf only)
  // - Automation / Website keep /api/auth/department/customer/rows?compatible=true
  const rowsParams = {
    page,
    size,
    searchParam: debouncedSearch.trim() || undefined,
    statusFilter:
      activeTab === 'all'
        ? undefined
        : activeTab === 'in-progress'
          ? 'IN_PROGRESS'
          : activeTab.toUpperCase(),
    userFilter:
      selectedAssigneeId && selectedAssigneeId !== 'all' && selectedAssigneeId !== 'assigned' && selectedAssigneeId !== 'unassigned'
        ? selectedAssigneeId
        : undefined,
    startDate: dateFrom || undefined,
    endDate: dateTo || undefined,
    isFollowUp: followUpFilter || undefined,
  }
  const useSlimList = useRowsEndpoint && !LEGACY_CUSTOMER_ROWS_DEPARTMENTS.has(currentDepartment)
  const slimListQuery = useCustomerList(rowsParams, { enabled: useSlimList })
  const legacyRowsQuery = useDepartmentCustomerRows(
    { ...rowsParams, compatible: true },
    { enabled: useRowsEndpoint && !useSlimList },
  )
  const departmentRowsQuery = useSlimList ? slimListQuery : legacyRowsQuery

  const activeCustomerQuery = useRowsEndpoint ? departmentRowsQuery : onboardingApiQuery

  const hasInlineSummary = isOnboardingDept || useRowsEndpoint

  // All status totals come from the same list endpoint and filters as the table.
  // Autowebsion has its own page/API and does not use this query.
  const customerCountsQuery = useQuery({
    queryKey: [
      'department-customer-list-counts',
      currentDepartment,
      debouncedSearch,
      selectedAssigneeId,
      followUpFilter,
      dateFrom,
      dateTo,
      completedFrom,
      completedTo,
      isOnboardingDept,
      useSlimList,
    ],
    queryFn: async () => {
      const filteredUser =
        selectedAssigneeId &&
        selectedAssigneeId !== 'all' &&
        selectedAssigneeId !== 'assigned' &&
        selectedAssigneeId !== 'unassigned'
          ? selectedAssigneeId
          : undefined

      const fetchCount = async (status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED') => {
        if (isOnboardingDept) {
          const response = await getOnboardingCustomers({
            page: 0,
            size: 1,
            searchParam: debouncedSearch.trim() || undefined,
            startDate: dateFrom || undefined,
            endDate: dateTo || undefined,
            completionStartDate: completedFrom || undefined,
            completionEndDate: completedTo || undefined,
            status,
            filteredUser,
            isFollowUp: followUpFilter || undefined,
          })
          return response.totalElements ?? 0
        }

        const params = {
          page: 0,
          size: 1,
          searchParam: debouncedSearch.trim() || undefined,
          statusFilter: status,
          userFilter: filteredUser,
          startDate: dateFrom || undefined,
          endDate: dateTo || undefined,
          isFollowUp: followUpFilter || undefined,
        }
        const response = useSlimList
          ? await getCustomerList(params)
          : await getDepartmentCustomerRows({ ...params, compatible: true })
        return response.totalElements ?? 0
      }

      const [all, pending, inProgress, completed] = await Promise.all([
        fetchCount(),
        fetchCount('PENDING'),
        fetchCount('IN_PROGRESS'),
        fetchCount('COMPLETED'),
      ])
      return { all, pending, inProgress, completed }
    },
    staleTime: 20_000,
    enabled: !hasInlineSummary,
  })

  const onboardingCustomers = useMemo<OnboardingCustomer[]>(() => {
    if (useRowsEndpoint) {
      const rows = departmentRowsQuery.data?.customers ?? []
      const serviceFallback = currentDepartment === 'GOOGLE_DEPARTMENT' ? 'GOOGLE' : `${currentDepartment.replace(/_DEPARTMENT$/, '').replace(/_/g, ' ')} SERVICE`
      return rows.map((c, index) => {
        const id = String(c.id ?? c.customerId ?? `c-${index}`)
        const bName =
          c.businessName ||
          c.customerDetails?.businessName ||
          c.customerDetails?.ownerName ||
          c.ownerName ||
          'Customer'
        const cName =
          c.ownerName ||
          c.customerDetails?.ownerName ||
          c.customerDetails?.businessName ||
          'Customer'
        const email = c.email || c.customerDetails?.email || ''
        const phone = c.phoneNumber || c.customerDetails?.phoneNumber || ''
        // Department customer rows provide service status in `c.status` or `c.serviceStatus`
        const s = String(
          c.status ||
          c.serviceStatus ||
          c.onboardingStatus ||
          (c.customerDetails as any)?.status ||
          (c.customerDetails as any)?.onboardingStatus ||
          'pending',
        ).toLowerCase()
        const status = s.includes('complete')
          ? 'completed'
          : s.includes('progress') || s === 'active'
            ? 'in-progress'
            : 'pending'

        const hasDuplicates =
          Boolean(c.hasDuplicate) ||
          Boolean(c.hasDuplicateCustomer) ||
          Boolean(c.hasDuplicateCustomers) ||
          Boolean(c.customerDetails?.hasDuplicate) ||
          Boolean(c.customerDetails?.hasDuplicateCustomer) ||
          Number(c.duplicateCount ?? c.customerDetails?.duplicateCount ?? 0) > 0 ||
          (Array.isArray(c.duplicateCustomers) && c.duplicateCustomers.length > 0)

        const dupCount =
          Number(c.duplicateCount ?? c.customerDetails?.duplicateCount ?? (c.duplicateCustomers?.length || 0)) ||
          (hasDuplicates ? 1 : 0)

        const assigned =
          localAssigneeMap[id] !== undefined
            ? localAssigneeMap[id]
            : c.assignedUserEmail || c.assignedUserName || c.assignedTo || null

        return {
          id,
          rowIndex: page * size + index + 1,
          businessName: bName,
          contactName: cName,
          contactDate: c.createdAt
            ? new Date(c.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : 'â€”',
          email,
          phone,
          formUrl:
            getCustomerFormUrl(phone || (c as any).contact, hasDuplicates) ||
            c.onboardingLink ||
            (c.customerDetails as any)?.onboardingLink ||
            '',
          serviceType: c.serviceType || serviceFallback,
          packageName:
            (c as any).packageName ||
            (c as any).planName ||
            (c.customerDetails as any)?.packageName ||
            (Array.isArray((c as any).plans) ? (c as any).plans.join(', ') : '') ||
            undefined,
          callStatus: 'connected',
          status: localStatusMap[id] !== undefined ? localStatusMap[id] : status,
          assigneeId: assigned,
          remark:
            c.latestInternalRemark ||
            getLatestInternalRemark(c, [currentDepartment, 'ONBOARDING_DEPARTMENT']) ||
            c.remark ||
            '',
          hasDuplicateCustomer: hasDuplicates,
          duplicateCount: dupCount,
          duplicateCustomers: c.duplicateCustomers || [],
          parentCustomerId: (c as any).parentCustomerId ?? (c.customerDetails as any)?.parentCustomerId ?? null,
          parentBusinessName: (c as any).parentBusinessName ?? (c.customerDetails as any)?.parentBusinessName ?? null,
          isLinkedBusiness: Boolean((c as any).isLinkedBusiness ?? (c.customerDetails as any)?.isLinkedBusiness ?? (c as any).parentCustomerId),
          serviceTags: extractServiceTags(c),
          subServiceInfo: (() => {
            const baseSub = c.subServices || (c as any).subServiceInfo || (c.customerDetails as any)?.subServiceInfo
            const overrides = localSubServiceMap[id]
            if (!overrides || !Array.isArray(baseSub)) return baseSub
            return baseSub.map((sub: any) => {
              const name = sub?.name || sub?.subServiceName || (typeof sub === 'object' && sub !== null ? Object.keys(sub)[0] : String(sub))
              const match = Object.entries(overrides).find(([k]) => k.trim().toLowerCase() === name.trim().toLowerCase())
              if (match) {
                return typeof sub === 'object' && sub !== null && ('name' in sub || 'subServiceName' in sub)
                  ? { ...sub, status: match[1], subServiceStatus: match[1] }
                  : { [name]: match[1] }
              }
              return sub
            })
          })(),
          services: (() => {
            const apiServices = Array.isArray((c as any).services)
              ? (c as any).services
              : []
            if (apiServices.length > 0) return apiServices

            return [{
              name: c.serviceType || serviceFallback,
              serviceType: c.serviceType || serviceFallback,
              status: localStatusMap[id] || c.status || 'PENDING',
            }]
          })(),
          serviceFlowJson: (c as any).serviceFlowJson || (c.customerDetails as any)?.serviceFlowJson,
          onboardingCompletedAt:
            (c as any).onboardingCompletedAt ||
            (c as any).completedAt ||
            (c as any).departmentStatuses?.ONBOARDING_DEPARTMENT?.completedAt ||
            (c.customerDetails as any)?.onboardingCompletedAt ||
            c.updatedAt,
          rawCustomer: c,
        }
      })
    }

    const apiCustomers = onboardingApiQuery.data?.customers
    if (Array.isArray(apiCustomers)) {
      return apiCustomers.map((c, index) => {
        const id = String(c.id ?? c.customerId ?? `c-${index}`)
        const hasDuplicates =
          Boolean(c.hasDuplicate) ||
          Boolean(c.hasDuplicateCustomer) ||
          Boolean(c.hasDuplicateCustomers) ||
          Boolean(c.customerDetails?.hasDuplicate) ||
          Boolean(c.customerDetails?.hasDuplicateCustomer) ||
          Number(c.duplicateCount ?? c.customerDetails?.duplicateCount ?? 0) > 0 ||
          (Array.isArray(c.duplicateCustomers) && c.duplicateCustomers.length > 0)

        const dupCount =
          Number(c.duplicateCount ?? c.customerDetails?.duplicateCount ?? (c.duplicateCustomers?.length || 0)) ||
          (hasDuplicates ? 1 : 0)

        const assigned =
          localAssigneeMap[id] !== undefined
            ? localAssigneeMap[id]
            : c.assignedUserEmail || c.assignedUserName || c.assignedUser || c.assignedTo || null

        return {
          id,
          rowIndex: page * size + index + 1,
          businessName: c.businessName || c.ownerName || 'Customer',
          contactName: c.ownerName || 'Customer',
          contactDate: c.createdAt
            ? new Date(c.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : 'Recent',
          email: c.email || '',
          phone: c.phoneNumber || c.contact || '',
          formUrl:
            getCustomerFormUrl(c.phoneNumber || c.contact, hasDuplicates) ||
            c.onboardingLink ||
            '',
          packageName:
            (c as any).packageName ||
            (c as any).planName ||
            (Array.isArray((c as any).plans) ? (c as any).plans.join(', ') : '') ||
            undefined,
          callStatus: 'connected',
          status:
            localStatusMap[id] !== undefined
              ? localStatusMap[id]
              : c.onboardingStatus?.toLowerCase() === 'completed'
                ? 'completed'
                : c.onboardingStatus?.toLowerCase() === 'in_progress'
                  ? 'in-progress'
                  : 'pending',
          assigneeId: assigned,
          remark: getLatestInternalRemark(c, ['ONBOARDING_DEPARTMENT']) || c.remark || c.internalRemark || '',
          hasDuplicateCustomer: hasDuplicates,
          duplicateCount: dupCount,
          duplicateCustomers: c.duplicateCustomers || [],
          parentCustomerId: (c as any).parentCustomerId ?? (c.customerDetails as any)?.parentCustomerId ?? null,
          parentBusinessName: (c as any).parentBusinessName ?? (c.customerDetails as any)?.parentBusinessName ?? null,
          isLinkedBusiness: Boolean((c as any).isLinkedBusiness ?? (c.customerDetails as any)?.isLinkedBusiness ?? (c as any).parentCustomerId),
          serviceTags: extractServiceTags(c),
          subServiceInfo: (() => {
            const baseSub = (c as any).subServices || (c as any).subServiceInfo || (c.customerDetails as any)?.subServiceInfo
            const overrides = localSubServiceMap[id]
            if (!overrides || !Array.isArray(baseSub)) return baseSub
            return baseSub.map((sub: any) => {
              const name = sub?.name || sub?.subServiceName || (typeof sub === 'object' && sub !== null ? Object.keys(sub)[0] : String(sub))
              const match = Object.entries(overrides).find(([k]) => k.trim().toLowerCase() === name.trim().toLowerCase())
              if (match) {
                return typeof sub === 'object' && sub !== null && ('name' in sub || 'subServiceName' in sub)
                  ? { ...sub, status: match[1], subServiceStatus: match[1] }
                  : { [name]: match[1] }
              }
              return sub
            })
          })(),
          onboardingCompletedAt:
            (c as any).onboardingCompletedAt ||
            (c as any).completedAt ||
            (c as any).departmentStatuses?.ONBOARDING_DEPARTMENT?.completedAt ||
            (c.customerDetails as any)?.onboardingCompletedAt ||
            (c as any).updatedAt,
          rawCustomer: c,
        }
      })
    }

    if (dateFrom || dateTo || completedFrom || completedTo) return []

    return (customersQuery.data ?? []).map((customer, index) => ({
      id: customer.id,
      rowIndex: page * size + index + 1,
      businessName: customer.company || customer.name,
      contactName: customer.name,
      contactDate:
        customer.contactDate ??
        new Date(customer.createdAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      email: customer.email,
      phone: customer.phone,
      formUrl: getCustomerFormUrl(customer.phone, (customer.duplicateCount ?? 0) > 0),
      callStatus:
        customer.callStatus ??
        (index % 3 === 1 ? 'not-answered' : 'connected'),
      status:
        localStatusMap[customer.id] !== undefined
          ? localStatusMap[customer.id]
          : customer.onboardingStatus ??
            (customer.status === 'ACTIVE' ? 'in-progress' : 'pending'),
      assigneeId: localAssigneeMap[customer.id] ?? customer.assigneeId ?? null,
      remark: customer.remark ?? '',
      businessRelationType: customer.businessRelationType,
      businessCount: customer.businessCount,
      businessIndex: customer.businessIndex,
      duplicateCount: customer.duplicateCount,
      hasDuplicateCustomer: (customer.duplicateCount ?? 0) > 0,
      serviceTags: extractServiceTags(customer),
      onboardingCompletedAt:
        (customer as any).onboardingCompletedAt ||
        (customer as any).completedAt ||
        (customer as any).updatedAt,
      rawCustomer: customer,
    }))
  }, [
    useRowsEndpoint,
    currentDepartment,
    departmentRowsQuery.data?.customers,
    onboardingApiQuery.data?.customers,
    customersQuery.data,
    localAssigneeMap,
    localStatusMap,
    localSubServiceMap,
    page,
    size,
    dateFrom,
    dateTo,
    completedFrom,
    completedTo,
  ])

  const [lastInlineSummary, setLastInlineSummary] = useState<OnboardedCustomersSummary | null>(null)

  const currentInlineSummary = isOnboardingDept
    ? onboardingApiQuery.data?.summary
    : useRowsEndpoint
      ? departmentRowsQuery.data?.summary
      : undefined

  useEffect(() => {
    if (hasInlineSummary && currentInlineSummary) {
      setLastInlineSummary({
        total: currentInlineSummary.total ?? 0,
        pending: currentInlineSummary.pending ?? 0,
        inProgress: currentInlineSummary.inProgress ?? 0,
        completed: currentInlineSummary.completed ?? 0,
      })
    }
  }, [hasInlineSummary, currentInlineSummary])

  const inlineSummary = currentInlineSummary ?? lastInlineSummary

  const tabCounts: {
    all?: number
    pending?: number
    inProgress?: number
    completed?: number
  } = hasInlineSummary
    ? {
        all: inlineSummary?.total,
        pending: inlineSummary?.pending,
        inProgress: inlineSummary?.inProgress,
        completed: inlineSummary?.completed,
      }
    : (customerCountsQuery.data ?? {})

  const countsLoading = hasInlineSummary
    ? activeCustomerQuery.isPending && !inlineSummary
    : customerCountsQuery.isPending ||
      (customerCountsQuery.isFetching && !customerCountsQuery.data)

  const filteredCustomers = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase()
    return onboardingCustomers
      .filter(
        (customer) =>
          activeTab === 'all' || customer.status === activeTab,
      )
      .filter((customer) => {
        if (!selectedAssigneeId || selectedAssigneeId === 'all') return true
        if (selectedAssigneeId === 'assigned') return Boolean(customer.assigneeId)
        if (selectedAssigneeId === 'unassigned') return !customer.assigneeId
        return customer.assigneeId === selectedAssigneeId
      })
      .filter(
        (customer) =>
          !term ||
          [
            customer.businessName,
            customer.contactName,
            customer.email,
            customer.phone,
          ].some((value) => value.toLowerCase().includes(term)),
      )
  }, [activeTab, onboardingCustomers, debouncedSearch, selectedAssigneeId])

  const isCustomersLoading =
    activeCustomerQuery.isPending ||
    activeCustomerQuery.isLoading ||
    (activeCustomerQuery.isFetching && filteredCustomers.length === 0) ||
    (useRowsEndpoint
      ? departmentRowsQuery.isPending
      : onboardingApiQuery.isPending || (isOnboardingDept && customersQuery.isPending && !activeCustomerQuery.data))

  const isError = useRowsEndpoint
    ? activeCustomerQuery.isError
    : customersQuery.isError && activeCustomerQuery.isError

  if (isError) {
    return (
      <ErrorState
        title="Unable to load customers"
        message={
          activeCustomerQuery.error?.message ||
          customersQuery.error?.message ||
          'Failed to load'
        }
        onRetry={() => {
          activeCustomerQuery.refetch()
          if (isOnboardingDept) customersQuery.refetch()
        }}
      />
    )
  }

  async function handleAssignUser(customerId: string, assigneeId: string | null) {
    if (!canEditAssignTo) {
      notify.error("You don't have permission to update the assignee.")
      return
    }
    if (!assigneeId) return
    setLocalAssigneeMap((prev) => ({ ...prev, [customerId]: assigneeId }))
    const toastId = notify.loading('Assigning customerâ€¦')
    try {
      await assignCustomerUser({
        customerId,
        assignedUserEmail: assigneeId,
        departmentType: currentDepartment,
      })
      const customer = onboardingCustomers.find((item) => item.id === customerId)
      notifyCustomerAssigned(customer ?? { id: customerId }, assigneeId)
      notify.success('Customer assigned', { id: toastId })
      await Promise.all([
        activeCustomerQuery.refetch(),
        ...(!hasInlineSummary ? [customerCountsQuery.refetch()] : []),
      ])
    } catch (err: unknown) {
      console.error('Failed to assign user:', err)
      const msg = err instanceof Error ? err.message : 'Unable to assign customer'
      notify.error('Assignment failed', { id: toastId, description: msg })
      setLocalAssigneeMap((prev) => {
        const next = { ...prev }
        delete next[customerId]
        return next
      })
    }
  }

  async function handleCallCustomer(customer: OnboardingCustomer) {
    setCallingCustomerId(customer.id)
    try {
      // DEPARTMENT context â†’ the recording shows in this customer's department Calls, not in a ticket
      const result = await initiateAirtelClickToCall(customer.phone, {
        contextType: 'DEPARTMENT',
        customerId: customer.id,
        customerName: customer.businessName,
        departmentType: currentDepartment,
      })
      if (result?.success === false) {
        throw new Error(result.message || 'Unable to initiate call')
      }
      recordCustomerActivity({
        customerId: customer.id,
        contact: customer.phone,
        departmentType: currentDepartment,
        kind: 'call-initiated',
        detail: `Call initiated to ${customer.contactName || customer.phone}.`,
      })
      setToast({
        type: 'success',
        title: 'Call initiated',
        message: `Connecting you to ${customer.contactName || customer.phone}. Please pick up when your phone rings.`,
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to initiate call'
      setToast({ type: 'error', title: 'Call failed', message })
    } finally {
      setCallingCustomerId(null)
    }
  }

  async function handleStatusChange(customerId: string, status: OnboardingStatus) {
    if (!canEditStatus) {
      notify.error("You don't have permission to update status.")
      return
    }

    const currentCustomer =
      filteredCustomers.find((c) => c.id === customerId) ||
      onboardingCustomers.find((c) => c.id === customerId)

    if (
      currentCustomer?.status === 'completed' ||
      (currentCustomer as any)?.onboardingStatus?.toLowerCase() === 'completed'
    ) {
      notify.error('Completed status cannot be changed.')
      return
    }

    // Customer acknowledgement is strictly required before marking Completed for Onboarding department
    if (!useRowsEndpoint && status === 'completed') {
      const target =
        filteredCustomers.find((c) => c.id === customerId) ||
        onboardingCustomers.find((c) => c.id === customerId)
      if (target) {
        setConfirmingCustomer(target)
        return
      }
    }

    // When sub-service flows exist, all sub-services must be completed before marking Completed
    // (Support department has no sub-service dependency and does not wait for acknowledgment)
    if (!isSupport && status === 'completed' && useRowsEndpoint && (await fetchHasSubServiceFlow().catch(() => false))) {
      const target =
        filteredCustomers.find((c) => c.id === customerId) ||
        onboardingCustomers.find((c) => c.id === customerId)

      const allStatuses: string[] = []
      const subServices =
        Array.isArray(target?.subServiceInfo) && target.subServiceInfo.length > 0
          ? target.subServiceInfo
          : Array.isArray((target as any)?.rawCustomer?.subServiceInfo) &&
              (target as any).rawCustomer.subServiceInfo.length > 0
            ? (target as any).rawCustomer.subServiceInfo
            : null

      const services =
        Array.isArray(target?.services) && target.services.length > 0
          ? target.services
          : Array.isArray((target as any)?.rawCustomer?.services) &&
              (target as any).rawCustomer.services.length > 0
            ? (target as any).rawCustomer.services
            : null

      if (subServices) {
        for (const sub of subServices) {
          const st =
            sub?.status ||
            sub?.subServiceStatus ||
            (typeof sub === 'object' && sub !== null ? Object.values(sub)[0] : '')
          if (st) allStatuses.push(String(st).trim().toUpperCase())
        }
      } else if (services) {
        for (const s of services) {
          if (Array.isArray(s?.subServices) && s.subServices.length > 0) {
            for (const sub of s.subServices) {
              const st =
                sub?.status ||
                sub?.subServiceStatus ||
                (typeof sub === 'object' && sub !== null ? Object.values(sub)[0] : '')
              if (st) allStatuses.push(String(st).trim().toUpperCase())
            }
          } else if (s?.status) {
            allStatuses.push(String(s.status).trim().toUpperCase())
          }
        }
      }

      const isDone = (st: string) => st === 'COMPLETED' || st === 'COMPLETE'
      const isAck = (st: string) =>
        st.includes('ACK') ||
        st === 'PENDING_CUSTOMER_ACK' ||
        st === 'ACKNOWLEDGEMENT_PENDING' ||
        st === 'PENDING_ACK'

      const parsedSubList: SubServiceStatusItem[] = []
      if (subServices) {
        for (const sub of subServices) {
          const name = sub?.name || sub?.subServiceName || (typeof sub === 'object' && sub !== null ? Object.keys(sub)[0] : 'Sub-service')
          const st = sub?.status || sub?.subServiceStatus || (typeof sub === 'object' && sub !== null ? Object.values(sub)[0] : '')
          if (st) parsedSubList.push({ name: String(name), status: String(st).trim().toUpperCase() })
        }
      } else if (services) {
        for (const s of services) {
          if (Array.isArray(s?.subServices) && s.subServices.length > 0) {
            for (const sub of s.subServices) {
              const name = sub?.name || sub?.subServiceName || 'Sub-service'
              const st = sub?.status || sub?.subServiceStatus || (typeof sub === 'object' && sub !== null ? Object.values(sub)[0] : '')
              if (st) parsedSubList.push({ name: String(name), status: String(st).trim().toUpperCase() })
            }
          } else if (s?.status) {
            parsedSubList.push({ name: s.serviceType || 'Service', status: String(s.status).trim().toUpperCase() })
          }
        }
      }

      if (allStatuses.length === 0) {
        setValidationModal({
          open: true,
          type: 'incomplete',
          message: 'Please complete subservice',
          detail: 'All sub-services must be completed before marking the main service as completed.',
          customer: target,
        })
        return
      }

      const allCompleted = allStatuses.every(isDone)
      if (!allCompleted) {
        const hasUnfinished = allStatuses.some((st) => !isDone(st) && !isAck(st))
        const isAckState = !hasUnfinished && allStatuses.some(isAck)
        setValidationModal({
          open: true,
          type: isAckState ? 'acknowledgment' : 'incomplete',
          message: isAckState ? 'Complete your acknowledgment' : 'Please complete subservice',
          detail: isAckState
            ? 'All sub-services are completed, but customer acknowledgment is pending confirmation.'
            : 'All sub-services must be marked as completed before this service can be finalized.',
          subServices: parsedSubList,
          customer: target,
        })
        return
      }
    }

    const prevStatus = localStatusMap[customerId]
    setLocalStatusMap((prev) => ({ ...prev, [customerId]: status }))
    const statusToastId = notify.loading('Updating statusâ€¦')

    const targetCustomer =
      filteredCustomers.find((c) => c.id === customerId) ||
      onboardingCustomers.find((c) => c.id === customerId)
    const sType = targetCustomer?.serviceType || (currentDepartment === 'GOOGLE_DEPARTMENT' ? 'GOOGLE' : `${currentDepartment.replace(/_DEPARTMENT$/, '').replace(/_/g, ' ')} SERVICE`)

    try {
      if (useRowsEndpoint) {
        const oldStatus = targetCustomer?.status || 'PENDING'

        await updateDepartmentServiceStatus({
          customerId,
          serviceType: sType,
          newStatus: status,
          oldStatus,
          departmentType: currentDepartment,
        })
      } else {
        await updateOnboardingStatus(customerId, status)
      }

      // Silently patch the customer's status in React Query cache (0ms instant update, no heavy customers list or summary refetch).
      const updateStatusInCache = (oldData: any) => {
        if (!oldData) return oldData
        const listKey = Array.isArray(oldData.customers)
          ? 'customers'
          : Array.isArray(oldData.data)
            ? 'data'
            : Array.isArray(oldData.content)
              ? 'content'
              : Array.isArray(oldData)
                ? 'SELF'
                : null
        if (!listKey) return oldData

        const updateList = (list: any[]) =>
          list.map((c: any) => {
            const id = String(c.id ?? c.customerId ?? '')
            if (id === String(customerId)) {
              return {
                ...c,
                status,
                serviceStatus: status,
                onboardingStatus: status,
              }
            }
            return c
          })

        if (listKey === 'SELF') {
          return updateList(oldData)
        }
        return {
          ...oldData,
          [listKey]: updateList(oldData[listKey]),
        }
      }

      queryClient.setQueriesData({ queryKey: ['customer-list'] }, updateStatusInCache)
      queryClient.setQueriesData({ queryKey: ['department-customer-rows'] }, updateStatusInCache)
      queryClient.setQueriesData({ queryKey: ['onboarding-customers-list'] }, updateStatusInCache)
      queryClient.setQueriesData({ queryKey: ['departmentCustomers'] }, updateStatusInCache)

      setSelectedCustomer((prev) =>
        prev && String(prev.id) === String(customerId)
          ? ({ ...prev, status, onboardingStatus: status } as any)
          : prev
      )

      notify.success('Status updated', { id: statusToastId })
      if (!hasInlineSummary) {
        await customerCountsQuery.refetch()
      }

      if (status === 'completed') {
        const customer = onboardingCustomers.find((item) => item.id === customerId)
        notifyServiceCompleted(customer ?? { id: customerId }, sType, currentDepartment)
      }
    } catch (err: unknown) {
      console.error('Failed to update status:', err)
      const msg = err instanceof Error ? err.message : 'Unable to update status'
      notify.error('Status update failed', { id: statusToastId, description: msg })
      setLocalStatusMap((prev) => {
        const next = { ...prev }
        if (prevStatus !== undefined) {
          next[customerId] = prevStatus
        } else {
          delete next[customerId]
        }
        return next
      })
    }
  }

  function patchCustomer(id: string, patch: UpdateCustomerRequest) {
    const toastId = notify.loading('Savingâ€¦')
    updateMutation.mutate(
      { id, data: patch },
      {
        onSuccess: () => notify.success('Saved', { id: toastId }),
        onError: (err) =>
          notify.error('Could not save', {
            id: toastId,
            description: err instanceof Error ? err.message : undefined,
          }),
      },
    )
  }

  // Update one sub-service status optimistically in UI & cache (0ms instant update, no full list refetch).
  function updateCachedSubServiceStatus(newStatus: string, subServiceName?: string) {
    if (!serviceFlowCustomer) return
    const custId = String(serviceFlowCustomer.id)

    // 1. Optimistic local state override for instant UI badge update
    setLocalSubServiceMap((prev) => {
      const current = prev[custId] || {}
      return {
        ...prev,
        [custId]: {
          ...current,
          ...(subServiceName ? { [subServiceName]: newStatus } : {}),
        },
      }
    })

    // 2. Also update serviceFlowCustomer so the open modal stays in sync
    setServiceFlowCustomer((prev) => {
      if (!prev) return prev
      const prevSub = Array.isArray(prev.subServiceInfo) ? [...prev.subServiceInfo] : []
      const updatedSub = prevSub.map((sub: any) => {
        const name = sub?.name || sub?.subServiceName || (typeof sub === 'object' && sub !== null ? Object.keys(sub)[0] : String(sub))
        if (!subServiceName || name.trim().toLowerCase() === subServiceName.trim().toLowerCase()) {
          return typeof sub === 'object' && sub !== null && ('name' in sub || 'subServiceName' in sub)
            ? { ...sub, status: newStatus, subServiceStatus: newStatus }
            : { [name]: newStatus }
        }
        return sub
      })
      return {
        ...prev,
        subServiceInfo: updatedSub,
      }
    })

    // 3. Silently patch React Query cache entries (without triggering refetch or loading spinner)
    const updateCustomerListInCache = (oldData: any) => {
      if (!oldData) return oldData
      const listKey = Array.isArray(oldData.customers)
        ? 'customers'
        : Array.isArray(oldData.data)
          ? 'data'
          : Array.isArray(oldData.content)
            ? 'content'
            : Array.isArray(oldData)
              ? 'SELF'
              : null
      if (!listKey) return oldData

      const updateList = (list: any[]) =>
        list.map((c: any) => {
          const id = String(c.id ?? c.customerId ?? '')
          if (id !== custId) return c
          const baseSub = c.subServices || c.subServiceInfo || (c.customerDetails as any)?.subServiceInfo
          if (!Array.isArray(baseSub)) return c
          const updatedSub = baseSub.map((sub: any) => {
            const name = sub?.name || sub?.subServiceName || (typeof sub === 'object' && sub !== null ? Object.keys(sub)[0] : String(sub))
            if (!subServiceName || name.trim().toLowerCase() === subServiceName.trim().toLowerCase()) {
              return typeof sub === 'object' && sub !== null && ('name' in sub || 'subServiceName' in sub)
                ? { ...sub, status: newStatus, subServiceStatus: newStatus }
                : { [name]: newStatus }
            }
            return sub
          })
          return {
            ...c,
            subServices: updatedSub,
            subServiceInfo: updatedSub,
          }
        })

      if (listKey === 'SELF') {
        return updateList(oldData)
      }
      return {
        ...oldData,
        [listKey]: updateList(oldData[listKey]),
      }
    }

    queryClient.setQueriesData({ queryKey: ['customer-list'] }, updateCustomerListInCache)
    queryClient.setQueriesData({ queryKey: ['department-customer-rows'] }, updateCustomerListInCache)
    queryClient.setQueriesData({ queryKey: ['onboarding-customers-list'] }, updateCustomerListInCache)
    queryClient.setQueriesData({ queryKey: ['departmentCustomers'] }, updateCustomerListInCache)
  }

  const showRoundRobinToggle = !isDeptUser && !isUser
  const canExportCustomers =
    role === 'ADMIN' ||
    role === 'SUPERADMIN' ||
    role === 'HEAD' ||
    role === 'DEPARTMENT_HEAD' ||
    (!isDeptUser && !isUser)
  const canUploadOnboardingCustomers = isOnboardingDept && isHead

  async function getVisibleExportRows() {
    const PAGE_SIZE = 100
    const MAX_PAGES = 200
    const statusValue =
      activeTab === 'all'
        ? undefined
        : activeTab === 'in-progress'
          ? 'IN_PROGRESS'
          : activeTab.toUpperCase()
    const userFilterValue =
      selectedAssigneeId &&
      selectedAssigneeId !== 'all' &&
      selectedAssigneeId !== 'assigned' &&
      selectedAssigneeId !== 'unassigned'
        ? selectedAssigneeId
        : undefined

    const allRaw: any[] = []
    let currentPage = 0

    while (currentPage < MAX_PAGES) {
      let chunk: any[] = []
      let totalPages = 0

      if (useRowsEndpoint) {
        const params = {
          page: currentPage,
          size: PAGE_SIZE,
          searchParam: debouncedSearch.trim() || undefined,
          statusFilter: statusValue,
          userFilter: userFilterValue,
          startDate: dateFrom || undefined,
          endDate: dateTo || undefined,
          isFollowUp: followUpFilter || undefined,
        }
        const res = useSlimList
          ? await getCustomerList(params)
          : await getDepartmentCustomerRows({ ...params, compatible: true })
        chunk = Array.isArray(res?.customers) ? res.customers : []
        totalPages = res?.totalPage ?? 0
      } else if (isOnboardingDept) {
        const res = await getOnboardingCustomers({
          page: currentPage,
          size: PAGE_SIZE,
          searchParam: debouncedSearch.trim() || undefined,
          startDate: dateFrom || undefined,
          endDate: dateTo || undefined,
          completionStartDate: completedFrom || undefined,
          completionEndDate: completedTo || undefined,
          status: statusValue,
          filteredUser: userFilterValue,
          isFollowUp: followUpFilter || undefined,
        })
        chunk = Array.isArray(res?.customers) ? res.customers : []
        totalPages = res?.totalPage ?? 0
      } else {
        return filteredCustomers.map((c) => {
          const assigned = assignees.find((a) => a.id === c.assigneeId)?.name || ''
          return {
            Business: c.businessName || '',
            'Contact Name': c.contactName || '',
            Email: c.email || '',
            Phone: c.phone || '',
            Status: c.status || '',
            'Assigned To': assigned,
            Created: c.createdAt || c.contactDate || '',
            Completed: c.onboardingCompletedAt || '',
            'Internal Remark': c.remark || '',
          }
        })
      }

      allRaw.push(...chunk)
      if (chunk.length < PAGE_SIZE) break
      if (totalPages > 0 && currentPage + 1 >= totalPages) break
      currentPage += 1
    }

    return allRaw.map((c) => {
      const assignedId = String(
        c.assignedUserId ?? c.assignedTo ?? c.assigneeId ?? '',
      )
      const assigned =
        c.assignedUserName ||
        c.assignedUserEmail ||
        assignees.find((a) => a.id === assignedId)?.name ||
        ''
      const remark = getLatestInternalRemark(c.internalRemark ?? c.internalRemarks ?? c.remark)
      return {
        Business: c.businessName || c.companyName || c.name || '',
        'Contact Name': c.ownerName || c.contactName || c.customerName || '',
        Email: c.email || '',
        Phone: c.phoneNumber || c.phone || c.mobile || '',
        Status: c.status || c.mainStatus || c.onboardingStatus || '',
        'Assigned To': assigned,
        Created: c.createdAt || c.createdDate || '',
        Completed: c.onboardingCompletedAt || c.completedAt || '',
        'Internal Remark': remark || '',
      }
    })
  }

  function handleConfirmRoundRobin() {
    setRoundRobinError(null)
    roundRobinMutation.mutate(!roundRobinEnabled, {
      onSuccess: () => {
        setRoundRobinDialogOpen(false)
      },
      onError: (err: unknown) => {
        setRoundRobinError(
          err instanceof Error ? err.message : 'Failed to update round robin status',
        )
      },
    })
  }

  return (
    <>
      <CustomersListFilters
        activeTab={activeTab}
        onTabChange={handleTabChange}
        tabCounts={tabCounts}
        countsLoading={countsLoading}
        searchSlot={
          <CustomersListSearchBar
            value={search}
            onChange={handleSearchChange}
          />
        }
        actionsSlot={
          canExportCustomers || canUploadOnboardingCustomers || showRoundRobinToggle ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {canExportCustomers ? (
                <ExportDropdownButton
                  iconOnly
                  getRows={getVisibleExportRows}
                  rowCount={activeCustomerQuery.data?.totalElements || filteredCustomers.length}
                  filename={`${resolvedDept || 'department'}-customers`}
                  title={`${resolvedDept ? resolvedDept.replace(/_/g, ' ') : 'Department'} Customer List`}
                />
              ) : null}
              {canUploadOnboardingCustomers ? (
                <button
                  type="button"
                  className="cl-filter-btn"
                  title="Upload customers"
                  aria-label="Upload customers"
                  onClick={() => setUploadModalOpen(true)}
                >
                  <Upload size={16} strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : null}
              {showRoundRobinToggle ? (
                <button
                  type="button"
                  className={`cl-filter-btn${roundRobinEnabled ? ' is-open' : ''}`}
                  title={roundRobinEnabled ? 'Disable round robin assignment' : 'Enable round robin assignment'}
                  onClick={() => {
                    setRoundRobinError(null)
                    setRoundRobinDialogOpen(true)
                  }}
                  disabled={roundRobinQuery.isPending}
                >
                  Round Robin: {roundRobinQuery.isPending ? '...' : roundRobinEnabled ? 'ON' : 'OFF'}
                </button>
              ) : null}
            </div>
          ) : undefined
        }
        assignees={assignees}
        selectedAssigneeId={selectedAssigneeId}
        onAssigneeChange={handleAssigneeChange}
        followUpFilter={followUpFilter}
        onFollowUpChange={(val: 0 | 1 | 2) => {
          setFollowUpFilter(val)
          setPage(0)
        }}
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateChange={handleDateChange}
        {...(isOnboardingDept
          ? { completedFrom, completedTo, onCompletedChange: handleCompletedChange }
          : {})}
        onReset={handleResetFilters}
      />

      <div
        className={`transition-opacity${
          activeCustomerQuery.isFetching && !isCustomersLoading ? ' opacity-60 pointer-events-none' : ''
        }`}
        aria-busy={activeCustomerQuery.isFetching}
      >
        <CustomersList
          customers={filteredCustomers}
          isLoading={isCustomersLoading}
          assignees={assignees}
          canEdit={canEdit}
          showStatus={isStatusVisible}
          canEditStatus={canEditStatus}
          showAssignTo={isAssignToVisible}
          canEditAssignTo={canEditAssignTo}
          showRemark={isRemarkVisible}
          canEditRemark={!isHead && canEditRemark}
          showContact={isContactVisible}
          canEditContact={canEditContact}
          showBusiness={isBusinessVisible}
          showUpdated={false}
          showServiceType={useRowsEndpoint && isServiceTypeVisible}
          isGoogle={isGoogle}
          isDepartmentUser={isDeptUser}
          isSupport={isSupport}
          isDepartmentHead={isHead}
          deliveryCompletionMap={deliveryCompletionMap}
          deliveryStatusMap={deliveryStatusMap}
          onOpenDeliveryConfirmation={(cust) => handleOpenDeliveryConfirmation(cust)}
          onOpenDeliveryHistory={(cust) => setDeliveryHistoryCustomer(cust)}
          onOpenServiceFlow={(cust, subName) => {
            if (currentDepartment === 'BILLING_DEPARTMENT') {
              setSelectedCustomer(cust)
              setModalTab('bill-upload')
              return
            }
            setServiceFlowCustomer(cust)
            setSelectedSubServiceName(subName)
          }}
          onOpenServiceTags={(cust) => setServiceTagsCustomer(cust)}
          onOpenGoogleInfo={(cust) => setGoogleInfoCustomer(cust)}
          onOpenDetail={(cust, tab) => {
            setSelectedCustomer(cust)
            setModalTab(tab)
          }}
          onOpenDuplicate={(cust) => {
            setSelectedCustomer(cust)
            setModalTab('duplicates')
          }}
          onStatusChange={(id, status) => handleStatusChange(id, status)}
          onCallCustomer={handleCallCustomer}
          callingCustomerId={callingCustomerId}
          onSendAcknowledgement={setConfirmingCustomer}
          onAssigneeChange={handleAssignUser}
          onRemarkChange={(id, remark) => {
            if (isHead) {
              notify.error('Department Head cannot add or update internal remarks.')
              return
            }
            if (!canEditRemark) {
              notify.error("You don't have permission to update internal remarks.")
              return
            }
            patchCustomer(id, { remark })
          }}
        />
      </div>

      {/* Table Pagination */}
      <TablePagination
        page={page}
        pageSize={size}
        totalResults={(() => {
          const apiTotal = activeCustomerQuery.data?.totalElements
          if (typeof apiTotal === 'number') return apiTotal
          const activeCount =
            activeTab === 'all'
              ? tabCounts.all
              : activeTab === 'in-progress'
                ? tabCounts.inProgress
                : tabCounts[activeTab]
          return typeof activeCount === 'number'
            ? activeCount
            : filteredCustomers.length
        })()}
        onPageChange={(newPage) => setPage(newPage)}
        onPageSizeChange={(newSize) => {
          setSize(newSize)
          setPage(0)
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        disabled={activeCustomerQuery.isFetching}
      />

      <CustomersListModal
        customer={selectedCustomer}
        assignees={assignees}
        showStatus={isStatusVisible}
        showAssignTo={isAssignToVisible}
        canEditRemark={canEditRemark}
        departmentType={currentDepartment}
        initialTab={modalTab}
        onCall={canEditContact ? handleCallCustomer : undefined}
        isCalling={callingCustomerId === selectedCustomer?.id}
        onOpenFullPage={(cust) => {
          const isDup = Boolean(
            cust.hasDuplicateCustomer ||
            (cust.duplicateCount ?? 0) > 0 ||
            (cust as any).isLinkedBusiness ||
            (cust as any).parentCustomerId,
          )
          const url = getCustomerFormUrl(cust.phone, isDup, cust.id)
          if (url) window.open(url, '_blank')
        }}
        onBillUploaded={() => activeCustomerQuery.refetch()}
        onClose={() => {
          setSelectedCustomer(null)
          setModalTab(undefined)
        }}
      />

      <ServiceFlowModal
        customer={serviceFlowCustomer}
        isOpen={Boolean(serviceFlowCustomer)}
        onClose={() => {
          setServiceFlowCustomer(null)
          setSelectedSubServiceName(undefined)
        }}
        isEditable={canEditServiceType}
        departmentType={currentDepartment}
        initialSubServiceName={selectedSubServiceName}
        onStepsUpdated={(steps, subName) => {
          if (!subName || steps.length === 0) return
          const done = steps.filter((s) => s.status.toUpperCase() === 'COMPLETED').length
          const newStatus =
            done === steps.length ? 'PENDING_CUSTOMER_ACK' : done > 0 ? 'IN_PROGRESS' : 'PENDING'
          updateCachedSubServiceStatus(newStatus, subName)
        }}
        onSubServiceStatusUpdated={(newStatus, subName) => {
          updateCachedSubServiceStatus(newStatus, subName)
        }}
      />

      <ServiceTagsModal
        isOpen={Boolean(serviceTagsCustomer)}
        // Live row from the list, so a refresh / tag update shows the new tags.
        customer={
          (serviceTagsCustomer &&
            onboardingCustomers.find((c) => c.id === serviceTagsCustomer.id)) ||
          serviceTagsCustomer
        }
        serviceType={serviceTagsCustomer?.serviceType || (isGoogle ? 'GOOGLE' : undefined)}
        readOnly={isHead}
        onClose={() => setServiceTagsCustomer(null)}
        onRefresh={() => activeCustomerQuery.refetch()}
        isRefreshing={activeCustomerQuery.isFetching}
        onTagsUpdated={(updatedTags) => {
          if (!updatedTags || !serviceTagsCustomer) return
          const targetId = String(serviceTagsCustomer.id)

          setServiceTagsCustomer((prev) =>
            prev && String(prev.id) === targetId ? { ...prev, serviceTags: updatedTags } : prev,
          )

          const updateTagsInCache = (oldData: any) => {
            if (!oldData) return oldData
            const listKey = Array.isArray(oldData.data)
              ? 'data'
              : Array.isArray(oldData.customers)
                ? 'customers'
                : Array.isArray(oldData.content)
                  ? 'content'
                  : null
            if (!listKey) return oldData

            return {
              ...oldData,
              [listKey]: oldData[listKey].map((row: any) => {
                const rowId = String(row?.customerId ?? row?.id ?? '')
                if (rowId !== targetId) return row
                return {
                  ...row,
                  serviceTags: updatedTags,
                }
              }),
            }
          }

          queryClient.setQueriesData({ queryKey: ['customer-list'] }, updateTagsInCache)
          queryClient.setQueriesData({ queryKey: ['department-customer-rows'] }, updateTagsInCache)
          queryClient.setQueriesData({ queryKey: ['onboarding-customers-list'] }, updateTagsInCache)
          queryClient.setQueriesData({ queryKey: ['departmentCustomers'] }, updateTagsInCache)
        }}
      />

      <GoogleInfoModal
        customer={googleInfoCustomer}
        isOpen={Boolean(googleInfoCustomer)}
        onClose={() => setGoogleInfoCustomer(null)}
      />

      {deliveryModalCustomer && (
        <DeliveryConfirmationModal
          open={Boolean(deliveryModalCustomer)}
          customerId={deliveryModalCustomer.customer.id}
          customerName={
            deliveryModalCustomer.customer.businessName ||
            deliveryModalCustomer.customer.contactName ||
            'Customer'
          }
          initialData={deliveryModalCustomer.initialData}
          readOnly={isHead}
          onClose={() => setDeliveryModalCustomer(null)}
          onSubmitted={() => {
            // Saved even though neither message went out: show this customer's new percentage.
            void refreshDeliveryFor(deliveryModalCustomer.customer.id)
          }}
          onSuccess={async (result) => {
            setDeliveryStatusMap((prev) => ({
              ...prev,
              [deliveryModalCustomer.customer.id]: true,
            }))
            await refreshDeliveryFor(deliveryModalCustomer.customer.id)
            setToast({
              type: 'success',
              title: 'Delivery Confirmation',
              message: result.message || 'Delivery confirmation sent successfully.',
            })
          }}
        />
      )}

      {deliveryHistoryCustomer && (
        <ServiceDeliveryHistoryModal
          open={Boolean(deliveryHistoryCustomer)}
          customerId={deliveryHistoryCustomer.id}
          customerName={
            deliveryHistoryCustomer.businessName ||
            deliveryHistoryCustomer.contactName ||
            'Customer'
          }
          onClose={() => setDeliveryHistoryCustomer(null)}
          onHistoryLoaded={(cId, pct, isDeliv) => {
            if (pct !== null) {
              setDeliveryCompletionMap((prev) => (prev[cId] === pct ? prev : { ...prev, [cId]: pct }))
            }
            setDeliveryStatusMap((prev) => (prev[cId] === isDeliv ? prev : { ...prev, [cId]: isDeliv }))
          }}
        />
      )}

      {/* Sub-Service Validation / Acknowledgment Modal */}
      <SubServiceValidationModal
        open={Boolean(validationModal?.open)}
        type={validationModal?.type || 'incomplete'}
        message={validationModal?.message || 'Please complete subservice'}
        detail={validationModal?.detail}
        subServices={validationModal?.subServices}
        onClose={() => setValidationModal(null)}
        onOpenSubServices={
          validationModal?.customer
            ? () => {
                const targetCustomer = validationModal.customer!
                setServiceFlowCustomer(targetCustomer)
                setSelectedSubServiceName(undefined)
              }
            : undefined
        }
      />

      <OnboardingConfirmationModal
        open={Boolean(confirmingCustomer)}
        customer={confirmingCustomer}
        onClose={() => setConfirmingCustomer(null)}
        onSuccess={(confirmationLink) => {
          setConfirmingCustomer(null)
          setToast({
            type: 'success',
            message: confirmationLink
              ? 'Acknowledgement link generated & email queued successfully'
              : 'Acknowledgement sent successfully',
          })
        }}
      />

      {canUploadOnboardingCustomers && (
        <OnboardingCustomerUploadModal
          open={uploadModalOpen}
          onClose={() => setUploadModalOpen(false)}
          onUploaded={(msg) => {
            setToast({ type: 'success', message: msg })
            void onboardingApiQuery.refetch()
            void customersQuery.refetch()
          }}
        />
      )}

      <ConfirmDialog
        open={roundRobinDialogOpen}
        title={roundRobinEnabled ? 'Disable Round Robin' : 'Enable Round Robin'}
        message={
          roundRobinEnabled
            ? 'Stop automatic customer distribution among your team members?'
            : 'Automatically distribute customers evenly among your team members?'
        }
        confirmLabel={roundRobinEnabled ? 'Disable' : 'Enable'}
        isLoading={roundRobinMutation.isPending}
        error={roundRobinError ?? undefined}
        onClose={() => setRoundRobinDialogOpen(false)}
        onConfirm={handleConfirmRoundRobin}
      />

    </>
  )
}

