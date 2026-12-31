import { useState, useRef, useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchPendingUpdateRequestCustomerIds } from '../../../api/customer-update-requests.api'
import { formatIfDate } from '../../../utils/displayDate'
import { createPortal } from 'react-dom'
import { motion, type Variants } from 'framer-motion'
import { Icon } from '../shared/Icon'
import { Avatar } from '../shared/Avatar'
import type { IconName } from '../shared/iconPaths'
import { getCustomerFormUrl } from '../../../utils/urlEncryption'
import { useAirtelCallCooldown } from '../../../api/airtel.api'
import {
  SubServiceValidationModal,
  type SubServiceStatusItem,
} from './SubServiceValidationModal'

/* ── Public types ─────────────────────────────────────────── */

export type OnboardingStatus = 'pending' | 'in-progress' | 'completed'
export type CallStatus = 'connected' | 'not-answered'

export interface OnboardingAssignee {
  id: string
  name: string
}

export interface OnboardingCustomer {
  id: string
  /** Display index (row number) — set by the page, not derived here */
  rowIndex: number
  /** Business column */
  businessName: string
  /** 'main' shows "Main · N businesses", 'branch' shows "Business X of N" */
  businessRelationType?: 'main' | 'branch'
  businessCount?: number
  businessIndex?: number
  duplicateCount?: number
  hasDuplicateCustomer?: boolean
  duplicateCustomers?: any[]
  parentCustomerId?: number | string | null
  parentBusinessName?: string | null
  isLinkedBusiness?: boolean
  contactName: string
  contactDate: string
  /** Contact column */
  email: string
  phone: string
  callStatus?: CallStatus
  /** Status column */
  status: OnboardingStatus
  /** Assign To column — null = Unassigned */
  assigneeId: string | null
  /** Internal Remark column */
  remark: string
  /** Updated column (legacy/optional) */
  updatedLabel?: string
  /** Client form link — the Form button opens it in a new tab */
  formUrl?: string
  /** Optional detail-drawer fields (shown as "—" when missing) */
  address?: string
  gstNumber?: string
  packageName?: string
  serviceMonths?: string
  salesPerson?: string
  serviceType?: string
  services?: { name: string; status: OnboardingStatus }[]
  activityCount?: number
  remarkCount?: number
  serviceTags?: Record<string, string> | any
  subServiceInfo?: any[]
  flowSteps?: any[]
  rawCustomer?: any
  serviceExpiration?: string
  clientRemark?: string
  createdAt?: string
  onboardingCompletedAt?: string
}

export interface CustomersListProps {
  customers: OnboardingCustomer[]
  assignees: OnboardingAssignee[]
  onStatusChange: (id: string, status: OnboardingStatus) => void
  onAssigneeChange: (id: string, assigneeId: string | null) => void
  onRemarkChange: (id: string, remark: string) => void
  onCallCustomer?: (customer: OnboardingCustomer) => void
  callingCustomerId?: string | null
  onSendAcknowledgement?: (customer: OnboardingCustomer) => void
  onOpenDetail: (customer: OnboardingCustomer, tab?: string) => void
  onOpenDuplicate?: (customer: OnboardingCustomer) => void
  onOpenServiceFlow?: (customer: OnboardingCustomer, subServiceName?: string) => void
  onOpenServiceTags?: (customer: OnboardingCustomer) => void
  onOpenGoogleInfo?: (customer: OnboardingCustomer) => void
  canEdit?: boolean
  showStatus?: boolean
  canEditStatus?: boolean
  showAssignTo?: boolean
  canEditAssignTo?: boolean
  showServiceType?: boolean
  canEditServiceType?: boolean
  canEditContact?: boolean
  isGoogle?: boolean
  isDepartmentUser?: boolean
  isSupport?: boolean
  isDepartmentHead?: boolean
  deliveryCompletionMap?: Record<string, number | null>
  deliveryStatusMap?: Record<string, boolean>
  onOpenDeliveryConfirmation?: (customer: OnboardingCustomer) => void
  onOpenDeliveryHistory?: (customer: OnboardingCustomer) => void
  /* Accepted so existing pages keep compiling; the table doesn't use them yet. */
  showRemark?: boolean
  canEditRemark?: boolean
  showContact?: boolean
  showBusiness?: boolean
  showUpdated?: boolean
  isLoading?: boolean
}

/* ── Status config ────────────────────────────────────────── */

const STATUS_META: Record<
  OnboardingStatus,
  { label: string; btnClass: string; icon: IconName }
> = {
  pending: {
    label: 'Pending',
    btnClass: 'cl-status-btn--pending',
    icon: 'hourglass',
  },
  'in-progress': {
    label: 'In progress',
    btnClass: 'cl-status-btn--in-progress',
    icon: 'clock',
  },
  completed: {
    label: 'Completed',
    btnClass: 'cl-status-btn--completed',
    icon: 'done',
  },
}

const STATUS_OPTIONS: OnboardingStatus[] = [
  'pending',
  'in-progress',
  'completed',
]

function formatOnboardingCompletedDate(value?: string): string {
  if (!value) return ''
  const parsed = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

/* ── Motion variants ──────────────────────────────────────── */

const tbodyVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.035 } },
}

const rowVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22 } },
}

const menuVariants: Variants = {
  hidden: { opacity: 0, y: -5, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.14 },
  },
}

/* ── CustomersList (exported table) ──────────────────────── */

/**
 * Customer Onboarding table.
 * All data comes through props — no hardcoded records.
 * Each row is rendered by the private CustomerRow component
 * which owns transient UI state (dropdowns, remark editing).
 */
