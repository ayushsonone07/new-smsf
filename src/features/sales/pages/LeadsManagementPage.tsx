import type { MyLead } from '../../../api/my-leads.api'
import { fetchCurrentUserProfileMeta } from '../../../api/department-users.api'
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PageTabs } from '../../../components/ui/PageTabs'
import { createPortal } from 'react-dom'
import {
  Search,
  SlidersHorizontal,
  Upload,
  Plus,
  RefreshCw,
  X,
  FileSpreadsheet,
  AlertCircle,
  Eye,
  CheckCircle2,
  Check,
  Trash2,
  ExternalLink,
  Loader2,
  TrendingUp,
  LayoutGrid,
  ListChecks,
  CreditCard,
  UserPlus,
  ChevronDown,
  RotateCcw,
  Clock,
  ClipboardCheck,
  Users,
  BarChart3,
} from 'lucide-react'
import {
  getLeads,
  fetchPaidLeadPaymentLinks,
  deleteLeads,
  fetchFunnels,
  fetchAssignableUsers,
  assignLeadToUser,
  type LeadInfo,
  type AssignableUser,
  type FunnelItem,
  type FetchLeadsParams,
  type LeadPaymentFilter,
  type LeadSort,
  type LeadTableView,
} from '../../../api/leads.api'
import { DateRangePicker } from '../../../components/head/customers-list/CustomersListFilters'
import { UploadLeadModal } from '../components/UploadLeadModal'
import { MyLeadsView } from '../components/MyLeadsView'
import { getSession } from '../../../app/auth/session'
import { SALES_DEPARTMENT, isFieldSalesDepartment } from '../../../utils/departmentFamilies'
import { normalizeDepartmentTypeName } from '../../../api/dynamic-permission.api'
import { fetchLeadAgents } from '../../../api/lead-import.api'
import { AddLeadModal } from '../components/AddLeadModal'
import { LeadDrawer } from '../components/LeadDrawer'
import { TelecallerActionModal } from '../components/TelecallerActionModal'
import { UpdateLeadStatusModal } from '../components/UpdateLeadStatusModal'
import { SendProposalModal, type ProposalLead } from '../components/SendProposalModal'
import { BuyPlanModal } from '../components/BuyPlanModal'
import { resolveLeadPaymentLinkState } from '../utils/paymentLinkCache'
import { TransferLeadModal } from '../components/TransferLeadModal'
import { DeleteLeadsModal } from '../components/DeleteLeadsModal'
import { SalesDashboardView } from '../components/SalesDashboardView'
import { canOpenDashboard } from '../utils/salesReports'
import { fetchReportSetup } from '../../../api/sales-reports.api'
import { SalesAuditModal } from '../components/SalesAuditModal'
import { withStatusNames } from '../components/StatusNames'
import { STATUS_LABEL, statusChoices } from '../utils/myLeads'
import { fetchLatestAudits, isAuditRunning } from '../../../api/sales-audit.api'
import { LeadsBoard } from '../components/LeadsBoard'
import { LeadsTable, type LeadRowActions } from '../components/LeadsTable'
import { LeadNameDialog } from '../components/LeadNameDialog'
import { fetchMyTeam } from '../../../api/org.api'
import { leadNames } from '../utils/leadRow'
import { useCrmLists } from '../utils/crmLists'
import { fmt } from '../../../components/dash/format'
import { Choice, Empty, Pager, SearchBox, Seg, Waiting } from '../pipeline/parts'
import { ScrollableSelect } from '../../../components/ui/ScrollableSelect'
import '../../customers/pages/AdminCustomersPage.css'

const TELECALLER_STATUS_OPTIONS = [
  'PENDING',
  'FOLLOW_UP',
  'NOT_CONNECTED',
  'ASSIGNED',
]

function formatRepLabel(name?: string, email?: string): string {
  const n = (name || '').trim()
  const e = (email || '').trim()

  if (n && !n.includes('@')) {
    return n.charAt(0).toUpperCase() + n.slice(1)
  }

  const target = n || e
  if (!target) return 'Not assigned'

  if (target.includes('@')) {
    const prefix = target.split('@')[0]
    const parts = prefix.split(/[._-]/).filter(Boolean)
    if (parts.length > 1) {
      return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
    }
    return prefix.charAt(0).toUpperCase() + prefix.slice(1)
  }

  return target
}

export interface LeadsManagementPageProps {
  feature?: any
  [key: string]: any
}


interface AssignedRepSelectProps {
  leadId: string
  currentVal: string
  options: { value: string; label: string }[]
  onAssign: (leadId: string, userValue: string) => void
}

function AssignedRepSelect({ leadId, currentVal, options, onAssign }: AssignedRepSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const match = currentVal ? options.find((opt) => opt.value.toLowerCase() === currentVal.toLowerCase()) : undefined
  const hasMatch = Boolean(match)
  const displayLabel = match?.label ?? formatRepLabel(currentVal)

  const handleOpen = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const menuHeight = 220
      const openUpwards = spaceBelow < menuHeight && rect.top > menuHeight
      setMenuPos({
        top: openUpwards ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left: Math.max(8, rect.left),
        width: Math.max(160, rect.width),
      })
      setSearch('')
      setIsOpen(true)
    }
  }

  useEffect(() => {
    if (!isOpen) return

    const handleClose = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleScroll = (e: Event) => {
      // Do not close when scrolling inside the dropdown list
      if (
        menuRef.current &&
        (menuRef.current === e.target || menuRef.current.contains(e.target as Node))
      ) {
        return
      }
      setIsOpen(false)
    }

    const handleResize = () => {
      setIsOpen(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', handleClose)
    document.addEventListener('touchstart', handleClose)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClose)
      document.removeEventListener('touchstart', handleClose)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options
    const q = search.toLowerCase().trim()
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
    )
  }, [options, search])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : handleOpen())}
        className={`lt-pick ${currentVal ? 'lt-pick--ink' : 'lt-pick--red'}`}
        title={currentVal ? `Assigned to ${displayLabel}` : 'Not assigned'}
      >
        <span>{displayLabel}</span>
        <ChevronDown size={15} />
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              minWidth: `${menuPos.width}px`,
              maxWidth: '200px',
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Quick search input if there are more than 5 options */}
            {options.length > 5 && (
              <div className="relative mb-1">
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search user..."
                  className="w-full h-6.5 pl-2 pr-6 text-[11px] bg-slate-50 border border-slate-200 rounded-md text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}

            {/* Scrollable list with reduced, compact length (max 175px - approx 5 items) */}
            <div onScroll={(e) => e.stopPropagation()} className="max-h-[175px] overflow-y-auto space-y-0.5 pr-0.5 custom-scrollbar">
              <button
                type="button"
                onClick={() => {
                  onAssign(leadId, '')
                  setIsOpen(false)
                }}
                className={`w-full h-7 px-2 flex items-center justify-between text-[11px] rounded-md transition-colors cursor-pointer ${
                  !currentVal
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <span>Not Assigned</span>
                {!currentVal && <Check className="w-3 h-3 text-blue-600 shrink-0" />}
              </button>

              {/* If current value is not in options, show it */}
              {currentVal && !hasMatch && (
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-full h-7 px-2 flex items-center justify-between text-[11px] rounded-md bg-blue-50 text-blue-700 font-semibold cursor-pointer"
                >
                  <span className="truncate">{displayLabel}</span>
                  <Check className="w-3 h-3 text-blue-600 shrink-0" />
                </button>
              )}

              {filteredOptions.length === 0 ? (
                <div className="py-2 text-center text-[11px] text-slate-400">No users found</div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected =
                    Boolean(currentVal) && opt.value.toLowerCase() === currentVal.toLowerCase()
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onAssign(leadId, opt.value)
                        setIsOpen(false)
                      }}
                      className={`w-full h-7 px-2 flex items-center justify-between text-[11px] rounded-md transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate text-left">{opt.label}</span>
                      {isSelected && <Check className="w-3 h-3 text-blue-600 shrink-0" />}
                    </button>
                  )
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}


interface FilterDropdownOption {
  value: string
  label: string
  dotColor?: string
}

const STATUS_DOT: Record<string, string> = {
  PENDING: 'bg-amber-500',
  CONNECTED: 'bg-teal-500',
  FOLLOW_UP: 'bg-indigo-500',
  MEETING_SCHEDULED_AT: 'bg-cyan-500',
  NOT_CONNECTED: 'bg-rose-500',
  NOT_INTERESTED: 'bg-slate-400',
  DONE: 'bg-emerald-500',
}

/** With the names and the order the super admin has set. */
const salesStatusFilterOptions = (): FilterDropdownOption[] => [
  { value: 'all', label: 'All Statuses' },
  ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label, dotColor: STATUS_DOT[value] })),
]

