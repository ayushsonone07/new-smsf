import { useState, useEffect, useMemo, useRef, type ChangeEvent } from 'react'
import { Eye, EyeOff, Info } from 'lucide-react'
import { formatApiDate, formatIfDate } from '../../../utils/displayDate'
import { outcomeLabel } from '../../../features/departments/pages/airtel/CallCheck'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, type Variants } from 'framer-motion'
import { useIsFetching, useQuery, type Query } from '@tanstack/react-query'
import './CustomersList.css'
import { getSession } from '../../../app/auth/session'
import { useQueryClient } from '@tanstack/react-query'
import { updateCustomer } from '../../../api/customers.api'
import {
  extractBillingCustomers,
  fetchBillingCustomers,
  getBillingInformation,
  getBillingInvoice,
  updateBillingInvoice,
  uploadCustomerBill,
  type BillingCustomer,
} from '../../../api/billing.api'
import { Button } from '../../ui/Button'
import { Icon } from '../shared/Icon'
import { CustomerPurchaseCard } from './CustomerPurchaseCard'
import { RefreshButton } from '../../ui/RefreshButton'
import { getDuplicateCustomerSummaries } from '../../../api/department-users.api'
import { getCustomerFormUrl } from '../../../utils/urlEncryption'
import { CustomerUpdateRequestsCard } from './CustomerUpdateRequestsCard'
import { useCustomerDrawerDetails } from '../../../features/departments/hooks/useCustomerDrawerDetails'
import type {
  OnboardingCustomer,
  OnboardingAssignee,
  OnboardingStatus,
} from './CustomersList'
import type {
  CustomerExportFormat,
  CustomerProfileDetails,
  CustomerRemark,
  CustomerServiceRow,
} from '../../../api/customer-drawer.api'
import {
  addClientRemark,
  addCustomerService,
  deleteCustomerService,
  downloadCustomerExport,
} from '../../../api/customer-drawer.api'
import {
  CUSTOMER_ACTIVITY_EVENT,
  getCustomerActivities,
  type CustomerActivityEvent,
} from '../../../utils/customerActivity'
import { getRecurringTimeline } from '../../../api/history.api'
import { notifyBillGenerated } from '../../../api/notification-factory'
import { getDepartmentServiceStatuses } from '../../../api/departments.api'
import { getAdminServices } from '../../../api/admin-services.api'
import {
  useAirtelCallCooldown,
  getCustomerDepartmentCalls,
  type AirtelCallSummary,
} from '../../../api/airtel.api'

export interface CustomersListModalProps {
  customer: OnboardingCustomer | null
  assignees: OnboardingAssignee[]
  showStatus?: boolean
  showAssignTo?: boolean
  canEditRemark?: boolean
  departmentType?: string
  onClose: () => void
  /** Optional: when passed, a "Full page" button appears in Personal information */
  onOpenFullPage?: (customer: OnboardingCustomer) => void
  onBillUploaded?: () => void | Promise<unknown>
  initialTab?: DrawerTab
  /** Fetch only the common customer profile endpoint (used by superadmin). */
  profileOnly?: boolean
  requestUsername?: string
  /** Optional: when passed, a "Call" button appears in the header. */
  onCall?: (customer: OnboardingCustomer) => void
  isCalling?: boolean
}

interface DrawerDepartmentServiceItem {
  name: string
  status?: OnboardingStatus
  row?: CustomerServiceRow
  departmentType?: string
  serviceType?: string
}

type DrawerTab =
  | 'overview'
  | 'duplicates'
  | 'deliverables'
  | 'business-form'
  | 'bill-upload'
  | 'remarks'
  | 'activity'
  | 'recurring'

const STATUS_LABEL: Record<OnboardingStatus, string> = {
  pending: 'Pending',
  'in-progress': 'In progress',
  completed: 'Completed',
}

const SERVICE_DOT_COLORS = [
  '#5f6f84',
  '#2563eb',
  '#0e7490',
  '#4338ca',
  '#60a5fa',
  '#2563eb',
  '#0891b2',
]

function normalizeServiceStatusKey(value: string): string {
  return value
    .toUpperCase()
    .replace(/_(DEPARTMENT|SERVICE)$/g, '')
    .replace(/[^A-Z0-9]/g, '')
}

const PROFILE_FIELD_GROUPS: {
  title: string
  keys: (keyof CustomerProfileDetails)[]
}[] = [
  {
    title: 'Customer & package',
    keys: [
      'ownerName',
      'businessName',
      'email',
      'phone',
      'additionalNumber',
      'plan',
      'isWebinarClient',
      'source',
      'leadType',
    ],
  },
  {
    title: 'Business information',
    keys: [
      'brandName',
      'businessCategory',
      'businessType',
      'customBusinessType',
      'yearStarted',
      'happyCustomers',
      'simpleDescription',
      'workingHours',
      'certifications',
      'partnerBrands',
    ],
  },
  {
    title: 'Address & location',
    keys: [
      'address',
      'area',
      'city',
      'state',
      'zipCode',
      'country',
      'billingAddress',
      'locationKeywords',
    ],
  },
  {
    title: 'Website & online presence',
    keys: [
      'websiteLink',
      'domain',
      'domainStatus',
      'selectedWebsiteTheme',
      'gmbProfileLink',
      'logoLink',
      'imagesLink',
      'socialLinks',
      'websiteSeoKeywords',
      'googleReviewLink',
    ],
  },
  {
    title: 'Marketing & preferences',
    keys: [
      'tonePreference',
      'targetAudience',
      'tagline',
      'month',
      'year',
      'campaignTheme',
      'topProducts',
      'topProblems',
      'topBenefits',
      'monthlyOffer',
      'festiveOffer',
      'mainGoal',
      'appointmentMethod',
      'testimonials',
      'disclaimer',
    ],
  },
  {
    title: 'Links & chatbot',
    keys: [
      'bookingLink',
      'paymentLink',
      'appointmentLink',
      'aiChatbotEmail',
      'aiChatbotLink',
      'faqs',
      'offers',
      'pricing',
      'additionalInstructions',
      'remarks',
    ],
  },
  {
    title: 'Payment & dates',
    keys: [
      'dateOfPayment',
      'paymentLinkSS',
      'generatedBillInfo',
      'amountPaid',
      'amountPending',
      'paymentId',
      'serviceExpiration',
      'lastUpdatedAt',
    ],
  },
]

const FORM_ICON =
  'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h6'
const EXTERNAL_ICON =
  'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'
const HOURGLASS_ICON =
  'M6 2h12M6 22h12M7 2v4a5 5 0 0 0 2 4l3 2-3 2a5 5 0 0 0-2 4v4m10-20v4a5 5 0 0 1-2 4l-3 2 3 2a5 5 0 0 1 2 4v4'

/** Department that is allowed to upload generated bills. */
const BILL_UPLOAD_DEPARTMENT = 'BILLING_DEPARTMENT'

// Query keys owned by useCustomerDrawerDetails (overview / remarks / deliverables /
// activity tabs). The drawer's refresh icon re-requests only these for those tabs.
const DRAWER_DETAIL_QUERY_KEYS = new Set([
  'customer-drawer-profile',
  'customer-drawer-review-replies',
  'customer-drawer-remarks',
  'customer-drawer-internal-remarks',
  'customer-drawer-superadmin-remarks',
  'customer-drawer-rows',
])

function isDrawerDetailQuery(query: Query) {
  return DRAWER_DETAIL_QUERY_KEYS.has(String(query.queryKey[0]))
}

/** Editable invoice draft seeded from a billing record. */
function invoiceDraftFromBilling(record: BillingCustomer) {
  const details = getBillingInvoice(record)
  return {
    invoiceNo: details.invoiceNo || `INV-${record.id}`,
    date: details.invoiceDate.slice(0, 10),
    amount: details.invoiceAmount,
    status: details.status,
    billingLink: details.billingLink,
  }
}
const BILL_FILE_ACCEPT = '.pdf,.doc,.docx,image/*,video/*'

const overlayVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2 } },
}

const drawerVariants: Variants = {
  hidden: { x: '100%' },
  visible: {
    x: 0,
    transition: { type: 'spring', stiffness: 300, damping: 32, mass: 0.9 },
  },
}

const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22 } },
}

/** Shows "—" for empty values */
function show(value?: string) {
  return value && value.trim() ? value : '—'
}