export function CustomersList({
  customers,
  assignees,
  onStatusChange,
  onAssigneeChange,
  onRemarkChange,
  onCallCustomer,
  callingCustomerId,
  onSendAcknowledgement,
  onOpenDetail,
  onOpenDuplicate,
  canEdit = true,
  showStatus = true,
  canEditStatus,
  showAssignTo = true,
  canEditAssignTo,
  showServiceType = false,
  canEditServiceType = true,
  canEditContact = true,
  onOpenServiceFlow,
  onOpenServiceTags,
  isGoogle = false,
  isDepartmentUser,
  isSupport = false,
  isDepartmentHead = false,
  deliveryCompletionMap,
  deliveryStatusMap,
  onOpenDeliveryConfirmation,
  onOpenDeliveryHistory,
  onOpenGoogleInfo,
  showRemark = true,
  canEditRemark,
  showContact = true,
  showBusiness = true,
  showUpdated = false,
  isLoading = false,
}: CustomersListProps) {
  const pendingUpdateQuery = useQuery({
    queryKey: ['customer-update-request-pending-ids'],
    queryFn: fetchPendingUpdateRequestCustomerIds,
    staleTime: 30_000,
  })
  const pendingUpdateCustomerIds = useMemo(
    () => new Set((pendingUpdateQuery.data ?? []).map((id) => String(id))),
    [pendingUpdateQuery.data],
  )

  const [validationModal, setValidationModal] = useState<{
    open: boolean
    type: 'incomplete' | 'acknowledgment'
    message: string
    detail?: string
    subServices?: SubServiceStatusItem[]
    customer?: OnboardingCustomer
  } | null>(null)
  if (isLoading) {
    return (
      <div className="cl-table-wrapper">
        <table className="cl-table">
          <colgroup>
            <col className="cl-col cl-col--num" />
            {showBusiness && <col className="cl-col cl-col--biz" />}
            {showContact && <col className="cl-col cl-col--contact" />}
            {showServiceType && <col className="cl-col cl-col--service" />}
            {showStatus && <col className="cl-col cl-col--status" />}
            {showAssignTo && <col className="cl-col cl-col--assign" />}
            {showRemark && <col className="cl-col cl-col--remark" />}
            {showUpdated && <col className="cl-col cl-col--updated" />}
            <col className="cl-col cl-col--view" />
          </colgroup>
          <thead>
            <tr>
              <th className="cl-th cl-th--num">#</th>
              {showBusiness && <th className="cl-th cl-th--biz">Business</th>}
              {showContact && <th className="cl-th cl-th--contact">Contact</th>}
              {showServiceType && <th className="cl-th cl-th--service">Services</th>}
              {showStatus && <th className="cl-th cl-th--status">Status</th>}
              {showAssignTo && <th className="cl-th cl-th--assign">Assign To</th>}
              {showRemark && <th className="cl-th cl-th--remark">Internal Remark</th>}
              {showUpdated && <th className="cl-th">Updated</th>}
              <th className="cl-th cl-th--view" aria-label="View" />
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 8 }).map((_, idx) => (
              <tr key={idx} className="cl-skeleton-row">
                <td className="cl-td">
                  <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '20px', height: '14px', borderRadius: '4px' }} />
                </td>
                {showBusiness && (
                  <td className="cl-td">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: `${120 + (idx % 3) * 30}px`, height: '15px', borderRadius: '4px' }} />
                      <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '75px', height: '11px', borderRadius: '4px' }} />
                    </div>
                  </td>
                )}
                {showContact && (
                  <td className="cl-td">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: `${100 + (idx % 2) * 20}px`, height: '14px', borderRadius: '4px' }} />
                      <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '85px', height: '11px', borderRadius: '4px' }} />
                    </div>
                  </td>
                )}
                {showServiceType && (
                  <td className="cl-td">
                    <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '85px', height: '22px', borderRadius: '12px' }} />
                  </td>
                )}
                {showStatus && (
                  <td className="cl-td">
                    <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '95px', height: '24px', borderRadius: '12px' }} />
                  </td>
                )}
                {showAssignTo && (
                  <td className="cl-td">
                    <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '105px', height: '24px', borderRadius: '6px' }} />
                  </td>
                )}
                {showRemark && (
                  <td className="cl-td">
                    <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: `${110 + (idx % 3) * 25}px`, height: '13px', borderRadius: '4px' }} />
                  </td>
                )}
                {showUpdated && (
                  <td className="cl-td">
                    <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '65px', height: '13px', borderRadius: '4px' }} />
                  </td>
                )}
                <td className="cl-td">
                  <div className="cl-skeleton-bone skeleton-shimmer" style={{ width: '28px', height: '28px', borderRadius: '6px' }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (customers.length === 0) {
    return (
      <motion.div
        className="cl-table-wrapper"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
      >
        <div className="cl-empty">
          <Icon name="users" size={32} strokeWidth={1.4} />
          <p>No customers found</p>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="cl-table-wrapper">
      <table className="cl-table">
        <colgroup>
          <col className="cl-col cl-col--num" />
          {showBusiness && <col className="cl-col cl-col--biz" />}
          {showContact && <col className="cl-col cl-col--contact" />}
          {showServiceType && <col className="cl-col cl-col--service" />}
          {showStatus && <col className="cl-col cl-col--status" />}
          {showAssignTo && <col className="cl-col cl-col--assign" />}
          {showRemark && <col className="cl-col cl-col--remark" />}
          {showUpdated && <col className="cl-col cl-col--updated" />}
          <col className="cl-col cl-col--view" />
        </colgroup>
        <thead>
          <tr>
            <th className="cl-th cl-th--num">#</th>
            {showBusiness && <th className="cl-th cl-th--biz">Business</th>}
            {showContact && <th className="cl-th cl-th--contact">Contact</th>}
            {showServiceType && <th className="cl-th cl-th--service">Services</th>}
            {showStatus && <th className="cl-th cl-th--status">Status</th>}
            {showAssignTo && <th className="cl-th cl-th--assign">Assign To</th>}
            {showRemark && <th className="cl-th cl-th--remark">Internal Remark</th>}
            {showUpdated && <th className="cl-th">Updated</th>}
            <th className="cl-th cl-th--view" aria-label="View" />
          </tr>
        </thead>
        <motion.tbody
          variants={tbodyVariants}
          initial="hidden"
          animate="visible"
        >
          {customers.map((customer) => (
            <CustomerRow
              key={customer.id}
              customer={customer}
              hasUpdateRequest={pendingUpdateCustomerIds.has(String(customer.id))}
              assignees={assignees}
              onStatusChange={(status) =>
                onStatusChange(customer.id, status)
              }
              onAssigneeChange={(assigneeId) =>
                onAssigneeChange(customer.id, assigneeId)
              }
              onRemarkChange={(remark) =>
                onRemarkChange(customer.id, remark)
              }
              onCallCustomer={onCallCustomer ? () => onCallCustomer(customer) : undefined}
              isCalling={callingCustomerId === customer.id}
              onSendAcknowledgement={onSendAcknowledgement ? () => onSendAcknowledgement(customer) : undefined}
              onOpenDetail={(tab) => onOpenDetail(customer, tab)}
              onOpenDuplicate={onOpenDuplicate ? () => onOpenDuplicate(customer) : undefined}
              onOpenServiceFlow={
                onOpenServiceFlow
                  ? (subName) => onOpenServiceFlow(customer, subName)
                  : undefined
              }
              onOpenServiceTags={onOpenServiceTags ? () => onOpenServiceTags(customer) : undefined}
              onOpenGoogleInfo={onOpenGoogleInfo ? () => onOpenGoogleInfo(customer) : undefined}
              canEdit={canEdit}
              showBusiness={showBusiness}
              showContact={showContact}
              showServiceType={showServiceType}
              canEditServiceType={canEditServiceType}
              canEditContact={canEditContact}
              isGoogle={isGoogle}
              isDepartmentUser={isDepartmentUser}
              isSupport={isSupport}
              isDepartmentHead={isDepartmentHead}
              deliveryCompletionMap={deliveryCompletionMap}
              deliveryStatusMap={deliveryStatusMap}
              onOpenDeliveryConfirmation={
                onOpenDeliveryConfirmation
                  ? () => onOpenDeliveryConfirmation(customer)
                  : undefined
              }
              onOpenDeliveryHistory={
                onOpenDeliveryHistory
                  ? () => onOpenDeliveryHistory(customer)
                  : undefined
              }
              showStatus={showStatus}
              canEditStatus={canEditStatus}
              showAssignTo={showAssignTo}
              canEditAssignTo={canEditAssignTo}
              showRemark={showRemark}
              canEditRemark={canEditRemark}
              showUpdated={showUpdated}
              onShowValidationModal={setValidationModal}
            />
          ))}
        </motion.tbody>
      </table>

      {/* Sub-Service Validation / Acknowledgment Modal */}
      <SubServiceValidationModal
        open={Boolean(validationModal?.open)}
        type={validationModal?.type || 'incomplete'}
        message={validationModal?.message || 'Please complete subservice'}
        detail={validationModal?.detail}
        subServices={validationModal?.subServices}
        onClose={() => setValidationModal(null)}
        onOpenSubServices={
          validationModal?.customer && onOpenServiceFlow
            ? () => onOpenServiceFlow(validationModal.customer!)
            : undefined
        }
      />
    </div>
  )
}

/* ── AssigneeDropdown (with Search & Pagination) ────────── */

interface AssigneeDropdownProps {
  assigneeId: string | null
  assignees: OnboardingAssignee[]
  isEditable: boolean
  onAssigneeChange: (assigneeId: string | null) => void
  pageSize?: number
  emptyLabel?: string
  searchPlaceholder?: string
}

export function AssigneeDropdown({
  assigneeId,
  assignees,
  isEditable,
  onAssigneeChange,
  pageSize = 8,
  emptyLabel = 'Unassigned',
  searchPlaceholder = 'Search assignee...',
}: AssigneeDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(8)
  const [menuPosition, setMenuPosition] = useState<{
    left: number
    top?: number
    bottom?: number
    maxHeight: number
  } | null>(null)

  function calculatePosition() {
    const trigger = wrapRef.current?.getBoundingClientRect()
    if (!trigger) return null

    const viewportPadding = 8
    const menuWidth = Math.min(320, window.innerWidth - viewportPadding * 2)
    const left = Math.min(
      Math.max(viewportPadding, trigger.left),
      window.innerWidth - menuWidth - viewportPadding,
    )

    const spaceBelow = window.innerHeight - trigger.bottom - viewportPadding - 4
    const spaceAbove = trigger.top - viewportPadding - 4

    // If space below is less than 240px and there is more space above, open UPWARDS
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow

    if (!openUp) {
      return {
        left,
        top: trigger.bottom + 4,
        maxHeight: Math.min(320, Math.max(160, spaceBelow)),
      }
    } else {
      return {
        left,
        bottom: window.innerHeight - trigger.top + 4,
        maxHeight: Math.min(320, Math.max(160, spaceAbove)),
      }
    }
  }

  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const matchedAssignee = useMemo(() => {
    if (!assigneeId) return null
    const target = assigneeId.toLowerCase()
    return (
      assignees.find(
        (a) =>
          a.id === assigneeId ||
          a.id.toLowerCase() === target ||
          a.name.toLowerCase().includes(target)
      ) || null
    )
  }, [assignees, assigneeId])

  const filteredAssignees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return assignees
    return assignees.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
    )
  }, [assignees, searchQuery])

  const showUnassigned = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return emptyLabel.toLowerCase().includes(q)
  }, [searchQuery, emptyLabel])

  const visibleAssignees = useMemo(() => {
    return filteredAssignees.slice(0, visibleCount)
  }, [filteredAssignees, visibleCount])

  const hasMore = visibleCount < filteredAssignees.length

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    if (scrollHeight - scrollTop - clientHeight < 40 && hasMore) {
      setVisibleCount((prev) => Math.min(prev + 8, filteredAssignees.length))
    }
  }

  // Close menus on outside click or escape
  useEffect(() => {
    if (!isOpen) return

    function handleOutside(e: MouseEvent) {
      const target = e.target as Node
      // If the clicked element is inside the trigger button or inside the opened menu portal, do not close
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setIsOpen(false)
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) {
      setMenuPosition(null)
      return
    }

    function positionMenu() {
      const pos = calculatePosition()
      if (pos) {
        setMenuPosition(pos)
      }
    }

    positionMenu()
    window.addEventListener('resize', positionMenu)
    window.addEventListener('scroll', positionMenu, true)
    return () => {
      window.removeEventListener('resize', positionMenu)
      window.removeEventListener('scroll', positionMenu, true)
    }
  }, [isOpen])

  // Focus search input when menu opens, reset on close
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    } else {
      setSearchQuery('')
      setVisibleCount(8)
    }
  }, [isOpen])

  const isUnassignedSelected = !assigneeId

  return (
    <div className="cl-assign-wrap" ref={wrapRef}>
      <button
        type="button"
        className="cl-assign-btn"
        title={matchedAssignee ? matchedAssignee.name : assigneeId || emptyLabel}
        onClick={() => {
          if (!isOpen) {
            setMenuPosition(calculatePosition())
          }
          setIsOpen((o) => !o)
        }}
        disabled={!isEditable}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        {matchedAssignee ? (
          <Avatar name={matchedAssignee.name} size={20} tone="brand" />
        ) : (
          <Avatar
            name={assigneeId ? assigneeId.charAt(0).toUpperCase() : '?'}
            size={20}
            tone={assigneeId ? 'brand' : 'muted'}
          />
        )}
        <span className="cl-assign-name">
          {matchedAssignee
            ? matchedAssignee.name
            : assigneeId || emptyLabel}
        </span>
        {isEditable && (
          <Icon name="chevronDown" size={12} strokeWidth={2.5} />
        )}
      </button>

      {isEditable && isOpen && menuPosition && createPortal(
        <motion.div
          ref={menuRef}
          className="cl-assign-menu"
          role="listbox"
          style={{
            position: 'fixed',
            left: menuPosition.left,
             right: 'auto',
             width: `min(320px, calc(100vw - 16px))`,
            top: menuPosition.top,
            bottom: menuPosition.bottom,
             maxHeight: menuPosition.maxHeight,
             overflow: 'hidden',
             display: 'flex',
             flexDirection: 'column',
          }}
          variants={menuVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Search Box */}
          <div className="cl-assign-search-wrap">
            <Icon name="search" size={13} strokeWidth={2} className="cl-assign-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              className="cl-assign-search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setVisibleCount(8)
              }}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder={searchPlaceholder}
            />
            {searchQuery && (
              <button
                type="button"
                className="cl-assign-search-clear"
                onClick={(e) => {
                  e.stopPropagation()
                  setSearchQuery('')
                  setVisibleCount(8)
                  searchInputRef.current?.focus()
                }}
                title="Clear search"
                aria-label="Clear search"
              >
                <Icon name="x" size={11} strokeWidth={2.5} />
              </button>
            )}
          </div>

          {/* Unassigned Option */}
          {showUnassigned && (
            <button
              type="button"
              role="option"
              aria-selected={isUnassignedSelected}
              className={`cl-assign-opt ${isUnassignedSelected ? 'cl-assign-opt--active' : ''}`}
              onClick={() => {
                onAssigneeChange(null)
                setIsOpen(false)
              }}
            >
              <Avatar name="?" size={20} tone="muted" />
              <span className="cl-assign-opt-name">{emptyLabel}</span>
              {isUnassignedSelected && (
                <Icon name="check" size={13} strokeWidth={2.5} className="cl-assign-check" />
              )}
            </button>
          )}

          {showUnassigned && visibleAssignees.length > 0 && (
            <div className="cl-assign-divider" />
          )}

          {/* Infinite Scroll Assignees List */}
          <div
            className="cl-assign-list"
            ref={listRef}
            onScroll={handleScroll}
            style={{ maxHeight: 220, overflowY: 'auto' }}
          >
            {visibleAssignees.map((a) => {
              const isSelected =
                assigneeId === a.id ||
                assigneeId?.toLowerCase() === a.id.toLowerCase()

              return (
                <button
                  key={a.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`cl-assign-opt ${isSelected ? 'cl-assign-opt--active' : ''}`}
                  onClick={() => {
                    onAssigneeChange(a.id)
                    setIsOpen(false)
                  }}
                >
                  <Avatar name={a.name} size={20} tone="brand" />
                  <span className="cl-assign-opt-name" title={a.name}>
                    {a.name}
                  </span>
                  {isSelected && (
                    <Icon name="check" size={13} strokeWidth={2.5} className="cl-assign-check" />
                  )}
                </button>
              )
            })}
            {hasMore && (
              <div style={{ textAlign: 'center', padding: '6px 0', fontSize: 11, color: 'var(--color-slate-400)' }}>
                Scroll for more ({visibleAssignees.length} / {filteredAssignees.length})…
              </div>
            )}
          </div>

          {/* Empty state */}
          {!showUnassigned && filteredAssignees.length === 0 && (
            <div className="cl-assign-empty">No assignees found</div>
          )}
        </motion.div>,
        document.body,
      )}
    </div>
  )
}

