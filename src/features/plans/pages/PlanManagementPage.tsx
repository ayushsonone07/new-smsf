import { useState, useEffect, useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import {
  CreditCard,
  ArrowLeft,
  Plus,
  Search,
  Edit,
  Trash2,
  Play,
  Pause,
  Layers,
  Building,
  Check,
  X,
  AlertCircle,
  Eye,
  Link as LinkIcon,
  Sparkles,
  CheckCircle2,
  Filter,
  RotateCw,
} from 'lucide-react'
import { PageLayout } from '../../../components/layout/PageLayout'
import './PlanManagementPage.css'
import { getSession } from '../../../app/auth/session'
import { headDepartmentScope, isSameDepartment } from '../../../app/auth/departmentScope'
import { RefreshButton } from '../../../components/ui/RefreshButton'
import { TablePagination } from '../../../components/ui/TablePagination'
import {
  fetchPlans,
  managePlan,
  getServicesForPlan,
  addServicesToPlan,
  type PlanTypeEntity,
  type PlanTypeRequest,
} from '../../../api/plan.api'
import { fetchDepartmentServices, type DepartmentServiceEntity } from '../../../api/manage-services.api'

// Pre-defined known departments for quick selection
const KNOWN_DEPARTMENTS = [
  'GOOGLE_DEPARTMENT',
  'WEBSITE_DEPARTMENT',
  'AUTOMATION_DEPARTMENT',
  'AUTOWEBSION_DEPARTMENT',
  'SUPPORT_DEPARTMENT',
  'SEO_DEPARTMENT',
  'SALES_DEPARTMENT',
  'FIELD_SALES_DEPARTMENT',
  'BILLING_DEPARTMENT',
  'ONBOARDING_DEPARTMENT',
  'SMO_DEPARTMENT',
  'CREATIVE_DEPARTMENT',
  'ADVERTISEMENT_DEPARTMENT',
]

interface PlanFormData {
  name: string
  departmentTypes: string[]
  featureList: string[]
  amount: string
  additionalAmount: string
  durationMonths: string
  baseAmount: string
  cgstAmount: string
  sgstAmount: string
  totalGst: string
  finalPrice: string
}

const emptyPlanForm = (): PlanFormData => ({
  name: '',
  departmentTypes: [],
  featureList: [],
  amount: '',
  additionalAmount: '',
  durationMonths: '',
  baseAmount: '',
  cgstAmount: '',
  sgstAmount: '',
  totalGst: '',
  finalPrice: '',
})

export function PlanManagementPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const isCreatePage = location.pathname === '/admin/plans/new'
  const session = getSession()
  const user = session?.user
  const username = user?.email || user?.username || ''

  // Plans data state
  const [plans, setPlans] = useState<PlanTypeEntity[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  // A department head sees only plans of their own department (bug list: configs came from admin).
  const headDept = headDepartmentScope()
  const [departmentFilter, setDepartmentFilter] = useState<string>('all')

  // Pagination
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [totalElements, setTotalElements] = useState(0)

  // Expand department types in rows
  const [expandedPlanIds, setExpandedPlanIds] = useState<Set<string>>(new Set())

  // Dialogs
  const [isAddOpen, setIsAddOpen] = useState(isCreatePage)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isStatusToggleOpen, setIsStatusToggleOpen] = useState(false)
  const [statusToggleTarget, setStatusToggleTarget] = useState<PlanTypeEntity | null>(null)

  // Active plan for edit / delete
  const [selectedPlan, setSelectedPlan] = useState<PlanTypeEntity | null>(null)
  const [formData, setFormData] = useState<PlanFormData>(emptyPlanForm())
  const [featureInput, setFeatureInput] = useState('')
  const [deptInput, setDeptInput] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Subservices view / manage
  const [isSubservicesOpen, setIsSubservicesOpen] = useState(false)
  const [isAddSubservicesOpen, setIsAddSubservicesOpen] = useState(false)
  const [selectedPlanForServices, setSelectedPlanForServices] = useState<PlanTypeEntity | null>(null)
  const [associatedServices, setAssociatedServices] = useState<any[]>([])
  const [availableServices, setAvailableServices] = useState<DepartmentServiceEntity[]>([])
  const [selectedServiceIds, setSelectedServiceIds] = useState<(string | number)[]>([])
  const [servicesLoading, setServicesLoading] = useState(false)

  // Toast message
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'warning' } | null>(null)

  // TanStack can reuse this page component between /admin/plans and /admin/plans/new.
  // Keep the create form in sync with the active route so All Plans never retains it.
  useEffect(() => {
    setIsAddOpen(isCreatePage)
  }, [isCreatePage])

  const closeAddPlan = () => {
    setIsAddOpen(false)
    if (isCreatePage) navigate({ to: '/admin/plans' })
  }

  const showToast = (msg: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm)
      setPage(0)
    }, 400)
    return () => clearTimeout(t)
  }, [searchTerm])

  // Load plans
  const loadPlans = useCallback(async () => {
    if (!username) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetchPlans({
        username,
        searchParam: debouncedSearch || undefined,
        page,
        size: pageSize,
      })
      setPlans(res.data)
      setTotalElements(res.totalElements)
    } catch (e: any) {
      setError(e?.message || 'Failed to fetch plans')
    } finally {
      setLoading(false)
    }
  }, [username, debouncedSearch, page, pageSize])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  // Filtered plans (client-side filters for active/inactive & department when returned)
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (statusFilter === 'active' && p.enabled === false) return false
      if (statusFilter === 'inactive' && p.enabled !== false) return false
      if (headDept && !(p.departmentTypes || []).some((d) => isSameDepartment(d, headDept))) {
        return false
      }
      if (departmentFilter !== 'all') {
        const matchesDept = (p.departmentTypes || []).some(
          (d) => d.toLowerCase() === departmentFilter.toLowerCase(),
        )
        if (!matchesDept) return false
      }
      return true
    })
  }, [plans, statusFilter, departmentFilter, headDept])

  // Stats calculation
  const totalPlansCount = plans.length
  const activePlansCount = plans.filter((p) => p.enabled !== false).length
  const inactivePlansCount = plans.filter((p) => p.enabled === false).length
  const allDepartmentsPresent = useMemo(() => {
    const set = new Set<string>()
    plans.forEach((p) => p.departmentTypes?.forEach((d) => set.add(d)))
    return Array.from(set).sort()
  }, [plans])

  // Department color palette
  const getDeptColor = (index: number) => {
    const colors = [
      'bg-blue-50 text-blue-700 border-blue-200',
      'bg-emerald-50 text-emerald-700 border-emerald-200',
      'bg-purple-50 text-purple-700 border-purple-200',
      'bg-amber-50 text-amber-700 border-amber-200',
      'bg-rose-50 text-rose-700 border-rose-200',
      'bg-indigo-50 text-indigo-700 border-indigo-200',
      'bg-cyan-50 text-cyan-700 border-cyan-200',
    ]
    return colors[index % colors.length]
  }

  // Toggle plan expansion for departments
  const togglePlanExpansion = (planId: string) => {
    setExpandedPlanIds((prev) => {
      const next = new Set(prev)
      if (next.has(planId)) next.delete(planId)
      else next.add(planId)
      return next
    })
  }

  // Validation
  const validateDuration = (val: string): boolean => {
    if (!val.trim()) return true
    const num = Number(val)
    if (Number.isInteger(num) && num >= 1 && num <= 60) return true
    showToast('Duration must be a whole number between 1 and 60 months.', 'error')
    return false
  }

  // Handle Add Plan
  const handleOpenAdd = () => {
    setFormData(emptyPlanForm())
    setFeatureInput('')
    setDeptInput('')
    setIsAddOpen(true)
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim()) {
      showToast('Please enter a plan name.', 'warning')
      return
    }
    if (formData.departmentTypes.length === 0) {
      showToast('Please select at least one department type.', 'warning')
      return
    }
    if (!validateDuration(formData.durationMonths)) return

    setIsSubmitting(true)
    try {
      const request: PlanTypeRequest = {
        planName: formData.name.trim(),
        departmentTypes: formData.departmentTypes,
        featureList: formData.featureList,
        amount: formData.amount === '' ? null : Number(formData.amount),
        additionalAmount: formData.additionalAmount === '' ? null : Number(formData.additionalAmount),
        durationMonths: formData.durationMonths === '' ? null : Number(formData.durationMonths),
        baseAmount: formData.baseAmount === '' ? null : Number(formData.baseAmount),
        cgstAmount: formData.cgstAmount === '' ? null : Number(formData.cgstAmount),
        sgstAmount: formData.sgstAmount === '' ? null : Number(formData.sgstAmount),
        totalGst: formData.totalGst === '' ? null : Number(formData.totalGst),
        finalPrice: formData.finalPrice === '' ? null : Number(formData.finalPrice),
      }

      await managePlan({
        username,
        action: 'add',
        plan: request,
      })

      showToast(`Plan "${formData.name.trim()}" created successfully!`, 'success')
      setIsAddOpen(false)
      loadPlans()
      if (isCreatePage) navigate({ to: '/admin/plans' })
    } catch (err: any) {
      showToast(err?.message || 'Failed to create plan.', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle Edit Plan
  const handleOpenEdit = (plan: PlanTypeEntity) => {
    setSelectedPlan(plan)
    setFormData({
      name: plan.planName,
      departmentTypes: plan.departmentTypes || [],
      featureList: plan.featureList || [],
      amount: plan.amount != null ? String(plan.amount) : '',
      additionalAmount: plan.additionalAmount != null ? String(plan.additionalAmount) : '',
      durationMonths: plan.durationMonths != null ? String(plan.durationMonths) : '',
      baseAmount: plan.baseAmount != null ? String(plan.baseAmount) : '',
      cgstAmount: plan.cgstAmount != null ? String(plan.cgstAmount) : '',
      sgstAmount: plan.sgstAmount != null ? String(plan.sgstAmount) : '',
      totalGst: plan.totalGst != null ? String(plan.totalGst) : '',
      finalPrice: plan.finalPrice != null ? String(plan.finalPrice) : '',
    })
    setFeatureInput('')
    setDeptInput('')
    setIsEditOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPlan) return
    if (!formData.name.trim()) {
      showToast('Please enter a plan name.', 'warning')
      return
    }
    if (formData.departmentTypes.length === 0) {
      showToast('Please select at least one department type.', 'warning')
      return
    }
    if (!validateDuration(formData.durationMonths)) return

    setIsSubmitting(true)
    try {
      const request: PlanTypeRequest = {
        planName: formData.name.trim(),
        departmentTypes: formData.departmentTypes,
        featureList: formData.featureList,
        amount: formData.amount === '' ? null : Number(formData.amount),
        additionalAmount: formData.additionalAmount === '' ? null : Number(formData.additionalAmount),
        durationMonths: formData.durationMonths === '' ? null : Number(formData.durationMonths),
        baseAmount: formData.baseAmount === '' ? null : Number(formData.baseAmount),
        cgstAmount: formData.cgstAmount === '' ? null : Number(formData.cgstAmount),
        sgstAmount: formData.sgstAmount === '' ? null : Number(formData.sgstAmount),
        totalGst: formData.totalGst === '' ? null : Number(formData.totalGst),
        finalPrice: formData.finalPrice === '' ? null : Number(formData.finalPrice),
      }

      await managePlan({
        username,
        action: 'edit',
        planTypeId: selectedPlan.planTypeId,
        plan: request,
      })

      showToast(`Plan "${formData.name.trim()}" updated successfully!`, 'success')
      setIsEditOpen(false)
      setSelectedPlan(null)
      loadPlans()
    } catch (err: any) {
      showToast(err?.message || 'Failed to update plan.', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle Activate / Deactivate
  const handleOpenStatusToggle = (plan: PlanTypeEntity) => {
    setStatusToggleTarget(plan)
    setIsStatusToggleOpen(true)
  }

  const handleConfirmStatusToggle = async () => {
    if (!statusToggleTarget) return
    const isActivating = statusToggleTarget.enabled === false
    const action = isActivating ? 'activate' : 'deactivate'

    setIsSubmitting(true)
    try {
      await managePlan({
        username,
        action,
        planTypeId: statusToggleTarget.planTypeId,
      })

      showToast(
        `Plan "${statusToggleTarget.planName}" ${isActivating ? 'activated' : 'deactivated'} successfully!`,
        'success',
      )
      setIsStatusToggleOpen(false)
      setStatusToggleTarget(null)
      loadPlans()
    } catch (err: any) {
      showToast(err?.message || `Failed to ${action} plan.`, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle Delete Plan
  const handleOpenDelete = (plan: PlanTypeEntity) => {
    setSelectedPlan(plan)
    setIsDeleteOpen(true)
  }

  const handleDeleteSubmit = async () => {
    if (!selectedPlan) return
    setIsSubmitting(true)
    try {
      await managePlan({
        username,
        action: 'delete',
        planTypeId: selectedPlan.planTypeId,
      })

      showToast(`Plan "${selectedPlan.planName}" deleted successfully!`, 'success')
      setIsDeleteOpen(false)
      setSelectedPlan(null)
      loadPlans()
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete plan.', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Subservices modal
  const handleOpenSubservices = async (plan: PlanTypeEntity) => {
    setSelectedPlanForServices(plan)
    setIsSubservicesOpen(true)
    setServicesLoading(true)
    try {
      const res = await getServicesForPlan(plan.planTypeId, 0, 100)
      setAssociatedServices(res.data || [])
    } catch (err: any) {
      showToast(err?.message || 'Failed to load services for plan.', 'error')
      setAssociatedServices([])
    } finally {
      setServicesLoading(false)
    }
  }

  // Add services to plan
  const handleOpenAddSubservices = async () => {
    if (!selectedPlanForServices) return
    setIsSubservicesOpen(false)
    setIsAddSubservicesOpen(true)
    setSelectedServiceIds([])
    setServicesLoading(true)
    try {
      // Fetch all department services
      const res = await fetchDepartmentServices({
        username,
        page: 0,
        size: 100,
      })
      setAvailableServices(res.data || [])
    } catch (err: any) {
      showToast(err?.message || 'Failed to load available services.', 'error')
      setAvailableServices([])
    } finally {
      setServicesLoading(false)
    }
  }

  const handleToggleServiceSelection = (id: string | number) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleSaveSubservices = async () => {
    if (!selectedPlanForServices || selectedServiceIds.length === 0) {
      showToast('Please select at least one service.', 'warning')
      return
    }

    setIsSubmitting(true)
    try {
      await addServicesToPlan(selectedPlanForServices.planTypeId, selectedServiceIds)
      showToast('Services added to plan successfully!', 'success')
      setIsAddSubservicesOpen(false)
      setSelectedServiceIds([])
      // Re-open associated services dialog with refreshed list
      handleOpenSubservices(selectedPlanForServices)
    } catch (err: any) {
      showToast(err?.message || 'Failed to add services to plan.', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Feature badge add/remove helpers for modals
  const handleAddFeature = () => {
    const trimmed = featureInput.trim()
    if (trimmed && !formData.featureList.includes(trimmed)) {
      setFormData((prev) => ({
        ...prev,
        featureList: [...prev.featureList, trimmed],
      }))
      setFeatureInput('')
    }
  }

  const handleRemoveFeature = (feat: string) => {
    setFormData((prev) => ({
      ...prev,
      featureList: prev.featureList.filter((f) => f !== feat),
    }))
  }

  // Department badge add/remove helpers for modals
  const handleAddDept = (dept: string) => {
    if (dept && !formData.departmentTypes.includes(dept)) {
      setFormData((prev) => ({
        ...prev,
        departmentTypes: [...prev.departmentTypes, dept],
      }))
      setDeptInput('')
    }
  }

  const handleRemoveDept = (dept: string) => {
    setFormData((prev) => ({
      ...prev,
      departmentTypes: prev.departmentTypes.filter((d) => d !== dept),
    }))
  }

  const updatePricingFromAmounts = (nextAmount: string, nextAdditional: string) => {
    setFormData((prev) => {
      if (nextAmount.trim() === '' && nextAdditional.trim() === '') {
        return {
          ...prev,
          amount: nextAmount,
          additionalAmount: nextAdditional,
          baseAmount: '',
          cgstAmount: '',
          sgstAmount: '',
          totalGst: '',
          finalPrice: '',
        }
      }
      const a = Number(nextAmount)
      const add = Number(nextAdditional)
      const base = (Number.isFinite(a) && a > 0 ? a : 0) + (Number.isFinite(add) && add > 0 ? add : 0)
      if (!Number.isFinite(base) || base <= 0) {
        return {
          ...prev,
          amount: nextAmount,
          additionalAmount: nextAdditional,
          baseAmount: nextAmount || nextAdditional ? '0' : '',
          cgstAmount: '0',
          sgstAmount: '0',
          totalGst: '0',
          finalPrice: '0',
        }
      }
      const cgst = +(base * 0.09).toFixed(2)
      const sgst = +(base * 0.09).toFixed(2)
      const gst = +(cgst + sgst).toFixed(2)
      const total = +(base + gst).toFixed(2)
      return {
        ...prev,
        amount: nextAmount,
        additionalAmount: nextAdditional,
        baseAmount: String(base),
        cgstAmount: String(cgst),
        sgstAmount: String(sgst),
        totalGst: String(gst),
        finalPrice: String(total),
      }
    })
  }

  const renderGstPricingFields = () => (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
          GST &amp; Final Price (Optional)
        </span>
        <span className="text-[11px] text-slate-500">
          Auto-calculated from Amount + Additional (9% CGST + 9% SGST)
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600">CGST 9% (₹)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Optional"
            value={formData.cgstAmount}
            onChange={(e) => setFormData({ ...formData, cgstAmount: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600">SGST 9% (₹)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Optional"
            value={formData.sgstAmount}
            onChange={(e) => setFormData({ ...formData, sgstAmount: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600">Total GST (₹)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Optional"
            value={formData.totalGst}
            onChange={(e) => setFormData({ ...formData, totalGst: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600">Final Price (₹)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Optional"
            value={formData.finalPrice}
            onChange={(e) => setFormData({ ...formData, finalPrice: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
          />
        </div>
      </div>
    </div>
  )

  return (
    <PageLayout>
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl px-4 py-3 shadow-lg border text-sm font-medium transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : toast.type === 'error'
                ? 'bg-red-50 text-red-800 border-red-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 text-red-600" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* MAIN WHITE CARD */}
      {!isCreatePage && <div className="plan-main-card">
        {/* Single-Line Sticky Toolbar: Plans Title + Search + Filter Pills + Dept Select + Add New Plan + Refresh */}
        <div className="plan-toolbar">
          {/* Left: Title + Search */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 320px', minWidth: '260px' }}>
            <h1 className="plan-page-title">Plans</h1>
            <div className="plan-search-wrapper">
              <Search className="plan-search-icon" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search plans by name or department..."
                className="plan-search-input"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--color-slate-400)',
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right: Status Pills + Dept Filter + Add Plan + Refresh */}
          <div className="plan-toolbar-right">
            {/* Status filter pills */}
            <div className="plan-status-pills">
              <button
                type="button"
                className={`plan-pill-btn ${statusFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setStatusFilter('all')}
                title="Show all plans"
              >
                All <span className="plan-pill-count">{totalElements || totalPlansCount}</span>
              </button>
              <button
                type="button"
                className={`plan-pill-btn ${statusFilter === 'active' ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
                title="Filter active plans"
              >
                Active <span className="plan-pill-count">{activePlansCount}</span>
              </button>
              <button
                type="button"
                className={`plan-pill-btn ${statusFilter === 'inactive' ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(statusFilter === 'inactive' ? 'all' : 'inactive')}
                title="Filter inactive plans"
              >
                Inactive <span className="plan-pill-count">{inactivePlansCount}</span>
              </button>
            </div>

            {/* Department dropdown (admin only) */}
            {headDept ? null : (
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="plan-dept-select"
              title="Filter by department"
            >
              <option value="all">All Departments ({allDepartmentsPresent.length})</option>
              {allDepartmentsPresent.map((dept) => (
                <option key={dept} value={dept}>
                  {dept.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            )}

            {/* + Add New Plan Button */}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="plan-add-btn"
            >
              <Plus style={{ width: '16px', height: '16px' }} />
              <span>Add New Plan</span>
            </button>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={loadPlans}
              className="plan-refresh-btn"
              title="Refresh plans"
              disabled={loading}
            >
              <RotateCw
                style={{ width: '15px', height: '15px', color: 'var(--color-slate-600)' }}
                className={loading ? 'animate-spin' : ''}
              />
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="plan-table-container">
          <table className="plan-table">
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>#</th>
                <th>Plan Details</th>
                <th>Department Access</th>
                <th>Key Features</th>
                <th style={{ textAlign: 'center' }}>Subservices</th>
                <th style={{ textAlign: 'center' }}>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-purple-500 border-t-transparent" />
                    <p className="mt-2 text-xs">Loading plans...</p>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center">
                    <div className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-4 py-2 text-xs text-red-600 border border-red-200">
                      <AlertCircle className="h-4 w-4" />
                      <span>{error}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredPlans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <p className="font-medium text-slate-600">No plans found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {searchTerm ? 'Try adjusting your search or filters.' : 'Click "Add New Plan" to create your first plan.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredPlans.map((plan, index) => {
                  const isExpanded = expandedPlanIds.has(plan.planTypeId)
                  const isEnabled = plan.enabled !== false
                  const depts = plan.departmentTypes || []
                  const features = plan.featureList || []
                  const displayedDepts = isExpanded ? depts : depts.slice(0, 2)

                  return (
                    <tr key={plan.planTypeId || index} className="hover:bg-slate-50/60 transition-colors">
                      {/* # Number */}
                      <td className="px-4 py-3.5 text-center font-semibold text-slate-400 w-12">
                        {page * pageSize + index + 1}
                      </td>

                      {/* Plan Info */}
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{plan.planName}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          {plan.amount != null ? (
                            <span className="font-bold text-slate-800">
                              ₹{Number(plan.amount).toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <span className="italic text-slate-400">No base price</span>
                          )}

                          {plan.additionalAmount != null && Number(plan.additionalAmount) > 0 && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                              +₹{Number(plan.additionalAmount).toLocaleString('en-IN')} addl.
                            </span>
                          )}

                          {plan.durationMonths != null && (
                            <span className="rounded bg-purple-50 px-1.5 py-0.5 font-medium text-purple-700 border border-purple-200">
                              {plan.durationMonths} {Number(plan.durationMonths) === 1 ? 'month' : 'months'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Departments */}
                      <td className="px-4 py-3.5 max-w-[280px]">
                        <div className="flex flex-wrap items-center gap-1">
                          {depts.length === 0 ? (
                            <span className="italic text-slate-400 text-[11px]">No departments</span>
                          ) : (
                            <>
                              {displayedDepts.map((d, dIdx) => (
                                <span
                                  key={dIdx}
                                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold border ${getDeptColor(
                                    dIdx,
                                  )}`}
                                >
                                  {d.replace(/_/g, ' ')}
                                </span>
                              ))}

                              {depts.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => togglePlanExpansion(plan.planTypeId)}
                                  className="text-[11px] font-semibold text-purple-600 hover:text-purple-800 hover:underline ml-1"
                                >
                                  {isExpanded ? 'Show less' : `+${depts.length - 2} more`}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>

                      {/* Features */}
                      <td className="px-4 py-3.5 max-w-[240px]">
                        <div className="flex flex-wrap items-center gap-1">
                          {features.length === 0 ? (
                            <span className="italic text-slate-400 text-[11px]">None</span>
                          ) : (
                            <>
                              {features.slice(0, 2).map((feat, fIdx) => (
                                <span
                                  key={fIdx}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200"
                                >
                                  <Sparkles className="h-2.5 w-2.5" />
                                  <span>{feat}</span>
                                </span>
                              ))}
                              {features.length > 2 && (
                                <span className="text-[11px] text-slate-400">
                                  +{features.length - 2} more
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>

                      {/* Subservices View Button */}
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenSubservices(plan)}
                          className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-medium text-purple-700 hover:bg-purple-100 hover:border-purple-300 transition-colors"
                          title="View associated services"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Services</span>
                        </button>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                            isEnabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isEnabled ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          <span>{isEnabled ? 'Active' : 'Deactivated'}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {/* Edit button */}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(plan)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                            title="Edit Plan"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>

                          {/* Activate / Deactivate button */}
                          <button
                            type="button"
                            onClick={() => handleOpenStatusToggle(plan)}
                            className={`rounded-lg p-1.5 transition-colors ${
                              isEnabled
                                ? 'text-amber-500 hover:bg-amber-50 hover:text-amber-700'
                                : 'text-emerald-500 hover:bg-emerald-50 hover:text-emerald-700'
                            }`}
                            title={isEnabled ? 'Deactivate Plan' : 'Activate Plan'}
                          >
                            {isEnabled ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {/* Delete button */}
                          <button
                            type="button"
                            onClick={() => handleOpenDelete(plan)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="Delete Plan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--color-slate-100)', flexShrink: 0 }}>
          <TablePagination
            page={page}
            pageSize={pageSize}
            totalResults={totalElements || plans.length}
            onPageChange={setPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize)
              setPage(0)
            }}
          />
        </div>
      </div>}

      {/* ========================================================================= */}
      {/* ADD PLAN FORM / QUICK CREATE DIALOG                                       */}
      {/* ========================================================================= */}
      {isAddOpen && (
        <div className={isCreatePage ? 'plan-create-page' : 'plan-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs'}>
          <div className={isCreatePage ? 'plan-create-card' : 'w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto'}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                  <Plus className="h-4 w-4" />
                </span>
                <h2 className="text-base font-bold text-slate-900">Add New Plan</h2>
              </div>
              {isCreatePage ? (
                <button
                  type="button"
                  onClick={closeAddPlan}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to All Plans
                </button>
              ) : (
                <button
                  type="button"
                  onClick={closeAddPlan}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Close add plan dialog"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <form onSubmit={handleAddSubmit} className="mt-4 space-y-4">
              {/* Plan Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Plan Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Standard Plan, Enterprise Growth"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Pricing & Duration row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 98000"
                    value={formData.amount}
                    onChange={(e) => updatePricingFromAmounts(e.target.value, formData.additionalAmount)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Additional (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Optional"
                    value={formData.additionalAmount}
                    onChange={(e) => updatePricingFromAmounts(formData.amount, e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Duration (months)</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    placeholder="1–60"
                    value={formData.durationMonths}
                    onChange={(e) => setFormData({ ...formData, durationMonths: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Optional GST Pricing Breakdown */}
              {renderGstPricingFields()}

              {/* Department Types */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Department Types <span className="text-red-500">*</span>
                </label>
                <div className="mt-1 flex gap-2">
                  <select
                    value={deptInput}
                    onChange={(e) => setDeptInput(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-purple-500 focus:outline-hidden"
                  >
                    <option value="">-- Select department to add --</option>
                    {KNOWN_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept} disabled={formData.departmentTypes.includes(dept)}>
                        {dept.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddDept(deptInput)}
                    disabled={!deptInput || formData.departmentTypes.includes(deptInput)}
                    className="rounded-xl bg-purple-100 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-200 disabled:opacity-50 transition-colors"
                  >
                    Add
                  </button>
                </div>

                {/* Selected department badges */}
                {formData.departmentTypes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {formData.departmentTypes.map((dept) => (
                      <span
                        key={dept}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 border border-blue-200"
                      >
                        <span>{dept.replace(/_/g, ' ')}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDept(dept)}
                          className="ml-1 text-blue-400 hover:text-red-600 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Feature List */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">Feature List</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. 24/7 Dedicated Support, Free Domain"
                    value={featureInput}
                    onChange={(e) => setFeatureInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddFeature()
                      }
                    }}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    disabled={!featureInput.trim() || formData.featureList.includes(featureInput.trim())}
                    className="rounded-xl bg-purple-100 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-200 disabled:opacity-50 transition-colors"
                  >
                    Add
                  </button>
                </div>

                {/* Feature badges */}
                {formData.featureList.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {formData.featureList.map((feat) => (
                      <span
                        key={feat}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{feat}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFeature(feat)}
                          className="ml-1 text-emerald-400 hover:text-red-600 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeAddPlan}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? 'Saving...' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* EDIT PLAN MODAL                                                           */}
      {/* ========================================================================= */}
      {isEditOpen && selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                  <Edit className="h-4 w-4" />
                </span>
                <h2 className="text-base font-bold text-slate-900">Edit Plan</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              {/* Plan Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Plan Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Standard Plan"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Pricing & Duration row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 98000"
                    value={formData.amount}
                    onChange={(e) => updatePricingFromAmounts(e.target.value, formData.additionalAmount)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Additional (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Optional"
                    value={formData.additionalAmount}
                    onChange={(e) => updatePricingFromAmounts(formData.amount, e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Duration (months)</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    placeholder="1–60"
                    value={formData.durationMonths}
                    onChange={(e) => setFormData({ ...formData, durationMonths: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-purple-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Optional GST Pricing Breakdown */}
              {renderGstPricingFields()}

              {/* Department Types */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Department Types <span className="text-red-500">*</span>
                </label>
                <div className="mt-1 flex gap-2">
                  <select
                    value={deptInput}
                    onChange={(e) => setDeptInput(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-purple-500 focus:outline-hidden"
                  >
                    <option value="">-- Select department to add --</option>
                    {KNOWN_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept} disabled={formData.departmentTypes.includes(dept)}>
                        {dept.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddDept(deptInput)}
                    disabled={!deptInput || formData.departmentTypes.includes(deptInput)}
                    className="rounded-xl bg-purple-100 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-200 disabled:opacity-50 transition-colors"
                  >
                    Add
                  </button>
                </div>

                {/* Selected department badges */}
                {formData.departmentTypes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {formData.departmentTypes.map((dept) => (
                      <span
                        key={dept}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 border border-blue-200"
                      >
                        <span>{dept.replace(/_/g, ' ')}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDept(dept)}
                          className="ml-1 text-blue-400 hover:text-red-600 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Feature List */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">Feature List</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter feature"
                    value={featureInput}
                    onChange={(e) => setFeatureInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddFeature()
                      }
                    }}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-purple-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleAddFeature}
                    disabled={!featureInput.trim() || formData.featureList.includes(featureInput.trim())}
                    className="rounded-xl bg-purple-100 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-200 disabled:opacity-50 transition-colors"
                  >
                    Add
                  </button>
                </div>

                {/* Feature badges */}
                {formData.featureList.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {formData.featureList.map((feat) => (
                      <span
                        key={feat}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{feat}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFeature(feat)}
                          className="ml-1 text-emerald-400 hover:text-red-600 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? 'Updating...' : 'Update Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ACTIVATE / DEACTIVATE CONFIRMATION MODAL                                  */}
      {/* ========================================================================= */}
      {isStatusToggleOpen && statusToggleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  statusToggleTarget.enabled === false
                    ? 'bg-emerald-100 text-emerald-600'
                    : 'bg-amber-100 text-amber-600'
                }`}
              >
                {statusToggleTarget.enabled === false ? (
                  <Play className="h-5 w-5" />
                ) : (
                  <Pause className="h-5 w-5" />
                )}
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {statusToggleTarget.enabled === false ? 'Activate Plan' : 'Deactivate Plan'}
                </h3>
                <p className="text-xs text-slate-500">Change plan operational state</p>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600 leading-relaxed">
              Are you sure you want to {statusToggleTarget.enabled === false ? 'activate' : 'deactivate'}{' '}
              <strong>"{statusToggleTarget.planName}"</strong>?{' '}
              {statusToggleTarget.enabled === false
                ? 'This plan will become selectable in onboarding and registration forms.'
                : 'This plan will be paused and hidden from new customer signups.'}
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsStatusToggleOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStatusToggle}
                disabled={isSubmitting}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors ${
                  statusToggleTarget.enabled === false
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {isSubmitting
                  ? 'Processing...'
                  : statusToggleTarget.enabled === false
                    ? 'Activate'
                    : 'Deactivate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DELETE PLAN CONFIRMATION MODAL                                            */}
      {/* ========================================================================= */}
      {isDeleteOpen && selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Confirm Plan Deletion</h3>
                <p className="text-xs text-slate-500">This action cannot be undone</p>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete <strong>"{selectedPlan.planName}"</strong>? Any
              dependent services mapping to this plan may be affected.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeleteOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                disabled={isSubmitting}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 transition-colors"
              >
                {isSubmitting ? 'Deleting...' : 'Delete Plan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW ASSOCIATED SUBSERVICES MODAL                                         */}
      {/* ========================================================================= */}
      {isSubservicesOpen && selectedPlanForServices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Associated Services</h3>
                <p className="text-xs text-slate-500">
                  Services included in <strong>"{selectedPlanForServices.planName}"</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSubservicesOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto pr-1">
              {servicesLoading ? (
                <div className="py-12 text-center text-slate-400">
                  <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-purple-500 border-t-transparent" />
                  <p className="mt-2 text-xs">Loading services...</p>
                </div>
              ) : associatedServices.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  <LinkIcon className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 font-medium text-slate-600">No services mapped yet</p>
                  <p className="text-xs text-slate-400">Add services to associate them with this plan.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {associatedServices.map((service, idx) => (
                    <div
                      key={service.departmentServiceId || idx}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3 bg-slate-50/40"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                          <LinkIcon className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {service.departmentServiceName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {service.departmentType?.replace(/_/g, ' ')}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700 border border-purple-200">
                        Mapped
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setIsSubservicesOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleOpenAddSubservices}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Services to Plan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADD SERVICES TO PLAN MODAL                                                */}
      {/* ========================================================================= */}
      {isAddSubservicesOpen && selectedPlanForServices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Select Services to Add</h3>
                <p className="text-xs text-slate-500">
                  Select services to link with <strong>"{selectedPlanForServices.planName}"</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSubservicesOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto pr-1">
              {servicesLoading ? (
                <div className="py-12 text-center text-slate-400">
                  <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-purple-500 border-t-transparent" />
                  <p className="mt-2 text-xs">Loading available services...</p>
                </div>
              ) : availableServices.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  <p className="font-medium text-slate-600">No services available</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {availableServices.map((service) => {
                    const isSelected = selectedServiceIds.includes(service.departmentServiceId)
                    return (
                      <div
                        key={service.departmentServiceId}
                        onClick={() => handleToggleServiceSelection(service.departmentServiceId)}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 transition-colors ${
                          isSelected
                            ? 'border-purple-300 bg-purple-50/60'
                            : 'border-slate-200/80 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}} // handled by parent div
                            className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                          />
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {service.departmentServiceName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {service.departmentType.replace(/_/g, ' ')}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {service.isServiceActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setIsAddSubservicesOpen(false)
                  setIsSubservicesOpen(true)
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleSaveSubservices}
                disabled={isSubmitting || selectedServiceIds.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : `Add Selected (${selectedServiceIds.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  )
}

export default PlanManagementPage