/** Formats a number-ish value as Indian rupees, or returns "—" when empty. */
function formatCurrency(value: unknown) {
  if (value === undefined || value === null || value === '') return '—'
  const amount = Number(String(value).replace(/[^0-9.-]/g, ''))
  if (!Number.isFinite(amount)) return String(value)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function Field({
  label,
  value,
  full = false,
  children,
}: {
  label: string
  value?: React.ReactNode
  full?: boolean
  children?: React.ReactNode
}) {
  return (
    <div className={`cl-drawer__field${full ? ' cl-drawer__field--full' : ''}`}>
      <div className="cl-drawer__field-label">{label}</div>
      <div className="cl-drawer__field-value">
        {children ?? (typeof value === 'string' ? show(value) : (value ?? '—'))}
      </div>
    </div>
  )
}

/**
 * Customer Onboarding detail drawer.
 * Takes 40% of the screen width on desktop, 60% on tablet and the full
 * width on phones. Customer details are loaded when the drawer is opened.
 */
export function CustomersListModal({
  customer,
  assignees,
  showStatus: _showStatus = true,
  showAssignTo = true,
  canEditRemark = true,
  departmentType = 'ONBOARDING_DEPARTMENT',
  onClose,
  onOpenFullPage,
  onBillUploaded,
  initialTab,
  profileOnly = false,
  requestUsername,
  onCall,
  isCalling = false,
}: CustomersListModalProps) {
  const callCooldownSeconds = useAirtelCallCooldown()
  // Billing department opens straight to the Bill Upload tab.
  const defaultDrawerTab: DrawerTab =
    initialTab ??
    (departmentType === BILL_UPLOAD_DEPARTMENT ? 'bill-upload' : 'overview')
  const [activeTab, setActiveTab] = useState<DrawerTab>(defaultDrawerTab)
  const [closing, setClosing] = useState(false)
  const [activeCustomer, setActiveCustomer] = useState<OnboardingCustomer | null>(customer)
  const [isAddingRemark, setIsAddingRemark] = useState(false)
  const [isAddingClientRemark, setIsAddingClientRemark] = useState(false)
  const [editingRemark, setEditingRemark] = useState<string | null>(null)
  const [editingRemarkText, setEditingRemarkText] = useState('')
  const [isSavingRemark, setIsSavingRemark] = useState(false)
  const [editingClientRemark, setEditingClientRemark] = useState<string | null>(null)
  const [editingClientRemarkText, setEditingClientRemarkText] = useState('')
  const [isSavingClientRemark, setIsSavingClientRemark] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [exportingFormat, setExportingFormat] = useState<CustomerExportFormat | null>(null)
  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const [exportError, setExportError] = useState('')
  const [billFile, setBillFile] = useState<File | null>(null)
  const [billUploading, setBillUploading] = useState(false)
  const [billError, setBillError] = useState('')
  const [billSuccess, setBillSuccess] = useState('')
  const [invoice, setInvoice] = useState({
    invoiceNo: '',
    date: '',
    amount: '',
    status: 'PENDING' as string,
    billingLink: '',
  })
  const [invoiceSaving, setInvoiceSaving] = useState(false)
  const [invoiceError, setInvoiceError] = useState('')
  const [invoiceSuccess, setInvoiceSuccess] = useState('')
  const [servicePendingDelete, setServicePendingDelete] =
    useState<DrawerDepartmentServiceItem | null>(null)
  const [deleteServiceConfirmation, setDeleteServiceConfirmation] = useState('')
  const [deleteServiceError, setDeleteServiceError] = useState('')
  const [isDeletingService, setIsDeletingService] = useState(false)
  const [deletedServiceKeys, setDeletedServiceKeys] = useState<string[]>([])
  const [showAddService, setShowAddService] = useState(false)
  const [serviceToAdd, setServiceToAdd] = useState('')
  const [serviceExpirationDate, setServiceExpirationDate] = useState('')
  const [addServiceError, setAddServiceError] = useState('')
  const [addServiceSuccess, setAddServiceSuccess] = useState('')
  const [isAddingService, setIsAddingService] = useState(false)
  const [invoiceDraftId, setInvoiceDraftId] = useState<number | null>(null)
  const billInputRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()
  const sessionUser = getSession()?.user as any
  const sessionUserRole = ((sessionUser?.role as string) || '').toUpperCase()
  const isSuperAdmin = sessionUserRole === 'ADMIN' || sessionUserRole === 'SUPERADMIN'
  const adminServiceCatalog = useQuery({
    queryKey: ['admin-services'],
    queryFn: getAdminServices,
    enabled: Boolean(customer && isSuperAdmin && showAddService),
  })
  const departmentServiceStatusesQuery = useQuery({
    queryKey: ['department-service-statuses'],
    queryFn: getDepartmentServiceStatuses,
    staleTime: 30_000,
    enabled: Boolean(customer),
  })

  const currentPath = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : ''
  const isUserPath =
    currentPath.includes('departmentuser') ||
    currentPath.includes('/google-user') ||
    currentPath.includes('/onboarding-user') ||
    currentPath.includes('/user/') ||
    currentPath.endsWith('/user') ||
    currentPath.includes('/users')

  const isDeptUser =
    sessionUserRole === 'USER' ||
    sessionUserRole === 'DEPARTMENT_USER' ||
    sessionUser?.isHead === false ||
    isUserPath

  const isHeadPath = !isUserPath && (
    currentPath.startsWith('/onboarding-dashboard-head') ||
    currentPath.startsWith('/google-head') ||
    currentPath.includes('/head')
  )

  const isHead = !isSuperAdmin && !isDeptUser && Boolean(
    sessionUser?.isHead === true ||
    sessionUserRole === 'HEAD' ||
    sessionUserRole === 'DEPARTMENT_HEAD' ||
    (!isSuperAdmin && !['USER', 'DEPARTMENT_USER', 'CUSTOMER'].includes(sessionUserRole)) ||
    (typeof window !== 'undefined' && (
      window.location.pathname.includes('/head') ||
      /^\/[a-z0-9_]+-head(\/|$)/i.test(window.location.pathname) ||
      window.location.pathname.startsWith('/google-head')
    ))
  )

  const showBillUploadTab = departmentType === BILL_UPLOAD_DEPARTMENT

  const current = activeCustomer ?? customer
  const apiDetails = useCustomerDrawerDetails(current, {
    profileOnly,
    departmentType,
    requestUsername,
  })
  const numericCustomerId = Number(current?.id)
  const customerCallsQuery = useQuery({
    queryKey: ['customer-department-calls', numericCustomerId, departmentType],
    queryFn: () => getCustomerDepartmentCalls(numericCustomerId, departmentType, 0, 50),
    enabled: Number.isInteger(numericCustomerId) && numericCustomerId > 0,
  })

  useEffect(() => {
    setServicePendingDelete(null)
    setDeleteServiceConfirmation('')
    setDeleteServiceError('')
    setDeletedServiceKeys([])
    setShowAddService(false)
    setServiceToAdd('')
    setServiceExpirationDate('')
    setAddServiceError('')
    setAddServiceSuccess('')
  }, [current?.id])

  const isCreatedIn2025 = useMemo(() => {
    const rawCreated =
      (current as any)?.createdAt ||
      (apiDetails.profile as any)?.createdAt ||
      apiDetails.serviceRows[0]?.createdAt
    if (rawCreated) {
      const d = new Date(rawCreated)
      if (!isNaN(d.getTime()) && d.getFullYear() <= 2025) return true
      if (String(rawCreated).includes('2025')) return true
    }
    const remark = apiDetails.serviceRows[0]?.internalRemark || ''
    if (remark.includes('created at 2025') || remark.includes('created in 2025')) return true
    const status = apiDetails.serviceRows[0]?.status || ''
    if (status.includes('2025')) return true
    if (apiDetails.errors.some((e) => e.includes('2025'))) return true
    return false
  }, [current, apiDetails.profile, apiDetails.serviceRows, apiDetails.errors])
  const [localActivities, setLocalActivities] = useState<CustomerActivityEvent[]>([])
  const [updatesFilter, setUpdatesFilter] = useState<
    'all' | 'status' | 'email' | 'remark' | 'call' | 'registration'
  >('all')
  const recurringCustomerId = Number(current?.id)

  const recurringQuery = useQuery({
    queryKey: ['customer-recurring-timeline', current?.id, departmentType],
    queryFn: () =>
      getRecurringTimeline(recurringCustomerId, departmentType || ''),
    enabled:
      Boolean(customer && departmentType && Number.isFinite(recurringCustomerId)) &&
      activeTab === 'recurring',
    staleTime: 15_000,
  })

  useEffect(() => {
    const refreshActivities = () => {
      setLocalActivities(getCustomerActivities(current?.id, current?.phone))
    }
    refreshActivities()
    window.addEventListener(CUSTOMER_ACTIVITY_EVENT, refreshActivities)
    return () => window.removeEventListener(CUSTOMER_ACTIVITY_EVENT, refreshActivities)
  }, [current?.id, current?.phone])

  const [prevCustomerId, setPrevCustomerId] = useState(customer?.id)
  if (customer?.id !== prevCustomerId) {
    setPrevCustomerId(customer?.id)
    setActiveCustomer(customer)
    setActiveTab(defaultDrawerTab)
    setClosing(false)
    setBillFile(null)
    setBillError('')
    setBillSuccess('')
    setInvoiceError('')
    setInvoiceSuccess('')
    setInvoiceDraftId(null)
  }

  // Clear the native file input whenever the drawer switches customers,
  // since its value is uncontrolled and cannot be reset during render.
  useEffect(() => {
    if (billInputRef.current) billInputRef.current.value = ''
  }, [customer?.id])

  useEffect(() => {
    setActiveCustomer((previous) => {
      if (previous?.id === customer?.id) return previous
      return customer
    })
  }, [customer?.id])

  function startClose() {
    setClosing(true)
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false)
      }
    }
    if (showExportMenu) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showExportMenu])

  async function handleExport(targetFormat: CustomerExportFormat) {
    const customerId = Number(current?.id)
    if (!Number.isInteger(customerId) || customerId <= 0 || isExporting) return
    setExportError('')
    setIsExporting(true)
    setExportingFormat(targetFormat)
    setShowExportMenu(false)
    try {
      await downloadCustomerExport(customerId, targetFormat)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export customer.')
    } finally {
      setIsExporting(false)
      setExportingFormat(null)
    }
  }

  async function saveRemarkEdit() {
    if (isHead) {
      alert('Department Head cannot add or edit internal remarks.')
      return
    }
    if (!canEditRemark || !current?.id || !editingRemarkText.trim() || isSavingRemark) return
    setIsSavingRemark(true)
    try {
      await updateCustomer(current.id, { remark: editingRemarkText.trim(), remarkType: 'INTERNAL', departmentType, serviceType: departmentType === 'AUTOMATION_DEPARTMENT' ? 'AUTOMATION' : departmentType === 'WEBSITE_DEPARTMENT' ? 'WEBSITE' : undefined })
      await queryClient.invalidateQueries({ queryKey: ['customer-drawer-internal-remarks'] })
      await queryClient.invalidateQueries({ queryKey: ['customer-drawer-remarks'] })
      await queryClient.invalidateQueries({ queryKey: ['customer-drawer-details'] })
      setEditingRemark(null)
    } catch (error) {
      console.error('Failed to update remark', error); alert(error instanceof Error ? error.message : 'Failed to update remark');
    } finally {
      setIsSavingRemark(false)
    }
  }

  async function saveClientRemarkEdit() {
    if (isHead) {
      alert('Department Head cannot add or edit client remarks.')
      return
    }
    if (!current?.id || !editingClientRemarkText.trim() || isSavingClientRemark) return
    setIsSavingClientRemark(true)
    try {
      await addClientRemark(current.id, editingClientRemarkText.trim(), departmentType)
      await queryClient.invalidateQueries({ queryKey: ['customer-drawer-review-replies'] })
      await queryClient.invalidateQueries({ queryKey: ['customer-drawer-remarks'] })
      await queryClient.invalidateQueries({ queryKey: ['customer-drawer-details'] })
      setEditingClientRemark(null)
    } catch (error) {
      console.error('Failed to update client remark', error); alert(error instanceof Error ? error.message : 'Failed to update client remark');
    } finally {
      setIsSavingClientRemark(false)
    }
  }

  // Close on Escape key
  useEffect(() => {
    if (!customer) return

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (servicePendingDelete && !isDeletingService) {
        setServicePendingDelete(null)
        setDeleteServiceConfirmation('')
        setDeleteServiceError('')
        return
      }
      if (!servicePendingDelete) startClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [customer, onClose, servicePendingDelete, isDeletingService])

  const duplicatesQuery = useQuery({
    queryKey: ['duplicate-customer-summaries', customer?.id ?? 0, departmentType],
    queryFn: () => getDuplicateCustomerSummaries(customer?.id ?? 0, departmentType),
    enabled: Boolean(customer?.id),
    staleTime: 60_000,
  })

  const isDrawerDetailsFetching = useIsFetching({ predicate: isDrawerDetailQuery }) > 0

  const duplicateItems = useMemo(() => {
    const fromApi = duplicatesQuery.data ?? []
    if (fromApi.length > 0) return fromApi
    return customer?.duplicateCustomers ?? []
  }, [duplicatesQuery.data, customer?.duplicateCustomers])

  // Billing lookup key — the backend searches billing customers by owner name,
  // business name, phone number or email.
  const billingSearch = useMemo(() => {
    const phone = (apiDetails.profile?.phone || current?.phone || '').trim()
    const email = (apiDetails.profile?.email || current?.email || '').trim()
    return phone || email
  }, [
    apiDetails.profile?.phone,
    apiDetails.profile?.email,
    current?.phone,
    current?.email,
  ])

  // Billing data is only fetched once the Bill Upload tab is opened.
  const billingQuery = useQuery({
    queryKey: ['customer-drawer-billing', billingSearch],
    queryFn: () =>
      fetchBillingCustomers({ page: 0, size: 10, searchParam: billingSearch }),
    enabled:
      showBillUploadTab && activeTab === 'bill-upload' && billingSearch.length > 0,
    staleTime: 15_000,
  })

  // Match the returned billing record to the opened customer by id, phone or email.
  const billingCustomer = useMemo<BillingCustomer | null>(() => {
    const list = extractBillingCustomers(billingQuery.data)
    if (list.length === 0) return null

    const targetId = String(current?.id ?? '')
    const byId = list.find((item) => String(item.id) === targetId)
    if (byId) return byId

    const digits = (value?: string | null) => (value || '').replace(/\D/g, '')
    const targetPhone = digits(apiDetails.profile?.phone || current?.phone)
    const targetEmail = (apiDetails.profile?.email || current?.email || '')
      .trim()
      .toLowerCase()

    return (
      list.find((item) => {
        const phone = digits(item.phoneNumber) || digits(item.phone as string)
        const email = String(item.email ?? '').trim().toLowerCase()
        return (
          (targetPhone.length > 0 && phone === targetPhone) ||
          (targetEmail.length > 0 && email === targetEmail)
        )
      }) ?? null
    )
  }, [
    billingQuery.data,
    current?.id,
    current?.phone,
    current?.email,
    apiDetails.profile?.phone,
    apiDetails.profile?.email,
  ])

  const billingInfo = useMemo(
    () => getBillingInformation(billingCustomer),
    [billingCustomer],
  )

  const billingErrorMessage =
    billingQuery.error instanceof Error
      ? billingQuery.error.message
      : 'Something went wrong while loading billing details.'

  // Seed the editable invoice draft once per billing record. Re-seeding is
  // keyed on the billing id so background refetches never clobber user edits.
  if (billingCustomer && invoiceDraftId !== billingCustomer.id) {
    setInvoiceDraftId(billingCustomer.id)
    setInvoice(invoiceDraftFromBilling(billingCustomer))
    setInvoiceError('')
    setInvoiceSuccess('')
  }

  function handleBillFileChange(event: ChangeEvent<HTMLInputElement>) {
    setBillFile(event.target.files?.[0] ?? null)
    setBillError('')
    setBillSuccess('')
  }

  async function handleBillUpload() {
    if (!billingCustomer || billUploading) return
    if (!billFile) {
      setBillError('Select a bill file to upload.')
      return
    }

    setBillUploading(true)
    setBillError('')
    setBillSuccess('')
    try {
      await uploadCustomerBill(billingCustomer.id, billFile)
      notifyBillGenerated(billingCustomer)
      const refreshed = await billingQuery.refetch()
      setBillFile(null)
      if (billInputRef.current) billInputRef.current.value = ''
      setBillSuccess('Bill uploaded successfully. The bill status is now Generated.')
      const refreshedCustomer =
        extractBillingCustomers(refreshed.data).find(
          (item) => String(item.id) === String(billingCustomer.id),
        ) ?? billingCustomer
      await onBillUploaded?.()
      const details = getBillingInvoice(refreshedCustomer)
      setInvoice((value) => ({
        ...value,
        status: details.status,
        billingLink: details.billingLink || value.billingLink,
      }))
    } catch (error) {
      setBillError(
        error instanceof Error && error.message
          ? error.message
          : 'Failed to upload bill. Please try again.',
      )
    } finally {
      setBillUploading(false)
    }
  }

  async function handleSaveInvoice() {
    if (!billingCustomer || invoiceSaving) return
    const invoiceNo = invoice.invoiceNo.trim()
    if (!invoiceNo) {
      setInvoiceError('Invoice number is required.')
      return
    }
    if (invoice.status === 'GENERATED' && !invoice.billingLink.trim()) {
      setInvoiceError('Billing link is required when status is Generated.')
      return
    }

    setInvoiceSaving(true)
    setInvoiceError('')
    setInvoiceSuccess('')
    try {
      await updateBillingInvoice(billingCustomer.id, {
        invoiceNo,
        invoiceDate: invoice.date,
        invoiceAmount: invoice.amount,
        status: invoice.status,
        billingLink: invoice.billingLink.trim(),
      })
      if (invoice.status === 'GENERATED') notifyBillGenerated(billingCustomer)
      await billingQuery.refetch()
      setInvoiceSuccess("Invoice details saved in the customer's billing details.")
    } catch (error) {
      setInvoiceError(
        error instanceof Error && error.message
          ? error.message
          : 'Failed to save invoice details. Please try again.',
      )
    } finally {
      setInvoiceSaving(false)
    }
  }

  // Bill Upload refresh: re-read the billing record, then re-seed the invoice draft
  // from it — unless the user has unsaved edits in the draft, which are kept.
  async function refreshBilling() {
    if (!billingSearch) return
    const previous = billingCustomer
    const refreshed = await billingQuery.refetch()
    if (!previous) return
    const fresh = extractBillingCustomers(refreshed.data).find(
      (item) => String(item.id) === String(previous.id),
    )
    if (!fresh) return
    const seeded = invoiceDraftFromBilling(previous)
    setInvoice((value) => {
      const hasUnsavedEdits = (Object.keys(seeded) as (keyof typeof seeded)[]).some(
        (key) => value[key] !== seeded[key],
      )
      return hasUnsavedEdits ? value : invoiceDraftFromBilling(fresh)
    })
  }

  // Refresh icon in the drawer header: reloads only the active tab's data.
  function refreshActiveTab() {
    switch (activeTab) {
      case 'recurring':
        if (!departmentType || !Number.isFinite(recurringCustomerId)) return
        return recurringQuery.refetch()
      case 'bill-upload':
        return refreshBilling()
      case 'duplicates':
        return duplicatesQuery.refetch()
      default:
        setLocalActivities(getCustomerActivities(current?.id, current?.phone))
        return queryClient.invalidateQueries({ predicate: isDrawerDetailQuery })
    }
  }

  const activeTabQueryState =
    activeTab === 'recurring'
      ? { isFetching: recurringQuery.isFetching, isLoading: recurringQuery.isLoading }
      : activeTab === 'bill-upload'
        ? { isFetching: billingQuery.isFetching, isLoading: billingQuery.isLoading }
        : activeTab === 'duplicates'
          ? { isFetching: duplicatesQuery.isFetching, isLoading: duplicatesQuery.isLoading }
          : { isFetching: isDrawerDetailsFetching, isLoading: apiDetails.isLoading }
  // Dim the tab content while it re-fetches data it already shows (first loads keep their own states).
  const isActiveTabRefreshing = activeTabQueryState.isFetching && !activeTabQueryState.isLoading

  const allBusinesses = useMemo(() => {
    if (!customer) return []
    const effectiveParentId = String(
      customer.parentCustomerId ||
        apiDetails.profile?.parentCustomerId ||
        customer.rawCustomer?.parentCustomerId ||
        '',
    ).trim()
    const isCurrentBranch = Boolean(
      effectiveParentId ||
        customer.isLinkedBusiness ||
        apiDetails.profile?.isLinkedBusiness,
    )

    const currentCustomerNormalized = {
      ...customer,
      businessName: customer.businessName || 'Business',
      contactName: customer.contactName,
      phone: customer.phone,
      email: customer.email,
      status: toOnboardingStatus(customer.status) || 'pending',
      isMainBusiness: !isCurrentBranch,
    }

    if (!duplicateItems.length) return [currentCustomerNormalized]

    const items = duplicateItems.map((d: any, index: number) => {
      const itemId = String(d.customerId || d.duplicateCustomerId || d.id || `${customer.id}-dup-${index}`)
      const isItemMain = Boolean(
        (effectiveParentId && itemId === effectiveParentId) ||
          (d.businessName && String(d.businessName).includes('(Main)')) ||
          d.isMainBusiness,
      )
      let rawName = d.businessName || d.customerDetails?.businessName || d.brandName || 'Business'
      if (rawName.endsWith(' (Main)')) {
        rawName = rawName.substring(0, rawName.length - 7).trim()
      }
      return {
        ...d,
        id: itemId,
        businessName: rawName,
        contactName: d.ownerName || d.customerDetails?.ownerName || customer.contactName,
        contactDate: d.createdAt || customer.contactDate,
        phone: d.phoneNumber || d.phone || d.contact || d.customerDetails?.phoneNumber || customer.phone,
        email: d.email || d.customerDetails?.email || customer.email,
        status: toOnboardingStatus(d.onboardingStatus || d.completeServiceStatus || d.status) || 'pending',
        gstNumber: d.gstNumber || d.customerDetails?.gstNumber,
        isMainBusiness: isItemMain,
      }
    })

    const filteredOthers = items.filter((d: any) => String(d.id) !== String(customer.id))
    const combined = [currentCustomerNormalized, ...filteredOthers]

    return combined.sort((a, b) => (b.isMainBusiness ? 1 : 0) - (a.isMainBusiness ? 1 : 0))
  }, [customer, duplicateItems, apiDetails.profile])

  const completedBusinessesCount = useMemo(() => {
    return allBusinesses.filter((b) => {
      const st = b.status || (b as any).onboardingStatus
      return st === 'completed' || String(st).toUpperCase() === 'COMPLETED'
    }).length
  }, [allBusinesses])

  const assignee =
    assignees.find((a) => a.id === current?.assigneeId) ?? null

  // Only this customer's rows: never fall back to another customer that matched the phone search
  const customerServiceRows = apiDetails.serviceRows.filter(
    (row) => String(row.customerId) === String(current?.id),
  )
  const serviceRow = customerServiceRows[0]
  const rowDetails = serviceRow?.customerDetails
  const profile = apiDetails.profile
  const unfilteredServices: DrawerDepartmentServiceItem[] = useMemo(() => {
    if (serviceRow?.departmentStatuses != null) {
      return getDepartmentServices(
        serviceRow.departmentStatuses,
        serviceRow,
        departmentType,
      )
    }

    // Fallback 1: current.subServiceInfo (e.g. Automation / Website sub-services)
    if (Array.isArray(current?.subServiceInfo) && current.subServiceInfo.length > 0) {
      return current.subServiceInfo.map((sub: any): DrawerDepartmentServiceItem => {
        const name = sub?.name || (typeof sub === 'object' ? Object.keys(sub)[0] : String(sub))
        const status = sub?.status || (typeof sub === 'object' ? Object.values(sub)[0] : 'pending')
        return {
          name: formatServiceName(String(name)),
          status: toOnboardingStatus(String(status)),
          serviceType: String(sub?.serviceType || name),
          row: undefined,
        }
      })
    }

    // Fallback 2: current.services
    if (Array.isArray(current?.services) && current.services.length > 0) {
      return current.services.map((s: any): DrawerDepartmentServiceItem => {
        const name = typeof s === 'string' ? s : (s?.serviceType || s?.name || 'Service')
        const status = typeof s === 'string' ? 'pending' : (s?.status || 'pending')
        return {
          name: formatServiceName(String(name)),
          status: toOnboardingStatus(String(status)),
          serviceType: String(name),
          row: undefined,
        }
      })
    }

    // Fallback 3: rawCustomer customerServices or current.customerServices
    const raw = current?.rawCustomer as any
    const rawCustomerServices = raw?.customerServices || (current as any)?.customerServices
    if (Array.isArray(rawCustomerServices) && rawCustomerServices.length > 0) {
      return rawCustomerServices.map((cs: any): DrawerDepartmentServiceItem => {
        const name = cs?.serviceType || cs?.name || 'Service'
        const status = cs?.status || (cs?.isServiceActive ? 'completed' : 'pending')
        return {
          name: formatServiceName(String(name)),
          status: toOnboardingStatus(String(status)) || current?.status,
          serviceType: String(cs?.serviceType || name),
          row: undefined,
        }
      })
    }

    // Fallback 4: rawCustomer serviceTypes
    if (Array.isArray(raw?.serviceTypes) && raw.serviceTypes.length > 0) {
      return raw.serviceTypes.map((st: string): DrawerDepartmentServiceItem => ({
        name: formatServiceName(st),
        status: current?.status,
        serviceType: st,
        row: undefined,
      }))
    }

    // Fallback 5: superAdminRemarks departments
    if (Array.isArray(apiDetails.superAdminRemarks?.departments) && apiDetails.superAdminRemarks!.departments.length > 0) {
      return apiDetails.superAdminRemarks!.departments.map((dept): DrawerDepartmentServiceItem => ({
        name: formatServiceName(dept.serviceType || dept.departmentType),
        status: current?.status || 'pending',
        serviceType: dept.serviceType || undefined,
        departmentType: dept.departmentType || undefined,
        row: undefined,
      }))
    }

    // Fallback 6: Comma-separated packageName (e.g. "Only Google, Only WhatsApp, Google+Website")
    const pkg = current?.packageName || raw?.packageName || apiDetails.profile?.packageName
    if (pkg && typeof pkg === 'string' && pkg.includes(',')) {
      const parts = pkg.split(',').map((p) => p.trim()).filter(Boolean)
      if (parts.length > 0) {
        return parts.map((part): DrawerDepartmentServiceItem => ({
          name: formatServiceName(part),
          status: current?.status || 'pending',
          row: undefined,
        }))
      }
    }

    if (current?.serviceType && current.serviceType !== '—') {
      return [{
        name: formatServiceName(current.serviceType),
        status: current?.status,
        serviceType: current.serviceType,
        row: undefined,
      }]
    }

    return []
  }, [serviceRow, departmentType, current, apiDetails.superAdminRemarks, apiDetails.profile?.packageName])

  const services = useMemo(() => {
    const registry = departmentServiceStatusesQuery.data
    const notDeleted = unfilteredServices.filter(
      (service) => !deletedServiceKeys.includes(serviceSelectionKey(service)),
    )
    if (!registry) return notDeleted

    const activeByKey = new Map<string, boolean>()
    for (const item of registry) {
      for (const rawKey of [item.departmentType, item.serviceType]) {
        const key = normalizeServiceStatusKey(rawKey)
        activeByKey.set(key, (activeByKey.get(key) ?? false) || item.isActive)
      }
    }

    return notDeleted.filter((service) => {
      const departmentKey = service.departmentType
        ? normalizeServiceStatusKey(service.departmentType)
        : ''
      if (departmentKey && activeByKey.has(departmentKey)) {
        return activeByKey.get(departmentKey) !== false
      }
      return activeByKey.get(normalizeServiceStatusKey(service.name)) !== false
    })
  }, [unfilteredServices, departmentServiceStatusesQuery.data, deletedServiceKeys])

  const availableServices = (adminServiceCatalog.data ?? []).filter((item) =>
    item.isServiceActive &&
    !services.some((service) => service.serviceType?.toUpperCase() === item.serviceType.toUpperCase()),
  )

  async function submitCustomerService() {
    const selectedService = availableServices.find((service) => String(service.id) === serviceToAdd)
    if (!isSuperAdmin || !current?.id || !selectedService || isAddingService ||
      !serviceExpirationDate) return

    setIsAddingService(true)
    setAddServiceError('')
    try {
      await addCustomerService(current.id, selectedService.id, serviceExpirationDate)
      setDeletedServiceKeys((keys) => keys.filter((key) =>
        key.split('|', 1)[0].toUpperCase() !== selectedService.serviceType.toUpperCase(),
      ))
      setServiceToAdd('')
      setShowAddService(false)
      setAddServiceSuccess('Service added and assigned to the department head.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
        queryClient.invalidateQueries({ predicate: isDrawerDetailQuery }),
      ])
    } catch (error) {
      setAddServiceError(error instanceof Error ? error.message : 'Could not add this service.')
    } finally {
      setIsAddingService(false)
    }
  }

  function openDeleteServiceDialog(service: DrawerDepartmentServiceItem) {
    setServicePendingDelete(service)
    setDeleteServiceConfirmation('')
    setDeleteServiceError('')
  }

  function closeDeleteServiceDialog() {
    if (isDeletingService) return
    setServicePendingDelete(null)
    setDeleteServiceConfirmation('')
    setDeleteServiceError('')
  }

  async function confirmDeleteService() {
    if (
      !servicePendingDelete ||
      !current?.id ||
      deleteServiceConfirmation !== 'Delete' ||
      isDeletingService
    ) return

    setIsDeletingService(true)
    setDeleteServiceError('')
    try {
      await deleteCustomerService(current.id, {
        serviceType: servicePendingDelete.serviceType,
        departmentType: servicePendingDelete.departmentType,
      })
      setDeletedServiceKeys((keys) => [
        ...keys,
        serviceSelectionKey(servicePendingDelete),
      ])
      setServicePendingDelete(null)
      setDeleteServiceConfirmation('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
        queryClient.invalidateQueries({ queryKey: ['customer-drawer-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['customer-drawer-rows'] }),
      ])
    } catch (error) {
      setDeleteServiceError(
        error instanceof Error && error.message
          ? error.message
          : 'Could not delete this service. Please try again.',
      )
    } finally {
      setIsDeletingService(false)
    }
  }

  const hasDepartmentServiceSummary =
    serviceRow?.departmentStatuses != null || services.length > 0
  const doneCount = services.filter((s) => s.status === 'completed').length
  const internalRemarkEntries = useMemo(() => {
    const list =
      apiDetails.internalRemarks && apiDetails.internalRemarks.length > 0
        ? apiDetails.internalRemarks
        : (apiDetails.remarks?.internalRemark ?? [])
    return list.map((remark) => ({ category: 'Internal', remark }))
  }, [apiDetails.internalRemarks, apiDetails.remarks?.internalRemark])

  const clientRemarkEntries = useMemo(() => {
    if (isSuperAdmin) {
      return (apiDetails.superAdminRemarks?.departments ?? []).flatMap((department) =>
        department.clientRemarks.map((remark) => ({
          category: 'Client',
          departmentType: department.departmentType,
          remark,
        })),
      )
    }
    const clientReplies = (apiDetails.reviewReplies ?? []).map((r) => ({
      remark: r.reply,
      timestamp: r.timestamp,
      staffName: r.staffName,
    }))
    const list =
      clientReplies.length > 0
        ? clientReplies
        : (apiDetails.remarks?.clientRemark ?? [])
    return list.map((remark) => ({ category: 'Client', remark }))
  }, [isSuperAdmin, apiDetails.superAdminRemarks?.departments, apiDetails.reviewReplies, apiDetails.remarks?.clientRemark])

  const onboardingRemarkEntries = useMemo(() => {
    const list: CustomerRemark[] = isSuperAdmin
      ? [...(apiDetails.superAdminRemarks?.customerRemarks ?? [])]
      : [
          ...(apiDetails.remarks?.departmentRemark ?? []),
          ...(apiDetails.remarks?.fifteenDayMeetingRemark ?? []),
        ]
    if (apiDetails.profile?.remarks && typeof apiDetails.profile.remarks === 'string') {
      list.push({
        remark: apiDetails.profile.remarks,
        staffName: 'Form Submission',
        timestamp: apiDetails.profile.lastUpdatedAt || '',
      })
    }
    return list.map((remark) => ({ category: 'Onboarding', remark }))
  }, [
    apiDetails.remarks?.departmentRemark,
    apiDetails.remarks?.fifteenDayMeetingRemark,
    apiDetails.superAdminRemarks?.customerRemarks,
    apiDetails.profile?.remarks,
    apiDetails.profile?.lastUpdatedAt,
    isSuperAdmin,
  ])

  const remarkEntries = useMemo(() => {
    return [
      ...(isSuperAdmin ? [] : internalRemarkEntries),
      ...clientRemarkEntries,
      ...onboardingRemarkEntries,
    ].sort(
      (a, b) =>
        (Date.parse(b.remark.timestamp || '') || 0) -
        (Date.parse(a.remark.timestamp || '') || 0),
    )
  }, [isSuperAdmin, internalRemarkEntries, clientRemarkEntries, onboardingRemarkEntries])

  const customerRemarks = clientRemarkEntries
  const internalRemarks = internalRemarkEntries
  const remarkCount =
    remarkEntries.length ||
    Number(
      Boolean(rowDetails?.remark || serviceRow?.internalRemark || current?.remark),
    )
  const contactName =
    apiDetails.profile?.ownerName || rowDetails?.ownerName || current?.contactName || ''
  const businessName =
    apiDetails.profile?.businessName ||
    rowDetails?.businessName ||
    current?.businessName ||
    ''
  const rawSource = String(
    apiDetails.profile?.source ||
      (current as any)?.source ||
      (current as any)?.rawCustomer?.source ||
      (current as any)?.rawCustomer?.customerDetails?.source ||
      (rowDetails as any)?.source ||
      '',
  ).trim()
  const sourceLabel = rawSource
    ? rawSource
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
    : ''
  const fullAddress =
    apiDetails.profile?.address ||
    apiDetails.profile?.billingAddress ||
    rowDetails?.address ||
    [
      apiDetails.profile?.area,
      apiDetails.profile?.city,
      apiDetails.profile?.state,
      apiDetails.profile?.zipCode,
      apiDetails.profile?.country,
    ]
      .filter(Boolean)
      .join(', ')
  const updates: DrawerUpdate[] = [
    {
      title: 'Customer registered',
      detail: businessName,
      timestamp: current?.contactDate || '',
    },
    ...apiDetails.reviewReplies.map((reply) => ({
      title: 'Review reply added',
      detail: reply.reply,
      timestamp: reply.timestamp,
    })),
    ...remarkEntries.map(({ category, remark }) => ({
      title: `${category} remark added`,
      detail: remark.remark || '',
      timestamp: remark.timestamp || '',
    })),
    ...buildServiceStatusUpdates(customerServiceRows),
    ...(customerCallsQuery.data?.data ?? []).map(buildCallUpdate),
    ...localActivities.map((activity) => {
      const department = formatServiceName(
        activity.departmentType.replace(/_DEPARTMENT$/i, ''),
      )
      return {
        title: activity.kind === 'call-initiated'
          ? `${department} call initiated`
          : `${department} email sent`,
        detail: activity.detail,
        timestamp: activity.timestamp,
      }
    }),
  ].sort(
    (a, b) =>
      (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0),
  )
  const hasBusinessForm = Boolean(
    apiDetails.profile &&
      Object.values(apiDetails.profile).some(
        (value) => typeof value === 'string' && value.trim().length > 0,
      ),
  )
  const initialLetter = (
    contactName || businessName || 'C'
  )
    .trim()
    .charAt(0)
    .toUpperCase()

  const allTabs: { id: DrawerTab; label: string; count?: number }[] = [
    ...(showBillUploadTab
      ? [{ id: 'bill-upload' as DrawerTab, label: 'Bill Upload' }]
      : []),
    { id: 'overview', label: 'Overview' },
    ...(duplicateItems.length > 0
      ? [
          {
            id: 'duplicates' as DrawerTab,
            label: 'Linked businesses',
            count: duplicateItems.length,
          },
        ]
      : []),
    {
      id: 'deliverables',
      label: 'Deliverables',
      count:
        apiDetails.serviceRowsLoading || !hasDepartmentServiceSummary
          ? undefined
          : services.length,
    },
    { id: 'business-form', label: 'Business form' },
    { id: 'remarks', label: 'Remarks', count: remarkEntries.length },
    { id: 'activity', label: 'Updates', count: updates.length },
    {
      id: 'recurring',
      label: 'Recurring',
      count: recurringQuery.data?.events.length,
    },
  ]
  const tabs = profileOnly
    ? allTabs.filter((tab) =>
        tab.id === 'overview' || tab.id === 'business-form' || tab.id === 'recurring')
    : allTabs

  useEffect(() => {
    if (profileOnly && !['overview', 'business-form', 'recurring'].includes(activeTab)) {
      setActiveTab('overview')
    } else if (activeTab === 'bill-upload' && !showBillUploadTab) {
      setActiveTab('overview')
    }
  }, [activeTab, profileOnly, showBillUploadTab])

  useEffect(() => {
    setUpdatesFilter('all')
  }, [current?.id])

  if (!customer || !current) return null

  // Bug fix: rendered into <body> so the drawer is never trapped inside the page layout
  // (it sat under the top bar and could not scroll on its own).
  return createPortal(
    <>
      <motion.div
        className="cl-drawer-overlay"
        onClick={startClose}
        role="presentation"
        variants={overlayVariants}
        initial="hidden"
        animate={closing ? 'hidden' : 'visible'}
      />

      <motion.div
        className="cl-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Customer details for ${contactName}`}
        variants={drawerVariants}
        initial="hidden"
        animate={closing ? 'hidden' : 'visible'}
        onAnimationComplete={(definition) => {
          if (closing && definition === 'hidden') onClose()
        }}
      >
        {/* Header */}
        <div className="cl-drawer__header">
          <button
            type="button"
            className="cl-drawer__close"
            onClick={startClose}
            aria-label="Close drawer"
          >
            ×
          </button>

          <motion.div
            className="cl-drawer__name-row"
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.16 }}
          >
            <div className="cl-drawer__avatar">{initialLetter}</div>
            <div className="cl-drawer__name-text">
              <div className="cl-drawer__name-header">
                <h2>{contactName}</h2>
                {current.contactDate && (
                  <span className="cl-drawer__date-time">
                    {formatIfDate(String(current.contactDate))}
                  </span>
                )}
                {sourceLabel && (
                  <span
                    className="cl-drawer__date-time"
                    title={`Source: ${rawSource}`}
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.2)',
                      color: '#ffffff',
                      border: '1px solid rgba(255, 255, 255, 0.32)',
                      fontWeight: 600,
                    }}
                  >
                    {sourceLabel}
                  </span>
                )}
                <RefreshButton
                  onRefresh={refreshActiveTab}
                  isRefreshing={activeTabQueryState.isFetching}
                  label="this tab"
                />
                {isSuperAdmin && (
                  <div
                    ref={exportMenuRef}
                    className="cl-drawer__export-container"
                  >
                    <button
                      type="button"
                      className={`cl-drawer__export-btn ${showExportMenu ? 'cl-drawer__export-btn--active' : ''}`}
                      onClick={() => setShowExportMenu((prev) => !prev)}
                      disabled={isExporting || !Number.isInteger(Number(current?.id))}
                      aria-expanded={showExportMenu}
                      aria-haspopup="true"
                      title={
                        isExporting
                          ? `Exporting ${exportingFormat ? exportingFormat.toUpperCase() : ''}…`
                          : 'Export complete customer report'
                      }
                    >
                      <Icon name="download" size={15} />
                    </button>

                    <AnimatePresence>
                      {showExportMenu && (
                        <motion.div
                          initial={{ opacity: 0, y: -6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.98 }}
                          transition={{ duration: 0.15 }}
                          className="cl-drawer__export-menu"
                          role="menu"
                        >
                          <div className="cl-drawer__export-menu-header">
                            <span>CHOOSE EXPORT FORMAT</span>
                          </div>

                          <button
                            type="button"
                            className="cl-drawer__export-menu-item"
                            role="menuitem"
                            onClick={() => void handleExport('xlsx')}
                          >
                            <div className="cl-drawer__export-menu-icon cl-drawer__export-menu-icon--excel">
                              📊
                            </div>
                            <div className="cl-drawer__export-menu-text">
                              <strong>Excel Spreadsheet (.xlsx)</strong>
                              <span>Structured multi-sheet workbook with Financials & Services</span>
                            </div>
                          </button>

                          <button
                            type="button"
                            className="cl-drawer__export-menu-item"
                            role="menuitem"
                            onClick={() => void handleExport('pdf')}
                          >
                            <div className="cl-drawer__export-menu-icon cl-drawer__export-menu-icon--pdf">
                              📄
                            </div>
                            <div className="cl-drawer__export-menu-text">
                              <strong>PDF Document (.pdf)</strong>
                              <span>Executive Dossier with customer summary & status tables</span>
                            </div>
                          </button>

                          <button
                            type="button"
                            className="cl-drawer__export-menu-item"
                            role="menuitem"
                            onClick={() => void handleExport('json')}
                          >
                            <div className="cl-drawer__export-menu-icon cl-drawer__export-menu-icon--json">
                              📦
                            </div>
                            <div className="cl-drawer__export-menu-text">
                              <strong>JSON Data (.json)</strong>
                              <span>Clean structured developer payload</span>
                            </div>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {exportError && (
                      <span role="alert" className="cl-drawer__export-error">
                        {exportError}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <span>{businessName}</span>
            </div>
          </motion.div>

          <motion.div
            className="cl-drawer__status-pills"
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            transition={{ delay: 0.22 }}
          >
            {(customer?.isLinkedBusiness || customer?.parentCustomerId || customer?.rawCustomer?.parentCustomerId || customer?.rawCustomer?.isLinkedBusiness || apiDetails.profile?.parentCustomerId || apiDetails.profile?.isLinkedBusiness) && (
              <span
                className="cl-drawer__spill"
                style={{
                  backgroundColor: '#eef2ff',
                  color: '#4338ca',
                  border: '1px solid #c7d2fe',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                🔗 Other Business
                {(customer?.parentBusinessName || apiDetails.profile?.parentBusinessName) && (
                  <span style={{ fontWeight: 500, color: '#312e81' }}>
                    (Main: <strong>{customer?.parentBusinessName || apiDetails.profile?.parentBusinessName}</strong>)
                  </span>
                )}
              </span>
            )}
            {showAssignTo && (
              <span className="cl-drawer__spill cl-drawer__spill--info">
                Service user:{' '}
                {serviceRow?.assignedUserEmail ||
                  serviceRow?.assignedUserName ||
                  assignee?.name ||
                  'Unassigned'}
              </span>
            )}
            {onCall && customer.phone && (
              <button
                type="button"
                className="cl-drawer__spill cl-drawer__call"
                onClick={() => onCall(customer)}
                disabled={isCalling || callCooldownSeconds > 0}
              >
                <Icon name="phone" size={13} strokeWidth={2} />
                {isCalling ? 'Calling…' : callCooldownSeconds > 0 ? `Wait ${callCooldownSeconds}s` : `Call ${customer.phone}`}
              </button>
            )}
          </motion.div>
        </div>

        {/* Body */}
        <div className="cl-drawer__body">
          {isCreatedIn2025 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 mb-3 text-amber-900 text-xs shadow-sm flex items-start gap-2.5">
              <span className="text-base leading-none mt-0.5">🗓️</span>
              <div>
                <strong className="block text-xs font-bold text-amber-950 uppercase tracking-wide">
                  Historical Account (Created in 2025)
                </strong>
                <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                  This customer was created in 2025, so no department services were live at that time. Account details and records are preserved.
                </p>
              </div>
            </div>
          )}

          {(apiDetails.isLoading || apiDetails.errors.length > 0) && (
            <div
              className="cl-drawer__card"
              role={apiDetails.errors.length > 0 ? 'alert' : 'status'}
            >
              {apiDetails.isLoading && <p>Loading customer details...</p>}
              {apiDetails.errors.length > 0 && (
                <div>
                  <strong>Some customer details could not be loaded:</strong>
                  <ul>
                    {apiDetails.errors.map((error, index) => {
                      let displayMsg = error
                      if (
                        isCreatedIn2025 ||
                        error.includes('2025') ||
                        error.includes('Customer Service not found') ||
                        error.includes('not found in your department')
                      ) {
                        displayMsg = isCreatedIn2025 || error.includes('2025')
                          ? 'This customer was created in 2025, so no services were live at that time.'
                          : 'Customer has no active service in this department.'
                      }
                      return <li key={`${error}-${index}`}>{displayMsg}</li>
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Duplicate businesses switcher */}
          {(allBusinesses.length > 1 || duplicatesQuery.isLoading) && (
            <div className="cl-drawer__dup-banner">
              <div className="cl-drawer__dup-head">
                <div className="cl-drawer__dup-title">
                  <Icon name="link" size={14} />
                  <span>
                    Same founder · {allBusinesses.length}{' '}
                    {allBusinesses.length === 1 ? 'business' : 'businesses'}
                  </span>
                </div>
                <div className="cl-drawer__dup-sub">
                  {completedBusinessesCount} of {allBusinesses.length} completed
                </div>
              </div>

              {duplicatesQuery.isLoading && allBusinesses.length <= 1 ? (
                <div className="cl-drawer__dup-loading">
                  Checking linked businesses…
                </div>
              ) : (
                <>
                  {(() => {
                    const mainBiz = allBusinesses.find((b) => b.isMainBusiness)
                    const currentId = String(current?.id ?? '')
                    const isViewingBranch = mainBiz && String(mainBiz.id) !== currentId
                    if (!isViewingBranch) return null
                    return (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 12px',
                          backgroundColor: '#e6f4f7',
                          border: '1px solid #a5d8e3',
                          borderRadius: '8px',
                          marginBottom: '10px',
                        }}
                      >
                        <span style={{ fontSize: '12px', color: '#134e5e' }}>
                          🏛️ <strong>Main View:</strong> <strong>{mainBiz.businessName}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveCustomer(mainBiz as any)}
                          style={{
                            backgroundColor: '#0e7490',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          Switch to Main View ↗
                        </button>
                      </div>
                    )
                  })()}

                  <div className="cl-drawer__dup-scroll">
                    {allBusinesses.map((biz) => {
                      const isSelected =
                        String(biz.id) === String(current?.id)
                      const bizStatus = biz.status || 'pending'
                      const dotColor =
                        bizStatus === 'completed'
                          ? '#0e7490'
                          : bizStatus === 'in-progress'
                            ? '#2563eb'
                            : '#60a5fa'
                      const statusText =
                        bizStatus === 'completed'
                          ? 'Completed'
                          : bizStatus === 'in-progress'
                            ? 'In progress'
                            : 'Pending'
                      const rawTitle = biz.businessName || 'Business'
                      const title = biz.isMainBusiness
                        ? `⭐ Main · ${rawTitle}`
                        : `🔗 Other · ${rawTitle}`
                      const subtitle = `${statusText} · form by ${biz.isMainBusiness ? 'Main' : 'Other'}`

                      return (
                        <button
                          key={String(biz.id)}
                          type="button"
                          onClick={() => setActiveCustomer(biz as any)}
                          className={`cl-drawer__dup-btn${isSelected ? ' is-selected' : ''}`}
                        >
                          <div className="cl-drawer__dup-btn-head">
                            <span
                              className="cl-drawer__dup-dot"
                              style={{
                                background:
                                  isSelected && dotColor === '#2563eb'
                                    ? 'var(--color-blue-300)'
                                    : dotColor,
                              }}
                            />
                            <span
                              className="cl-drawer__dup-btn-title"
                              title={title}
                            >
                              {title}
                            </span>
                          </div>
                          <div className="cl-drawer__dup-btn-sub">
                            {subtitle}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              <div className="cl-drawer__dup-footer">
                Founder name, phone, email, GST and logo are pre-filled from
                the main business. Each business has its own package and
                onboarding. New businesses on {activeCustomer?.phone || customer.phone || 'founder phone'} go straight to {assignee?.name || 'Assigned user'} — round robin is skipped.
              </div>
            </div>
          )}

          {/* Department statistics are unavailable to a Superadmin profile-only request. */}
          {!profileOnly && <div className="cl-drawer__stats">
            <div className="cl-drawer__stat">
              <div className="cl-drawer__stat-label">Services</div>
              <div className="cl-drawer__stat-value">
                {apiDetails.serviceRowsLoading
                  ? '…'
                  : hasDepartmentServiceSummary
                    ? `${doneCount}/${services.length}`
                    : '0'}
              </div>
              <div className="cl-drawer__stat-sub">
                {apiDetails.serviceRowsLoading
                  ? 'loading'
                  : hasDepartmentServiceSummary
                    ? 'completed'
                    : 'no department services'}
              </div>
            </div>
            <div className="cl-drawer__stat">
              <div className="cl-drawer__stat-label">Activity</div>
              <div className="cl-drawer__stat-value">{updates.length}</div>
              <div className="cl-drawer__stat-sub">recorded updates</div>
            </div>
            <div className="cl-drawer__stat">
              <div className="cl-drawer__stat-label">Remarks</div>
              <div className="cl-drawer__stat-value">{remarkCount}</div>
              <div className="cl-drawer__stat-sub">
                {isSuperAdmin
                  ? `${customerRemarks.length} client · ${onboardingRemarkEntries.length} customer`
                  : `${customerRemarks.length} customer · ${internalRemarks.length} internal`}
              </div>
            </div>
          </div>}

          {/* Tabs */}
          <div className="cl-drawer__tabs" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`cl-drawer__tab-btn${
                  activeTab === tab.id ? ' is-active' : ''
                }`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
                {tab.count !== undefined ? (
                  <span className="cl-drawer__tab-count">{tab.count}</span>
                ) : null}
              </button>
            ))}
          </div>

          <div
            className={`transition-opacity ${isActiveTabRefreshing ? 'pointer-events-none opacity-60' : ''}`}
            aria-busy={activeTabQueryState.isFetching}
          >
          {/* Overview */}
          {activeTab === 'overview' && (
            <motion.div
              className="cl-drawer__stack"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <CustomerUpdateRequestsCard
                customerId={customer.id}
                phone={
                  apiDetails.profile?.phone ||
                  rowDetails?.phoneNumber ||
                  customer.phone
                }
              />

              <div className="cl-drawer__card">
                <div className="cl-drawer__card-head">
                  <h3>Personal information</h3>
                  {onOpenFullPage && (
                    <button
                      type="button"
                      className="cl-drawer__outline-btn"
                      title="Open full editable form in new tab"
                      onClick={() => onOpenFullPage(current)}
                    >
                      <Icon
                        name="eye"
                        d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h6"
                        size={13}
                        strokeWidth={2}
                      />
                      Edit Customer Form
                    </button>
                  )}
                </div>

                <div className="cl-drawer__fields">
                  <Field label="Full name" value={contactName} />
                  <Field label="Business name" value={businessName} />
                  <Field
                    label="Phone"
                    value={
                      apiDetails.profile?.phone ||
                      rowDetails?.phoneNumber ||
                      customer.phone
                    }
                  />
                  <Field
                    label="Email"
                    value={
                      apiDetails.profile?.email ||
                      rowDetails?.email ||
                      customer.email
                    }
                  />
                  <Field label="Address" value={fullAddress} full />
                  <Field
                    label="Package"
                    value={
                      apiDetails.profile?.packageName ||
                      apiDetails.profile?.plan ||
                      customer.packageName
                    }
                    full
                  />
                  <Field
                    label="GST"
                    value={
                      apiDetails.profile?.gstNumber ||
                      rowDetails?.gstNumber ||
                      customer.gstNumber
                    }
                  />
                  <Field
                    label="GST Status"
                    value={
                      (() => {
                        const isInc =
                          apiDetails.profile?.includeGst !== undefined
                            ? String(apiDetails.profile?.includeGst)
                            : rowDetails?.includeGst !== undefined
                            ? String(rowDetails?.includeGst)
                            : apiDetails.profile?.isGstIncluded ?? rowDetails?.isGstIncluded
                        if (isInc === 'true' || isInc === '1' || isInc === 'yes') {
                          const amt = apiDetails.profile?.gstAmount || rowDetails?.gstAmount
                          return amt ? `Included (18% · ${formatCurrency(amt)})` : 'Included (18%)'
                        }
                        if (isInc === 'false' || isInc === '0' || isInc === 'no') {
                          return 'Excluded (0%)'
                        }
                        return '-'
                      })()
                    }
                  />
                  {(apiDetails.profile?.discountPercent || rowDetails?.discountPercent || apiDetails.profile?.discountAmount || rowDetails?.discountAmount) ? (
                    <Field
                      label="Discount"
                      value={
                        (() => {
                          const pct = apiDetails.profile?.discountPercent || rowDetails?.discountPercent
                          const amt = apiDetails.profile?.discountAmount || rowDetails?.discountAmount
                          if (pct && amt) return `${pct}% (${formatCurrency(amt)})`
                          if (pct) return `${pct}%`
                          if (amt) return formatCurrency(amt)
                          return '-'
                        })()
                      }
                    />
                  ) : null}
                  <Field
                    label="Created at"
                    value={
                      (() => {
                        const raw =
                          customer.createdAt ||
                          customer.rawCustomer?.createdAt ||
                          (apiDetails.profile as any)?.createdAt ||
                          (rowDetails as any)?.createdAt ||
                          customer.contactDate
                        if (!raw || raw === '—') return '—'
                        return formatApiDate(raw, true)
                      })()
                    }
                  />
                  <Field
                    label="Expiration"
                    value={
                      (() => {
                        const raw =
                          customer.serviceExpiration ||
                          customer.rawCustomer?.serviceExpiration ||
                          (apiDetails.profile as any)?.serviceExpiration ||
                          (serviceRow as any)?.serviceExpiration ||
                          customer.serviceMonths
                        if (!raw) return 'Not Available'
                        return formatApiDate(raw, false)
                      })()
                    }
                  />
                  <Field
                    label="Sales person"
                    value={
                      customer.salesPerson ||
                      serviceRow?.assignedUserName ||
                      serviceRow?.assignedUserEmail
                    }
                  />
                  <Field
                    label="Assigned to"
                    value={assignee?.name || serviceRow?.assignedUserName}
                  />
                </div>
              </div>

              {isSuperAdmin && <CustomerPurchaseCard customerId={current.id} />}

              {allBusinesses.length > 1 && (
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    border: '1.5px solid var(--color-blue-200)',
                    backgroundColor: '#f8faff',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Icon name="link" size={15} />
                      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-blue-900)' }}>
                        Founder's Businesses ({allBusinesses.length})
                      </span>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--color-slate-500)', fontWeight: 500 }}>
                      Same owner / phone
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {allBusinesses.map((b) => {
                      const isCurrent = String(b.id) === String(current?.id)
                      return (
                        <div
                          key={b.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 12px',
                            borderRadius: '8px',
                            backgroundColor: isCurrent ? 'var(--color-blue-50)' : '#ffffff',
                            border: isCurrent ? '1.5px solid var(--color-blue-400)' : '1px solid var(--color-slate-200)',
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: '13px',
                                color: 'var(--color-slate-900)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              {b.businessName}
                              {b.isMainBusiness && (
                                <span
                                  style={{
                                    fontSize: '11px',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    backgroundColor: 'var(--color-blue-100)',
                                    color: 'var(--color-blue-800)',
                                    fontWeight: 700,
                                  }}
                                >
                                  MAIN
                                </span>
                              )}
                              {isCurrent && (
                                <span
                                  style={{
                                    fontSize: '11px',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    backgroundColor: '#cfe9ef',
                                    color: '#134e5e',
                                    fontWeight: 700,
                                  }}
                                >
                                  VIEWING
                                </span>
                              )}
                            </div>
                            <div
                              style={{
                                fontSize: '11.5px',
                                color: 'var(--color-slate-500)',
                                marginTop: '2px',
                              }}
                            >
                              {b.contactName} · {b.phone || 'No phone'} · Status:{' '}
                              <span
                                style={{
                                  textTransform: 'capitalize',
                                  fontWeight: 600,
                                  color: b.status === 'completed' ? '#0e7490' : 'var(--color-blue-500)',
                                }}
                              >
                                {b.status || 'pending'}
                              </span>
                            </div>
                          </div>

                          {!isCurrent ? (
                            <button
                              type="button"
                              onClick={() => setActiveCustomer(b as any)}
                              style={{
                                padding: '5px 12px',
                                borderRadius: '6px',
                                backgroundColor: 'var(--color-blue-600)',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: 600,
                                border: 'none',
                                cursor: 'pointer',
                              }}
                            >
                              Switch ↗
                            </button>
                          ) : (
                            <span style={{ fontSize: '11.5px', color: 'var(--color-blue-600)', fontWeight: 600 }}>
                              Active
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* Remarks */}
          {activeTab === 'remarks' && (
            <motion.div
              className="cl-drawer__remarks"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {/* Status summary pill header */}
                <div className="cl-drawer__remarks-summary">
                  <div className="cl-drawer__remarks-pills">
                    {!isSuperAdmin && (
                      <span className="cl-drawer__remarks-summary-pill cl-drawer__remarks-summary-pill--internal">
                        Internal ({internalRemarkEntries.length})
                      </span>
                    )}
                    <span className="cl-drawer__remarks-summary-pill cl-drawer__remarks-summary-pill--client">
                      Client ({clientRemarkEntries.length})
                    </span>
                    <span className="cl-drawer__remarks-summary-pill cl-drawer__remarks-summary-pill--onboarding">
                      Customer ({onboardingRemarkEntries.length})
                    </span>
                  </div>
                </div>

                {/* Section 1: Internal Remarks */}
                {!isSuperAdmin && <div className="cl-drawer__remark-section">
                  {!isHead && (isDeptUser || canEditRemark) && getSession()?.user.role !== 'CUSTOMER' && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault()
                        const form = e.target as HTMLFormElement
                        const input = form.elements.namedItem('newRemark') as HTMLInputElement
                        const value = input.value.trim()
                        if (!value || isAddingRemark) return
                        
                        setIsAddingRemark(true)
                        try {
                          await updateCustomer(current.id, { remark: value, remarkType: 'INTERNAL', departmentType, serviceType: departmentType === 'AUTOMATION_DEPARTMENT' ? 'AUTOMATION' : departmentType === 'WEBSITE_DEPARTMENT' ? 'WEBSITE' : undefined })
                          await queryClient.invalidateQueries({ queryKey: ['customer-drawer-internal-remarks'] })
                          await queryClient.invalidateQueries({ queryKey: ['customer-drawer-details'] })
                          await queryClient.invalidateQueries({ queryKey: ['customer-drawer-remarks'] })
                          await queryClient.invalidateQueries({ queryKey: ['onboarding-dashboard-summary'] })
                          await queryClient.invalidateQueries({ queryKey: ['autowebisionDashboardCounts'] })
                          input.value = ''
                        } catch (err) {
                          console.error('Failed to add remark', err); alert(err instanceof Error ? err.message : 'Failed to add internal remark');
                        } finally {
                          setIsAddingRemark(false)
                        }
                      }}
                      className="cl-drawer__remark-form"
                    >
                      <input
                        name="newRemark"
                        type="text"
                        placeholder="Add internal remark..."
                        disabled={isAddingRemark}
                      />
                      <Button type="submit" disabled={isAddingRemark}>
                        {isAddingRemark ? 'Adding...' : 'Add'}
                      </Button>
                    </form>
                  )}

                  <RemarkGroup
                    title="Internal Remarks"
                    badge="Team only"
                    infoText="Internal Remarks: Visible only within your department team; not visible to other departments or the client."
                    emptyMessage="No internal remarks recorded."
                    entries={internalRemarkEntries}
                    fallback={
                      current.remark ||
                      rowDetails?.remark ||
                      serviceRow?.internalRemark
                    }
                    internal
                    pageSize={4}
                  />
                </div>}

                {/* Section 2: Client Remarks */}
                <div className="cl-drawer__remark-section">
                  {!isHead && !isSuperAdmin && getSession()?.user.role !== 'CUSTOMER' && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault()
                        const form = e.target as HTMLFormElement
                        const input = form.elements.namedItem('newClientRemark') as HTMLInputElement
                        const value = input.value.trim()
                        if (!value || isAddingClientRemark || !current?.id) return

                        setIsAddingClientRemark(true)
                        try {
                          await addClientRemark(current.id, value, departmentType)
                          await queryClient.invalidateQueries({ queryKey: ['customer-drawer-remarks'] })
                          await queryClient.invalidateQueries({ queryKey: ['customer-drawer-review-replies'] })
                          await queryClient.invalidateQueries({ queryKey: ['customer-drawer-details'] })
                          input.value = ''
                        } catch (err) {
                          console.error('Failed to add client remark', err); alert(err instanceof Error ? err.message : 'Failed to add client remark');
                        } finally {
                          setIsAddingClientRemark(false)
                        }
                      }}
                      className="cl-drawer__remark-form"
                    >
                      <input
                        name="newClientRemark"
                        type="text"
                        placeholder="Add client remark..."
                        disabled={isAddingClientRemark}
                      />
                      <Button type="submit" disabled={isAddingClientRemark}>
                        {isAddingClientRemark ? 'Adding...' : 'Add'}
                      </Button>
                    </form>
                  )}
                  {isSuperAdmin ? (
                    (apiDetails.superAdminRemarks?.departments.length ?? 0) > 0 ? (
                      apiDetails.superAdminRemarks?.departments.map((department) => (
                        <RemarkGroup
                          key={`${department.departmentType}-${department.serviceType}`}
                          title={formatFieldLabel(department.departmentType)}
                          pageSize={4}
                          badge={formatServiceName(department.serviceType)}
                          emptyMessage="No client remarks recorded."
                          entries={department.clientRemarks.map((remark) => ({ category: 'Client', remark }))}
                        />
                      ))
                    ) : (
                      <p className="cl-drawer__empty">No client remarks recorded.</p>
                    )
                  ) : (
                    <RemarkGroup
                      title="Client Remarks"
                      subtitleBadge="Global Remark"
                      infoText="Global Remark: Visible across all departments internally, and not visible on the client side."
                      pageSize={4}
                      badge="Customer replies"
                      emptyMessage="No client remarks recorded."
                      entries={clientRemarkEntries}
                    />
                  )}
                </div>

                {/* Section 3: Customer Remarks */}
                <div className="cl-drawer__remark-section">
                  <RemarkGroup
                    title="Customer Remarks"
                    pageSize={4}
                    badge="Department & meetings"
                    emptyMessage="No customer remarks recorded."
                    entries={onboardingRemarkEntries}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* Business form */}
          {activeTab === 'business-form' && (
            <motion.div
              className="cl-drawer__card"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="cl-drawer__card-head">
                <div>
                  <h3>Business information form</h3>
                  <p className="cl-drawer__card-meta">
                    Filed by the customer from the requirement link.
                  </p>
                </div>
                <span
                  className={`cl-drawer__form-badge${hasBusinessForm ? ' is-submitted' : ''}`}
                >
                  {hasBusinessForm ? 'Submitted' : 'Not submitted'}
                </span>
              </div>
              {profile ? (
                <div className="cl-drawer__profile-sections space-y-2">
                  {getProfileSections(profile).map((section) => (
                    <details
                      key={section.title}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                    >
                      <summary className="cursor-pointer text-xs font-semibold text-slate-800 select-none">
                        {section.title} ({section.entries.length})
                      </summary>
                      <div className="cl-drawer__form-rows mt-2">
                        {section.entries.map(([key, value]) => (
                          <FormRow
                            key={key}
                            label={formatFieldLabel(key)}
                            value={formatProfileValue(key, value)}
                          />
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              ) : (
                <p className="cl-drawer__empty">
                  {apiDetails.isLoading
                    ? 'Loading business form...'
                    : 'No business form details were returned.'}
                </p>
              )}
              {customer.formUrl && (
                <button
                  type="button"
                  className="cl-drawer__form-link"
                  onClick={() =>
                    window.open(customer.formUrl, '_blank', 'noopener,noreferrer')
                  }
                >
                  <Icon name="eye" d={FORM_ICON} size={13} strokeWidth={2} />
                  Open original form
                </button>
              )}
            </motion.div>
          )}

          {/* Bill upload (Billing department only) */}
          {activeTab === 'bill-upload' && showBillUploadTab && (
            <motion.div
              className="cl-drawer__stack"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="cl-drawer__card">
                <div className="cl-drawer__card-head">
                  <div>
                    <h3>Bill upload</h3>
                    <p className="cl-drawer__card-meta">
                      Upload the generated bill for {contactName || 'this customer'}.
                    </p>
                  </div>
                  {billingCustomer && (
                    <span
                      className={`cl-drawer__bill-status cl-drawer__bill-status--${billingInfo.billStatus.toLowerCase()}`}
                    >
                      <Icon
                        name={billingInfo.isGenerated ? 'done' : 'hourglass'}
                        size={13}
                        strokeWidth={2}
                      />
                      {billingInfo.billStatusLabel}
                    </span>
                  )}
                </div>

                {billingQuery.isLoading ? (
                  <p className="cl-drawer__empty">Loading billing details…</p>
                ) : billingQuery.isError ? (
                  <div
                    className="cl-drawer__bill-notice cl-drawer__bill-notice--error"
                    role="alert"
                  >
                    <strong>Unable to load billing details</strong>
                    <span>{billingErrorMessage}</span>
                    <button
                      type="button"
                      className="cl-drawer__outline-btn"
                      onClick={() => billingQuery.refetch()}
                    >
                      <Icon name="refresh" size={13} strokeWidth={2} />
                      Try again
                    </button>
                  </div>
                ) : !billingSearch ? (
                  <p className="cl-drawer__empty">
                    This customer has no phone number or email, so billing details
                    could not be requested.
                  </p>
                ) : !billingCustomer ? (
                  <div className="cl-drawer__bill-empty">
                    <p className="cl-drawer__empty">
                      No billing record was found for this customer.
                    </p>
                    <button
                      type="button"
                      className="cl-drawer__outline-btn"
                      disabled={billingQuery.isFetching}
                      onClick={() => billingQuery.refetch()}
                    >
                      <Icon name="refresh" size={13} strokeWidth={2} />
                      {billingQuery.isFetching ? 'Refreshing…' : 'Refresh'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="cl-drawer__fields">
                      <Field
                        label="Customer name"
                        value={billingCustomer.ownerName}
                      />
                      <Field
                        label="Business name"
                        value={billingCustomer.businessName}
                      />
                      <Field
                        label="Customer email"
                        value={billingCustomer.email}
                        full
                      />
                      <Field
                        label="Information status"
                        value={billingInfo.informationStatusLabel}
                      />
                      <Field
                        label="Bill status"
                        value={billingInfo.billStatusLabel}
                      />
                    </div>

                    <div className="cl-drawer__bill-upload">
                      {/* <label className="cl-drawer__bill-drop">
                        <Icon name="upload" size={22} strokeWidth={1.8} />
                        <strong>
                          {billFile
                            ? billFile.name
                            : billingInfo.billUrl
                              ? 'Choose a replacement bill file'
                              : 'Choose a bill file'}
                        </strong>
                        <span>PDF, DOC, DOCX, image or video</span>
                        <input
                          ref={billInputRef}
                          type="file"
                          accept={BILL_FILE_ACCEPT}
                          disabled={billUploading}
                          onChange={handleBillFileChange}
                        />
                      </label> */}

                      <label className={`cl-drawer__bill-drop${billFile ? ' has-file' : ''}${billUploading ? ' is-disabled' : ''}`}>
                        <Icon name="upload" size={20} strokeWidth={1.8} />
                        <span className="cl-drawer__bill-drop-text">
                          <strong title={billFile?.name}>
                            {billFile ? billFile.name : 'Upload document here'}
                          </strong>
                          <span>
                            {billFile
                              ? 'Click to choose a different file'
                              : billingInfo.billUrl
                                ? 'Choose a replacement · PDF, DOC, DOCX, image or video'
                                : 'PDF, DOC, DOCX, image or video'}
                          </span>
                        </span>
                        <span className="cl-drawer__bill-drop-btn">Browse</span>
                        <input
                          ref={billInputRef}
                          type="file"
                          accept={BILL_FILE_ACCEPT}
                          disabled={billUploading}
                          onChange={handleBillFileChange}
                        />
                      </label>
                      {billUploading && (
                        <div className="cl-drawer__bill-progress" role="status">
                          <span className="cl-drawer__bill-progress-track">
                            <span />
                          </span>
                          <span className="cl-drawer__card-meta">
                            Uploading bill…
                          </span>
                        </div>
                      )}

                      {billError && (
                        <p
                          className="cl-drawer__bill-notice cl-drawer__bill-notice--error"
                          role="alert"
                        >
                          {billError}
                        </p>
                      )}
                      {billSuccess && (
                        <p
                          className="cl-drawer__bill-notice cl-drawer__bill-notice--success"
                          role="status"
                        >
                          {billSuccess}
                        </p>
                      )}

                      <div className="cl-drawer__bill-actions">
                        <Button
                          disabled={!billFile || billUploading}
                          onClick={handleBillUpload}
                        >
                          <Icon name="upload" size={14} strokeWidth={2} />
                          {billUploading
                            ? 'Uploading…'
                            : billingInfo.billUrl
                              ? 'Re-upload Bill'
                              : 'Upload Bill'}
                        </Button>
                        {billingInfo.billUrl && (
                          <button
                            type="button"
                            className="cl-drawer__outline-btn"
                            onClick={() =>
                              window.open(
                                billingInfo.billUrl,
                                '_blank',
                                'noopener,noreferrer',
                              )
                            }
                          >
                            <Icon
                              name="eye"
                              d={EXTERNAL_ICON}
                              size={13}
                              strokeWidth={2}
                            />
                            View Bill
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {billingCustomer && (
                <>
                  {/* Invoices — editable */}
                  <div className="cl-drawer__card">
                    <div className="cl-drawer__card-head">
                      <div>
                        <h3 className="cl-drawer__card-title">
                          <Icon name="fileText" size={15} strokeWidth={2} />
                          Invoices
                        </h3>
                        <p className="cl-drawer__card-meta">
                          Invoice details are saved in the customer's billing
                          details.
                        </p>
                      </div>
                    </div>

                    <div className="cl-drawer__bill-form">
                      <label className="cl-drawer__bill-field">
                        <span>Invoice No</span>
                        <input
                          value={invoice.invoiceNo}
                          onChange={(event) =>
                            setInvoice((value) => ({
                              ...value,
                              invoiceNo: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="cl-drawer__bill-field">
                        <span>Date</span>
                        <input
                          type="date"
                          value={invoice.date}
                          onChange={(event) =>
                            setInvoice((value) => ({
                              ...value,
                              date: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="cl-drawer__bill-field">
                        <span>Amount</span>
                        <input
                          value={invoice.amount}
                          onChange={(event) =>
                            setInvoice((value) => ({
                              ...value,
                              amount: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="cl-drawer__bill-field">
                        <span>Status</span>
                        <select
                          value={invoice.status}
                          onChange={(event) =>
                            setInvoice((value) => ({
                              ...value,
                              status: event.target.value,
                            }))
                          }
                        >
                          <option value="PENDING">Pending</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="GENERATED">Generated</option>
                        </select>
                      </label>
                      <label className="cl-drawer__bill-field cl-drawer__bill-field--full">
                        <span>Invoice / Bill Link</span>
                        <input
                          value={invoice.billingLink}
                          placeholder="https://..."
                          onChange={(event) =>
                            setInvoice((value) => ({
                              ...value,
                              billingLink: event.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>

                    {invoiceError && (
                      <p
                        className="cl-drawer__bill-notice cl-drawer__bill-notice--error"
                        role="alert"
                      >
                        {invoiceError}
                      </p>
                    )}
                    {invoiceSuccess && (
                      <p
                        className="cl-drawer__bill-notice cl-drawer__bill-notice--success"
                        role="status"
                      >
                        {invoiceSuccess}
                      </p>
                    )}

                    <div className="cl-drawer__bill-actions">
                      <Button
                        disabled={invoiceSaving}
                        onClick={handleSaveInvoice}
                      >
                        <Icon name="check" size={14} strokeWidth={2} />
                        {invoiceSaving ? 'Saving…' : 'Save Invoice'}
                      </Button>
                    </div>
                  </div>

                  {/* Payment & GST */}
                  <div className="cl-drawer__card">
                    <div className="cl-drawer__card-head">
                      <h3 className="cl-drawer__card-title">
                        <Icon name="wallet" size={15} strokeWidth={2} />
                        Payment &amp; GST
                      </h3>
                    </div>
                    <div className="cl-drawer__fields">
                      <Field
                        label="GST Number"
                        value={billingCustomer.gstNumber ?? ''}
                      />
                      <Field
                        label="Total Paid"
                        value={formatCurrency(billingCustomer.amountPaid)}
                      />
                      <Field
                        label="Outstanding"
                        value={formatCurrency(billingCustomer.amountPending)}
                      />
                      <Field
                        label="GST Status"
                        value={
                          (() => {
                            const isInc =
                              apiDetails.profile?.includeGst !== undefined
                                ? String(apiDetails.profile?.includeGst)
                                : rowDetails?.includeGst !== undefined
                                ? String(rowDetails?.includeGst)
                                : apiDetails.profile?.isGstIncluded ?? rowDetails?.isGstIncluded
                            if (isInc === 'true' || isInc === '1' || isInc === 'yes') {
                              const amt = apiDetails.profile?.gstAmount || rowDetails?.gstAmount
                              return amt ? `Included (18% · ${formatCurrency(amt)})` : 'Included (18%)'
                            }
                            if (isInc === 'false' || isInc === '0' || isInc === 'no') {
                              return 'Excluded (0%)'
                            }
                            return '-'
                          })()
                        }
                      />
                      {(apiDetails.profile?.discountPercent || rowDetails?.discountPercent || apiDetails.profile?.discountAmount || rowDetails?.discountAmount) ? (
                        <Field
                          label="Discount"
                          value={
                            (() => {
                              const pct = apiDetails.profile?.discountPercent || rowDetails?.discountPercent
                              const amt = apiDetails.profile?.discountAmount || rowDetails?.discountAmount
                              if (pct && amt) return `${pct}% (${formatCurrency(amt)})`
                              if (pct) return `${pct}%`
                              if (amt) return formatCurrency(amt)
                              return '-'
                            })()
                          }
                        />
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          )}

          {activeTab === 'deliverables' && (
            <motion.div
              className="cl-drawer__deliverables"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <p className="cl-drawer__deliverables-intro">
                Everything we must deliver for this package, grouped by service.
              </p>
              {isSuperAdmin && (
                <div className="mb-4 space-y-2">
                  {!showAddService && (
                    <button
                      type="button"
                      className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                      onClick={() => {
                        setAddServiceSuccess('')
                        setServiceExpirationDate('')
                        setShowAddService(true)
                      }}
                    >
                      + Add Service
                    </button>
                  )}
                  {showAddService && (
                    <form
                      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void submitCustomerService()
                      }}
                    >
                      <p className="text-sm text-slate-600">The service will be assigned to its department head.</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1 text-sm font-medium">
                          <span>Service</span>
                          <select
                            className="block w-full rounded-lg border border-slate-300 p-2"
                            value={serviceToAdd}
                            onChange={(event) => setServiceToAdd(event.target.value)}
                            disabled={isAddingService || adminServiceCatalog.isPending}
                            required
                          >
                            <option value="">Select a service</option>
                            {availableServices.map((service) => (
                              <option key={service.id} value={service.id}>
                                {formatServiceName(service.serviceType)} · {formatServiceName(service.departmentType)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-sm font-medium">
                          <span>Service expiry date</span>
                          <input
                            className="block w-full rounded-lg border border-slate-300 p-2"
                            type="date"
                            value={serviceExpirationDate}
                            onChange={(event) => setServiceExpirationDate(event.target.value)}
                            disabled={isAddingService}
                            required
                          />
                        </label>
                      </div>
                      {adminServiceCatalog.isPending && <p role="status" className="text-sm">Loading services…</p>}
                      {adminServiceCatalog.isError && (
                        <p role="alert" className="text-sm text-red-700">Could not load the service catalog.</p>
                      )}
                      {adminServiceCatalog.isSuccess && availableServices.length === 0 && (
                        <p className="text-sm text-slate-600">There are no additional active services to assign.</p>
                      )}
                      {addServiceError && <p role="alert" className="text-sm text-red-700">{addServiceError}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          disabled={isAddingService}
                          onClick={() => {
                            setShowAddService(false)
                            setServiceToAdd('')
                            setAddServiceError('')
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                          disabled={isAddingService || !serviceToAdd || !serviceExpirationDate}
                        >
                          {isAddingService ? 'Adding…' : 'Add Service'}
                        </button>
                      </div>
                    </form>
                  )}
                  {addServiceSuccess && <p role="status" className="text-sm text-emerald-700">{addServiceSuccess}</p>}
                </div>
              )}
              <div className="cl-drawer__progress-card">
                <div className="cl-drawer__card-head">
                  <strong>
                    {apiDetails.serviceRowsLoading
                      ? 'Loading services...'
                      : hasDepartmentServiceSummary
                        ? `${doneCount} of ${services.length} services completed`
                        : 'No department services for this customer yet'}
                  </strong>
                  <strong>
                    {apiDetails.serviceRowsLoading
                      ? '—'
                      : hasDepartmentServiceSummary
                        ? `${services.length ? Math.round((doneCount / services.length) * 100) : 0}%`
                        : '—'}
                  </strong>
                </div>
                <div className="cl-drawer__progress-track">
                  <span
                    style={{
                      width: `${services.length && hasDepartmentServiceSummary && !apiDetails.serviceRowsLoading ? (doneCount / services.length) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              {apiDetails.serviceRowsLoading || !hasDepartmentServiceSummary ? null : services.length > 0 ? (
                <ul className="cl-drawer__deliverable-grid">
                  {services.map((service, index) => (
                    <li
                      key={`${service.name}-${index}`}
                      className="cl-drawer__deliverable"
                    >
                      <div className="cl-drawer__deliverable-head">
                        <span
                          className="cl-drawer__service-dot"
                          style={{
                            background:
                              SERVICE_DOT_COLORS[index % SERVICE_DOT_COLORS.length],
                          }}
                        />
                        <strong>{service.name}</strong>
                        {service.status ? (
                          <span
                            className={`cl-drawer__service-pill cl-drawer__service-pill--${service.status}`}
                          >
                            {service.status === 'pending' && (
                              <Icon
                                name="clock"
                                d={HOURGLASS_ICON}
                                size={14}
                              />
                            )}
                            {STATUS_LABEL[service.status]}
                          </span>
                        ) : (
                          <span className="cl-drawer__service-pill cl-drawer__service-pill--unavailable">
                            Status unavailable
                          </span>
                        )}
                        {isSuperAdmin && (service.serviceType || service.departmentType) && (
                          <button
                            type="button"
                            className="cl-drawer__delete-service"
                            onClick={() => openDeleteServiceDialog(service)}
                            aria-label={`Delete ${service.name}`}
                            title={`Delete ${service.name}`}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5" />
                            </svg>
                          </button>
                        )}
                      </div>
                      {(() => {
                        if (service.row) {
                          return (
                            <p className="cl-drawer__deliverable-status">
                              {getDeliverySummary(service.row)}
                            </p>
                          )
                        }
                        const rawOnboardingStatus =
                          (profile as any)?.onboardingStatus ??
                          (current?.rawCustomer as any)?.onboardingStatus ??
                          (current as any)?.onboardingStatus ??
                          current?.status
                        const onboardingServiceDone = services.some(
                          (s) =>
                            (s.serviceType?.toUpperCase().includes('ONBOARDING') ||
                              s.name.toLowerCase().includes('onboarding')) &&
                            s.status === 'completed'
                        )
                        const isOnboardingCompleted =
                          toOnboardingStatus(String(rawOnboardingStatus || '')) === 'completed' ||
                          onboardingServiceDone
                        if (!isSuperAdmin && !isOnboardingCompleted) {
                          return (
                            <p className="cl-drawer__deliverable-status">
                              No service status is available because the customer is not onboarded. Please contact the Onboarding Department.
                            </p>
                          )
                        }
                        return null
                      })()}
                      {service.row && (
                        <details className="cl-drawer__deliverable-details">
                          <summary>View service details</summary>
                          <div className="mt-2 space-y-2">
                            <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                              <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                Service overview
                              </summary>
                              <div className="mt-2">
                                <DetailGrid
                                  data={getServiceRowFields(service.row)}
                                  exclude={['customerId', 'serviceType', 'status', 'onboardingStatus', 'createdAt', 'updatedAt', 'customerDetails', 'departmentStatuses', 'deliveryStatus', 'callStatus', 'automationDetails']}
                                />
                              </div>
                            </details>
                            {service.row.customerDetails && (
                              <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                                <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                  Customer service data
                                </summary>
                                <div className="mt-2">
                                  <DetailGrid data={service.row.customerDetails} />
                                </div>
                              </details>
                            )}
                            {service.row.departmentStatuses && (
                              <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                                <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                  Department statuses
                                </summary>
                                <div className="mt-2">
                                  <DetailGrid data={service.row.departmentStatuses} />
                                </div>
                              </details>
                            )}
                            {service.row.deliveryStatus && (
                              <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                                <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                  Delivery
                                </summary>
                                <div className="mt-2">
                                  <DetailGrid data={service.row.deliveryStatus} />
                                </div>
                              </details>
                            )}
                            {service.row.callStatus && (
                              <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                                <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                  Call details
                                </summary>
                                <div className="mt-2">
                                  <DetailGrid data={service.row.callStatus} />
                                </div>
                              </details>
                            )}
                            {(() => {
                              const isAuto =
                                String(service.name || '').toUpperCase().includes('AUTO') ||
                                String(service.row?.serviceType || '').toUpperCase().includes('AUTO')
                              if (!isAuto) return null
                              const fromRow = (service.row as any)?.automationDetails
                              const fromCustomerServices = Array.isArray((customer as any)?.services)
                                ? (customer as any).services.find((s: any) =>
                                    String(s?.serviceType || '').toUpperCase().includes('AUTO'),
                                  )?.automationDetails
                                : undefined
                              const fromRawServices = Array.isArray((customer as any)?.rawCustomer?.services)
                                ? (customer as any).rawCustomer.services.find((s: any) =>
                                    String(s?.serviceType || '').toUpperCase().includes('AUTO'),
                                  )?.automationDetails
                                : undefined
                              const autoDetails = fromRow ?? fromCustomerServices ?? fromRawServices
                              if (
                                !autoDetails ||
                                (autoDetails.detailsSubmitted !== true &&
                                  autoDetails.status !== 'SUBMITTED' &&
                                  !autoDetails.apiLink)
                              ) {
                                return null
                              }
                              return (
                                <details className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                                  <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                    Automation Submitted Details
                                  </summary>
                                  <div className="mt-2">
                                    <AutomationSubmittedDetailsBlock details={autoDetails} />
                                  </div>
                                </details>
                              )
                            })()}
                            {service.row.updatedAt && (
                              <p className="cl-drawer__deliverable-updated">
                                Updated {formatTimestamp(service.row.updatedAt)}
                              </p>
                            )}
                          </div>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="cl-drawer__empty">
                  No customer service rows found.
                </p>
              )}
            </motion.div>
          )}

          {activeTab === 'activity' && (() => {
            const counts = updates.reduce(
              (acc, item) => {
                const cat = getUpdateCategory(item)
                acc[cat] += 1
                return acc
              },
              { status: 0, email: 0, remark: 0, call: 0, registration: 0 },
            )
            const filterPills: {
              id: 'all' | 'status' | 'email' | 'remark' | 'call' | 'registration'
              label: string
              count: number
            }[] = [
              { id: 'all', label: 'All', count: updates.length },
              ...(counts.status > 0
                ? [{ id: 'status' as const, label: 'Status changes', count: counts.status }]
                : []),
              ...(counts.email > 0
                ? [{ id: 'email' as const, label: 'Emails', count: counts.email }]
                : []),
              ...(counts.remark > 0
                ? [{ id: 'remark' as const, label: 'Remarks', count: counts.remark }]
                : []),
              ...(counts.call > 0
                ? [{ id: 'call' as const, label: 'Calls', count: counts.call }]
                : []),
              ...(counts.registration > 0
                ? [{ id: 'registration' as const, label: 'Registrations', count: counts.registration }]
                : []),
            ]
            const filteredUpdates =
              updatesFilter === 'all'
                ? updates
                : updates.filter((item) => getUpdateCategory(item) === updatesFilter)
            const groupedUpdates = groupUpdatesByDate(filteredUpdates)

            return (
              <motion.div
                className="cl-drawer__card cl-updates-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                <div className="cl-drawer__card-head">
                  <div>
                    <h3>All updates</h3>
                    <p className="cl-drawer__card-meta">
                      Status changes and remarks recorded for {contactName}.
                    </p>
                  </div>
                </div>

                {updates.length > 0 && (
                  <div className="cl-updates__filters" role="tablist" aria-label="Filter updates">
                    {filterPills.map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        role="tab"
                        aria-selected={updatesFilter === pill.id}
                        className={`cl-updates__filter-pill${
                          updatesFilter === pill.id ? ' is-active' : ''
                        }`}
                        onClick={() => setUpdatesFilter(pill.id)}
                      >
                        <span>{pill.label}</span>
                        <span className="cl-updates__filter-count">{pill.count}</span>
                      </button>
                    ))}
                  </div>
                )}

                {filteredUpdates.length > 0 ? (
                  <div className="cl-updates__groups">
                    {groupedUpdates.map((group) => (
                      <div key={group.dateLabel || 'other'} className="cl-updates__group">
                        {group.dateLabel && (
                          <div className="cl-updates__date-label">{group.dateLabel}</div>
                        )}
                        <ol className="cl-timeline-list">
                          {group.items.map((update, index) => {
                            const badge = getUpdateBadge(update)
                            const iconTone = getUpdateIconTone(update)
                            const timeText = formatTimeOnly(update.timestamp)
                            return (
                              <li
                                key={`${update.title}-${update.timestamp}-${index}`}
                                className={`cl-timeline-row ${iconTone}`}
                              >
                                <span className="cl-timeline-row__icon">
                                  <Icon name={updateIcon(update)} size={15} strokeWidth={1.9} />
                                </span>
                                <div className="cl-timeline-row__card">
                                  <div className="cl-timeline-row__main">
                                    <strong>{update.title}</strong>
                                    {update.detail && <p>{update.detail}</p>}
                                  </div>
                                  <div className="cl-timeline-row__meta">
                                    {update.callStatus ? (
                                      <span
                                        className={`cl-drawer__call-status is-${update.callStatus}`}
                                      >
                                        {CALL_STATUS_LABELS[update.callStatus]}
                                      </span>
                                    ) : (
                                      <span className={`cl-timeline-pill ${badge.tone}`}>
                                        {badge.label}
                                      </span>
                                    )}
                                    {timeText && (
                                      <time dateTime={update.timestamp}>{timeText}</time>
                                    )}
                                  </div>
                                </div>
                              </li>
                            )
                          })}
                        </ol>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="cl-drawer__empty">No updates have been recorded.</p>
                )}
              </motion.div>
            )
          })()}

          {activeTab === 'recurring' && (
            <motion.div
              className="cl-drawer__stack"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              {recurringQuery.isLoading ? (
                <div className="cl-drawer__card">
                  <p className="cl-drawer__empty">Loading recurring updates…</p>
                </div>
              ) : recurringQuery.isError ? (
                <div className="cl-drawer__card">
                  <p className="cl-drawer__empty">
                    {recurringQuery.error instanceof Error
                      ? recurringQuery.error.message
                      : 'Unable to load recurring updates.'}
                  </p>
                  <button
                    type="button"
                    className="cl-drawer__outline-btn"
                    onClick={() => recurringQuery.refetch()}
                  >
                    Try again
                  </button>
                </div>
              ) : recurringQuery.data ? (
                <>
                  <div className="cl-drawer__card">
                    <div className="cl-drawer__card-head">
                      <div>
                        <h3>Current recurring summary</h3>
                      </div>
                      <button
                        type="button"
                        className="cl-drawer__outline-btn"
                        onClick={() => recurringQuery.refetch()}
                        disabled={recurringQuery.isFetching}
                      >
                        {recurringQuery.isFetching ? 'Refreshing…' : 'Refresh'}
                      </button>
                    </div>
                    <div className="cl-recurring-summary">
                      <div className="cl-recurring-summary__item">
                        <span>Created at</span>
                        <strong>
                          {recurringQuery.data.createdAt
                            ? formatTimestamp(recurringQuery.data.createdAt)
                            : '—'}
                        </strong>
                      </div>
                      <div className="cl-recurring-summary__item">
                        <span>Updated at</span>
                        <strong>
                          {recurringQuery.data.updatedAt
                            ? formatTimestamp(recurringQuery.data.updatedAt)
                            : '—'}
                        </strong>
                      </div>
                      <div className="cl-recurring-summary__item">
                        <span>Expiration at</span>
                        <strong>
                          {recurringQuery.data.expirationAt
                            ? formatTimestamp(recurringQuery.data.expirationAt)
                            : '—'}
                        </strong>
                      </div>
                      <div className="cl-recurring-summary__item">
                        <span>Current status</span>
                        <div>
                          <span
                            className={`cl-timeline-pill ${getStatusPillTone(
                              recurringQuery.data.currentStatus,
                            )}`}
                          >
                            {recurringQuery.data.currentStatus || '—'}
                          </span>
                        </div>
                      </div>
                      <div className="cl-recurring-summary__item">
                        <span>Assigned to</span>
                        <strong>{recurringQuery.data.currentAssignedUser || '—'}</strong>
                      </div>
                      <div className="cl-recurring-summary__item">
                        <span>Department</span>
                        <div>
                          {recurringQuery.data.departmentType ? (
                            <span className="cl-timeline-pill is-info">
                              {recurringQuery.data.departmentType}
                            </span>
                          ) : (
                            <strong>—</strong>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {recurringQuery.data.services.length > 0 && (
                    <div className="cl-drawer__card">
                      <div className="cl-drawer__card-head">
                        <div>
                          <h3>Department services</h3>
                        </div>
                      </div>
                      <div className="cl-recurring-services">
                        {recurringQuery.data.services.map((service, index) => (
                          <div
                            key={`${service.serviceType || 'service'}-${index}`}
                            className="cl-recurring-services__row"
                          >
                            <div className="cl-recurring-services__left">
                              <strong>{service.serviceType || `Service ${index + 1}`}</strong>
                              {service.assignedUser && <span>{service.assignedUser}</span>}
                            </div>
                            <div className="cl-recurring-services__right">
                              <span
                                className={`cl-timeline-pill ${getStatusPillTone(service.status)}`}
                              >
                                {service.status || 'PENDING'}
                              </span>
                              {service.expirationAt && (
                                <time dateTime={service.expirationAt}>
                                  Expires {formatTimestamp(service.expirationAt)}
                                </time>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="cl-drawer__card">
                    <div className="cl-drawer__card-head">
                      <div>
                        <h3>Lifecycle timeline</h3>
                      </div>
                    </div>
                    {recurringQuery.data.events.length > 0 ? (
                      <ol className="cl-timeline-list">
                        {recurringQuery.data.events.map((entry, index) => {
                          const eventLabel: Record<string, string> = {
                            CUSTOMER_CREATED: 'Customer created',
                            SERVICE_CREATED: 'Service created',
                            USER_ASSIGNED: 'User assigned',
                            USER_REASSIGNED: 'User reassigned',
                            STATUS_CHANGED: 'Status changed',
                            SERVICE_EXPIRATION: 'Service expiration',
                          }
                          const meta = getRecurringEventMeta(entry)
                          const detailText = [
                            entry.serviceType,
                            entry.phaseName,
                            entry.fromUser && entry.toUser
                              ? `${entry.fromUser} → ${entry.toUser}`
                              : entry.toUser,
                            entry.oldValue && entry.newValue
                              ? `${entry.oldValue} → ${entry.newValue}`
                              : entry.newValue,
                            entry.performedBy ? `By ${entry.performedBy}` : '',
                            entry.remarks || '',
                          ]
                            .filter(Boolean)
                            .join(' · ')
                          return (
                            <li
                              key={`${entry.id ?? entry.occurredAt ?? index}-${index}`}
                              className={`cl-timeline-row ${meta.iconTone}`}
                            >
                              <span className="cl-timeline-row__icon">
                                <Icon name={meta.icon} size={15} strokeWidth={1.9} />
                              </span>
                              <div className="cl-timeline-row__card">
                                <div className="cl-timeline-row__main">
                                  <strong>
                                    {eventLabel[entry.type] || entry.type.replaceAll('_', ' ')}
                                  </strong>
                                  {detailText && <p>{detailText}</p>}
                                </div>
                                <div className="cl-timeline-row__meta">
                                  <span className={`cl-timeline-pill ${meta.pillTone}`}>
                                    {meta.pillLabel}
                                  </span>
                                  {entry.occurredAt && (
                                    <time dateTime={entry.occurredAt}>
                                      {formatTimestamp(entry.occurredAt)}
                                    </time>
                                  )}
                                </div>
                              </div>
                            </li>
                          )
                        })}
                      </ol>
                    ) : (
                      <p className="cl-drawer__empty">No lifecycle events have been recorded.</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="cl-drawer__card">
                  <p className="cl-drawer__empty">
                    No recurring lifecycle has been recorded for this customer.
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {/* Duplicate businesses */}
          {activeTab === 'duplicates' && (
            <motion.div
              className="cl-drawer__stack"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="cl-drawer__card">
                <div className="cl-drawer__card-head">
                  <div>
                    <h3>Other Businesses ({duplicateItems.length})</h3>
                    <p className="cl-drawer__card-meta">
                      Other businesses registered under the same owner, email, or phone number.
                    </p>
                  </div>
                </div>

                <div className="cl-drawer__dup-list">
                  {duplicateItems.map((duplicate: any, dupIndex: number) => {
                    const dupId = String(
                      duplicate?.duplicateCustomerId ||
                        duplicate?.customerId ||
                        duplicate?.id ||
                        `${customer.id}-dup-${dupIndex}`,
                    )
                    const name =
                      duplicate?.businessName ||
                      duplicate?.customerDetails?.businessName ||
                      duplicate?.brandName ||
                      'Business'
                    const owner =
                      duplicate?.ownerName ||
                      duplicate?.customerDetails?.ownerName ||
                      customer.contactName ||
                      '—'
                    const email =
                      duplicate?.email ||
                      duplicate?.customerDetails?.email ||
                      '—'
                    const phone =
                      duplicate?.phoneNumber ||
                      duplicate?.contact ||
                      duplicate?.phone ||
                      duplicate?.customerDetails?.phoneNumber ||
                      '—'
                    const gst =
                      duplicate?.gstNumber ||
                      duplicate?.customerDetails?.gstNumber ||
                      '—'
                    const address =
                      duplicate?.address ||
                      duplicate?.customerDetails?.address ||
                      [
                        duplicate?.customerDetails?.area,
                        duplicate?.customerDetails?.city,
                        duplicate?.customerDetails?.state,
                      ]
                        .filter(Boolean)
                        .join(', ') ||
                      '—'
                    const rawStatus =
                      duplicate?.completeServiceStatus ||
                      duplicate?.onboardingStatus ||
                      duplicate?.status ||
                      'pending'
                    const status = toOnboardingStatus(rawStatus) || 'pending'
                    const services = Array.isArray(duplicate?.services)
                      ? duplicate.services
                      : duplicate?.serviceType
                        ? [
                            {
                              serviceType: duplicate.serviceType,
                              status: rawStatus,
                            },
                          ]
                        : []

                    const isCurrentlyActive =
                      String(activeCustomer?.id) === dupId

                    return (
                      <div key={dupId} className="cl-drawer__dup-card">
                        <div className="cl-drawer__dup-card-head">
                          <div className="cl-drawer__dup-card-badges">
                            <span className="cl-drawer__dup-badge">
                              Other Business {dupIndex + 1}
                            </span>
                            <span
                              className={`cl-drawer__service-pill cl-drawer__service-pill--${status}`}
                            >
                              {STATUS_LABEL[status]}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              className="cl-drawer__outline-btn"
                              style={{
                                color: 'var(--color-blue-600)',
                                borderColor: 'var(--color-blue-200)',
                                backgroundColor: 'var(--color-blue-50)',
                              }}
                              title="Open editable form for this business in new tab"
                              onClick={() => {
                                const url = getCustomerFormUrl(phone, true, dupId)
                                if (url) {
                                  window.open(url, '_blank')
                                } else if (onOpenFullPage) {
                                  onOpenFullPage({
                                    ...customer,
                                    id: dupId,
                                    phone,
                                    hasDuplicateCustomer: true,
                                  })
                                }
                              }}
                            >
                              <Icon
                                name="eye"
                                d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h6"
                                size={13}
                                strokeWidth={2}
                              />
                              Edit Form
                            </button>

                            <button
                              type="button"
                              className="cl-drawer__outline-btn"
                              onClick={() => {
                                const matched = allBusinesses.find(
                                  (b) => String(b.id) === dupId,
                                )
                                if (matched) {
                                  setActiveCustomer(matched as any)
                                  setActiveTab('overview')
                                }
                              }}
                            >
                              <Icon
                                name="eye"
                                d={EXTERNAL_ICON}
                                size={13}
                                strokeWidth={2}
                              />
                              {isCurrentlyActive ? 'Viewing now' : 'View details'}
                            </button>
                          </div>
                        </div>

                        <h4 className="cl-drawer__dup-card-name">{name}</h4>

                        <div className="cl-drawer__dup-card-rows">
                          <div className="cl-drawer__dup-card-row">
                            <span className="cl-drawer__dup-card-label">
                              Owner
                            </span>
                            <span className="cl-drawer__dup-card-value">
                              {owner}
                            </span>
                          </div>
                          <div className="cl-drawer__dup-card-row">
                            <span className="cl-drawer__dup-card-label">
                              Phone
                            </span>
                            <span className="cl-drawer__dup-card-value">
                              {phone}
                            </span>
                          </div>
                          <div className="cl-drawer__dup-card-row">
                            <span className="cl-drawer__dup-card-label">
                              Email
                            </span>
                            <span className="cl-drawer__dup-card-value">
                              {email}
                            </span>
                          </div>
                          <div className="cl-drawer__dup-card-row">
                            <span className="cl-drawer__dup-card-label">
                              GST
                            </span>
                            <span className="cl-drawer__dup-card-value">
                              {gst}
                            </span>
                          </div>
                          <div className="cl-drawer__dup-card-row">
                            <span className="cl-drawer__dup-card-label">
                              Address
                            </span>
                            <span className="cl-drawer__dup-card-value">
                              {address}
                            </span>
                          </div>
                        </div>

                        {services.length > 0 && (
                          <div className="cl-drawer__dup-services">
                            <span className="cl-drawer__dup-services-title">
                              Services
                            </span>
                            <div className="cl-drawer__dup-services-list">
                              {services.map((s: any, sIdx: number) => {
                                const sName = formatServiceName(
                                  s?.serviceType || s?.name,
                                )
                                const sStatus =
                                  toOnboardingStatus(s?.status) || 'pending'
                                return (
                                  <span
                                    key={`${sName}-${sIdx}`}
                                    className={`cl-drawer__service-pill cl-drawer__service-pill--${sStatus}`}
                                  >
                                    {sName} · {STATUS_LABEL[sStatus]}
                                  </span>
                                )
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </motion.div>
          )}
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {servicePendingDelete && (
          <motion.div
            className="cl-delete-service-overlay"
            role="presentation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDeleteServiceDialog()
            }}
          >
            <motion.div
              className="cl-delete-service-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-customer-service-title"
              aria-describedby="delete-customer-service-description"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
            >
              <div className="cl-delete-service-dialog__icon" aria-hidden="true">!</div>
              <h2 id="delete-customer-service-title">Delete service?</h2>
              <p id="delete-customer-service-description">
                This will remove <strong>{servicePendingDelete.name}</strong> from this
                customer. The global service definition and other customers are not affected.
              </p>
              <label htmlFor="delete-customer-service-confirmation">
                Type <strong>Delete</strong> to confirm
              </label>
              <input
                id="delete-customer-service-confirmation"
                value={deleteServiceConfirmation}
                onChange={(event) => {
                  setDeleteServiceConfirmation(event.target.value)
                  setDeleteServiceError('')
                }}
                autoComplete="off"
                autoFocus
                placeholder="Delete"
                disabled={isDeletingService}
              />
              {deleteServiceError && (
                <p className="cl-delete-service-dialog__error" role="alert">
                  {deleteServiceError}
                </p>
              )}
              <div className="cl-delete-service-dialog__actions">
                <button
                  type="button"
                  className="cl-delete-service-dialog__cancel"
                  onClick={closeDeleteServiceDialog}
                  disabled={isDeletingService}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="cl-delete-service-dialog__confirm"
                  onClick={confirmDeleteService}
                  disabled={deleteServiceConfirmation !== 'Delete' || isDeletingService}
                >
                  {isDeletingService ? 'Deleting...' : 'Delete service'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  , document.body)
}

function serviceSelectionKey(service: DrawerDepartmentServiceItem) {
  return `${service.serviceType || ''}|${service.departmentType || ''}|${service.name}`
}

function toOnboardingStatus(status?: string): OnboardingStatus | undefined {
  const normalized = status?.toLowerCase().replaceAll('_', '-')
  if (normalized === 'completed') return 'completed'
  if (normalized === 'in-progress') return 'in-progress'
  if (normalized === 'pending') return 'pending'
  return undefined
}

const DEPARTMENT_SERVICE_ORDER = [
  'SUPPORT_DEPARTMENT',
  'RECURRING_DEPARTMENT',
  'BILLING_DEPARTMENT',
  'SMO_DEPARTMENT',
  'SEO_DEPARTMENT',
  'WEBSITE_DEPARTMENT',
  'AUTOMATION_DEPARTMENT',
  'ADVERTISEMENT_DEPARTMENT',
  'ONBOARDING_DEPARTMENT',
  'GOOGLE_DEPARTMENT',
]

const DEPARTMENT_SERVICE_LABELS: Record<string, string> = {
  SUPPORT_DEPARTMENT: 'Support',
  RECURRING_DEPARTMENT: 'Support',
  BILLING_DEPARTMENT: 'Billing',
  SMO_DEPARTMENT: 'SMO',
  SEO_DEPARTMENT: 'SEO',
  WEBSITE_DEPARTMENT: 'Website',
  AUTOMATION_DEPARTMENT: 'Automation',
  ADVERTISEMENT_DEPARTMENT: 'Advertisement',
  ONBOARDING_DEPARTMENT: 'Onboarding',
  GOOGLE_DEPARTMENT: 'Google',
  AUTOWEBSION_DEPARTMENT: 'Website & Automation',
}

interface DrawerUpdate {
  title: string
  detail: string
  timestamp: string
  tone?: 'completed'
  callStatus?: CallStatusTone
}

type CallStatusTone = 'answered' | 'no-answer' | 'missed'

const CALL_STATUS_LABELS: Record<CallStatusTone, string> = {
  answered: 'Answered',
  'no-answer': 'No answer',
  missed: 'Missed call',
}

function normalizeCallStatus(status?: string): CallStatusTone {
  const normalized = String(status || '').trim().toLowerCase().replace(/[_-]+/g, ' ')
  if (/\b(answered|connected|completed|success)\b/.test(normalized) && !/\b(no|not|un)\s*answer/.test(normalized)) {
    return 'answered'
  }
  if (/\b(missed|missed callback|callback missed)\b/.test(normalized)) return 'missed'
  return 'no-answer'
}

function buildCallUpdate(call: AirtelCallSummary): DrawerUpdate {
  const callStatus = normalizeCallStatus(call.overallCallStatus)
  const department = call.departmentType
    ? formatServiceName(call.departmentType.replace(/_DEPARTMENT$/i, ''))
    : 'Customer'
  const direction = call.callType ? formatServiceName(call.callType) : 'Call'
  const duration = call.conversationDurationMs ?? call.durationMs
  const durationDetail = duration != null && duration > 0
    ? ` \u00b7 ${Math.floor(duration / 60000)}m ${Math.floor((duration % 60000) / 1000)}s`
    : ''

  const scoreDetail = call.analysisStatus === 'DONE'
    ? [call.analysisScore != null ? `Score ${call.analysisScore}/100` : '', outcomeLabel(call.analysisOutcome)]
        .filter(Boolean)
        .map((part) => ` \u00b7 ${part}`)
        .join('')
    : ''

  return {
    title: `${department} customer call`,
    detail: `${direction}${durationDetail}${scoreDetail}`,
    timestamp: call.callTimestamp || call.createdAt || '',
    callStatus,
  }
}

function isCompletedUpdate(update: { title: string; tone?: 'completed' }) {
  return update.tone === 'completed' || /\bcompleted\b/i.test(update.title)
}

function updateIcon(update: { title: string; tone?: 'completed' }) {
  if (isCompletedUpdate(update)) return 'done' as const
  if (/\bcall\b/i.test(update.title)) return 'phone' as const
  if (/\b(email|mail|acknowledgement)\b/i.test(update.title)) {
    return 'mail' as const
  }
  if (/\bregistered\b/i.test(update.title)) return 'userIn' as const
  if (/\bremark\b|review reply/i.test(update.title)) return 'messageSquare' as const
  return 'clock' as const
}

function getUpdateCategory(update: DrawerUpdate): 'status' | 'email' | 'remark' | 'call' | 'registration' {
  if (/\b(email|mail|acknowledgement)\b/i.test(update.title)) return 'email'
  if (/\bremark\b|review reply/i.test(update.title)) return 'remark'
  if (/\bregistered\b/i.test(update.title)) return 'registration'
  if (update.callStatus || /\bcall\b/i.test(update.title)) return 'call'
  return 'status'
}

function getUpdateIconTone(update: DrawerUpdate): string {
  if (isCompletedUpdate(update)) return 'is-completed'
  const cat = getUpdateCategory(update)
  if (cat === 'email') return 'is-email'
  if (cat === 'call') return 'is-call'
  if (cat === 'registration' || cat === 'remark') return 'is-neutral'
  return 'is-pending'
}

function getUpdateBadge(update: DrawerUpdate): { label: string; tone: string } {
  const cat = getUpdateCategory(update)
  if (cat === 'email') return { label: 'Email', tone: 'is-info' }
  if (cat === 'remark') return { label: 'Remark', tone: 'is-neutral' }
  if (cat === 'registration') return { label: 'Registered', tone: 'is-neutral' }
  if (isCompletedUpdate(update)) return { label: 'Completed', tone: 'is-completed' }
  if (/\bin progress\b/i.test(update.title)) return { label: 'In progress', tone: 'is-info' }
  if (/\bcancelled\b/i.test(update.title)) return { label: 'Cancelled', tone: 'is-danger' }
  return { label: 'Pending', tone: 'is-pending' }
}

function getStatusPillTone(status?: string | null): string {
  const upper = String(status || '').toUpperCase()
  if (upper.includes('COMPLET')) return 'is-completed'
  if (upper.includes('IN_PROGRESS') || upper.includes('ACTIVE')) return 'is-info'
  if (upper.includes('CANCEL')) return 'is-danger'
  return 'is-pending'
}

function getRecurringEventMeta(entry: {
  type: string
  newValue?: string | null
}): { icon: 'done' | 'clock' | 'userIn' | 'users' | 'history'; iconTone: string; pillLabel: string; pillTone: string } {
  if (entry.type === 'CUSTOMER_CREATED') {
    return { icon: 'userIn', iconTone: 'is-neutral', pillLabel: 'Created', pillTone: 'is-neutral' }
  }
  if (entry.type === 'SERVICE_CREATED') {
    const isCompleted = String(entry.newValue || '').toUpperCase() === 'COMPLETED'
    return {
      icon: isCompleted ? 'done' : 'clock',
      iconTone: isCompleted ? 'is-completed' : 'is-pending',
      pillLabel: isCompleted ? 'Completed' : entry.newValue ? formatServiceName(entry.newValue) : 'Created',
      pillTone: isCompleted ? 'is-completed' : 'is-pending',
    }
  }
  if (entry.type === 'USER_ASSIGNED' || entry.type === 'USER_REASSIGNED') {
    return {
      icon: 'userIn',
      iconTone: 'is-email',
      pillLabel: entry.type === 'USER_REASSIGNED' ? 'Reassigned' : 'Assigned',
      pillTone: 'is-info',
    }
  }
  if (entry.type === 'SERVICE_EXPIRATION') {
    return { icon: 'clock', iconTone: 'is-pending', pillLabel: 'Scheduled', pillTone: 'is-pending' }
  }
  if (entry.type === 'STATUS_CHANGED') {
    const isCompleted = String(entry.newValue || '').toUpperCase() === 'COMPLETED'
    return {
      icon: isCompleted ? 'done' : 'clock',
      iconTone: isCompleted ? 'is-completed' : 'is-pending',
      pillLabel: entry.newValue ? formatServiceName(entry.newValue) : 'Updated',
      pillTone: getStatusPillTone(entry.newValue),
    }
  }
  return { icon: 'history', iconTone: 'is-neutral', pillLabel: 'Event', pillTone: 'is-neutral' }
}

function formatDateGroupLabel(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase()
}

function formatTimeOnly(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date
    .toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    .toLowerCase()
}

function groupUpdatesByDate(items: DrawerUpdate[]): { dateLabel: string; items: DrawerUpdate[] }[] {
  const groups: { dateLabel: string; items: DrawerUpdate[] }[] = []
  const byLabel = new Map<string, DrawerUpdate[]>()
  for (const item of items) {
    const label = formatDateGroupLabel(item.timestamp)
    let list = byLabel.get(label)
    if (!list) {
      list = []
      byLabel.set(label, list)
      groups.push({ dateLabel: label, items: list })
    }
    list.push(item)
  }
  return groups
}

function buildServiceStatusUpdates(rows: CustomerServiceRow[]): DrawerUpdate[] {
  const updates: DrawerUpdate[] = []
  const seen = new Set<string>()

  const add = (key: string, update: DrawerUpdate) => {
    if (seen.has(key)) return
    seen.add(key)
    updates.push(update)
  }

  rows.forEach((row) => {
    const rowDepartment = formatServiceName(
      row.serviceType || row.callStatus?.departmentType || 'Department',
    )
    const rowTimestamp = row.updatedAt || row.createdAt || ''

    Object.entries(row.departmentStatuses ?? {}).forEach(([department, details]) => {
      const departmentName =
        DEPARTMENT_SERVICE_LABELS[department.toUpperCase()] ??
        formatServiceName(department.replace(/_DEPARTMENT$/i, ''))
      const rawStatus = details?.status || (details?.onboarded ? 'COMPLETED' : 'PENDING')
      const status = formatServiceName(rawStatus)
      add(`status:${department}:${rawStatus}`, {
        title: `${departmentName} ${status.toLowerCase()}`,
        detail: `${departmentName} service status changed to ${status}.`,
        timestamp:
          details?.completedAt || details?.updatedAt || details?.timestamp || rowTimestamp,
        tone: rawStatus.toUpperCase() === 'COMPLETED' || details?.onboarded
          ? 'completed'
          : undefined,
      })
    })

    const rawCallStatus = row.callStatus as
      | CustomerServiceRow['callStatus']
      | string
      | undefined
    if (rawCallStatus) {
      const call = typeof rawCallStatus === 'string'
        ? { status: rawCallStatus }
        : rawCallStatus
      const callLabel = call.status || (call.connected === true ? 'Connected' : call.connected === false ? 'Not answered' : '')
      if (callLabel) {
        add(`call:${rowDepartment}:${callLabel}:${call.lastCallDate || ''}`, {
          title: `${rowDepartment} customer call`,
          detail: call.callNotes || '',
          timestamp: call.lastCallDate || call.updatedAt || rowTimestamp,
          callStatus: normalizeCallStatus(callLabel),
        })
      }
    }

    if (row.isMailSent) {
      add(`mail:${rowDepartment}:draft`, {
        title: `${rowDepartment} email sent`,
        detail: 'The department email was sent to the customer.',
        timestamp: rowTimestamp,
      })
    }
    if (row.serviceDeliverySent) {
      add(`mail:${rowDepartment}:delivery`, {
        title: `${rowDepartment} acknowledgement sent`,
        detail: 'The service delivery acknowledgement was sent to the customer.',
        timestamp: rowTimestamp,
      })
    }
  })

  return updates
}

function getDepartmentServices(
  departmentStatuses: CustomerServiceRow['departmentStatuses'],
  serviceRow: CustomerServiceRow | undefined,
  currentDepartment: string,
) {
  if (!departmentStatuses) return []

  const normalizedCurrentDepartment = currentDepartment.toUpperCase()
  return Object.entries(departmentStatuses)
    .sort(([a], [b]) => {
      const aOrder = DEPARTMENT_SERVICE_ORDER.indexOf(a.toUpperCase())
      const bOrder = DEPARTMENT_SERVICE_ORDER.indexOf(b.toUpperCase())
      return (aOrder < 0 ? Number.MAX_SAFE_INTEGER : aOrder) -
        (bOrder < 0 ? Number.MAX_SAFE_INTEGER : bOrder)
    })
    .map(([department, details]) => {
      const normalizedDepartment = department.toUpperCase()
      const isCurrentDepartment =
        normalizedDepartment === normalizedCurrentDepartment ||
        (normalizedDepartment === 'RECURRING_DEPARTMENT' &&
          normalizedCurrentDepartment === 'SUPPORT_DEPARTMENT') ||
        (normalizedDepartment === 'AUTOWEBSION_DEPARTMENT' &&
          ['WEBSITE_DEPARTMENT', 'AUTOMATION_DEPARTMENT'].includes(
            normalizedCurrentDepartment,
          ))

      return {
        name:
          DEPARTMENT_SERVICE_LABELS[normalizedDepartment] ??
          formatServiceName(department.replace(/_DEPARTMENT$/i, '')),
        status: toOnboardingStatus(
          details?.status || (details?.onboarded ? 'COMPLETED' : undefined),
        ),
        row: isCurrentDepartment ? serviceRow : undefined,
        departmentType: department,
      }
    })
}

export function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function formatServiceName(value?: string): string {
  if (!value) return 'Customer service'
  return value
    .replaceAll('_', ' ')
    .replaceAll('-', ' ')
    .toLowerCase()
    .replace(/\b\w+/g, (word) =>
      ['smo', 'seo', 'smm', 'crm', 'gmb', 'ai'].includes(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
}

function formatTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
}

function formatValue(value: unknown): string {
      // API dates arrive as "2026-11-12T11:46:28"; show them readable, never with the "T".
      if (typeof value === 'string') return formatIfDate(value)
      if (Array.isArray(value)) {
        return value.map((item) => formatValue(item)).filter(Boolean).join(', ')
      }
      if (value && typeof value === 'object') {
        return formatRecord(value as Record<string, unknown>)
      }
      if (value === null || value === undefined) return ''
      return String(value)
}

function formatRecord(record: Record<string, unknown>): string {
      return Object.entries(record)
        .filter(([, value]) => value !== null && value !== undefined && value !== '')
        .map(([key, value]) => `${formatFieldLabel(key)}: ${formatValue(value)}`)
        .join(' · ')
}

function formatFieldLabel(key: string): string {
      return key
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (character) => character.toUpperCase())
}

function formatProfileValue(
  key: keyof CustomerProfileDetails,
  value: CustomerProfileDetails[keyof CustomerProfileDetails] | unknown,
): string {
  if (key !== 'generatedBillInfo') return formatValue(value)

  let details: Record<string, unknown> = {}
  if (value && typeof value === 'object') {
    details = value as Record<string, unknown>
  } else if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown
      if (parsed && typeof parsed === 'object') details = parsed as Record<string, unknown>
    } catch {
      return value
    }
  }

  const labels: Record<string, string> = {
    status: 'Status',
    generatedBillInfo: 'Bill link',
    billingLink: 'Bill link',
    billUrl: 'Bill link',
    invoiceNo: 'Invoice no',
    invoiceDate: 'Invoice date',
    invoiceAmount: 'Invoice amount',
    updatedAt: 'Updated',
  }
  const entries = Object.entries(details).filter(([, item]) => item !== null && item !== undefined && String(item).trim())
  if (entries.length === 0) return 'No billing details available'
  return entries
    .map(([entryKey, item]) => {
      const formatted = entryKey === 'updatedAt' ? formatDateOnly(String(item)) : formatValue(item)
      return `${labels[entryKey] || formatFieldLabel(entryKey)}: ${formatted}`
    })
    .join(' · ')
}

function formatDateOnly(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.split('T')[0] || value
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function getProfileSections(profile: CustomerProfileDetails) {
      type ProfileEntry = [
        keyof CustomerProfileDetails,
        CustomerProfileDetails[keyof CustomerProfileDetails],
      ]
      const entries = (Object.entries(profile) as ProfileEntry[]).filter(
        ([key]) => key !== 'planIds',
      )
      const seen = new Set<keyof CustomerProfileDetails>()
      const sections: {
        title: string
        entries: [keyof CustomerProfileDetails, unknown][]
      }[] = []

      for (const group of PROFILE_FIELD_GROUPS) {
        const groupEntries = entries.filter(
          ([key, value]) =>
            group.keys.includes(key) &&
            value !== undefined &&
            value !== null &&
            formatProfileValue(key, value).trim() !== '',
        )
        for (const [key] of groupEntries) seen.add(key)
        if (groupEntries.length > 0) {
          sections.push({ title: group.title, entries: groupEntries })
        }
      }

      const otherEntries = entries.filter(
        ([key, value]) =>
          !seen.has(key) &&
          value !== undefined &&
          value !== null &&
          formatProfileValue(key, value).trim() !== '',
      )
      if (otherEntries.length > 0) {
        sections.push({ title: 'Other details', entries: otherEntries })
      }
      return sections
}

function getServiceRowFields(row: CustomerServiceRow): Record<string, unknown> {
      return {
        customerId: row.customerId,
        serviceType: row.serviceType,
        status: row.status,
        onboardingStatus: row.onboardingStatus,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        serviceExpiration: row.serviceExpiration,
        isServiceActive: row.isServiceActive,
        isMailSent: row.isMailSent,
        serviceDeliverySent: row.serviceDeliverySent,
        hasDuplicateCustomer: row.hasDuplicateCustomer,
        duplicateCount: row.duplicateCount,
        assignedUserEmail: row.assignedUserEmail,
        assignedUserName: row.assignedUserName,
        internalRemark: row.internalRemark,
      }
}

function AutomationSubmittedDetailsBlock({ details }: { details: any }) {
  const [showPassword, setShowPassword] = useState(false)
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2">
      <div className="font-semibold text-slate-800">Automation Submitted Details</div>
      <div className="grid grid-cols-3 gap-2">
        <span className="text-slate-500">API Link</span>
        <span className="col-span-2 break-all text-slate-900">{details.apiLink || '—'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <span className="text-slate-500">Email</span>
        <span className="col-span-2 break-all text-slate-900">{details.email || '—'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 items-center">
        <span className="text-slate-500">Password</span>
        <div className="col-span-2 flex items-center gap-2">
          <span className="font-mono text-slate-900">
            {showPassword ? (details.password || '—') : '••••••••'}
          </span>
          {details.password ? (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="text-slate-500 hover:text-slate-800"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <span className="text-slate-500">ChatBot</span>
        <span className="col-span-2 font-medium text-slate-900">{details.chatBot ? 'Yes' : 'No'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <span className="text-slate-500">Business Verified</span>
        <span className="col-span-2 font-medium text-slate-900">{details.businessVerified ? 'Yes' : 'No'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <span className="text-slate-500">Comment Automation</span>
        <span className="col-span-2 font-medium text-slate-900">{details.commentAutomation ? 'Yes' : 'No'}</span>
      </div>
      {details.submittedBy ? (
        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200">
          <span className="text-slate-500">Submitted By</span>
          <span className="col-span-2 text-slate-700">{details.submittedBy}</span>
        </div>
      ) : null}
      {details.submittedAt ? (
        <div className="grid grid-cols-3 gap-2">
          <span className="text-slate-500">Submitted At</span>
          <span className="col-span-2 text-slate-700">
            {new Date(details.submittedAt).toLocaleString()}
          </span>
        </div>
      ) : null}
    </div>
  )
}

function getDeliverySummary(row: CustomerServiceRow | undefined): string {
      if (!row) return 'Service details unavailable.'

      const serviceStatus = toOnboardingStatus(row.status || row.onboardingStatus)
      const serviceProgress =
        row.deliveryStatus?.hasServiceHistory === false
          ? 'Not started yet'
          : row.deliveryStatus?.hasServiceHistory === true
            ? 'Service history available'
            : serviceStatus === 'completed'
              ? 'Completed'
              : serviceStatus === 'in-progress'
                ? 'In progress'
                : ''
      const onboarding = Object.entries(row.departmentStatuses ?? {}).find(
        ([department]) => department.toLowerCase().includes('onboarding'),
      )?.[1]
      const onboardingStatus =
        typeof onboarding?.onboarded === 'boolean'
          ? onboarding.onboarded
            ? 'Onboarded'
            : 'Not onboarded'
          : ''
      const summary = [serviceProgress, onboardingStatus].filter(Boolean).join(' · ')
      return summary || (serviceStatus ? STATUS_LABEL[serviceStatus] : 'Status unavailable')
}

function DetailGrid({
      title,
      data,
      exclude = [],
}: {
      title?: string
      data: Record<string, unknown>
      exclude?: string[]
}) {
      const entries = Object.entries(data).filter(
        ([key, value]) =>
          key !== 'planIds' &&
          !exclude.includes(key) &&
          value !== undefined &&
          value !== null &&
          formatValue(value).trim() !== '',
      )
      if (entries.length === 0) return null

      return (
        <section className="cl-drawer__detail-grid">
          {title && <h5>{title}</h5>}
          <div>
            {entries.map(([key, value]) => (
              <FormRow key={key} label={formatFieldLabel(key)} value={formatProfileValue(key as keyof CustomerProfileDetails, value)} />
            ))}
          </div>
        </section>
      )
}

function FormRow({ label, value }: { label: string; value?: string }) {
      if (!value?.trim()) return null
      return (
        <div className="cl-drawer__form-row">
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      )
}

function RemarkGroup({
  title,
  subtitleBadge,
  infoText,
  emptyMessage,
  entries,
  fallback,
  internal = false,
  badge,
}: {
  title: string
  subtitleBadge?: string
  infoText?: string
  emptyMessage: string
  entries: { category: string; remark: CustomerRemark }[]
  fallback?: string
  internal?: boolean
  badge?: string
  editable?: boolean
  editingRemark?: string | null
  editingRemarkText?: string
  onEdit?: (remark: CustomerRemark) => void
  onEditTextChange?: (value: string) => void
  onCancelEdit?: () => void
  onSaveEdit?: () => void
  isSavingRemark?: boolean
  pageSize?: number
}) {
  const [showInfo, setShowInfo] = useState(false)

  return (
    <section className="cl-drawer__remark-group">
      <div className="cl-drawer__card-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h3>{title}</h3>
          <span className="cl-drawer__remark-count-badge">({entries.length})</span>
          {subtitleBadge && (
            <span className="cl-remark-global-pill">{subtitleBadge}</span>
          )}
          {infoText && (
            <span
              className="cl-remark-info-wrap"
              onMouseEnter={() => setShowInfo(true)}
              onMouseLeave={() => setShowInfo(false)}
            >
              <button
                type="button"
                className="cl-remark-info-btn"
                aria-label={`${title} info`}
                aria-expanded={showInfo}
                onClick={() => setShowInfo((prev) => !prev)}
              >
                <Info size={13} strokeWidth={2.2} />
              </button>
              {showInfo && (
                <div className="cl-remark-info-popover" role="tooltip">
                  {infoText}
                </div>
              )}
            </span>
          )}
        </div>
        {badge ? (
          <span className="cl-drawer__card-meta">{badge}</span>
        ) : internal ? (
          <span className="cl-drawer__card-meta">Team only</span>
        ) : null}
      </div>
      {entries.length > 0 ? (
        <ul className="cl-drawer__remark-list">
          {entries.map(({ remark }, index) => (
            <li key={`${remark.timestamp || index}-${remark.staffName || ''}-${index}`}>
              <p>{remark.remark || '—'}</p>
              <span>
                {[remark.staffName, remark.type, remark.timestamp]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      ) : fallback ? (
        <div className="cl-drawer__remark-fallback">
          <p>{fallback}</p>
          <span>Latest noted remark</span>
        </div>
      ) : (
        <p className="cl-drawer__remark-empty">{emptyMessage}</p>
      )}
    </section>
  )
}