/* ── CustomerRow (private, same file) ────────────────────── */

interface CustomerRowProps {
  customer: OnboardingCustomer
  hasUpdateRequest?: boolean
  assignees: OnboardingAssignee[]
  onStatusChange: (status: OnboardingStatus) => void
  onAssigneeChange: (assigneeId: string | null) => void
  onRemarkChange: (remark: string) => void
  onCallCustomer?: () => void
  isCalling?: boolean
  onSendAcknowledgement?: () => void
  onOpenDetail: (tab?: string) => void
  onOpenDuplicate?: () => void
  onOpenServiceFlow?: (subServiceName?: string) => void
  onOpenServiceTags?: () => void
  isGoogle?: boolean
  isDepartmentUser?: boolean
  isSupport?: boolean
  isDepartmentHead?: boolean
  deliveryCompletionMap?: Record<string, number | null>
  deliveryStatusMap?: Record<string, boolean>
  onOpenDeliveryConfirmation?: () => void
  onOpenDeliveryHistory?: () => void
  onOpenGoogleInfo?: () => void
  canEdit: boolean
  showBusiness?: boolean
  showContact?: boolean
  showServiceType?: boolean
  canEditServiceType?: boolean
  canEditContact?: boolean
  showStatus?: boolean
  canEditStatus?: boolean
  showAssignTo?: boolean
  canEditAssignTo?: boolean
  showRemark?: boolean
  canEditRemark?: boolean
  showUpdated?: boolean
  onShowValidationModal?: (data: {
    open: boolean
    type: 'incomplete' | 'acknowledgment'
    message: string
    detail?: string
    subServices?: SubServiceStatusItem[]
    customer?: OnboardingCustomer
  }) => void
}