const TELECALLER_STATUS_FILTER_OPTIONS: FilterDropdownOption[] = [
  { value: 'all', label: 'All Telecaller Statuses' },
  { value: 'PENDING', label: 'PENDING', dotColor: 'bg-amber-500' },
  { value: 'FOLLOW_UP', label: 'FOLLOW UP', dotColor: 'bg-indigo-500' },
  { value: 'NOT_CONNECTED', label: 'NOT CONNECTED', dotColor: 'bg-rose-500' },
  { value: 'ASSIGNED', label: 'ASSIGNED', dotColor: 'bg-emerald-500' },
]

const filterOptions = (names: string[], all: string): FilterDropdownOption[] => [
  { value: 'all', label: all },
  ...names.map((name) => ({ value: name, label: name })),
]

const PAYMENT_FILTERS: Array<{ value: LeadPaymentFilter; label: string }> = [
  { value: 'PAID', label: 'Paid' },
  { value: 'LINK_SENT', label: 'Link sent, not paid' },
  { value: 'NO_LINK', label: 'No link yet' },
  { value: 'NOT_COMPLETE', label: 'Sold, payment not complete' },
]

/** An agent sees only their own leads, so there are none without a person. */
const quickLists = (isAgent: boolean): Array<{ value: LeadTableView; label: string }> => [
  { value: 'ALL', label: 'All' },
  { value: 'NOT_CALLED', label: 'Not called yet' },
  { value: 'TODAY', label: 'Call today' },
  { value: 'LATE', label: 'Late' },
  ...(isAgent ? [] : [{ value: 'UNASSIGNED' as const, label: 'Not assigned' }]),
  { value: 'LINK_SENT', label: 'Link sent, not paid' },
  { value: 'WON', label: STATUS_LABEL.DONE },
  { value: 'NOT_INTERESTED', label: STATUS_LABEL.NOT_INTERESTED },
]

interface FilterDropdownSelectProps {
  value: string
  onChange: (value: string) => void
  options: FilterDropdownOption[]
  allLabel: string
}

function FilterDropdownSelect({ value, onChange, options, allLabel }: FilterDropdownSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const selectedOption = options.find(
    (opt) =>
      opt.value.toLowerCase() === (value || '').toLowerCase() ||
      (opt.value === 'DONE' && ((value || '').toLowerCase() === 'sale_won' || (value || '').toLowerCase() === 'sale won'))
  )
  const displayLabel = value === 'all' || !value ? allLabel : selectedOption?.label || value

  const handleOpen = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const menuHeight = Math.min(options.length * 36 + 16, 260)
      const openUpwards = spaceBelow < menuHeight && rect.top > menuHeight
      const width = Math.max(rect.width, 180)
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8)
      setMenuPos({
        top: openUpwards ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left,
        width,
      })
      setIsOpen(true)
    }
  }

  useEffect(() => {
    if (!isOpen) return

    const handleClose = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleScroll = (e: Event) => {
      if (
        menuRef.current &&
        (menuRef.current === e.target || menuRef.current.contains(e.target as Node))
      ) {
        return
      }
      setIsOpen(false)
    }

    const handleResize = () => setIsOpen(false)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', handleClose)
    document.addEventListener('touchstart', handleClose)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClose)
      document.removeEventListener('touchstart', handleClose)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const isSelectedActive = Boolean(value && value !== 'all')

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : handleOpen())}
        className={isSelectedActive ? 'is-set' : undefined}
        title={displayLabel}
      >
        <span className="flex items-center gap-1.5 truncate text-left font-medium min-w-0">
          {isSelectedActive && selectedOption?.dotColor && (
            <span className={`w-2 h-2 rounded-full shrink-0 ${selectedOption.dotColor}`} />
          )}
          <span className="truncate">{displayLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              minWidth: '180px',
              maxWidth: '260px',
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="max-h-[240px] overflow-y-auto space-y-0.5 custom-scrollbar">
              {options.map((opt) => {
                const isSelected =
                  (opt.value === 'all' && (!value || value === 'all')) ||
                  (opt.value !== 'all' &&
                    (opt.value.toLowerCase() === (value || '').toLowerCase() ||
                      (opt.value === 'DONE' &&
                        ((value || '').toLowerCase() === 'sale_won' ||
                          (value || '').toLowerCase() === 'sale won'))))

                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value)
                      setIsOpen(false)
                    }}
                    className={`w-full px-2.5 py-1.5 flex items-center justify-between text-xs rounded-lg transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      {opt.dotColor ? (
                        <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotColor}`} />
                      ) : (
                        <span className="w-2 h-2 rounded-full shrink-0 bg-slate-300" />
                      )}
                      <span className="truncate">{opt.label}</span>
                    </div>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-1.5" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

