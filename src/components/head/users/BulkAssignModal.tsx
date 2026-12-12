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
  getDepartmentCustomerRows,
  getDepartmentUsers,
  type DepartmentCustomerRowItem,
} from '../../../api/department-users.api'
import {
  fetchLightAutowebisionCustomers,
  fetchUsersByDepartmentType,
} from '../../../api/autowebsion.api'
import { getSession } from '../../../app/auth/session'
import { notifyCustomerTransferred } from '../../../api/notification-factory'

interface BulkAssignModalProps {
  open: boolean
  onClose: () => void
  onTransferred?: () => void | Promise<void>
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
  const isAutowebsionDepartment = /^(AUTOMATION|WEBSITE|AUTOWEBSION)_DEPARTMENT$/i.test(
    rawDepartmentType,
  )

  const [fromEmail, setFromEmail] = useState('')
  const [toEmail, setToEmail] = useState('')
  const [phaseName, setPhaseName] = useState('Default')
  const [showConfirm, setShowConfirm] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  const usersQuery = useQuery({
    queryKey: ['bulk-assign-department-users', rawDepartmentType],
    queryFn: async () => {
      const normalizedDepartment = rawDepartmentType.toUpperCase()
      if (
        normalizedDepartment.includes('AUTOMATION') ||
        normalizedDepartment.includes('WEBSITE') ||
        normalizedDepartment.includes('AUTOWEB')
      ) {
        const response = await fetchUsersByDepartmentType(rawDepartmentType, 0, 500)
        const data = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response?.content)
            ? response.content
            : []
        return {
          data: data.map((user: any) => ({
            ...user,
            departmentType: user.departmentType || rawDepartmentType,
          })),
        }
      }
      return getDepartmentUsers({ page: 0, size: 500 })
    },
    enabled: open,
    staleTime: 30_000,
  })

  const customersQuery = useQuery({
    queryKey: ['bulk-assign-customers', rawDepartmentType, fromEmail],
    queryFn: async () => {
      if (isAutowebsionDepartment) {
        const response = await fetchLightAutowebisionCustomers({
          page: 0,
          size: 12,
          assignedUserEmail: fromEmail,
          departmentType:
            rawDepartmentType === 'AUTOWEBSION_DEPARTMENT' ? undefined : rawDepartmentType,
        })
        return {
          customers: response.data,
          totalElements: response.totalElements,
          totalPage: response.totalPage,
          pageNumber: response.pageNumber,
        }
      }

      return getDepartmentCustomerRows({
        page: 0,
        size: 12,
        userFilter: fromEmail,
      })
    },
    enabled: open && Boolean(fromEmail),
  })

  const users = useMemo(() => {
    const seen = new Set<string>()
    return (usersQuery.data?.data ?? []).filter((user) => {
      const email = user.email?.trim().toLowerCase()
      if (!email || seen.has(email)) return false
      if (
        user.departmentType &&
        session?.user.departmentType &&
        user.departmentType !== session.user.departmentType &&
        !(isAutowebsionDepartment && user.departmentType === 'AUTOWEBSION_DEPARTMENT')
      ) {
        return false
      }
      seen.add(email)
      return true
    })
  }, [isAutowebsionDepartment, session?.user.departmentType, usersQuery.data?.data])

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

  const totalCustomers = customersQuery.data?.totalElements ?? 0

  const transferMutation = useMutation({
    mutationFn: () =>
      bulkTransferCustomers({
        fromUserEmail: fromEmail,
        toUserEmail: toEmail,
        phaseName: phaseName.trim() || 'Default',
      }),
    onSuccess: async (result) => {
      notifyCustomerTransferred(fromEmail, toEmail, totalCustomers)
      setSuccessMessage(result.message || 'Customers transferred successfully.')
      setShowConfirm(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bulk-assign-customers'] }),
        queryClient.invalidateQueries({ queryKey: ['department-users'] }),
      ])
      await onTransferred?.()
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
    setShowConfirm(false)
    setSuccessMessage('')
    transferMutation.reset()
    onClose()
  }

  function handleFromChange(email: string) {
    setFromEmail(email)
    setToEmail('')
    setShowConfirm(false)
    setSuccessMessage('')
    transferMutation.reset()
  }

  const canSubmit =
    Boolean(fromEmail && toEmail) &&
    fromEmail.toLowerCase() !== toEmail.toLowerCase() &&
    totalCustomers > 0 &&
    !transferMutation.isPending

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="md"
      closeOnEscape={!transferMutation.isPending}
      showCloseButton={!transferMutation.isPending}
      title={
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <ArrowRightLeft className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">Bulk Assign Customers</h2>
              <RefreshButton
                onRefresh={() =>
                  Promise.all([
                    usersQuery.refetch(),
                    fromEmail ? customersQuery.refetch() : undefined,
                  ])
                }
                isRefreshing={usersQuery.isFetching || customersQuery.isFetching}
                label="members and customers"
              />
            </div>
            <p className="text-xs font-normal text-slate-500">
              Transfer accounts between members in <span className="font-semibold text-slate-700">{departmentTypeFormatted}</span>
            </p>
          </div>
        </div>
      }
    >
      <div
        className={`space-y-4 pt-1 transition-opacity ${
          (usersQuery.isFetching && !usersQuery.isPending) ||
          (customersQuery.isFetching && !customersQuery.isPending)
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
              Transferring Customers...
            </h3>

            <p className="mt-1.5 max-w-sm text-xs text-slate-600 leading-relaxed font-medium">
              Reassigning <strong className="text-slate-800">{totalCustomers}</strong> customer{totalCustomers === 1 ? '' : 's'} from{' '}
              <strong className="text-slate-800">{sourceUser?.username || fromEmail}</strong> to{' '}
              <strong className="text-slate-800">{destUser?.username || toEmail}</strong>.
            </p>

            {/* Prominent Warning Message */}
            <div className="mt-5 flex items-center justify-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-xs max-w-md w-full">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 animate-pulse" />
              <span>Please do not go back, refresh, or close this window.</span>
            </div>

            <p className="mt-3 text-[11px] text-slate-400">
              Processing customer reassignments and assignment audit logs. Please wait...
            </p>
          </div>
        ) : successMessage ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50 mb-3.5">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Transfer Completed Successfully</h3>
            <p className="mt-1 max-w-sm text-xs text-slate-600 leading-relaxed">
              {totalCustomers} customer{totalCustomers === 1 ? '' : 's'} successfully reassigned from{' '}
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
                Both users must belong to <strong className="font-semibold text-blue-900">{departmentTypeFormatted}</strong>.
                All reassigned customers will immediately show under the new owner and will be recorded in assignment audit logs.
              </div>
            </div>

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
                <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-start">
                  {/* From User */}
                  <div className="space-y-1.5">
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
                  <div className="space-y-1.5">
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

                {/* Assigned Customers Preview Box */}
                {fromEmail ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                    <div className="flex items-center justify-between border-b border-slate-150 bg-slate-50/80 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <UsersRound className="h-4 w-4 text-blue-600" />
                        <span>Customers to Reassign</span>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                        {customersQuery.isLoading ? 'Checking…' : `${totalCustomers} total`}
                      </span>
                    </div>

                    {customersQuery.isLoading ? (
                      <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                        <LoaderCircle className="h-4 w-4 animate-spin text-blue-600" />
                        <span>Loading assigned customers…</span>
                      </div>
                    ) : customersQuery.isError ? (
                      <div className="p-3.5 text-xs text-red-700">
                        {customersQuery.error instanceof Error
                          ? customersQuery.error.message
                          : 'Unable to load assigned customers.'}
                      </div>
                    ) : totalCustomers === 0 ? (
                      <div className="py-7 text-center text-xs text-slate-500">
                        No active customers are assigned to this user.
                      </div>
                    ) : (
                      <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto">
                        {customersQuery.data?.customers.map((customer, index) => (
                          <div
                            key={String(customer.customerId ?? customer.id ?? index)}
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
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-650">
                              {customer.status || customer.onboardingStatus || 'Assigned'}
                            </span>
                          </div>
                        ))}

                        {totalCustomers > (customersQuery.data?.customers.length ?? 0) ? (
                          <div className="bg-slate-50 px-3.5 py-2 text-center text-[11px] font-medium text-slate-500 border-t border-slate-150">
                            + {totalCustomers - (customersQuery.data?.customers.length ?? 0)} more customers will also be transferred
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
                            Confirm Reassignment of {totalCustomers} Customer{totalCustomers === 1 ? '' : 's'}
                          </h3>

                          {/* Warning Description */}
                          <p className="mt-2.5 text-xs text-slate-600 sm:text-[13px] leading-relaxed">
                            Are you sure you want to transfer all{' '}
                            <strong className="font-semibold text-slate-900">{totalCustomers}</strong> customer{totalCustomers === 1 ? '' : 's'} from{' '}
                            <strong className="font-semibold text-slate-900">{sourceUser?.username || fromEmail}</strong> to{' '}
                            <strong className="font-semibold text-slate-900">{destUser?.username || toEmail}</strong>?
                            This will update their active assignment immediately.
                          </p>

                          {/* Actions */}
                          <div className="mt-6 flex items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={() => setShowConfirm(false)}
                              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900 transition-colors"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowConfirm(false)
                                transferMutation.mutate()
                              }}
                              disabled={transferMutation.isPending}
                              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition-colors disabled:opacity-50"
                            >
                              {transferMutation.isPending ? (
                                <LoaderCircle className="h-4 w-4 animate-spin" />
                              ) : (
                                <UsersRound className="h-4 w-4" />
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
                      : 'Unable to transfer customers.'}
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
                  Transfer {totalCustomers > 0 ? `${totalCustomers} Customers` : 'Customers'}
                </span>
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