const formatServiceName = (name: string): string => {
  const trimmed = (name || '').trim()
  if (/^google[\s_]*services?$/i.test(trimmed)) {
    return 'GOOGLE'
  }
  return trimmed.replace(/_/g, ' ')
}

function CustomerRow({
  customer,
  hasUpdateRequest = false,
  assignees,
  onStatusChange,
  onAssigneeChange,
  onRemarkChange,
  onCallCustomer,
  isCalling = false,
  onOpenDetail,
  onOpenDuplicate,
  onOpenServiceFlow,
  onOpenServiceTags,
  isGoogle = false,
  isDepartmentUser: _isDepartmentUser,
  isSupport = false,
  isDepartmentHead = false,
  deliveryCompletionMap,
  deliveryStatusMap,
  onOpenDeliveryConfirmation,
  onOpenDeliveryHistory,
  onOpenGoogleInfo,
  canEdit,
  showBusiness = true,
  showContact = true,
  showServiceType = false,
  canEditContact = true,
  showStatus = true,
  canEditStatus,
  showAssignTo = true,
  canEditAssignTo,
  showRemark = true,
  canEditRemark,
  showUpdated = false,
  onShowValidationModal,
}: CustomerRowProps) {
  const isCompleted = customer.status?.toLowerCase() === 'completed'
  const callCooldownSeconds = useAirtelCallCooldown()
  const canChangeStatus =
    (canEditStatus !== undefined ? canEditStatus : Boolean(_isDepartmentUser)) && !isCompleted
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusMenuPosition, setStatusMenuPosition] = useState<{
    left: number
    top?: number
    bottom?: number
  } | null>(null)
  const [remarkEditing, setRemarkEditing] = useState(false)
  const [remarkDraft, setRemarkDraft] = useState('')
  const [copiedField, setCopiedField] = useState<'business' | 'email' | 'phone' | null>(null)
  const remarkEditable = canEditRemark !== undefined ? canEditRemark : canEdit
  const customerCreatedDateLabel = formatOnboardingCompletedDate(customer.createdAt)

  const statusRef = useRef<HTMLDivElement>(null)
  const statusMenuRef = useRef<HTMLDivElement>(null)
  const copyFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyFeedbackTimerRef.current) clearTimeout(copyFeedbackTimerRef.current)
    }
  }, [])

  const copyToClipboard = async (
    field: 'business' | 'email' | 'phone',
    value: string,
  ) => {
    const text = value.trim()
    if (!text) return

    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }

    setCopiedField(field)
    if (copyFeedbackTimerRef.current) clearTimeout(copyFeedbackTimerRef.current)
    copyFeedbackTimerRef.current = setTimeout(() => setCopiedField(null), 1600)
  }

  /* Close menus on outside click */
  useEffect(() => {
    if (!statusOpen) return

    function handler(e: MouseEvent) {
      const target = e.target as Node
      if (
        statusRef.current &&
        !statusRef.current.contains(target) &&
        !statusMenuRef.current?.contains(target)
      ) {
        setStatusOpen(false)
      }
    }

    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [statusOpen])

  useEffect(() => {
    if (!statusOpen) {
      setStatusMenuPosition(null)
      return
    }

    function positionStatusMenu() {
      const trigger = statusRef.current?.querySelector('.cl-status-btn')
        ?.getBoundingClientRect()
      if (!trigger) return

      const menuWidth = 150
      const estimatedMenuHeight = 140
      const viewportPadding = 8
      const left = Math.min(
        Math.max(viewportPadding, trigger.left),
        window.innerWidth - menuWidth - viewportPadding,
      )

      if (trigger.bottom + estimatedMenuHeight <= window.innerHeight) {
        setStatusMenuPosition({ left, top: trigger.bottom + 4 })
      } else {
        setStatusMenuPosition({
          left,
          bottom: window.innerHeight - trigger.top + 4,
        })
      }
    }

    positionStatusMenu()
    window.addEventListener('resize', positionStatusMenu)
    window.addEventListener('scroll', positionStatusMenu, true)
    return () => {
      window.removeEventListener('resize', positionStatusMenu)
      window.removeEventListener('scroll', positionStatusMenu, true)
    }
  }, [statusOpen])

  const statusMeta = STATUS_META[customer.status]

  function startEditing() {
    if (!remarkEditable) return
    setRemarkDraft(customer.remark)
    setRemarkEditing(true)
  }

  function saveRemark() {
    if (remarkDraft === customer.remark) {
      setRemarkEditing(false)
      return
    }
    onRemarkChange(remarkDraft)
    setRemarkEditing(false)
  }

  function cancelRemark() {
    setRemarkEditing(false)
  }

  /** Opens the client form in a new tab matching SMSF /customer-details parity */
  function openForm() {
    const isDuplicate = Boolean(
      customer.hasDuplicateCustomer || (customer.duplicateCount ?? 0) > 0,
    )
    const url =
      getCustomerFormUrl(customer.phone, isDuplicate, customer.id) ||
      customer.formUrl

    if (!url) {
      alert('Phone number missing: Unable to open details without a contact number.')
      return
    }

    const fullUrl = url.startsWith('http')
      ? url
      : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`

    window.open(fullUrl, '_blank')
  }

  const resolvedIsGoogle = useMemo(() => {
    if (typeof isGoogle === 'boolean') return isGoogle
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase()
      if (path.includes('google')) return true
    }
    return false
  }, [isGoogle])

  const isSmo = useMemo(() => {
    if (typeof window === 'undefined') return false
    const path = window.location.pathname.toLowerCase()
    return path.includes('smo') || path.includes('creative')
  }, [])

  const resolvedIsSmo =
    isSmo ||
    Boolean(customer.serviceType?.toUpperCase().includes('SMO')) ||
    Boolean(customer.serviceType?.toUpperCase().includes('CREATIVE'))

  const subServicesList = useMemo(() => {
    const subServiceStatuses: string[] = []
    if (Array.isArray(customer.subServiceInfo)) {
      for (const item of customer.subServiceInfo) {
        if (!item || typeof item !== 'object') continue
        const rawStatus =
          item.status ||
          item.subServiceStatus ||
          Object.values(item)[0]
        if (rawStatus) subServiceStatuses.push(String(rawStatus).trim().toUpperCase())
      }
    }
    const hasSubServices = subServiceStatuses.length > 0
    const allSubServicesCompleted =
      hasSubServices &&
      subServiceStatuses.every((status) => status === 'COMPLETED' || status === 'COMPLETE')

    // 1. The Services column is driven by the service API status. A service is
    // only displayed as completed when its own status and every sub-service are complete.
    if (Array.isArray(customer.services) && customer.services.length > 0) {
      const seen = new Set<string>()
      const list: Array<{ name: string; status: string }> = []
      for (const service of customer.services) {
        const name = String(service.name || (service as any).serviceType || '').trim()
        if (!name || seen.has(name.toLowerCase())) continue

        seen.add(name.toLowerCase())
        const rawStatus = String(service.status || 'PENDING').trim().toUpperCase()
        const serviceCompleted = rawStatus === 'COMPLETED' || rawStatus === 'COMPLETE'
        list.push({
          name: formatServiceName(name),
          status:
            serviceCompleted && (!hasSubServices || allSubServicesCompleted)
              ? 'COMPLETED'
              : serviceCompleted
                ? 'IN_PROGRESS'
                : rawStatus,
        })
      }
      if (list.length > 0) return list
    }

    // 2. Fall back to sub-service data when the API does not return a service row.
    if (Array.isArray(customer.subServiceInfo) && customer.subServiceInfo.length > 0) {
      const seen = new Set<string>()
      const list: Array<{ name: string; status: string }> = []
      for (const item of customer.subServiceInfo) {
        let name = ''
        let status = 'PENDING'
        if (typeof item === 'object' && item !== null) {
          if (item.name) {
            name = String(item.name)
            status = String(item.status || 'PENDING')
          } else {
            const entries = Object.entries(item)
            if (entries.length > 0) {
              name = String(entries[0][0])
              status = String(entries[0][1] || 'PENDING')
            }
          }
        } else if (typeof item === 'string') {
          name = item
          status = 'PENDING'
        }
        name = name.trim()
        if (name && !seen.has(name.toLowerCase())) {
          seen.add(name.toLowerCase())
          list.push({ name: formatServiceName(name), status })
        }
      }
      if (list.length > 0) return list
    }

    // 3. Department specific fallbacks
    if (resolvedIsSmo) {
      return [
        {
          name: 'Creative Department',
          status:
            customer.status === 'completed'
              ? 'COMPLETED'
              : customer.status === 'in-progress'
                ? 'IN_PROGRESS'
                : 'PENDING',
        },
      ]
    }

    if (resolvedIsGoogle) {
      return [
        {
          name: 'Phase 1',
          status:
            customer.status === 'completed'
              ? 'COMPLETED'
              : customer.status === 'in-progress'
                ? 'IN_PROGRESS'
                : 'PENDING',
        },
      ]
    }

    if (customer.serviceType) {
      return [
        {
          name: formatServiceName(customer.serviceType),
          status:
            customer.status === 'completed'
              ? 'COMPLETED'
              : customer.status === 'in-progress'
                ? 'IN_PROGRESS'
                : 'PENDING',
        },
      ]
    }

    return [{ name: 'Service Flow', status: 'PENDING' }]
  }, [
    customer.subServiceInfo,
    customer.services,
    customer.serviceType,
    customer.status,
    resolvedIsSmo,
    resolvedIsGoogle,
  ])

  return (
    <motion.tr
      className="cl-row"
      variants={rowVariants}
      tabIndex={0}
      aria-label={`Open details for ${customer.businessName}`}
      onClick={(event) => {
        const target = event.target as HTMLElement
        if (target.closest('button, a, input, select, textarea, [role="button"]')) return
        onOpenDetail()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onOpenDetail()
      }}
    >

      {/* # */}
      <td className="cl-td cl-td--num" data-label="#">{customer.rowIndex}</td>

      {/* Business */}
      {showBusiness && (
        <td className="cl-td" data-label="Business">
          <div className="cl-biz-line">
            <button
              type="button"
              className="cl-biz-name cl-biz-name--link"
              onClick={() => onOpenDetail()}
              title={hasUpdateRequest ? `${customer.businessName} — Update requested` : customer.businessName}
            >
              {customer.businessName}
            </button>
            <button
              type="button"
              className={`cl-copy-button${copiedField === 'business' ? ' cl-copy-button--copied' : ''}`}
              title={copiedField === 'business' ? 'Copied' : 'Copy business name'}
              aria-label="Copy business name"
              onClick={(event) => {
                event.stopPropagation()
                void copyToClipboard('business', customer.businessName)
              }}
            >
              <Icon name={copiedField === 'business' ? 'check' : 'copyFiles'} size={12} strokeWidth={2} />
              {copiedField === 'business' && <span className="cl-copy-feedback" role="status">Copied</span>}
            </button>

            {isGoogle ? (
              <>
                <button
                  type="button"
                  className="cl-form-pill"
                  title="Open requirement form"
                  onClick={openForm}
                >
                  <Icon
                    d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h6"
                    name="eye"
                    size={12}
                    strokeWidth={2}
                  />
                  Requirement
                </button>
                <button
                  type="button"
                  className="cl-form-pill cl-form-pill--google"
                  title="Open Google Info"
                  onClick={() => onOpenGoogleInfo?.()}
                >
                  <Icon name="eye" size={12} strokeWidth={2} />
                  Google Info
                </button>
              </>
            ) : (
                <button
                  type="button"
                  className="cl-form-pill"
                  title="Open client form"
                  onClick={openForm}
                >
                  <Icon
                    d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h6"
                    name="eye"
                    size={12}
                    strokeWidth={2}
                  />
                  Form
                </button>
            )}

            {hasUpdateRequest ? (
              <button
                type="button"
                title="View customer's requested details update"
                onClick={(event) => {
                  event.stopPropagation()
                  onOpenDetail('overview')
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  border: '1px solid var(--color-amber-500)',
                  background: 'var(--color-amber-100)',
                  color: 'var(--color-amber-800)',
                  fontSize: '12px',
                  fontWeight: 700,
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                <Icon name="alert" size={12} strokeWidth={2.2} />
                Update requested
              </button>
            ) : null}

            {(Boolean(customer.isLinkedBusiness) || Boolean(customer.parentCustomerId)) && (
              <span
                className="cl-linked-branch-pill"
                title={customer.parentBusinessName || 'Main Business'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  borderRadius: '9999px',
                  border: '1px solid #c7d2fe',
                  backgroundColor: '#eef2ff',
                  padding: '2px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#4338ca',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  if (onOpenDetail) onOpenDetail()
                }}
              >
                <Icon name="link" size={11} strokeWidth={2} />
                <span>Main View</span>
              </span>
            )}

            {(Boolean(customer.hasDuplicateCustomer) || (customer.duplicateCount ?? 0) > 0) && (
              <button
                type="button"
                className="cl-dup-pill-btn"
                title="View other businesses"
                onClick={(e) => {
                  e.stopPropagation()
                  if (onOpenDuplicate) {
                    onOpenDuplicate()
                  } else {
                    onOpenDetail()
                  }
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  borderRadius: '9999px',
                  border: '1px solid #a3c4fb',
                  backgroundColor: '#dbe7fd',
                  padding: '2px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--color-blue-900)',
                  cursor: 'pointer',
                }}
              >
                <Icon name="copy" size={11} strokeWidth={2} />
                <span>
                  {customer.duplicateCount && customer.duplicateCount > 0
                    ? `${customer.duplicateCount} Other`
                    : 'Other'}
                </span>
              </button>
            )}
          </div>

          <div className="cl-biz-meta" title={`${customer.contactName} · ${formatIfDate(String(customer.contactDate ?? ''))}`}>
            {customer.contactName} · {formatIfDate(String(customer.contactDate ?? ''))}
          </div>
        </td>
      )}

      {/* Contact */}
      {showContact && (
        <td className="cl-td" data-label="Contact">
          <div className="cl-contact-value-row">
            <div className="cl-email" title={customer.email}>{customer.email}</div>
            <button
              type="button"
              className={`cl-copy-button${copiedField === 'email' ? ' cl-copy-button--copied' : ''}`}
              title={copiedField === 'email' ? 'Copied' : 'Copy email'}
              aria-label="Copy email"
              onClick={(event) => {
                event.stopPropagation()
                void copyToClipboard('email', customer.email)
              }}
            >
              <Icon name={copiedField === 'email' ? 'check' : 'copyFiles'} size={12} strokeWidth={2} />
              {copiedField === 'email' && <span className="cl-copy-feedback" role="status">Copied</span>}
            </button>
          </div>

          <div className="cl-phone-row">
            <span className="cl-phone-text" title={customer.phone}>{customer.phone}</span>
            <button
              type="button"
              className={`cl-copy-button${copiedField === 'phone' ? ' cl-copy-button--copied' : ''}`}
              title={copiedField === 'phone' ? 'Copied' : 'Copy phone number'}
              aria-label="Copy phone number"
              onClick={(event) => {
                event.stopPropagation()
                void copyToClipboard('phone', customer.phone)
              }}
            >
              <Icon name={copiedField === 'phone' ? 'check' : 'copyFiles'} size={12} strokeWidth={2} />
              {copiedField === 'phone' && <span className="cl-copy-feedback" role="status">Copied</span>}
            </button>
            <button
              type="button"
              className="cl-icon-micro"
              title="Edit phone"
              aria-label="Edit phone number"
              disabled={!canEditContact}
            >
              <Icon name="pencil" size={12} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="cl-call-icon"
              title={
                isCalling
                  ? 'Initiating call...'
                  : callCooldownSeconds > 0
                    ? `Please wait ${callCooldownSeconds}s before calling again`
                    : `Call ${customer.contactName || customer.phone}`
              }
              aria-label={isCalling ? 'Initiating call' : 'Call customer'}
              onClick={onCallCustomer}
              disabled={!canEditContact || !onCallCustomer || isCalling || callCooldownSeconds > 0 || !customer.phone}
            >
              {callCooldownSeconds > 0 ? (
                <span className="text-[10px] font-semibold">{callCooldownSeconds}s</span>
              ) : (
                <Icon name="phone" size={13} strokeWidth={2} />
              )}
            </button>
          </div>

          {(_isDepartmentUser || isDepartmentHead) && customerCreatedDateLabel && (
            <div
              className="cl-customer-created-date"
              title={`Customer created: ${customerCreatedDateLabel}`}
            >
              Created: {customerCreatedDateLabel}
            </div>
          )}

        {customer.callStatus ? (
          <span
            className={`cl-contact-pill cl-contact-pill--${
              customer.callStatus === 'connected' ? 'connected' : 'not-answered'
            }`}
          >
            <span
              className={`cl-contact-dot cl-contact-dot--${
                customer.callStatus === 'connected' ? 'connected' : 'not-answered'
              }`}
            />
            {customer.callStatus === 'connected' ? 'Connected' : 'Not answered'}
          </span>
        ) : (
          <span className="cl-contact-pill">Not recorded</span>
        )}
        </td>
      )}

      {/* Services / Sub-Services */}
      {showServiceType && (
        <td className="cl-td" data-label="Services">
          {isSupport ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
              {/* 1. Completion Percentage Badge */}
              {(() => {
                const rawPct =
                  deliveryCompletionMap?.[customer.id] ??
                  customer.rawCustomer?.completionPercentage ??
                  customer.rawCustomer?.delivery?.completionPercentage ??
                  customer.rawCustomer?.deliveryStatus?.completionPercentage ??
                  customer.rawCustomer?.deliveryCompletionPct ??
                  customer.rawCustomer?.serviceDeliveryDataCompletenessPct ??
                  null
                if (rawPct === null || rawPct === undefined) return null
                const pct = Number(rawPct)
                const pctStyle =
                  pct >= 80
                    ? { bg: '#e6f4f7', color: '#155e75', border: '#a5d8e3' }
                    : pct >= 40
                      ? { bg: '#eef4ff', color: '#1e4fa8', border: '#c7dbfd' }
                      : { bg: '#eef0fd', color: '#3730a3', border: '#c7cbf6' }
                return (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '2px 7px',
                      borderRadius: '9999px',
                      fontSize: '11px',
                      fontWeight: 700,
                      backgroundColor: pctStyle.bg,
                      color: pctStyle.color,
                      border: `1px solid ${pctStyle.border}`,
                    }}
                  >
                    {pct}% Complete
                  </span>
                )
              })()}

              {/* 2. Main Delivery Button */}
              {(() => {
                const isDelivered =
                  deliveryStatusMap?.[customer.id] ??
                  Boolean(
                    customer.rawCustomer?.isDelivered ||
                    customer.rawCustomer?.delivered ||
                    customer.rawCustomer?.serviceDeliverySent ||
                    customer.rawCustomer?.delivery?.delivered ||
                    customer.rawCustomer?.deliveryStatus?.isDelivered ||
                    customer.rawCustomer?.deliveryStatus?.delivered,
                  )

                const isHead = isDepartmentHead || !_isDepartmentUser

                return (
                  <button
                    type="button"
                    className="cl-service-type-badge"
                    onClick={() => onOpenDeliveryConfirmation?.()}
                    title={
                      isHead
                        ? isDelivered
                          ? 'Delivered - Click to view delivery details'
                          : 'Not Delivered - Click to view delivery form'
                        : isDelivered
                          ? 'Click to resend delivery details'
                          : 'Click to confirm delivery'
                    }
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 9px',
                      borderRadius: '8px',
                      border: isDelivered ? '1px solid #a5d8e3' : '1px solid var(--color-slate-300)',
                      backgroundColor: isDelivered ? '#e6f4f7' : 'var(--color-slate-50)',
                      color: isDelivered ? '#155e75' : 'var(--color-slate-600)',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Icon name={isDelivered ? 'done' : 'package'} size={12} strokeWidth={2.4} />
                    <span>
                      {isHead
                        ? isDelivered
                          ? 'Delivered'
                          : 'Not Delivered'
                        : isDelivered
                          ? 'Send Again'
                          : 'Confirm'}
                    </span>
                  </button>
                )
              })()}

              {/* 3. History Button (only shown if history exists) */}
              {(() => {
                const hasHistory = Boolean(
                  deliveryStatusMap?.[customer.id] ||
                  (deliveryCompletionMap?.[customer.id] !== undefined && deliveryCompletionMap[customer.id] !== null) ||
                  customer.rawCustomer?.hasServiceHistory ||
                  (customer.rawCustomer?.completionPercentage !== null && customer.rawCustomer?.completionPercentage !== undefined) ||
                  customer.rawCustomer?.delivery?.hasServiceHistory ||
                  customer.rawCustomer?.deliveryStatus?.hasServiceHistory ||
                  customer.rawCustomer?.isDelivered ||
                  customer.rawCustomer?.delivered ||
                  customer.rawCustomer?.serviceDeliverySent,
                )

                if (!hasHistory) return null

                return (
                  <button
                    type="button"
                    className="cl-service-type-badge"
                    onClick={() => onOpenDeliveryHistory?.()}
                    title="View previous service delivery history"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      borderRadius: '8px',
                      border: '1px solid #a5d8e3',
                      backgroundColor: '#e6f4f7',
                      color: '#155e75',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Icon name="history" size={11} strokeWidth={2.4} />
                    <span>History</span>
                  </button>
                )
              })()}
            </div>
          ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
            {subServicesList.slice(0, 2).map((sub, sIdx) => {
              const st = (sub.status || 'PENDING').toUpperCase().replace(/-/g, '_')
              const isCompleted = st === 'COMPLETED' || st === 'COMPLETE'
              const isWaitingAck =
                st.includes('ACK') ||
                st === 'PENDING_CUSTOMER_ACK' ||
                st === 'ACKNOWLEDGEMENT_PENDING' ||
                st === 'WAITING_ACK' ||
                st.includes('WAITING')
              const isInProgress = st === 'IN_PROGRESS' || st === 'INPROGRESS' || st.includes('PROGRESS')

              const badgeColors = isCompleted
                ? { bg: '#e6f4f7', color: '#155e75', border: '#a5d8e3', icon: 'check' as const, cls: 'cl-service-pill--completed' }
                : isWaitingAck
                  ? { bg: '#eaf1fe', color: '#1d4ed8', border: '#bcd2fb', icon: 'clock' as const, cls: 'cl-service-pill--waiting-ack' }
                  : isInProgress
                    ? { bg: '#eaf1fe', color: '#1d4ed8', border: '#bcd2fb', icon: 'clock' as const, cls: 'cl-service-pill--in-progress' }
                    : { bg: '#eef4ff', color: '#1e4fa8', border: '#c7dbfd', icon: 'alert' as const, cls: 'cl-service-pill--pending' }

              return (
                <button
                  key={`${sub.name}-${sIdx}`}
                  type="button"
                  className={`cl-service-type-badge ${badgeColors.cls}`}
                  onClick={() => onOpenServiceFlow?.(sub.name)}
                  title={`View sub-service flow for ${sub.name}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '3px 8px',
                    borderRadius: '8px',
                    border: `1px solid ${badgeColors.border}`,
                    backgroundColor: badgeColors.bg,
                    color: badgeColors.color,
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Icon name={badgeColors.icon} size={11} strokeWidth={2.4} />
                  <span>{formatServiceName(sub.name)}</span>
                </button>
              )
            })}
            {subServicesList.length > 2 && (
              <button
                type="button"
                onClick={() => onOpenServiceFlow?.(subServicesList[0].name)}
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'var(--color-blue-600)',
                  background: 'var(--color-blue-50)',
                  border: '1px solid var(--color-blue-200)',
                  padding: '2px 7px',
                  borderRadius: '9999px',
                  cursor: 'pointer',
                }}
              >
                +{subServicesList.length - 2} more
              </button>
            )}
            {isGoogle && onOpenServiceTags && (() => {
              const canAddTags = Boolean(_isDepartmentUser && !isDepartmentHead)
              const rawTags = customer.serviceTags
              const tagEntries: { key: string; label: string }[] = []
              if (rawTags && typeof rawTags === 'object' && !Array.isArray(rawTags)) {
                Object.entries(rawTags).forEach(([k, v]) => {
                  const label = typeof v === 'string' && v.trim() ? v.trim() : k
                  if (label) tagEntries.push({ key: k, label })
                })
              } else if (Array.isArray(rawTags)) {
                rawTags.forEach((t, idx) => {
                  const label = typeof t === 'string' ? t : (t?.tagName || t?.name || t?.id || '')
                  if (label) tagEntries.push({ key: `${idx}-${label}`, label: String(label) })
                })
              }
              if (tagEntries.length === 0 && !canAddTags) return null

              return (
                <div
                  className="flex flex-wrap items-center gap-1 mt-1 w-full"
                  onClick={(e) => e.stopPropagation()}
                >
                  {tagEntries.slice(0, 2).map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onOpenServiceTags()}
                      title={
                        canAddTags
                          ? `Manage service tags (${label.replace(/_/g, ' ')})`
                          : `Service tag: ${label.replace(/_/g, ' ')} (Click to view)`
                      }
                      style={{ padding: '2px 7px', fontSize: '11px', lineHeight: '1.3', minHeight: 0, height: 'auto' }}
                      className="inline-flex items-center font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100 transition-colors cursor-pointer truncate max-w-[125px]"
                    >
                      {label.replace(/_/g, ' ')}
                    </button>
                  ))}
                  {tagEntries.length > 2 && (
                    <button
                      type="button"
                      onClick={() => onOpenServiceTags()}
                      title={canAddTags ? 'View & manage all service tags' : 'View all tags (Read only)'}
                      style={{ padding: '1px 4px', fontSize: '11px', lineHeight: '1.3', minHeight: 0, height: 'auto', background: 'transparent', border: 'none' }}
                      className="inline-flex items-center font-bold text-indigo-600 hover:text-indigo-800 transition-colors cursor-pointer"
                    >
                      +{tagEntries.length - 2}
                    </button>
                  )}
                  {canAddTags && (
                    <button
                      type="button"
                      onClick={() => onOpenServiceTags()}
                      title={tagEntries.length === 0 ? 'Add Service Tag' : 'Add / Manage Service Tags'}
                      style={{ padding: '2px 7px', fontSize: '11px', lineHeight: '1.3', minHeight: 0, height: 'auto' }}
                      className="inline-flex items-center justify-center gap-1 font-bold rounded-full bg-slate-100 text-slate-700 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors cursor-pointer"
                    >
                      <Icon name="plus" size={9} strokeWidth={2.5} />
                      {tagEntries.length === 0 && <span>Add Tag</span>}
                    </button>
                  )}
                </div>
              )
            })()}
          </div>
        )}
        </td>
      )}

      {/* Status */}
      {showStatus && (
        <td className="cl-td" data-label="Status">
          <div className="cl-status-wrap" ref={statusRef}>
            <button
              type="button"
              className={`cl-status-btn ${statusMeta.btnClass}${isCompleted ? ' cl-status-btn--locked' : ''}`}
              onClick={() => {
                if (!canChangeStatus) return
                setStatusOpen((o) => !o)
              }}
              disabled={!canChangeStatus}
              aria-expanded={canChangeStatus ? statusOpen : false}
              aria-haspopup={canChangeStatus ? 'listbox' : undefined}
              style={isCompleted ? { cursor: 'default', opacity: 1 } : undefined}
              title={isCompleted ? 'Completed status cannot be changed' : undefined}
            >
              <Icon name={statusMeta.icon} size={13} strokeWidth={2} />
              {statusMeta.label}
              {canChangeStatus && (
                <Icon name="chevronDown" size={12} strokeWidth={2.5} />
              )}
            </button>

            {isCompleted && customer.onboardingCompletedAt ? (
              <span className="cl-onboarding-completed-date">
                {formatOnboardingCompletedDate(customer.onboardingCompletedAt)}
              </span>
            ) : null}

            {canChangeStatus && statusOpen && statusMenuPosition && createPortal(
              <motion.div
                ref={statusMenuRef}
                className="cl-status-menu"
                role="listbox"
                style={{
                  position: 'fixed',
                  left: statusMenuPosition.left,
                  top: statusMenuPosition.top,
                  bottom: statusMenuPosition.bottom,
                }}
                variants={menuVariants}
                initial="hidden"
                animate="visible"
              >
                {STATUS_OPTIONS.map((opt) => {
                  let isOptDisabled = false
                  let blockMessage = ''
                  const parsedSubList: SubServiceStatusItem[] = []

                  if (opt === 'completed') {
                    // Support department has no dependency on sub-services and does not wait for acknowledgment
                    if (!isSupport) {
                      const subServices =
                        Array.isArray(customer.subServiceInfo) && customer.subServiceInfo.length > 0
                          ? customer.subServiceInfo
                          : Array.isArray((customer as any).rawCustomer?.subServiceInfo) &&
                              (customer as any).rawCustomer.subServiceInfo.length > 0
                            ? (customer as any).rawCustomer.subServiceInfo
                            : null

                      const flowSteps =
                        Array.isArray(customer.flowSteps) && customer.flowSteps.length > 0
                          ? customer.flowSteps
                          : null

                      const services =
                        Array.isArray(customer.services) && customer.services.length > 0
                          ? customer.services
                          : Array.isArray((customer as any).rawCustomer?.services) &&
                              (customer as any).rawCustomer.services.length > 0
                            ? (customer as any).rawCustomer.services
                            : null

                      if (subServices || flowSteps || services) {
                        const allStatuses: string[] = []

                        if (subServices) {
                          for (const sub of subServices) {
                            const name =
                              sub?.name ||
                              sub?.subServiceName ||
                              (typeof sub === 'object' && sub !== null ? Object.keys(sub)[0] : 'Sub-service')
                            const st =
                              sub?.status ||
                              sub?.subServiceStatus ||
                              (typeof sub === 'object' && sub !== null ? Object.values(sub)[0] : '')
                            if (st) {
                              allStatuses.push(String(st).trim().toUpperCase())
                              parsedSubList.push({ name: String(name), status: String(st).trim().toUpperCase() })
                            }
                          }
                        } else if (flowSteps) {
                          for (const s of flowSteps) {
                            if (s?.status) {
                              allStatuses.push(String(s.status).trim().toUpperCase())
                              parsedSubList.push({ name: s.name || 'Step', status: String(s.status).trim().toUpperCase() })
                            }
                          }
                        } else if (services) {
                          for (const s of services) {
                            if (Array.isArray(s?.subServices) && s.subServices.length > 0) {
                              for (const sub of s.subServices) {
                                const name = sub?.name || sub?.subServiceName || 'Sub-service'
                                const st =
                                  sub?.status ||
                                  sub?.subServiceStatus ||
                                  (typeof sub === 'object' && sub !== null ? Object.values(sub)[0] : '')
                                if (st) {
                                  allStatuses.push(String(st).trim().toUpperCase())
                                  parsedSubList.push({ name: String(name), status: String(st).trim().toUpperCase() })
                                }
                              }
                            } else if (s?.status) {
                              allStatuses.push(String(s.status).trim().toUpperCase())
                              parsedSubList.push({ name: s.serviceType || 'Service', status: String(s.status).trim().toUpperCase() })
                            }
                          }
                        }

                        if (allStatuses.length > 0) {
                          const isDone = (st: string) => st === 'COMPLETED' || st === 'COMPLETE'
                          const isAck = (st: string) =>
                            st.includes('ACK') ||
                            st === 'PENDING_CUSTOMER_ACK' ||
                            st === 'ACKNOWLEDGEMENT_PENDING' ||
                            st === 'PENDING_ACK'

                          const allCompleted = allStatuses.every(isDone)
                          if (!allCompleted && customer.status !== 'completed') {
                            isOptDisabled = true
                            const hasUnfinished = allStatuses.some((st) => !isDone(st) && !isAck(st))
                            if (!hasUnfinished && allStatuses.some(isAck)) {
                              blockMessage = 'Complete your acknowledgment'
                            } else {
                              blockMessage = 'Please complete subservice'
                            }
                          }
                        }
                      }
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      role="option"
                      aria-selected={customer.status === opt}
                      className={`cl-status-opt${opt === 'completed' ? (isOptDisabled ? ' cl-status-opt--locked' : ' cl-status-opt--ready') : ''}`}
                      style={isOptDisabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                      onClick={() => {
                        if (isOptDisabled) {
                          const isAck = blockMessage === 'Complete your acknowledgment'
                          if (onShowValidationModal) {
                            onShowValidationModal({
                              open: true,
                              type: isAck ? 'acknowledgment' : 'incomplete',
                              message: blockMessage || (isAck ? 'Complete your acknowledgment' : 'Please complete subservice'),
                              detail: isAck
                                ? 'All sub-services are completed, but customer acknowledgment is pending confirmation.'
                                : 'All sub-services must be marked as completed before this service can be finalized.',
                              subServices: parsedSubList,
                              customer,
                            })
                          } else {
                            alert(blockMessage || 'Please complete subservice')
                          }
                          setStatusOpen(false)
                          return
                        }
                        onStatusChange(opt)
                        setStatusOpen(false)
                      }}
                    >
                      <Icon
                        name={STATUS_META[opt].icon}
                        size={13}
                        strokeWidth={1.8}
                      />
                      {STATUS_META[opt].label}
                    </button>
                  )
                })}
              </motion.div>,
              document.body,
            )}
          </div>
        </td>
      )}

      {/* Assign To */}
      {showAssignTo && (
        <td className="cl-td" data-label="Assign To">
          <AssigneeDropdown
            assigneeId={customer.assigneeId}
            assignees={assignees}
            isEditable={canEditAssignTo !== undefined ? canEditAssignTo : canEdit}
            onAssigneeChange={onAssigneeChange}
          />
        </td>
      )}

      {/* Internal Remark */}
      {showRemark && (
        <td
          className="cl-td"
          data-label="Internal Remark"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {remarkEditing ? (
            <div className="cl-remark-editor">
              <textarea
                className="cl-remark-textarea"
                value={remarkDraft}
                onChange={(e) => setRemarkDraft(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    saveRemark()
                  } else if (e.key === 'Escape') {
                    cancelRemark()
                  }
                }}
                autoFocus
                maxLength={1000}
                aria-label="Edit internal remark"
              />
              <div className="cl-remark-actions">
                <button
                  type="button"
                  className="cl-remark-save"
                  title="Save remark"
                  aria-label="Save remark"
                  onClick={(event) => {
                    event.stopPropagation()
                    saveRemark()
                  }}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="cl-remark-cancel"
                  title="Cancel editing remark"
                  aria-label="Cancel editing remark"
                  onClick={(event) => {
                    event.stopPropagation()
                    cancelRemark()
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="cl-remark-display-container" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div
                className={`cl-remark${
                  !customer.remark ? ' cl-remark--placeholder' : ''
                }${remarkEditable ? ' cl-remark--editable' : ''}`}
                style={{
                  position: 'relative',
                  padding: '6px 8px',
                  backgroundColor: 'var(--color-slate-50)',
                  borderRadius: '6px',
                  minHeight: '32px',
                }}
                title={remarkEditable ? (customer.remark ? 'Click to edit remark' : 'Click to add remark') : (customer.remark || 'No remark')}
                role={remarkEditable ? 'button' : undefined}
                tabIndex={remarkEditable ? 0 : undefined}
                onClick={(event) => {
                  event.stopPropagation()
                  startEditing()
                }}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (remarkEditable && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    startEditing()
                  }
                }}
                aria-label={remarkEditable ? (customer.remark ? 'Edit internal remark' : 'Add internal remark') : undefined}
              >
                {customer.remark || (remarkEditable ? 'Click to add remark' : '—')}
              </div>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  onOpenDetail('remarks')
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11px',
                  color: 'var(--color-slate-400)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '0 4px',
                  width: 'fit-content',
                }}
              >
                <Icon name="messageSquare" size={10} strokeWidth={2} />
                view remark history
              </button>

              {!isGoogle && onOpenServiceTags && (() => {
                const canAddTags = Boolean(_isDepartmentUser && !isDepartmentHead)
                const rawTags = customer.serviceTags
                const tagEntries: { key: string; label: string }[] = []
                if (rawTags && typeof rawTags === 'object' && !Array.isArray(rawTags)) {
                  Object.entries(rawTags).forEach(([k, v]) => {
                    const label = typeof v === 'string' && v.trim() ? v.trim() : k
                    if (label) tagEntries.push({ key: k, label })
                  })
                } else if (Array.isArray(rawTags)) {
                  rawTags.forEach((t, idx) => {
                    const label = typeof t === 'string' ? t : (t?.tagName || t?.name || t?.id || '')
                    if (label) tagEntries.push({ key: `${idx}-${label}`, label: String(label) })
                  })
                }

                if (tagEntries.length === 0 && !canAddTags) return null

                return (
                  <div
                    className="flex flex-wrap items-center gap-1 mt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {tagEntries.slice(0, 2).map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onOpenServiceTags()}
                        title={
                          canAddTags
                            ? `Manage service tags (${label.replace(/_/g, ' ')})`
                            : `Service tag: ${label.replace(/_/g, ' ')} (Click to view)`
                        }
                        className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100 transition-colors cursor-pointer truncate max-w-[140px]"
                      >
                        {label.replace(/_/g, ' ')}
                      </button>
                    ))}
                    {tagEntries.length > 2 && (
                      <button
                        type="button"
                        onClick={() => onOpenServiceTags()}
                        title={canAddTags ? 'View & manage all service tags' : 'View all tags (Read only)'}
                        className="inline-flex items-center text-[11px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors cursor-pointer px-1"
                      >
                        +{tagEntries.length - 2}
                      </button>
                    )}
                    {canAddTags && (
                      <button
                        type="button"
                        onClick={() => onOpenServiceTags()}
                        title={tagEntries.length === 0 ? 'Add Service Tag' : 'Add / Manage Service Tags'}
                        className="inline-flex items-center justify-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors cursor-pointer"
                      >
                        <Icon name="plus" size={10} strokeWidth={2.5} />
                        {tagEntries.length === 0 && <span>Add Tag</span>}
                      </button>
                    )}
                  </div>
                )
              })()}
            </div>
          )}
        </td>
      )}

      {/* View customer */}
      <td className="cl-td cl-td--view" data-label="View">
        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
          <button
            type="button"
            className="cl-row-view"
            title="View customer detail"
            aria-label={`View ${customer.businessName}`}
            onClick={() => onOpenDetail()}
          >
            <Icon name="eye" size={16} strokeWidth={1.8} />
          </button>
          {(() => {
            const pkgText = String(
              customer.packageName ||
                customer.rawCustomer?.packageName ||
                customer.rawCustomer?.planName ||
                (Array.isArray(customer.rawCustomer?.plans)
                  ? customer.rawCustomer.plans.join(', ')
                  : '') ||
                '',
            )
              .trim()
              .toLowerCase()
            if (pkgText !== 'only google') return null
            return (
              <span
                title="Warning: Only Google Plan — Already Assign to Department"
                aria-label="Warning: Only Google Plan — Already Assign to Department"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '22px',
                  height: '22px',
                  borderRadius: '9999px',
                  border: '1px solid #fcd34d',
                  backgroundColor: '#fffbeb',
                  color: '#d97706',
                  cursor: 'help',
                }}
              >
                <Icon name="alert" size={13} strokeWidth={2.3} />
              </span>
            )
          })()}
        </div>
      </td>

      {/* Optional Updated */}
      {showUpdated && (
        <td className="cl-td cl-td--updated" data-label="Updated">
          <div className="cl-updated-cell">
            <span className="cl-updated-text">{customer.updatedLabel}</span>
          </div>
        </td>
      )}
    </motion.tr>
  )
}