interface FunnelFilterSelectProps {
  value: string[]
  onChange: (value: string[]) => void
  options: { value: string; label: string }[]
}

function FunnelFilterSelect({ value, onChange, options }: FunnelFilterSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const selectedValues = new Set(value.map((item) => item.toLowerCase()))
  const displayLabel =
    value.length === 0
      ? 'All funnel types'
      : value.length === 1
        ? options.find((opt) => opt.value.toLowerCase() === value[0].toLowerCase())?.label || value[0]
        : `${value.length} Funnels`

  const handleOpen = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const menuHeight = 220
      const openUpwards = spaceBelow < menuHeight && rect.top > menuHeight
      setMenuPos({
        top: openUpwards ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left: Math.max(8, rect.left),
        width: Math.max(rect.width, 180),
      })
      setSearch('')
      setIsOpen(true)
    }
  }

  useEffect(() => {
    if (!isOpen) return

    const handleClose = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleScroll = (e: Event) => {
      if (
        menuRef.current &&
        (menuRef.current === e.target || menuRef.current.contains(e.target as Node))
      ) {
        return
      }
      setIsOpen(false)
    }

    const handleResize = () => {
      setIsOpen(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', handleClose)
    document.addEventListener('touchstart', handleClose)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClose)
      document.removeEventListener('touchstart', handleClose)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options
    const q = search.toLowerCase().trim()
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
    )
  }, [options, search])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : handleOpen())}
        className={value.length > 0 ? 'is-set' : undefined}
        title={displayLabel}
      >
        <span className="truncate text-left font-medium">{displayLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-blue-500' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              minWidth: '180px',
              maxWidth: '280px',
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Quick search input */}
            {options.length > 5 && (
              <div className="relative mb-1">
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search funnel..."
                  className="w-full h-7 pl-2 pr-6 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}

            {/* Scrollable list with reduced length */}
            <div
              onScroll={(e) => e.stopPropagation()}
              className="max-h-[175px] overflow-y-auto space-y-0.5 pr-0.5 custom-scrollbar"
            >
              <button
                type="button"
                onClick={() => {
                  onChange([])
                  setIsOpen(false)
                }}
                className={`w-full h-7 px-2 flex items-center justify-between text-xs rounded-md transition-colors cursor-pointer ${
                  value.length === 0
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <span>All Funnels</span>
                {value.length === 0 && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
              </button>

              {filteredOptions.length === 0 ? (
                <div className="py-2 text-center text-xs text-slate-400">No funnels found</div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = selectedValues.has(opt.value.toLowerCase())
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(
                          isSelected
                            ? value.filter((item) => item.toLowerCase() !== opt.value.toLowerCase())
                            : [...value, opt.value],
                        )
                      }}
                      className={`w-full h-7 px-2 flex items-center justify-between text-xs rounded-md transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate text-left">{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </button>
                  )
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}


interface DepartmentUserFilterSelectProps {
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}

function DepartmentUserFilterSelect({ value, onChange, options }: DepartmentUserFilterSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const selectedOption = options.find(
    (opt) => opt.value.toLowerCase() === value.toLowerCase()
  )
  const displayLabel =
    value === 'all' || !value
      ? 'All sales people'
      : value === 'unassigned'
      ? 'Not assigned'
      : selectedOption?.label || formatRepLabel(value)

  const handleOpen = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const menuHeight = 220
      const openUpwards = spaceBelow < menuHeight && rect.top > menuHeight
      setMenuPos({
        top: openUpwards ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left: Math.max(8, rect.left),
        width: Math.max(rect.width, 180),
      })
      setSearch('')
      setIsOpen(true)
    }
  }

  useEffect(() => {
    if (!isOpen) return

    const handleClose = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleScroll = (e: Event) => {
      if (
        menuRef.current &&
        (menuRef.current === e.target || menuRef.current.contains(e.target as Node))
      ) {
        return
      }
      setIsOpen(false)
    }

    const handleResize = () => {
      setIsOpen(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', handleClose)
    document.addEventListener('touchstart', handleClose)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClose)
      document.removeEventListener('touchstart', handleClose)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options
    const q = search.toLowerCase().trim()
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
    )
  }, [options, search])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : handleOpen())}
        className={value && value !== 'all' ? 'is-set' : undefined}
        title={displayLabel}
      >
        <span className="truncate text-left font-medium">{displayLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-blue-500' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              minWidth: '180px',
              maxWidth: '280px',
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Quick search input */}
            {options.length > 5 && (
              <div className="relative mb-1">
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search user..."
                  className="w-full h-7 pl-2 pr-6 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}

            {/* Scrollable list with reduced length */}
            <div
              onScroll={(e) => e.stopPropagation()}
              className="max-h-[175px] overflow-y-auto space-y-0.5 pr-0.5 custom-scrollbar"
            >
              <button
                type="button"
                onClick={() => {
                  onChange('all')
                  setIsOpen(false)
                }}
                className={`w-full h-7 px-2 flex items-center justify-between text-xs rounded-md transition-colors cursor-pointer ${
                  value === 'all' || !value
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <span>All Department Users</span>
                {(value === 'all' || !value) && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  onChange('unassigned')
                  setIsOpen(false)
                }}
                className={`w-full h-7 px-2 flex items-center justify-between text-xs rounded-md transition-colors cursor-pointer ${
                  value === 'unassigned'
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <span>Unassigned</span>
                {value === 'unassigned' && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
              </button>

              {filteredOptions.length === 0 ? (
                <div className="py-2 text-center text-xs text-slate-400">No users found</div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = value.toLowerCase() === opt.value.toLowerCase()
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value)
                        setIsOpen(false)
                      }}
                      className={`w-full h-7 px-2 flex items-center justify-between text-xs rounded-md transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate text-left">{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </button>
                  )
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

function LeadsManagement(_props: LeadsManagementPageProps) {
  // The leads table is refused for field sales agents: they get the page with only their own leads.
  const user = getSession()?.user
  const isFieldSales = isFieldSalesDepartment(user?.departmentType)
  const isAgent =
    user?.role === 'USER' &&
    (isFieldSales || normalizeDepartmentTypeName(user.departmentType ?? '') === SALES_DEPARTMENT)
  /** A manager or team leader sees the leads of the whole team here, and may give them to someone else in it. */
  const { data: myTeam } = useQuery({ queryKey: ['org', 'my-team'], queryFn: fetchMyTeam, enabled: isAgent, retry: false })
  const leadsTeam = isAgent && myTeam?.scope === 'TEAM'
  /** A manager also gets the numbers of the team. */
  const [activeMainTab, setActiveMainTab] = useState<'mine' | 'leads' | 'dashboard'>(isAgent && isFieldSales ? 'mine' : 'leads')
  const lists = useCrmLists()

  const [leads, setLeads] = useState<LeadInfo[]>([])
  const [totalElements, setTotalElements] = useState(0)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(50)
  const [view, setView] = useState<LeadTableView>('ALL')
  const [payment, setPayment] = useState<LeadPaymentFilter | ''>('')
  const [sort, setSort] = useState<{ by: LeadSort; down: boolean }>()
  const [viewCounts, setViewCounts] = useState<Partial<Record<LeadTableView, number>>>()
  const [layout, setLayout] = useState<'LIST' | 'BOARD'>('LIST')
  /** The board loads again when this changes. */
  const [version, setVersion] = useState(0)
  const lastLoad = useRef(0)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [selectedLeadStatus, setSelectedLeadStatus] = useState('all')
  const [selectedTelecallerStatus, setSelectedTelecallerStatus] = useState('all')
  const [selectedLeadType, setSelectedLeadType] = useState('all')
  const [leadGroup, setLeadGroup] = useState('all')
  const [category, setCategory] = useState('all')
  const [selectedFunnels, setSelectedFunnels] = useState<string[]>([])
  const [selectedDepartmentUser, setSelectedDepartmentUser] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [funnels, setFunnels] = useState<FunnelItem[]>([])
  // Memoized, deduplicated, sorted funnels list
  const cleanFunnelOptions = useMemo(() => {
    const seen = new Set<string>()
    const list: { value: string; label: string }[] = []

    funnels.forEach((f) => {
      const val = (f.funnelName || f.funnelType || '').trim()
      if (!val) return
      const key = val.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        list.push({
          value: val,
          label: val,
        })
      }
    })

    return list.sort((a, b) => a.label.localeCompare(b.label))
  }, [funnels])

  const funnelOptions = useMemo(() => {
    const seen = new Set<string>()
    return funnels.flatMap((funnel) => {
      const name = funnel.funnelName || funnel.funnelType || ''
      if (!name || seen.has(name)) return []
      seen.add(name)
      return [{ value: name, label: name }]
    })
  }, [funnels])
  const [loadedUsers, setAssignableUsers] = useState<AssignableUser[]>([])
  const assignableUsers = useMemo<AssignableUser[]>(
    () => (leadsTeam ? myTeam.people.map(({ email, name }) => ({ email, username: name })) : loadedUsers),
    [leadsTeam, myTeam, loadedUsers],
  )
  // Memoized, deduplicated, sorted assignable users list with clean labels
  const cleanAssignableOptions = useMemo(() => {
    const seen = new Set<string>()
    const list: { value: string; label: string }[] = []

    assignableUsers.forEach((u) => {
      const val = (u.email || u.username || '').trim()
      if (!val) return
      const key = val.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        list.push({
          value: val,
          label: formatRepLabel(u.username, u.email),
        })
      }
    })

    return list.sort((a, b) => a.label.localeCompare(b.label))
  }, [assignableUsers])


  // Selection
  const [selectedLeads, setSelectedLeads] = useState<string[]>([])
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)

  const singleSelectedLead = useMemo(() => {
    if (selectedLeads.length === 1) {
      return leads.find((l) => l.leadId === selectedLeads[0]) || null
    }
    return null
  }, [selectedLeads, leads])

  // Modals
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [addLeadModalOpen, setAddLeadModalOpen] = useState(false)
  /** The lead at the side. It stays open when it leaves the list after a new status. */
  const [openLead, setOpenLead] = useState<LeadInfo | null>(null)

  const [transferModalOpen, setTransferModalOpen] = useState(false)
  const [leadsToTransfer, setLeadsToTransfer] = useState<LeadInfo[]>([])
  const [proposalLead, setProposalLead] = useState<ProposalLead | null>(null)
  const [buyPlanModalOpen, setBuyPlanModalOpen] = useState(false)
  const [selectedLeadForBuyPlan, setSelectedLeadForBuyPlan] = useState<LeadInfo | null>(null)
  const [nameLead, setNameLead] = useState<LeadInfo | null>(null)
  const [auditLead, setAuditLead] = useState<{ id: string; name: string } | null>(null)
  const leadIds = useMemo(() => leads.map((lead) => lead.leadId), [leads])
  // Refused (403) for departments outside sales: they simply do not get the audit column and tab.
  const { data: latestAudits } = useQuery({
    queryKey: ['sales-audit', 'latest', leadIds],
    queryFn: () => fetchLatestAudits(leadIds),
    enabled: activeMainTab === 'leads',
    retry: false,
    placeholderData: (previous) => previous,
    refetchInterval: (query) => (query.state.data?.some(isAuditRunning) ? 10_000 : false),
  })
  const auditByLead = useMemo(
    () => new Map((latestAudits ?? []).map((audit) => [audit.leadId, audit])),
    [latestAudits],
  )
  // Only admins and heads may set up agents; for everyone else the tab stays hidden.
  const queryClient = useQueryClient()
  const { data: leadAgents } = useQuery({
    queryKey: ['lead-import', 'agents'],
    queryFn: fetchLeadAgents,
    enabled: user?.role !== 'USER',
    retry: false,
  })
  const canManageAgents = leadAgents !== undefined
  const { data: reportSetup } = useQuery({ queryKey: ['sales-reports', 'setup'], queryFn: fetchReportSetup, enabled: isAgent, retry: false })
  const showDashboard = isAgent && canOpenDashboard(reportSetup)
  const mayAssign = canManageAgents || (leadsTeam && myTeam.mayAssign)
  const tabs = [
    isAgent && isFieldSales
      ? { value: 'mine' as const, label: 'My leads', icon: <ListChecks className="w-4 h-4" /> }
      : { value: 'leads' as const, label: leadsTeam ? 'Team leads' : 'My leads', icon: <LayoutGrid className="w-4 h-4" /> },
    ...(isFieldSales && leadsTeam ? [{ value: 'leads' as const, label: 'Team leads', icon: <LayoutGrid className="w-4 h-4" /> }] : []),
    ...(showDashboard ? [{ value: 'dashboard' as const, label: 'Sales Dashboard', icon: <BarChart3 className="w-4 h-4" /> }] : []),
  ]
  // An agent's calls ring the number of their own profile first.
  const { data: mine } = useQuery({
    queryKey: ['my-profile'],
    queryFn: fetchCurrentUserProfileMeta,
    enabled: isAgent && activeMainTab === 'leads',
    retry: false,
    staleTime: Infinity,
  })
  const showAudit = isAgent || latestAudits !== undefined
  const [paymentNowMs, setPaymentNowMs] = useState(() => Date.now())
  const [paidPaymentLinks, setPaidPaymentLinks] = useState<Set<string>>(() => new Set())

  const pendingPaymentLinks = useMemo(() => {
    const links = new Map<string, number | null>()
    for (const lead of leads) {
      const { isPaid, paymentLink, isExpired, expiresAt } = resolveLeadPaymentLinkState(lead)
      if (!isPaid && paymentLink && !isExpired && !paidPaymentLinks.has(paymentLink)) {
        links.set(paymentLink, expiresAt)
      }
    }
    return links
  }, [leads, paidPaymentLinks])

  useEffect(() => {
    if (activeMainTab !== 'leads' || pendingPaymentLinks.size === 0) return

    let cancelled = false
    let checking = false
    const refreshPaidLinks = async () => {
      if (checking || document.hidden) return
      const now = Date.now()
      const activeLinks = [...pendingPaymentLinks].flatMap(([link, expiresAt]) =>
        expiresAt === null || expiresAt > now ? [link] : [],
      )
      if (activeLinks.length === 0) return

      checking = true
      try {
        const paidLinks = await fetchPaidLeadPaymentLinks(activeLinks)
        if (!cancelled && paidLinks.length > 0) {
          setPaidPaymentLinks((prev) => new Set([...prev, ...paidLinks]))
        }
      } catch {
        // Keep the lead's current status until the next check succeeds.
      } finally {
        checking = false
      }
    }

    void refreshPaidLinks()
    const refreshTimer = window.setInterval(refreshPaidLinks, 30_000)
    document.addEventListener('visibilitychange', refreshPaidLinks)
    return () => {
      cancelled = true
      window.clearInterval(refreshTimer)
      document.removeEventListener('visibilitychange', refreshPaidLinks)
    }
  }, [activeMainTab, pendingPaymentLinks])

  const buyPlanLead = selectedLeadForBuyPlan
    ? leads.find((lead) => lead.leadId === selectedLeadForBuyPlan.leadId) ?? selectedLeadForBuyPlan
    : null
  const buyPlanLink = buyPlanLead ? resolveLeadPaymentLinkState(buyPlanLead).paymentLink : null

  useEffect(() => {
    if (activeMainTab !== 'leads') return
    const expiries = [...pendingPaymentLinks.values()].filter((expiry) => expiry !== null)
    if (expiries.length === 0) return

    const lastExpiry = Math.max(...expiries)
    const timer = window.setInterval(() => {
      const now = Date.now()
      setPaymentNowMs(now)
      if (now >= lastExpiry) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [activeMainTab, pendingPaymentLinks])

  const [telecallerModalOpen, setTelecallerModalOpen] = useState(false)
  const [telecallerMode, setTelecallerMode] = useState<'follow_up' | 'assign'>('follow_up')
  const [selectedLeadForTelecaller, setSelectedLeadForTelecaller] = useState<LeadInfo | null>(null)

  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [statusModalData, setStatusModalData] = useState<{
    leadId: string
    leadName?: string
    currentStatus: string
    newStatus: string
  } | null>(null)

  // Toast notification
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const toastTimer = useRef<number>(undefined)
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, message })
    // The end of an earlier message must not take this one away.
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 4500)
  }, [])

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm)
      setCurrentPage(0)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchTerm])

  // Load funnels and assignable users once
  useEffect(() => {
    fetchFunnels().then((data) => setFunnels(data)).catch(() => {})
    // An agent cannot give leads to others, and the server refuses the list.
    if (!isAgent) fetchAssignableUsers().then((data) => setAssignableUsers(data)).catch(() => {})
  }, [isAgent])

  // Load leads
  const filters = useMemo<FetchLeadsParams>(() => ({
    search: debouncedSearch,
    leadStatus: selectedLeadStatus,
    telecallerStatus: selectedTelecallerStatus,
    leadType: selectedLeadType,
    leadGroup,
    category,
    funnelType: selectedFunnels.join(','),
    assignedUser: selectedDepartmentUser,
    startDate: startDate ? `${startDate}T00:00:00` : undefined,
    endDate: endDate ? `${endDate}T23:59:59` : undefined,
    view,
    payment,
    sort: sort?.by,
    down: sort?.down,
  }), [
    debouncedSearch, selectedLeadStatus, selectedTelecallerStatus, selectedLeadType, leadGroup, category, selectedFunnels, selectedDepartmentUser,
    startDate, endDate, view, payment, sort,
  ])

  const loadLeads = useCallback(async (isManualRefresh = false) => {
    // Only the last question counts: an older answer can come in later.
    const load = ++lastLoad.current
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const res = await getLeads({ ...filters, page: currentPage, size: pageSize, counts: true })
      if (load !== lastLoad.current) return
      setViewCounts(res.viewCounts)
      // The last lead of the last page is gone, for example after a new status.
      if (res.leads.length === 0 && currentPage > 0) return setCurrentPage(Math.max(0, res.totalPages - 1))
      setLeads(res.leads)
      setTotalElements(res.totalElements)

      // Auto-extract and populate any assigned users present in the fetched leads
      if (res.leads && res.leads.length > 0) {
        const assignedEmails = res.leads
          .map((l: any) => (l.assginedUser || l.telecallerAssigned || '').trim())
          .filter(Boolean)
        if (assignedEmails.length > 0) {
          setAssignableUsers((prev) => {
            const existing = new Set(prev.map((u) => (u.email || u.username).toLowerCase()))
            const additions: typeof prev = []
            assignedEmails.forEach((em: string) => {
              if (!existing.has(em.toLowerCase())) {
                existing.add(em.toLowerCase())
                additions.push({
                  email: em,
                  username: em.split('@')[0] || em,
                })
              }
            })
            return additions.length > 0 ? [...prev, ...additions] : prev
          })
        }
      }
    } catch (err: any) {
      if (load !== lastLoad.current) return
      setError(err?.message || 'Failed to load leads from server.')
      setLeads([])
    } finally {
      if (load === lastLoad.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [currentPage, pageSize, filters])

  /** After a change, or when asked: the board loads again too. */
  const fetchLeadsData = (isManualRefresh = false) => {
    setVersion((current) => current + 1)
    return loadLeads(isManualRefresh)
  }

  useEffect(() => {
    if (activeMainTab === 'leads') {
      void loadLeads()
    }
  }, [loadLeads, activeMainTab])

  // Table selection
  const allCurrentPageSelected =
    leads.length > 0 && leads.every((l) => selectedLeads.includes(l.leadId))

  const toggleSelectAll = () => {
    if (allCurrentPageSelected) {
      const currentIds = new Set(leads.map((l) => l.leadId))
      setSelectedLeads((prev) => prev.filter((id) => !currentIds.has(id)))
    } else {
      const combined = new Set([...selectedLeads, ...leads.map((l) => l.leadId)])
      setSelectedLeads(Array.from(combined))
    }
  }

  const toggleSelectOne = (id: string) => {
    setSelectedLeads((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  // Delete
  const handleConfirmDelete = async () => {
    setIsDeleting(true)
    try {
      await deleteLeads(selectedLeads, false)
      showToast(`${selectedLeads.length} lead(s) deleted successfully.`, 'success')
      setSelectedLeads([])
      setDeleteModalOpen(false)
      await fetchLeadsData()
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete selected leads.', 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  // Assign user to lead
  const handleAssignUser = async (leadId: string, assignedEmail: string) => {
    try {
      await assignLeadToUser(leadId, assignedEmail)
      showToast('Lead assigned successfully.', 'success')
      await fetchLeadsData()
    } catch (err: any) {
      showToast(err?.message || 'Failed to assign lead.', 'error')
    }
  }

  const hasActiveFilters =
    debouncedSearch.trim().length > 0 ||
    selectedLeadStatus !== 'all' ||
    selectedTelecallerStatus !== 'all' ||
    selectedLeadType !== 'all' ||
    leadGroup !== 'all' ||
    category !== 'all' ||
    selectedFunnels.length > 0 ||
    selectedDepartmentUser !== 'all' ||
    view !== 'ALL' ||
    payment !== '' ||
    Boolean(startDate) ||
    Boolean(endDate)

  /** With the filters, in all quick lists together. */
  const allLeads = viewCounts?.ALL ?? totalElements
  /** The filters behind "More filters". */
  const moreFiltersCount = [
    selectedTelecallerStatus !== 'all', selectedLeadType !== 'all', leadGroup !== 'all', category !== 'all', Boolean(startDate || endDate),
  ].filter(Boolean).length

  const clearAllFilters = () => {
    setSearchTerm('')
    setDebouncedSearch('')
    setSelectedLeadStatus('all')
    setSelectedTelecallerStatus('all')
    setSelectedLeadType('all')
    setLeadGroup('all')
    setCategory('all')
    setSelectedFunnels([])
    setSelectedDepartmentUser('all')
    setStartDate('')
    setEndDate('')
    setView('ALL')
    setPayment('')
    setCurrentPage(0)
  }

  const assignedTo = (lead: LeadInfo) => (lead.assginedUser || lead.telecallerAssigned || '').trim()
  const personName = (lead: LeadInfo) => {
    const email = assignedTo(lead)
    return cleanAssignableOptions.find((person) => person.value.toLowerCase() === email.toLowerCase())?.label ?? formatRepLabel(email)
  }

  const rowActions: LeadRowActions = {
    // The server refuses it for everyone but the sales person of the lead.
    onStatus: isAgent ? (lead, status) => {
      setStatusModalData({
        leadId: lead.leadId, leadName: leadNames(lead).title, currentStatus: lead.leadStatus || 'PENDING', newStatus: status,
      })
      setStatusModalOpen(true)
    } : undefined,
    isOwn: leadsTeam ? (lead) => assignedTo(lead).toLowerCase() === (user?.email ?? '').toLowerCase() : undefined,
    onAudit: (lead) => setAuditLead({ id: lead.leadId, name: leadNames(lead).title }),
    onName: setNameLead,
    onDetails: setOpenLead,
    onProposal: (lead) => setProposalLead({ ...lead, email: lead.businessEmail }),
    onBuyPlan: (lead) => { setSelectedLeadForBuyPlan(lead); setBuyPlanModalOpen(true) },
    onTransfer: mayAssign ? (lead) => { setLeadsToTransfer([lead]); setTransferModalOpen(true) } : undefined,
    onDelete: canManageAgents ? (lead) => { setSelectedLeads([lead.leadId]); setDeleteModalOpen(true) } : undefined,
    onMessage: showToast,
  }

  const shownLead = openLead && (leads.find((lead) => lead.leadId === openLead.leadId) ?? openLead)
  /** Shows a change at once, before the list has loaded again. */
  const changeLead = (leadId: string, change: Partial<LeadInfo>) => {
    setLeads((prev) => prev.map((lead) => (lead.leadId === leadId ? { ...lead, ...change } : lead)))
    setOpenLead((prev) => (prev?.leadId === leadId ? { ...prev, ...change } : prev))
  }

  /** Opens a payment popup for a lead of My Leads, with the payment link it may already have. */
  const openMyLead = async (lead: MyLead, select: (lead: LeadInfo) => void, open: (isOpen: boolean) => void) => {
    // Field sales agents may not read the full table; they start without the old link.
    const found = lead.contact ? await getLeads({ search: lead.contact, size: 50 }).catch(() => null) : null
    select(found?.leads.find((row) => row.leadId === lead.leadId) ?? {
      leadId: lead.leadId,
      ownerName: lead.ownerName ?? '',
      businessName: lead.businessName ?? '',
      leadType: lead.leadType ?? '',
      leadStatus: lead.status,
      category: lead.category ?? '',
      city: lead.city ?? undefined,
      businessEmail: lead.email ?? undefined,
      contact: lead.contact ?? undefined,
      funnelType: lead.funnelType ?? undefined,
      leadPrice: lead.leadPrice,
      leadGroup: lead.leadGroup,
    })
    open(true)
  }

  return (
    <div className="space-y-3 px-0 py-1 font-sans sm:px-2">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-6 right-6 z-[80] flex items-start gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-xl max-w-sm animate-in fade-in slide-in-from-top-4">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h4 className="text-xs font-bold text-slate-900 leading-snug">
              {toast.type === 'success' ? 'Success' : 'Notice'}
            </h4>
            <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {tabs.length > 1 && <PageTabs<typeof activeMainTab> ariaLabel="Leads sections" value={activeMainTab} onChange={setActiveMainTab} tabs={tabs} />}

      {activeMainTab === 'mine' && (
        <div className="sp-in"><MyLeadsView
          onAddLead={() => setAddLeadModalOpen(true)}
          onProposal={setProposalLead}
          onBuyPlan={(lead) => void openMyLead(lead, setSelectedLeadForBuyPlan, setBuyPlanModalOpen)}
        /></div>
      )}
      {activeMainTab === 'dashboard' && showDashboard && <SalesDashboardView />}

      {activeMainTab === 'leads' && (
        <div className="sp is-bare">
          <div className="sp-bar">
            <span>{fmt(allLeads)} {allLeads === 1 ? 'lead' : 'leads'}</span>
            <div className="sp-row sp-bar__end">
              <button type="button" className="sp-btn" aria-label="Refresh" disabled={refreshing} onClick={() => fetchLeadsData(true)}>
                <RefreshCw size={16} className={refreshing ? 'animate-spin' : undefined} />
              </button>
              <button type="button" className="sp-btn" onClick={() => setUploadModalOpen(true)}><Upload size={16} />Import Leads</button>
              <button type="button" className="sp-btn is-primary" onClick={() => setAddLeadModalOpen(true)}><Plus size={16} />Add Lead</button>
            </div>
          </div>

          <section className="sp-card lt-card" aria-label="Leads">
            <div className="lt-filters">
              <SearchBox label="Search name, business or phone" value={searchTerm} onChange={setSearchTerm} />
              <div className="lt-filter">
                <FunnelFilterSelect value={selectedFunnels} options={cleanFunnelOptions} onChange={(val) => { setSelectedFunnels(val); setCurrentPage(0) }} />
              </div>
              <div className="lt-filter">
                <FilterDropdownSelect
                  value={selectedLeadStatus} options={salesStatusFilterOptions()} allLabel="All statuses"
                  onChange={(val) => { setSelectedLeadStatus(val); setCurrentPage(0) }}
                />
              </div>
              {(!isAgent || leadsTeam) && (
                <div className="lt-filter">
                  <DepartmentUserFilterSelect
                    value={selectedDepartmentUser} options={cleanAssignableOptions}
                    onChange={(val) => { setSelectedDepartmentUser(val); setCurrentPage(0) }}
                  />
                </div>
              )}
              <div className="lt-filter">
                <Choice
                  label="Payment" all="All payments" value={payment} options={PAYMENT_FILTERS}
                  onChange={(val) => { setPayment(val as LeadPaymentFilter | ''); setCurrentPage(0) }}
                />
              </div>
              <button type="button" className="sp-btn" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
                <SlidersHorizontal size={16} />More filters{moreFiltersCount > 0 && <em>{moreFiltersCount}</em>}
              </button>
              {hasActiveFilters && <button type="button" className="sp-link" onClick={clearAllFilters}>Clear all</button>}
              <Seg<'LIST' | 'BOARD'>
                label="Show as" value={layout} onChange={setLayout}
                options={[{ value: 'LIST', label: 'List' }, { value: 'BOARD', label: 'Board' }]}
              />
            </div>

            {showFilters && (
              <div className="lt-more">
                <div className="lt-filter">
                  <span className="lt-label">Lead type</span>
                  <FilterDropdownSelect
                    value={selectedLeadType} options={filterOptions(lists.filters.types, 'All lead types')} allLabel="All lead types"
                    onChange={(val) => { setSelectedLeadType(val); setCurrentPage(0) }}
                  />
                </div>
                <div className="lt-filter">
                  <span className="lt-label">Lead group</span>
                  <FilterDropdownSelect
                    value={leadGroup} options={filterOptions(lists.filters.groups, 'All lead groups')} allLabel="All lead groups"
                    onChange={(val) => { setLeadGroup(val); setCurrentPage(0) }}
                  />
                </div>
                <div className="lt-filter">
                  <span className="lt-label">Business category</span>
                  <FilterDropdownSelect
                    value={category} options={filterOptions(lists.filters.categories, 'All categories')} allLabel="All categories"
                    onChange={(val) => { setCategory(val); setCurrentPage(0) }}
                  />
                </div>
                <div className="lt-filter">
                  <span className="lt-label">Telecaller status</span>
                  <FilterDropdownSelect
                    value={selectedTelecallerStatus} options={TELECALLER_STATUS_FILTER_OPTIONS} allLabel="All telecaller statuses"
                    onChange={(val) => { setSelectedTelecallerStatus(val); setCurrentPage(0) }}
                  />
                </div>
                <div>
                  <span className="lt-label">Lead came between</span>
                  <div className="leads-filter-date-picker relative z-30">
                    <DateRangePicker
                      label="Date Range" from={startDate} to={endDate}
                      onChange={(from, to) => { setStartDate(from); setEndDate(to); setCurrentPage(0) }}
                      onReset={() => { setStartDate(''); setEndDate(''); setCurrentPage(0) }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="lt-views">
              <Seg<LeadTableView>
                label="Quick lists" value={view} onChange={(next) => { setView(next); setCurrentPage(0) }}
                options={quickLists(isAgent).map((list) => ({ ...list, count: viewCounts?.[list.value] }))}
              />
            </div>

            {selectedLeads.length > 0 && (
              <div className="lt-picked">
                <b>{fmt(selectedLeads.length)} selected</b>
                {mayAssign && (
                  <button
                    type="button" className="sp-btn"
                    onClick={() => {
                      // Leads ticked on another page are not loaded here; assigning needs only their id.
                      const loaded = new Map(leads.map((lead) => [lead.leadId, lead]))
                      setLeadsToTransfer(
                        selectedLeads.map((leadId) => loaded.get(leadId) ?? {
                          leadId, ownerName: '', businessName: '', leadType: '', leadStatus: '', category: '',
                        }),
                      )
                      setTransferModalOpen(true)
                    }}
                  >
                    <Users size={16} />Assign ({selectedLeads.length})
                  </button>
                )}
                <button type="button" className="sp-btn is-danger" disabled={isDeleting} onClick={() => setDeleteModalOpen(true)}>
                  <Trash2 size={16} />Delete ({selectedLeads.length})
                </button>
                <button type="button" className="sp-link" onClick={() => setSelectedLeads([])}>Clear</button>
              </div>
            )}

            {error ? <Waiting error={new Error(error)} onRetry={() => void fetchLeadsData(true)} />
              : layout === 'BOARD' ? (
                <LeadsBoard
                  {...rowActions} filters={filters} status={selectedLeadStatus === 'all' ? undefined : selectedLeadStatus} version={version}
                  myPhone={mine?.phoneNumber} person={personName}
                  onOpen={(status) => { setSelectedLeadStatus(status); setLayout('LIST'); setCurrentPage(0) }}
                />
              )
                : leads.length === 0 ? (
                  loading ? <Waiting onRetry={() => {}} /> : (
                    <Empty title="No leads found">
                      {hasActiveFilters ? 'Change the search or the filters.' : 'Add a lead, or bring in your sheet with Import Leads.'}
                    </Empty>
                  )
                )
                  : (
                    <div className={`lt-list${loading ? ' is-loading' : ''}`} aria-busy={loading}>
                      <LeadsTable
                        {...rowActions}
                        leads={leads} selected={selectedLeads} onSelect={toggleSelectOne} onSelectAll={toggleSelectAll}
                        audits={auditByLead} showAudit={showAudit} paidLinks={paidPaymentLinks} now={paymentNowMs}
                        myPhone={mine?.phoneNumber} sort={sort}
                        onSort={(by) => { setSort({ by, down: sort?.by === by && !sort.down }); setCurrentPage(0) }}
                        assigned={(lead) => isAgent && !mayAssign ? personName(lead) : (
                          <AssignedRepSelect leadId={lead.leadId} currentVal={assignedTo(lead)} options={cleanAssignableOptions} onAssign={handleAssignUser} />
                        )}
                      />
                      <Pager
                        page={currentPage} size={pageSize} total={totalElements} sizes={[10, 25, 50, 100]}
                        onPage={setCurrentPage} onSize={(size) => { setPageSize(size); setCurrentPage(0) }}
                      />
                    </div>
                  )}
          </section>
        </div>
      )}

      {/* Modals */}
      <TransferLeadModal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        leads={leadsToTransfer}
        assignableUsers={assignableUsers}
        salesOnly={isAgent}
        onTransferred={() => {
          showToast(
            leadsToTransfer.length > 1
              ? `${leadsToTransfer.length} leads transferred successfully!`
              : 'Lead transferred successfully!',
            'success',
          )
          fetchLeadsData()
          setSelectedLeads([])
        }}
      />

      <AddLeadModal
        isOpen={addLeadModalOpen}
        onClose={() => setAddLeadModalOpen(false)}
        onSuccess={() => {
          showToast('Lead added successfully!', 'success')
          void queryClient.invalidateQueries({ queryKey: ['my-leads'] })
          void fetchLeadsData()
        }}
        funnels={funnels}
        leadStatusOptions={statusChoices().map(([status]) => status)}
        platformOptions={lists.types}
        groupOptions={lists.groups}
        categoryOptions={lists.categories}
        assignableUsers={assignableUsers}
        nobody={isAgent ? 'Me' : 'Not Assigned'}
      />

      {uploadModalOpen && (
        <UploadLeadModal
          onClose={() => setUploadModalOpen(false)}
          onImported={() => {
            fetchFunnels().then((data) => setFunnels(data)).catch(() => {})
            void queryClient.invalidateQueries({ queryKey: ['lead-import'] })
            void fetchLeadsData()
          }}
          funnelNames={Array.from(new Set(funnels.map((f) => f.funnelName || f.funnelType || '').filter(Boolean)))}
          leadTypes={lists.types}
          leadGroups={lists.groups}
          assignableUsers={assignableUsers}
        />
      )}

      {shownLead && (
        <LeadDrawer
          {...rowActions}
          lead={shownLead} person={personName(shownLead)} myPhone={mine?.phoneNumber}
          showAudit={showAudit} paidLinks={paidPaymentLinks} now={paymentNowMs}
          covered={statusModalOpen || Boolean(proposalLead) || buyPlanModalOpen || transferModalOpen || Boolean(nameLead)}
          onSaved={(saved) => {
            changeLead(saved.leadId, {
              leadStatus: saved.status, latestFollowUpCall: saved.followUpAt, description: saved.remark ?? undefined,
            })
            void fetchLeadsData()
          }}
          onClose={() => setOpenLead(null)}
        />
      )}

      {proposalLead && (
        <SendProposalModal
          key={proposalLead.leadId}
          lead={proposalLead}
          onClose={() => setProposalLead(null)}
          onSent={({ payment, mailProblem }, customer) => {
            showToast(mailProblem ? 'The payment link is ready, but the mail was not sent.' : 'Proposal mail sent.', mailProblem ? 'error' : 'success')
            changeLead(proposalLead.leadId, {
              ownerName: customer.ownerName, businessName: customer.businessName, businessEmail: customer.customerEmail,
              packageDescription: payment.plan ?? undefined, paymentLink: payment.link, paymentStatus: 'CREATED',
              paymentLinkExpire: payment.endsAt ? new Date(payment.endsAt).toISOString() : null,
            })
            void fetchLeadsData()
          }}
        />
      )}

      <BuyPlanModal
        isOpen={buyPlanModalOpen}
        onClose={() => {
          setBuyPlanModalOpen(false)
          setSelectedLeadForBuyPlan(null)
        }}
        lead={buyPlanLead && buyPlanLink && paidPaymentLinks.has(buyPlanLink)
          ? { ...buyPlanLead, paymentStatus: 'PAID' }
          : buyPlanLead}
        funnels={funnels}
        leadTypeOptions={lists.types}
        onSuccess={(res, updatedLead) => {
          showToast(
            res.emailSent
              ? 'Buy Plan link generated, copied, and proposal emailed!'
              : 'Buy Plan payment link generated and copied!',
            'success',
          )
          setLeads((prev) =>
            prev.map((l) =>
              l.leadId === res.leadId
                ? {
                    ...l,
                    ...updatedLead,
                    paymentLink: res.paymentLink,
                    paymentLinkExpire: updatedLead.paymentLinkExpire ?? l.paymentLinkExpire,
                  }
                : l
            )
          )
          void fetchLeadsData()
        }}
      />

      <TelecallerActionModal
        isOpen={telecallerModalOpen}
        onClose={() => setTelecallerModalOpen(false)}
        lead={selectedLeadForTelecaller}
        mode={telecallerMode}
        assignableUsers={assignableUsers}
        onSuccess={() => {
          showToast('Telecaller status updated successfully!', 'success')
          void fetchLeadsData()
        }}
      />

      {statusModalData && (
        <UpdateLeadStatusModal
          isOpen={statusModalOpen}
          onClose={() => {
            setStatusModalOpen(false)
            setStatusModalData(null)
          }}
          leadId={statusModalData.leadId}
          leadName={statusModalData.leadName}
          currentStatus={statusModalData.currentStatus}
          newStatus={statusModalData.newStatus}
          onSuccess={() => {
            showToast('Sales status updated successfully!', 'success')
            changeLead(statusModalData.leadId, { leadStatus: statusModalData.newStatus })
            void queryClient.invalidateQueries({ queryKey: ['my-leads'] })
            void fetchLeadsData()
          }}
        />
      )}

      {nameLead && (
        <LeadNameDialog
          lead={nameLead}
          onClose={() => setNameLead(null)}
          onSaved={() => {
            showToast('Saved.', 'success')
            void fetchLeadsData()
          }}
        />
      )}

      {auditLead && (
        <SalesAuditModal
          leadId={auditLead.id}
          leadName={auditLead.name}
          onClose={() => setAuditLead(null)}
        />
      )}

      <DeleteLeadsModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        selectedCount={selectedLeads.length}
        isDeleting={isDeleting}
        selectedLeadDetails={singleSelectedLead}
      />
    </div>
  )
}

export const LeadsManagementPage = withStatusNames(LeadsManagement)
