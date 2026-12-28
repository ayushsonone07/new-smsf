import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  Info,
  LoaderCircle,
  Search,
  Tag,
  UsersRound,
} from 'lucide-react'
import { Modal } from '../../ui/Modal'
import { Button } from '../../ui/Button'
import { RefreshButton } from '../../ui/RefreshButton'
import {
  bulkTransferCustomers,
  getDepartmentUsers,
  getBulkTransferPreview,
  BULK_TRANSFER_STATUSES,
  type DepartmentCustomerRowItem,
  type BulkTransferFilters,
  type BulkTransferStatus,
} from '../../../api/department-users.api'
import { fetchUsersByDepartmentType } from '../../../api/autowebsion.api'
import { bulkAssignLeads, getLeads, type LeadInfo } from '../../../api/leads.api'
import { ApiError } from '../../../api/client'
import { getSession } from '../../../app/auth/session'
import { formatApiDate } from '../../../utils/displayDate'
import { notifyCustomerTransferred } from '../../../api/notification-factory'

interface BulkAssignModalProps {
  open: boolean
  onClose: () => void
  onTransferred?: () => void | Promise<void>
}

const BULK_TRANSFER_FILTER_INPUT =
  'h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20'
const BULK_TRANSFER_FILTER_SELECT = `${BULK_TRANSFER_FILTER_INPUT} py-0!`

const SALES_LEAD_STATUSES: Record<string, string> = {
  PENDING: 'New',
  CONNECTED: 'Connected',
  NOT_CONNECTED: 'Not connected',
  FOLLOW_UP: 'Follow-up',
  MEETING_SCHEDULED_AT: 'Meeting',
  DONE: 'Sale won',
  NOT_INTERESTED: 'Not interested',
}

function leadLabel(lead: LeadInfo): string {
  return lead.businessName || lead.ownerName || lead.contact || `Lead #${lead.leadId}`
}

function leadMeta(lead: LeadInfo): string {
  return [lead.ownerName && lead.businessName ? lead.ownerName : '', lead.contact || lead.businessEmail || '', lead.funnelType || '']
    .filter(Boolean)
    .join(' · ') || 'No contact details'
}

function formatDeptName(dept?: string): string {
  if (!dept) return 'Current Department'
  return dept
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function customerLabel(customer: DepartmentCustomerRowItem): string {
  return (
    customer.customerDetails?.businessName ||
    customer.businessName ||
    customer.customerDetails?.ownerName ||
    customer.ownerName ||
    `Customer #${customer.customerId ?? customer.id ?? '—'}`
  )
}

function customerMeta(customer: DepartmentCustomerRowItem): string {
  return (
    customer.customerDetails?.phoneNumber ||
    customer.phoneNumber ||
    customer.customerDetails?.email ||
    customer.email ||
    'No contact details'
  )
}

function UserPicker({
  users,
  value,
  onChange,
  placeholder,
  disabled = false,
}: {
  users: Array<{ id?: number | string; username: string; email: string; role?: string }>
  value: string
  onChange: (email: string) => void
  placeholder: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [visibleCount, setVisibleCount] = useState(10)
  const listRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [menuPosition, setMenuPosition] = useState<{
    left: number
    top: number
    width: number
    maxHeight: number
  } | null>(null)

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return users
    return users.filter((user) =>
      `${user.username} ${user.email} ${user.role || ''}`.toLowerCase().includes(term),
    )
  }, [users, search])
  const visibleUsers = filteredUsers.slice(0, visibleCount)
  const selectedUser = users.find((user) => user.email.toLowerCase() === value.toLowerCase())

  useEffect(() => {
    setVisibleCount(10)
    if (listRef.current) listRef.current.scrollTop = 0
  }, [search, open])

  useEffect(() => {
    if (!open) {
      setMenuPosition(null)
      return
    }
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const spaceAbove = rect.top - 12
      const placeBelow = spaceBelow >= Math.min(300, spaceAbove) || spaceBelow >= 180
      const maxHeight = Math.max(150, Math.min(360, placeBelow ? spaceBelow : spaceAbove))
      setMenuPosition({
        left: rect.left,
        top: placeBelow ? rect.bottom + 6 : Math.max(8, rect.top - maxHeight - 6),
        width: rect.width,
        maxHeight,
      })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border bg-white px-3.5 py-2.5 text-left text-[13px] font-medium shadow-sm transition focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
          open ? 'border-blue-400' : 'border-slate-300 hover:border-slate-400'
        } ${disabled ? 'cursor-not-allowed bg-slate-100 text-slate-400' : 'text-slate-800'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={selectedUser ? 'truncate' : 'truncate text-slate-500'}>
          {selectedUser
            ? `${selectedUser.username || selectedUser.email}${selectedUser.role ? ` (${selectedUser.role})` : ''}`
            : placeholder}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && !disabled && menuPosition && createPortal(
        <div
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
          style={{
            position: 'fixed',
            left: menuPosition.left,
            top: menuPosition.top,
            width: menuPosition.width,
            maxHeight: menuPosition.maxHeight,
            zIndex: 2000,
          }}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-400 focus-within:border-blue-400 focus-within:bg-white">
            <Search className="h-4 w-4 shrink-0" />
            <input
              autoFocus
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search users..."
              className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
            />
          </label>
          <div
            ref={listRef}
            role="listbox"
            className="mt-2 overflow-y-auto overscroll-contain"
            style={{ maxHeight: Math.max(100, menuPosition.maxHeight - 58) }}
            onScroll={(event) => {
              const element = event.currentTarget
              if (element.scrollTop + element.clientHeight >= element.scrollHeight - 24) {
                setVisibleCount((count) => Math.min(count + 10, filteredUsers.length))
              }
            }}
          >
            {filteredUsers.length === 0 ? (
              <div className="rounded-xl px-3 py-5 text-center text-xs text-slate-500">No users found</div>
            ) : (
              <>
                {visibleUsers.map((user) => {
                  const selected = user.email.toLowerCase() === value.toLowerCase()
                  return (
                    <button
                      key={String(user.id ?? user.email)}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`mb-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition last:mb-0 ${
                        selected ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                      }`}
                      onClick={() => {
                        onChange(user.email)
                        setOpen(false)
                        setSearch('')
                      }}
                    >
                      <span className="min-w-0 truncate font-medium">
                        {user.username || user.email}{user.role ? ` (${user.role})` : ''}
                      </span>
                      <span className={`shrink-0 text-[10px] ${selected ? 'text-blue-100' : 'text-slate-400'}`}>
                        {user.email}
                      </span>
                    </button>
                  )
                })}
                {visibleCount < filteredUsers.length && (
                  <div className="py-2 text-center text-[10px] text-slate-400">
                    Scroll for more · {visibleUsers.length} of {filteredUsers.length}
                  </div>
                )}
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}

export function BulkAssignModal({
  open,
  onClose,
  onTransferred,
}: BulkAssignModalProps) {
  const queryClient = useQueryClient()
  const session = getSession()
  const rawDepartmentType = session?.user.departmentType || 'Current department'
  const departmentTypeFormatted = formatDeptName(rawDepartmentType)
  const department = rawDepartmentType.toUpperCase()
  const isSalesDepartment = department === 'SALES_DEPARTMENT' || department.includes('SALES')
  const isOnboardingDepartment = department === 'ONBOARDING_DEPARTMENT'
  const isCombinedDepartment = department === 'AUTOWEBSION_DEPARTMENT'
  const isAutomationOrWebsite = department === 'AUTOMATION_DEPARTMENT' || department === 'WEBSITE_DEPARTMENT'
  const isAutowebsionDepartment = isCombinedDepartment || isAutomationOrWebsite
  const canChoosePartnerDepartment = isAutomationOrWebsite && session?.user.role === 'HEAD'
  const canChooseDepartment = isCombinedDepartment || canChoosePartnerDepartment
  const countNoun = isSalesDepartment ? 'lead' : isCombinedDepartment ? 'assignment' : 'customer'
  const statusOptions = isSalesDepartment ? SALES_LEAD_STATUSES : BULK_TRANSFER_STATUSES
  const entityTitle = isSalesDepartment ? 'Leads' : 'Customers'
  const entityPlural = isSalesDepartment ? 'leads' : 'customers'

  const [fromEmail, setFromEmail] = useState('')
  const [toEmail, setToEmail] = useState('')
  const [phaseName, setPhaseName] = useState('Default')
  const [showConfirm, setShowConfirm] = useState(false)
  const [filters, setFilters] = useState<BulkTransferFilters>({})
  const [transferredCount, setTransferredCount] = useState<number | null>(null)

  const { startDate, endDate } = filters
  const transferDepartment = canChoosePartnerDepartment ? filters.department ?? department : department
  const transferDepartmentName = formatDeptName(transferDepartment)
  const selectedDepartment = canChoosePartnerDepartment ? transferDepartment : filters.department ?? ''
  const invalidDateRange = Boolean(startDate && endDate && endDate < startDate)

  const usersQuery = useQuery({
    queryKey: ['bulk-assign-department-users', transferDepartment],
    queryFn: async () => {
      if (isAutowebsionDepartment) {
        const response = await fetchUsersByDepartmentType(transferDepartment, 0, 500)
        const data = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.content)
            ? response.content
            : []
        return {
          data: data.map((user: any) => ({
            ...user,
            departmentType: user.departmentType || transferDepartment,
          })),
        }
      }
      return getDepartmentUsers({ page: 0, size: 500 })
    },
    enabled: open,
    staleTime: 30_000,
  })

  const customersQuery = useQuery({
    queryKey: ['bulk-assign-customers', rawDepartmentType, fromEmail, filters],
    queryFn: () => getBulkTransferPreview(fromEmail, filters),
    enabled: open && !isSalesDepartment && Boolean(fromEmail) && !invalidDateRange,
  })

  const leadsQuery = useQuery({
    queryKey: ['bulk-assign-leads', fromEmail, filters],
    queryFn: () =>
      getLeads({
        page: 0,
        size: 50,
        assignedUser: fromEmail,
        leadStatus: filters.status ? String(filters.status) : undefined,
        startDate: filters.startDate ? `${filters.startDate}T00:00:00` : undefined,
        endDate: filters.endDate ? `${filters.endDate}T23:59:59` : undefined,
      }),
    enabled: open && isSalesDepartment && Boolean(fromEmail) && !invalidDateRange,
  })

  const users = useMemo(() => {
    const seen = new Set<string>()
    return (usersQuery.data?.data ?? []).filter((user) => {
      const email = user.email?.trim().toLowerCase()
      if (!email || seen.has(email)) return false
      if (
        user.departmentType &&
        session?.user.departmentType &&
        user.departmentType !== transferDepartment &&
        !(isAutowebsionDepartment && user.departmentType === 'AUTOWEBSION_DEPARTMENT')
      ) {
        return false
      }
      seen.add(email)
      return true
    })
  }, [isAutowebsionDepartment, session?.user.departmentType, transferDepartment, usersQuery.data?.data])

  const destinationUsers = useMemo(
    () => users.filter((u) => u.email.toLowerCase() !== fromEmail.toLowerCase()),
    [users, fromEmail],
  )

  const sourceUser = useMemo(
    () => users.find((u) => u.email.toLowerCase() === fromEmail.toLowerCase()),
    [users, fromEmail],
  )

  const destUser = useMemo(
    () => users.find((u) => u.email.toLowerCase() === toEmail.toLowerCase()),
    [users, toEmail],
  )

  const matchCount = isSalesDepartment
    ? (leadsQuery.data?.totalElements ?? 0)
    : (customersQuery.data?.totalElements ?? 0)
  const previewIsLoading = isSalesDepartment ? leadsQuery.isLoading : customersQuery.isLoading
  const previewIsFetching = isSalesDepartment ? leadsQuery.isFetching : customersQuery.isFetching
  const previewIsError = isSalesDepartment ? leadsQuery.isError : customersQuery.isError
  const previewError = isSalesDepartment ? leadsQuery.error : customersQuery.error

  const transferMutation = useMutation({
    mutationFn: async (request: Parameters<typeof bulkTransferCustomers>[0]) => {
      if (!isSalesDepartment) {
        return bulkTransferCustomers(request)
      }
      // Transfer leads in safe batches using the same /api/leads & PATCH /api/leads/assign
      // endpoints used by /sales-head/manage-leads.
      const seen = new Set<string>()
      let totalMoved = 0
      const leadStatus = request.filters?.status ? String(request.filters.status) : undefined
      const reqStart = request.filters?.startDate ? `${request.filters.startDate}T00:00:00` : undefined
      const reqEnd = request.filters?.endDate ? `${request.filters.endDate}T23:59:59` : undefined

      for (let guard = 0; guard < 200; guard += 1) {
        const page = await getLeads({
          page: 0,
          size: 100,
          assignedUser: request.fromUserEmail,
          leadStatus,
          startDate: reqStart,
          endDate: reqEnd,
        })
        const batchIds = (page.leads ?? [])
          .map((lead) => lead.leadId)
          .filter((id) => id && !seen.has(id))
        if (batchIds.length === 0) break
        batchIds.forEach((id) => seen.add(id))
        await bulkAssignLeads({
          leadIds: batchIds,
          salesMembers: [request.toUserEmail],
          assignmentType: 'manual',
        })
        totalMoved += batchIds.length
      }
      return totalMoved
    },
    onSuccess: async (count, request) => {
      if (!isSalesDepartment) {
        notifyCustomerTransferred(
          request.fromUserEmail,
          request.toUserEmail,
          count,
          isCombinedDepartment ? 'assignment' : 'customer',
        )
      }
      setTransferredCount(count)
      setShowConfirm(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bulk-assign-customers'] }),
        queryClient.invalidateQueries({ queryKey: ['bulk-assign-leads'] }),
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
        queryClient.invalidateQueries({ queryKey: ['department-users'] }),
      ])
      await onTransferred?.()
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ['bulk-assign-customers'] })
        void queryClient.invalidateQueries({ queryKey: ['bulk-assign-leads'] })
      }
    },
  })

  // Prevent navigating away or closing window during transfer
  useEffect(() => {
    if (!transferMutation.isPending) return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = 'Transfer is currently in progress. Please do not leave or refresh the page.'
      return e.returnValue
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [transferMutation.isPending])

  // Close confirmation dialog on Escape key
  useEffect(() => {
    if (!showConfirm) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setShowConfirm(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [showConfirm])

  function handleClose() {
    if (transferMutation.isPending) return
    setFromEmail('')
    setToEmail('')
    setPhaseName('Default')
    setFilters({})
    setShowConfirm(false)
    setTransferredCount(null)
    transferMutation.reset()
    onClose()
  }

  function handleFromChange(email: string) {
    setFromEmail(email)
    setToEmail('')
    setShowConfirm(false)
    setTransferredCount(null)
    transferMutation.reset()
  }

  function handleFiltersChange(filters: BulkTransferFilters) {
    setFilters(filters)
    setShowConfirm(false)
    transferMutation.reset()
  }

  function handleDepartmentChange(value: string) {
    if (canChoosePartnerDepartment) {
      setFromEmail('')
      setToEmail('')
    }
    handleFiltersChange({ ...filters, department: value || undefined })
  }

  const canSubmit =
    Boolean(sourceUser && destUser) &&
    !usersQuery.isFetching &&
    fromEmail.toLowerCase() !== toEmail.toLowerCase() &&
    matchCount > 0 &&
    !invalidDateRange &&
    !previewIsFetching &&
    !previewIsError &&
    !transferMutation.isPending

  function handleTransfer() {
    if (!canSubmit) return
    setShowConfirm(false)
    transferMutation.mutate({
      fromUserEmail: fromEmail,
      toUserEmail: toEmail,
      phaseName: phaseName.trim() || 'Default',
      filters: filters,
      expectedCount: matchCount,
    })
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="lg"
      closeOnEscape={!transferMutation.isPending}
      showCloseButton={!transferMutation.isPending}
      title={
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <ArrowRightLeft className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">Bulk Assign {entityTitle}</h2>
              <RefreshButton
                onRefresh={() =>
                  Promise.all([
                    usersQuery.refetch(),
                    fromEmail
                      ? (isSalesDepartment ? leadsQuery.refetch() : customersQuery.refetch())
                      : undefined,
                  ])
                }
                isRefreshing={usersQuery.isFetching || previewIsFetching}
                label={`members and ${entityPlural}`}
              />
            </div>
            <p className="text-xs font-normal text-slate-500">
              Transfer {isSalesDepartment ? 'leads' : 'accounts'} between members in <span className="font-semibold text-slate-700">{transferDepartmentName}</span>
            </p>
          </div>
        </div>
      }
    >
      <div
        className={`space-y-4 pt-1 transition-opacity ${
          usersQuery.isFetching && !usersQuery.isPending
            ? 'pointer-events-none opacity-60'
            : ''
        }`}
      >
        {/* Transfer in Progress Loader View */}
        {transferMutation.isPending ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 text-center animate-in fade-in duration-200">
            <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-50 text-blue-600 ring-8 ring-blue-50/50 shadow-xs">
              <LoaderCircle className="h-10 w-10 animate-spin text-blue-600" />
              <ArrowRightLeft className="absolute h-5 w-5 text-blue-600" />
            </div>

            <h3 className="text-lg font-bold text-slate-900 tracking-tight">
              Transferring {entityTitle}...
            </h3>

            <p className="mt-1.5 max-w-sm text-xs text-slate-600 leading-relaxed font-medium">
              Reassigning <strong className="text-slate-800">{matchCount}</strong> {countNoun}{matchCount === 1 ? '' : 's'} from{' '}
              <strong className="text-slate-800">{sourceUser?.username || fromEmail}</strong> to{' '}
              <strong className="text-slate-800">{destUser?.username || toEmail}</strong>.
            </p>

            {/* Prominent Warning Message */}
            <div className="mt-5 flex items-center justify-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-xs max-w-md w-full">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 animate-pulse" />
              <span>Please do not go back, refresh, or close this window.</span>
            </div>

            <p className="mt-3 text-[11px] text-slate-400">
              Processing {isSalesDepartment ? 'lead' : 'customer'} reassignments and assignment audit logs. Please wait...
            </p>
          </div>
        ) : transferredCount !== null ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50 mb-3.5">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Transfer Completed Successfully</h3>
            <p className="mt-1 max-w-sm text-xs text-slate-600 leading-relaxed">
              {transferredCount} {countNoun}{transferredCount === 1 ? '' : 's'} successfully reassigned from{' '}
              <strong className="font-semibold text-slate-800">{sourceUser?.username || fromEmail}</strong> to{' '}
              <strong className="font-semibold text-slate-800">{destUser?.username || toEmail}</strong>.
            </p>
            <div className="mt-5 w-full flex justify-center">
              <Button onClick={handleClose} className="min-w-[120px]">
                Done
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Info notice banner */}
            <div className="flex items-start gap-3 rounded-xl border border-blue-100/90 bg-gradient-to-r from-blue-50/80 to-indigo-50/40 p-3 text-xs text-slate-700">
              <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                <Info className="h-3.5 w-3.5" />
              </div>
              <div className="leading-relaxed">
                Choose users from <strong className="font-semibold text-blue-900">{transferDepartmentName}</strong>
                {isAutomationOrWebsite ? ' or the shared Autowebsion team' : ''}.
                Reassignments are recorded in the assignment audit logs.
              </div>
            </div>

            <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 pb-3">
              <legend className="px-1 text-xs font-bold text-slate-800">Transfer filters</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  Department
                  {canChooseDepartment ? (
                    <select
                      className={BULK_TRANSFER_FILTER_SELECT}
                      value={selectedDepartment}
                      onChange={(event) => handleDepartmentChange(event.target.value)}
                    >
                      {isCombinedDepartment && <option value="">Automation and Website</option>}
                      <option value="AUTOMATION_DEPARTMENT">Automation</option>
                      <option value="WEBSITE_DEPARTMENT">Website</option>
                    </select>
                  ) : (
                    <input
                      className={`${BULK_TRANSFER_FILTER_INPUT} bg-slate-100`}
                      value={departmentTypeFormatted.replace(/ Department$/, '')}
                      readOnly
                    />
                  )}
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  {isOnboardingDepartment ? 'Onboarding Status' : 'Status'}
                  <select
                    className={BULK_TRANSFER_FILTER_SELECT}
                    value={filters.status ?? ''}
                    onChange={(event) => handleFiltersChange({
                      ...filters,
                      status: (event.target.value || undefined) as BulkTransferStatus | undefined,
                    })}
                  >
                    <option value="">All statuses</option>
                    {Object.entries(statusOptions)
                      .filter(([value]) => !isOnboardingDepartment || value !== 'PENDING_CUSTOMER_ACK')
                      .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              </div>
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="mb-1 text-xs font-semibold text-slate-700">
                  {isSalesDepartment ? 'Lead Created Date' : isOnboardingDepartment ? 'Onboarding Created Date' : 'Service Created Date'}
                </legend>
                <label className="min-w-0 space-y-1 text-xs text-slate-600">
                  From
                  <input
                    className={BULK_TRANSFER_FILTER_INPUT}
                    type="date"
                    max={endDate}
                    value={startDate ?? ''}
                    aria-invalid={invalidDateRange}
                    onChange={(event) => handleFiltersChange({
                      ...filters, startDate: event.target.value || undefined,
                    })}
                  />
                </label>
                <label className="min-w-0 space-y-1 text-xs text-slate-600">
                  To
                  <input
                    className={BULK_TRANSFER_FILTER_INPUT}
                    type="date"
                    min={startDate}
                    value={endDate ?? ''}
                    aria-invalid={invalidDateRange}
                    onChange={(event) => handleFiltersChange({
                      ...filters, endDate: event.target.value || undefined,
                    })}
                  />
                </label>
              </fieldset>
              {invalidDateRange && (
                <p role="alert" className="text-xs text-red-700">The end date must be on or after the start date.</p>
              )}
              {((isCombinedDepartment && filters.department) || filters.status || startDate || endDate) && (
                <button
                  type="button"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                  onClick={() => handleFiltersChange(canChoosePartnerDepartment ? { department: filters.department } : {})}
                >
                  Clear filters
                </button>
              )}
            </fieldset>

            {usersQuery.isLoading ? (
              <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center text-xs text-slate-500">
                <LoaderCircle className="h-6 w-6 animate-spin text-blue-600" />
                <span>Loading department members…</span>
              </div>
            ) : usersQuery.isError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                {usersQuery.error instanceof Error
                  ? usersQuery.error.message
                  : 'Unable to load department users.'}
              </div>
            ) : (
              <>
                {/* Source & Destination Transfer Grid */}
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-start">
                  {/* From User */}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Transfer From <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                        Source
                      </span>
                    </div>

                    <UserPicker
                      users={users}
                      value={fromEmail}
                      placeholder="Select source user"
                      onChange={handleFromChange}
                    />

                    {sourceUser && (
                      <div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/60 p-2 text-xs">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                          {(sourceUser.username || sourceUser.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">
                            {sourceUser.username || sourceUser.email}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{sourceUser.email}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Transfer Indicator */}
                  <div className="hidden sm:flex h-11 items-center justify-center pt-5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-blue-600 shadow-xs">
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  </div>

                  {/* To User */}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Transfer To <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                        Destination
                      </span>
                    </div>

                    <UserPicker
                      users={destinationUsers}
                      value={toEmail}
                      placeholder={fromEmail ? 'Select destination user' : 'Select source user first'}
                      disabled={!fromEmail}
                      onChange={(email) => {
                        setToEmail(email)
                        setShowConfirm(false)
                      }}
                    />

                    {destUser && (
                      <div className="flex items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50/60 p-2 text-xs">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                          {(destUser.username || destUser.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">
                            {destUser.username || destUser.email}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{destUser.email}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Assigned Customers / Leads Preview Box */}
                {fromEmail && !invalidDateRange ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                    <div className="flex items-center justify-between border-b border-slate-150 bg-slate-50/80 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <UsersRound className="h-4 w-4 text-blue-600" />
                        <span>Matching {isSalesDepartment ? 'Leads' : isCombinedDepartment ? 'Assignments' : 'Customers'}</span>
                      </div>
                      <span aria-live="polite" className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                        {previewIsFetching
                          ? 'Checking…'
                          : previewIsError
                            ? 'Count unavailable'
                            : `${matchCount} matching`}
                      </span>
                    </div>

                    {previewIsLoading ? (
                      <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                        <LoaderCircle className="h-4 w-4 animate-spin text-blue-600" />
                        <span>Loading assigned {entityPlural}…</span>
                      </div>
                    ) : previewIsError ? (
                      <div className="p-3.5 text-xs text-red-700">
                        {previewError instanceof Error
                          ? previewError.message
                          : `Unable to load assigned ${entityPlural}.`}
                      </div>
                    ) : matchCount === 0 ? (
                      <div className="py-7 text-center text-xs text-slate-500">
                        No {countNoun}s match these filters for the selected user.
                      </div>
                    ) : isSalesDepartment ? (
                      <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto">
                        {(leadsQuery.data?.leads ?? []).map((lead) => (
                          <div
                            key={lead.leadId}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <UsersRound className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-800">
                                  {leadLabel(lead)}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {leadMeta(lead)}
                                  {(lead.addedAt || lead.createdAt) && (
                                    <> · Created {formatApiDate(lead.addedAt || lead.createdAt)}</>
                                  )}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-650">
                              {SALES_LEAD_STATUSES[lead.leadStatus] ?? lead.leadStatus ?? 'Lead'}
                            </span>
                          </div>
                        ))}

                        {matchCount > (leadsQuery.data?.leads.length ?? 0) ? (
                          <div className="bg-slate-50 px-3.5 py-2 text-center text-[11px] font-medium text-slate-500 border-t border-slate-150">
                            + {matchCount - (leadsQuery.data?.leads.length ?? 0)} more leads will also be transferred
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto">
                        {customersQuery.data?.customers.map((customer, index) => {
                          const status = isOnboardingDepartment ? customer.onboardingStatus : customer.status
                          return (
                            <div
                              key={`${customer.customerId ?? customer.id ?? index}:${customer.serviceType ?? ''}`}
                              className="flex items-center justify-between gap-3 px-3.5 py-2 hover:bg-slate-50/70 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                  <Building2 className="h-3.5 w-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-slate-800">
                                    {customerLabel(customer)}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-500">
                                    {customerMeta(customer)}
                                    {isCombinedDepartment && customer.serviceType && (
                                      <> · {formatDeptName(customer.serviceType)}</>
                                    )}
                                    {customer.createdAt && (
                                      <> · Created {formatApiDate(customer.createdAt)}</>
                                    )}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-650">
                                {BULK_TRANSFER_STATUSES[status as BulkTransferStatus] ?? status ?? 'Assigned'}
                              </span>
                            </div>
                          )
                        })}

                        {matchCount > (customersQuery.data?.customers.length ?? 0) ? (
                          <div className="bg-slate-50 px-3.5 py-2 text-center text-[11px] font-medium text-slate-500 border-t border-slate-150">
                            + {matchCount - (customersQuery.data?.customers.length ?? 0)} more {countNoun}s will also be transferred
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : null}

                {/* History Phase Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">
                      Audit Phase / Transfer Tag
                    </label>
                    <span className="text-[11px] text-slate-500">Saved to assignment logs</span>
                  </div>
                  <div className="relative">
                    <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-xs font-medium text-slate-800 shadow-xs transition hover:border-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      value={phaseName}
                      placeholder="e.g. Default, Leave Coverage, Reorganization"
                      maxLength={80}
                      onChange={(e) => setPhaseName(e.target.value)}
                    />
                  </div>
                </div>

                
                {/* Warning Confirmation Modal in Middle of Screen */}
                {showConfirm && typeof document !== 'undefined'
                  ? createPortal(
                      <div
                        className="fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
                        onClick={() => setShowConfirm(false)}
                      >
                        <div
                          role="alertdialog"
                          aria-modal="true"
                          onClick={(e) => e.stopPropagation()}
                          className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200/80 animate-in zoom-in-95 duration-200 text-center"
                        >
                          {/* Warning Icon Badge */}
                          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-8 ring-amber-50/70 shadow-xs">
                            <AlertTriangle className="h-7 w-7 text-amber-600" />
                          </div>

                          {/* Warning Title */}
                          <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                            Confirm transfer of {matchCount} {countNoun}{matchCount === 1 ? '' : 's'}
                          </h3>

                          {/* Warning Description */}
                          <p className="mt-2.5 text-xs text-slate-600 sm:text-[13px] leading-relaxed">
                            Transfer{' '}
                            <strong className="font-semibold text-slate-900">{matchCount}</strong> matching{' '}
                            {canChoosePartnerDepartment ? `${transferDepartmentName.replace(/ Department$/, '')} ` : ''}
                            {countNoun}{matchCount === 1 ? '' : 's'} from{' '}
                            <strong className="font-semibold text-slate-900">{sourceUser?.username || fromEmail}</strong> to{' '}
                            <strong className="font-semibold text-slate-900">{destUser?.username || toEmail}</strong>?
                            This will update their active assignment immediately.
                          </p>

                          {/* Actions */}
                          <div className="mt-6 flex items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={() => setShowConfirm(false)}
                              className="flex-1 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 transition-colors"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleTransfer}
                              disabled={!canSubmit}
                              className="flex-[1.5] whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition-colors disabled:opacity-50"
                            >
                              {transferMutation.isPending ? (
                                <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />
                              ) : (
                                <UsersRound className="h-4 w-4 shrink-0" />
                              )}
                              <span>Yes, Transfer Now</span>
                            </button>
                          </div>
                        </div>
                      </div>,
                      document.body,
                    )
                  : null}
                {transferMutation.isError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {transferMutation.error instanceof Error
                      ? transferMutation.error.message
                      : `Unable to transfer ${entityPlural}.`}
                  </div>
                ) : null}
              </>
            )}

            {/* Modal Actions Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-3.5 mt-2">
              <Button
                variant="secondary"
                onClick={handleClose}
                disabled={transferMutation.isPending}
              >
                Cancel
              </Button>

              <Button
                onClick={() => setShowConfirm(true)}
                disabled={!canSubmit}
                className="inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50 shadow-xs"
              >
                <UsersRound className="h-4 w-4" />
                <span>
                  Transfer {matchCount > 0 ? `${matchCount} ${countNoun}${matchCount === 1 ? '' : 's'}` : `${countNoun}s`}
                </span>
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
