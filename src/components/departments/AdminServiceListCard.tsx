import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Pencil,
  Trash2,
  Plus,
  Download,
  Search,
  Play,
  Pause,
  RotateCw,
  Layers3,
  CircleCheck,
} from 'lucide-react'
import './AdminServiceListCard.css'
import {
  addServicesToAdminPlan,
  decideTimelineRequest,
  fetchAdminPlans,
  fetchPendingTimelineRequests,
  fetchServicesForPlan,
  manageAdminPlan,
  updateAdminServiceTimeline,
  fetchAdminServiceFlows,
  type AdminServiceItem,
  type PlanTypeItem,
} from '../../api/admin-services.api'
import {
  useAdminServices,
  useManageAdminService,
} from '../../features/departments/hooks/useAdminServices'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { RefreshButton } from '../ui/RefreshButton'
import { AddAdminServiceModal } from './AddAdminServiceModal'

interface AdminServiceListCardProps {
  onCreateDepartmentForService?: (service: AdminServiceItem) => void
  onlyServiceList?: boolean
}

export function AdminServiceListCard({
  onCreateDepartmentForService,
  onlyServiceList = false,
}: AdminServiceListCardProps) {
  const queryClient = useQueryClient()
  const servicesQuery = useAdminServices()
  const manageMutation = useManageAdminService()

  const [showPlans, setShowPlans] = useState(false)
  const [search, setSearch] = useState('')
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingService, setEditingService] =
    useState<AdminServiceItem | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  // Plans state
  const [serviceStatusFilter, setServiceStatusFilter] = useState<
    'ALL' | 'ACTIVE' | 'INACTIVE'
  >('ALL')
  const [planSearch, setPlanSearch] = useState('')
  const [planPage, setPlanPage] = useState(0)
  const [planPageSize, setPlanPageSize] = useState(10)
  const [isAddPlanOpen, setIsAddPlanOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<PlanTypeItem | null>(null)
  const [planForm, setPlanForm] = useState({
    name: '',
    departmentTypes: [] as string[],
    featureList: [] as string[],
    amount: '',
    additionalAmount: '',
    durationMonths: '',
  })
  const [featureInput, setFeatureInput] = useState('')
  const [selectedDeptForPlan, setSelectedDeptForPlan] = useState('')
  const [expandedPlans, setExpandedPlans] = useState<Set<string>>(new Set())

  // Subservices modal state
  const [selectedPlanForSubservices, setSelectedPlanForSubservices] =
    useState<PlanTypeItem | null>(null)
  const [isAddSubservicesOpen, setIsAddSubservicesOpen] = useState(false)
  const [selectedSubserviceIds, setSelectedSubserviceIds] = useState<string[]>(
    [],
  )

  // Service Timelines & Approvals modal state
  const [isTimelineModalOpen, setIsTimelineModalOpen] = useState(false)
  const [timelineTab, setTimelineTab] = useState<'set' | 'pending'>('set')
  const [timelineDeptFilter, setTimelineDeptFilter] = useState('ALL')
  const [timelineServiceSearch, setTimelineServiceSearch] = useState('')
  const [customDaysMap, setCustomDaysMap] = useState<Record<string, number>>({})
  const [processingTimelineId, setProcessingTimelineId] = useState<
    string | null
  >(null)
  const [timelineFeedback, setTimelineFeedback] = useState<{
    msg: string
    type: 'ok' | 'err'
  } | null>(null)

  const services = useMemo(
    () => servicesQuery.data ?? [],
    [servicesQuery.data],
  )

  const availableDepartmentTypes = useMemo(
    () =>
      Array.from(
        new Set(services.map((s) => s.departmentType).filter(Boolean)),
      ),
    [services],
  )

  const activeCount = useMemo(
    () => services.filter((s) => s.isServiceActive).length,
    [services],
  )
  const inactiveCount = services.length - activeCount

  const filteredServices = useMemo(() => {
    let result = services
    if (serviceStatusFilter === 'ACTIVE') {
      result = result.filter((s) => s.isServiceActive)
    } else if (serviceStatusFilter === 'INACTIVE') {
      result = result.filter((s) => !s.isServiceActive)
    }
    const q = search.trim().toLowerCase()
    if (!q) return result
    return result.filter((item) =>
      [item.serviceType, item.departmentType, String(item.id)]
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [services, search, serviceStatusFilter])

  // Plans query
  const plansQuery = useQuery({
    queryKey: ['admin-plans', planSearch, planPage, planPageSize],
    queryFn: () =>
      fetchAdminPlans({
        searchParam: planSearch || undefined,
        page: planPage,
        size: planPageSize,
      }),
    enabled: showPlans,
  })

  const managePlanMutation = useMutation({
    mutationFn: manageAdminPlan,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-plans'] })
    },
  })

  // Subservices queries
  const planSubservicesQuery = useQuery({
    queryKey: ['plan-subservices', selectedPlanForSubservices?.planTypeId],
    queryFn: () =>
      fetchServicesForPlan(selectedPlanForSubservices?.planTypeId || '0'),
    enabled:
      Boolean(selectedPlanForSubservices?.planTypeId) && !isAddSubservicesOpen,
  })

  const allAvailableSubservicesQuery = useQuery({
    queryKey: ['plan-subservices', '0'],
    queryFn: () => fetchServicesForPlan('0'),
    enabled: isAddSubservicesOpen,
  })

  const addSubservicesMutation = useMutation({
    mutationFn: addServicesToAdminPlan,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['plan-subservices', selectedPlanForSubservices?.planTypeId],
      })
      setIsAddSubservicesOpen(false)
      setSelectedSubserviceIds([])
    },
  })

  // Pending timeline approvals query
  const pendingTimelineQuery = useQuery({
    queryKey: ['pending-timeline-requests'],
    queryFn: fetchPendingTimelineRequests,
    staleTime: 30_000,
  })

  // All services with flows query for Timeline management
  const adminFlowsQuery = useQuery({
    queryKey: ['admin-service-flows', timelineDeptFilter],
    queryFn: () =>
      fetchAdminServiceFlows({
        departmentType:
          timelineDeptFilter !== 'ALL' ? timelineDeptFilter : undefined,
      }),
    enabled: isTimelineModalOpen,
  })

  // Light dimming while a section re-fetches data it already shows (first loads keep their own spinners).
  const refreshingStyle = (query: { isFetching: boolean; isPending: boolean }) =>
    query.isFetching && !query.isPending
      ? { opacity: 0.6, pointerEvents: 'none' as const, transition: 'opacity 150ms' }
      : { transition: 'opacity 150ms' }

  const updateTimelineMutation = useMutation({
    mutationFn: updateAdminServiceTimeline,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-service-flows'] })
      queryClient.invalidateQueries({ queryKey: ['pending-timeline-requests'] })
      queryClient.invalidateQueries({ queryKey: ['service-flows'] })
    },
    onSettled: () => {
      setProcessingTimelineId(null)
    },
  })

  const decideTimelineMutation = useMutation({
    mutationFn: decideTimelineRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-service-flows'] })
      queryClient.invalidateQueries({ queryKey: ['pending-timeline-requests'] })
      queryClient.invalidateQueries({ queryKey: ['service-flows'] })
    },
    onSettled: () => {
      setProcessingTimelineId(null)
    },
  })

  function showTimelineFeedback(msg: string, type: 'ok' | 'err' = 'ok') {
    setTimelineFeedback({ msg, type })
    setTimeout(() => setTimelineFeedback(null), 4000)
  }

  async function handleSetServiceTimeline(
    serviceId: string,
    days: number,
    serviceName?: string,
  ) {
    if (!days || days < 1) {
      showTimelineFeedback(
        'Please enter a valid timeline (minimum 1 day).',
        'err',
      )
      return
    }
    setProcessingTimelineId(serviceId)
    try {
      await updateTimelineMutation.mutateAsync({ serviceId, time: days })
      showTimelineFeedback(
        `Timeline for "${serviceName || 'service'}" set to ${days} days and approved!`,
        'ok',
      )
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Failed to update service timeline.'
      showTimelineFeedback(errMsg, 'err')
    }
  }

  function handleExportCsv() {
    const headers = [
      'S.No',
      'Service Type',
      'Department Type',
      'Active',
      'Created At',
    ]
    const rows = services.map((service, index) => [
      index + 1,
      service.serviceType,
      service.departmentType,
      service.isServiceActive ? 'Yes' : 'No',
      service.createdAt ?? '',
    ])
    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.join(',')),
    ].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute(
      'download',
      `services_${new Date().toISOString().split('T')[0]}.csv`,
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  function handleDeleteService(service: AdminServiceItem) {
    if (
      !window.confirm(
        `Are you sure you want to delete service "${service.serviceType}" (${service.departmentType})?`,
      )
    ) {
      return
    }
    setDeletingId(service.id)
    manageMutation.mutate(
      {
        serviceId: service.id,
        serviceType: service.serviceType,
        departmentType: service.departmentType,
        isServiceActive: service.isServiceActive,
        previousServiceType: service.serviceType,
        action: 'delete',
      },
      {
        onSettled: () => setDeletingId(null),
      },
    )
  }

  function openAddPlanModal() {
    setEditingPlan(null)
    setPlanForm({
      name: '',
      departmentTypes: [],
      featureList: [],
      amount: '',
      additionalAmount: '',
      durationMonths: '',
    })
    setFeatureInput('')
    setSelectedDeptForPlan('')
    setIsAddPlanOpen(true)
  }

  function openEditPlanModal(plan: PlanTypeItem) {
    setEditingPlan(plan)
    setPlanForm({
      name: plan.planName || '',
      departmentTypes: plan.departmentTypes ?? [],
      featureList: plan.featureList ?? [],
      amount: plan.amount != null ? String(plan.amount) : '',
      additionalAmount:
        plan.additionalAmount != null ? String(plan.additionalAmount) : '',
      durationMonths:
        plan.durationMonths != null ? String(plan.durationMonths) : '',
    })
    setFeatureInput('')
    setSelectedDeptForPlan('')
    setIsAddPlanOpen(true)
  }

  function handleAddFeature() {
    const trimmed = featureInput.trim()
    if (trimmed && !planForm.featureList.includes(trimmed)) {
      setPlanForm({
        ...planForm,
        featureList: [...planForm.featureList, trimmed],
      })
      setFeatureInput('')
    }
  }

  function handleRemoveFeature(feature: string) {
    setPlanForm({
      ...planForm,
      featureList: planForm.featureList.filter((f) => f !== feature),
    })
  }

  function handleSavePlan(e: React.FormEvent) {
    e.preventDefault()
    if (!planForm.name.trim() || planForm.departmentTypes.length === 0) return

    managePlanMutation.mutate(
      {
        action: editingPlan ? 'edit' : 'add',
        planTypeId: editingPlan?.planTypeId,
        plan: {
          planName: planForm.name.trim(),
          departmentTypes: planForm.departmentTypes,
          featureList: planForm.featureList,
          amount: planForm.amount === '' ? null : Number(planForm.amount),
          additionalAmount:
            planForm.additionalAmount === ''
              ? null
              : Number(planForm.additionalAmount),
          durationMonths:
            planForm.durationMonths === ''
              ? null
              : Number(planForm.durationMonths),
        },
      },
      {
        onSuccess: () => {
          setIsAddPlanOpen(false)
          setEditingPlan(null)
        },
      },
    )
  }

  function handleDeletePlan(plan: PlanTypeItem) {
    if (
      !window.confirm(
        `Are you sure you want to delete plan "${plan.planName}"?`,
      )
    ) {
      return
    }
    managePlanMutation.mutate({
      action: 'delete',
      planTypeId: plan.planTypeId,
    })
  }

  function handleTogglePlanActive(plan: PlanTypeItem) {
    const isCurrentlyEnabled = plan.enabled !== false
    managePlanMutation.mutate({
      action: isCurrentlyEnabled ? 'deactivate' : 'activate',
      planTypeId: plan.planTypeId,
    })
  }

  const plans = plansQuery.data?.data ?? []

  return (
    <>
      {/* 2-Step Dynamic Department Creation Journey Banner */}
      {!onlyServiceList && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '0.85rem',
            marginBottom: '1rem',
            padding: '1rem 1.25rem',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, var(--color-blue-50) 0%, var(--color-slate-50) 100%)',
            border: '1px solid var(--color-blue-200)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              padding: '0.65rem 0.85rem',
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--color-blue-300)',
              boxShadow: '0 1px 2px rgba(15, 27, 45, 0.04)',
            }}
          >
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                backgroundColor: 'var(--color-blue-600)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: 'max(0.875rem, 11px)',
                flexShrink: 0,
              }}
            >
              1
            </div>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 'max(0.85rem, 11px)',
                  fontWeight: 700,
                  color: 'var(--color-blue-900)',
                }}
              >
                Step 1: Create New Service
              </div>
              <div style={{ fontSize: 'max(0.75rem, 11px)', color: 'var(--color-slate-600)' }}>
                Add your Service & Department Type in Service List below.
              </div>
            </div>
            <Button
              onClick={() => {
                setEditingService(null)
                setShowAddModal(true)
              }}
            >
              ＋ Add Service
            </Button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              padding: '0.65rem 0.85rem',
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--color-slate-300)',
              boxShadow: '0 1px 2px rgba(15, 27, 45, 0.04)',
            }}
          >
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                backgroundColor: '#155e75',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: 'max(0.875rem, 11px)',
                flexShrink: 0,
              }}
            >
              2
            </div>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 'max(0.85rem, 11px)',
                  fontWeight: 700,
                  color: '#155e75',
                }}
              >
                Step 2: Create Department Login
              </div>
              <div style={{ fontSize: 'max(0.75rem, 11px)', color: 'var(--color-slate-600)' }}>
                Opens automatically after Step 1 (with Head role selected).
              </div>
            </div>
            {onCreateDepartmentForService ? (
              <Button
                variant="secondary"
                onClick={() =>
                  onCreateDepartmentForService(services[0] ?? (null as never))
                }
              >
                Step 2: Create Login ➔
              </Button>
            ) : null}
          </div>
        </div>
      )}

      <div className={onlyServiceList ? 'svc-main-card admin-service-workspace' : 'svc-main-card'}>
        {onlyServiceList && <h1 className="sr-only">Service List</h1>}

        {onlyServiceList && !showPlans && (
          <div className="service-admin-metrics" role="group" aria-label="Filter by service status">
            <button
              type="button"
              className="service-admin-metric"
              aria-pressed={serviceStatusFilter === 'ALL'}
              onClick={() => setServiceStatusFilter('ALL')}
              title="Show all services"
            >
              <span className="service-admin-metric-label">All services</span>
              <strong>{services.length}</strong>
              <span className="service-admin-metric-icon" aria-hidden="true"><Layers3 /></span>
            </button>
            <button
              type="button"
              className="service-admin-metric"
              aria-pressed={serviceStatusFilter === 'ACTIVE'}
              onClick={() =>
                setServiceStatusFilter(
                  serviceStatusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE',
                )
              }
              title="Filter active services"
            >
              <span className="service-admin-metric-label">Active</span>
              <strong>{activeCount}</strong>
              <span className="service-admin-metric-icon is-positive" aria-hidden="true"><CircleCheck /></span>
            </button>
            <button
              type="button"
              className="service-admin-metric"
              aria-pressed={serviceStatusFilter === 'INACTIVE'}
              onClick={() =>
                setServiceStatusFilter(
                  serviceStatusFilter === 'INACTIVE' ? 'ALL' : 'INACTIVE',
                )
              }
              title="Filter inactive services"
            >
              <span className="service-admin-metric-label">Inactive</span>
              <strong>{inactiveCount}</strong>
              <span className="service-admin-metric-icon is-neutral" aria-hidden="true"><Pause /></span>
            </button>
          </div>
        )}

        <div className="svc-toolbar">
          <div
            className={onlyServiceList ? 'svc-toolbar-left' : undefined}
            style={onlyServiceList ? undefined : { display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 320px', minWidth: '260px' }}
          >
            {!onlyServiceList && (
              <h1 className="svc-page-title">
                {showPlans ? 'Plans Management' : 'Services Management (Service List)'}
              </h1>
            )}

            {(!showPlans || onlyServiceList) && (
              <div className="svc-search-wrapper">
                <Search className="svc-search-icon" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search services"
                  placeholder="Search services..."
                  className="svc-search-input"
                />
              </div>
            )}
          </div>

          {/* Right Toolbar Controls */}
          <div className="svc-toolbar-right">
            {onlyServiceList ? (
              <>
                <button
                  type="button"
                  className="svc-add-btn"
                  onClick={() => {
                    setEditingService(null)
                    setShowAddModal(true)
                  }}
                >
                  <Plus style={{ width: '16px', height: '16px' }} />
                  <span>Add Service</span>
                </button>

                <button
                  type="button"
                  className="svc-export-btn"
                  onClick={handleExportCsv}
                  title="Export CSV"
                >
                  <Download style={{ width: '15px', height: '15px', color: 'var(--color-slate-500)' }} />
                  <span>Export</span>
                </button>

                <button
                  type="button"
                  className="svc-refresh-btn"
                  onClick={() => servicesQuery.refetch()}
                  title="Refresh services"
                  disabled={servicesQuery.isFetching}
                >
                  <RotateCw
                    style={{ width: '15px', height: '15px', color: 'var(--color-slate-600)' }}
                    className={servicesQuery.isFetching ? 'animate-spin' : ''}
                  />
                </button>
              </>
            ) : !showPlans ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setIsTimelineModalOpen(true)
                    setTimelineTab('set')
                  }}
                  style={{ position: 'relative' }}
                >
                  ⏱ Timelines & Approvals
                  {(pendingTimelineQuery.data ?? []).length > 0 && (
                    <span
                      style={{
                        marginLeft: '6px',
                        background: '#4338ca',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '10px',
                      }}
                    >
                      {(pendingTimelineQuery.data ?? []).length}
                    </span>
                  )}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setShowPlans(true)}
                >
                  💳 Plans
                </Button>
                <Button
                  onClick={() => {
                    setEditingService(null)
                    setShowAddModal(true)
                  }}
                >
                  <span>＋</span> Add Service (Step 1)
                </Button>
                {onCreateDepartmentForService ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      onCreateDepartmentForService(
                        services[0] ?? (null as never),
                      )
                    }
                  >
                    <span>🏢</span> Step 2: Create Department Login
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={handleExportCsv}>
                  ⬇ Export
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setShowPlans(false)}
                >
                  ⚙ Services
                </Button>
                <Button onClick={openAddPlanModal}>
                  <span>＋</span> Add Plan
                </Button>
              </>
            )}
          </div>
        </div>

        <div
          style={{
            ...refreshingStyle(showPlans && !onlyServiceList ? plansQuery : servicesQuery),
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
        {!showPlans ? (
          <>
            {!onlyServiceList && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  marginBottom: '1.25rem',
                  flexWrap: 'wrap',
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    flex: '1 1 280px',
                    maxWidth: '380px',
                  }}
                >
                  <Search
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: '16px',
                      height: '16px',
                      color: 'var(--color-slate-400)',
                      pointerEvents: 'none',
                    }}
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search services..."
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.85rem 0.55rem 2.25rem',
                      borderRadius: '10px',
                      border: '1px solid var(--color-slate-200)',
                      backgroundColor: 'var(--color-slate-50)',
                      fontSize: 'max(0.85rem, 11px)',
                      color: 'var(--color-slate-900)',
                      outline: 'none',
                      transition: 'all 0.2s ease',
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.backgroundColor = '#ffffff'
                      e.currentTarget.style.borderColor = '#6366f1'
                      e.currentTarget.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.12)'
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.backgroundColor = 'var(--color-slate-50)'
                      e.currentTarget.style.borderColor = 'var(--color-slate-200)'
                      e.currentTarget.style.boxShadow = 'none'
                    }}
                  />
                </div>

                <span
                  style={{
                    fontSize: 'max(0.8125rem, 11px)',
                    color: 'var(--color-slate-500)',
                    backgroundColor: 'var(--color-slate-100)',
                    padding: '0.35rem 0.75rem',
                    borderRadius: '20px',
                    fontWeight: 500,
                    border: '1px solid var(--color-slate-200)',
                  }}
                >
                  Showing <strong style={{ color: 'var(--color-slate-900)' }}>{filteredServices.length}</strong> of{' '}
                  <strong style={{ color: 'var(--color-slate-900)' }}>{services.length}</strong> services
                </span>
              </div>
            )}

            {onlyServiceList && !servicesQuery.isLoading && !servicesQuery.isError && (
              <p className="service-admin-results" aria-live="polite">
                Showing {filteredServices.length} of {services.length} services
              </p>
            )}

            {servicesQuery.isLoading ? (
              <div
                style={{
                  padding: '2rem',
                  textAlign: 'center',
                  color: 'var(--color-slate-500)',
                }}
              >
                Loading services...
              </div>
            ) : servicesQuery.isError ? (
              <div
                style={{
                  padding: '1.25rem',
                  borderRadius: '8px',
                  backgroundColor: '#eef0fd',
                  color: '#3730a3',
                  fontSize: 'max(0.875rem, 11px)',
                }}
              >
                Failed to load services: {servicesQuery.error.message}
              </div>
            ) : (
              <div
                className="svc-table-container"
                tabIndex={onlyServiceList ? 0 : undefined}
                role={onlyServiceList ? 'region' : undefined}
                aria-label={onlyServiceList ? 'Service list' : undefined}
              >
                <table className="svc-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>#</th>
                      <th>Service type</th>
                      <th>Department type</th>
                      <th>Status</th>
                      <th>Created at</th>
                      <th style={{ textAlign: 'right', minWidth: '100px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredServices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          style={{
                            textAlign: 'center',
                            padding: '2.5rem 1rem',
                            color: 'var(--services-muted, var(--color-slate-500))',
                          }}
                        >
                          {search
                            ? 'No services match your search'
                            : 'No services found. Click "+ Add Service" to create one.'}
                        </td>
                      </tr>
                    ) : (
                      filteredServices.map((service, index) => (
                        <tr
                          key={service.id}
                          style={{
                            borderBottom: '1px solid var(--color-slate-100)',
                            transition: 'background-color 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = 'var(--services-tint, #fafbff)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent'
                          }}
                        >
                          <td style={{ padding: '0.85rem 1rem', fontSize: 'max(0.8125rem, 11px)', color: 'var(--services-muted, var(--color-slate-500))', fontWeight: 600 }}>
                            {index + 1}
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div className={onlyServiceList ? 'service-admin-identity' : undefined}>
                              {onlyServiceList && (
                                <span className="service-admin-metric-icon" aria-hidden="true"><Layers3 /></span>
                              )}
                              <div>
                                <div style={{ fontWeight: 700, color: 'var(--services-ink, var(--color-slate-900))', fontSize: 'max(0.875rem, 11px)', letterSpacing: '-0.01em' }}>
                                  {service.serviceType.replace(/_/g, ' ')}
                                </div>
                                <div style={{ marginTop: '2px' }}>
                                  <span
                                    style={{
                                      fontSize: 'max(0.6875rem, 11px)',
                                      color: 'var(--services-muted, var(--color-slate-500))',
                                      background: 'var(--services-tint, var(--color-slate-100))',
                                      padding: '1px 6px',
                                      borderRadius: '4px',
                                      fontFamily: 'var(--font-mono)',
                                      fontWeight: 500,
                                    }}
                                  >
                                    {service.serviceType}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '0.25rem 0.65rem',
                                borderRadius: '6px',
                                background: 'var(--services-tint, var(--color-slate-50))',
                                color: 'var(--services-ink, var(--color-slate-700))',
                                border: '1px solid var(--color-slate-200)',
                                fontSize: 'max(0.75rem, 11px)',
                                fontWeight: 600,
                                letterSpacing: '0.02em',
                              }}
                            >
                              {service.departmentType}
                            </span>
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '0.25rem 0.65rem',
                                borderRadius: '9999px',
                                fontSize: 'max(0.75rem, 11px)',
                                fontWeight: 600,
                                background: service.isServiceActive ? '#e6f4f7' : '#eef0fd',
                                color: service.isServiceActive ? '#0e7490' : '#4338ca',
                                border: `1px solid ${service.isServiceActive ? '#a5d8e3' : '#c7cbf6'}`,
                              }}
                            >
                              <span
                                style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  background: service.isServiceActive ? '#0e7490' : '#4338ca',
                                  boxShadow: service.isServiceActive ? '0 0 6px #0e7490' : 'none',
                                }}
                              />
                              {service.isServiceActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td style={{ padding: '0.85rem 1rem', fontSize: 'max(0.8125rem, 11px)', color: 'var(--services-muted, var(--color-slate-600))' }}>
                            {service.createdAt
                              ? new Date(service.createdAt).toLocaleDateString()
                              : '—'}
                          </td>
                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                            <div
                              className="action-group"
                              style={{
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: '8px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {onCreateDepartmentForService && !onlyServiceList ? (
                                <button
                                  type="button"
                                  title="Step 2: Create Department Head for this Service"
                                  onClick={() =>
                                    onCreateDepartmentForService(service)
                                  }
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    padding: '0.25rem 0.6rem',
                                    fontSize: 'max(0.75rem, 11px)',
                                    fontWeight: 600,
                                    color: 'var(--color-blue-700)',
                                    backgroundColor: 'var(--color-blue-50)',
                                    border: '1px solid var(--color-blue-200)',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                  }}
                                >
                                  + Create Dept
                                </button>
                              ) : null}

                              {/* Left icon: Edit */}
                              <button
                                type="button"
                                title="Edit service"
                                onClick={() => setEditingService(service)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--color-slate-200)',
                                  backgroundColor: 'var(--services-surface, #ffffff)',
                                  color: 'var(--services-muted, var(--color-slate-600))',
                                  cursor: 'pointer',
                                  boxShadow: '0 1px 2px rgba(15, 27, 45, 0.04)',
                                  transition: 'all 0.18s cubic-bezier(0.4, 0, 0.2, 1)',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = 'var(--services-accent-soft, #eef2ff)'
                                  e.currentTarget.style.borderColor = '#c7d2fe'
                                  e.currentTarget.style.color = 'var(--services-accent-text, #4f46e5)'
                                  e.currentTarget.style.transform = 'translateY(-1px)'
                                  e.currentTarget.style.boxShadow = '0 2px 5px rgba(79, 70, 229, 0.12)'
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = 'var(--services-surface, #ffffff)'
                                  e.currentTarget.style.borderColor = 'var(--color-slate-200)'
                                  e.currentTarget.style.color = 'var(--services-muted, var(--color-slate-600))'
                                  e.currentTarget.style.transform = 'translateY(0)'
                                  e.currentTarget.style.boxShadow = '0 1px 2px rgba(15, 27, 45, 0.04)'
                                }}
                              >
                                <Pencil style={{ width: '14px', height: '14px' }} />
                              </button>

                              {/* Right icon: Delete */}
                              <button
                                type="button"
                                title="Delete service"
                                disabled={deletingId === service.id}
                                onClick={() => handleDeleteService(service)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--color-slate-200)',
                                  backgroundColor: 'var(--services-surface, #ffffff)',
                                  color: 'var(--services-muted, var(--color-slate-500))',
                                  cursor: deletingId === service.id ? 'not-allowed' : 'pointer',
                                  opacity: deletingId === service.id ? 0.5 : 1,
                                  boxShadow: '0 1px 2px rgba(15, 27, 45, 0.04)',
                                  transition: 'all 0.18s cubic-bezier(0.4, 0, 0.2, 1)',
                                }}
                                onMouseEnter={(e) => {
                                  if (deletingId === service.id) return
                                  e.currentTarget.style.backgroundColor = 'var(--services-accent-soft, #eef0fd)'
                                  e.currentTarget.style.borderColor = '#c7cbf6'
                                  e.currentTarget.style.color = 'var(--services-accent-text, #4338ca)'
                                  e.currentTarget.style.transform = 'translateY(-1px)'
                                  e.currentTarget.style.boxShadow = '0 2px 5px rgba(67, 56, 202, 0.12)'
                                }}
                                onMouseLeave={(e) => {
                                  if (deletingId === service.id) return
                                  e.currentTarget.style.backgroundColor = 'var(--services-surface, #ffffff)'
                                  e.currentTarget.style.borderColor = 'var(--color-slate-200)'
                                  e.currentTarget.style.color = 'var(--services-muted, var(--color-slate-500))'
                                  e.currentTarget.style.transform = 'translateY(0)'
                                  e.currentTarget.style.boxShadow = '0 1px 2px rgba(15, 27, 45, 0.04)'
                                }}
                              >
                                <Trash2 style={{ width: '14px', height: '14px' }} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          /* PLANS TABLE VIEW */
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                marginBottom: '1rem',
                flexWrap: 'wrap',
              }}
            >
              <input
                type="search"
                value={planSearch}
                onChange={(e) => {
                  setPlanSearch(e.target.value)
                  setPlanPage(0)
                }}
                placeholder="Search plans..."
                style={{
                  flex: '1 1 280px',
                  maxWidth: '420px',
                  padding: '0.55rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid var(--color-slate-300)',
                  fontSize: 'max(0.875rem, 11px)',
                }}
              />
            </div>

            {plansQuery.isLoading ? (
              <div
                style={{
                  padding: '2rem',
                  textAlign: 'center',
                  color: 'var(--color-slate-500)',
                }}
              >
                Loading plans...
              </div>
            ) : plansQuery.isError ? (
              <div
                style={{
                  padding: '1.25rem',
                  borderRadius: '8px',
                  backgroundColor: '#eef0fd',
                  color: '#3730a3',
                  fontSize: 'max(0.875rem, 11px)',
                }}
              >
                Error loading plans: {plansQuery.error.message}
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Plan</th>
                      <th>Department Types</th>
                      <th>Subservices</th>
                      <th>Updated At</th>
                      <th>Created At</th>
                      <th className="align-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plans.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          style={{
                            textAlign: 'center',
                            padding: '2rem',
                            color: 'var(--color-slate-500)',
                          }}
                        >
                          {planSearch
                            ? 'No plans match your search'
                            : 'No plans found'}
                        </td>
                      </tr>
                    ) : (
                      plans.map((plan, index) => {
                        const isExpanded = expandedPlans.has(plan.planTypeId)
                        const depts = plan.departmentTypes ?? []
                        const shownDepts = isExpanded
                          ? depts
                          : depts.slice(0, 2)

                        return (
                          <tr key={plan.planTypeId}>
                            <td>
                              {planPage * planPageSize + index + 1}
                            </td>
                            <td>
                              <strong>{plan.planName}</strong>
                              {(plan.amount != null ||
                                plan.durationMonths != null) && (
                                <div
                                  style={{
                                    fontSize: 'max(0.75rem, 11px)',
                                    color: 'var(--color-slate-500)',
                                  }}
                                >
                                  {plan.amount != null &&
                                    `₹${Number(plan.amount).toLocaleString('en-IN')}`}
                                  {plan.amount != null &&
                                    Number(plan.additionalAmount) > 0 &&
                                    ` + ₹${Number(plan.additionalAmount).toLocaleString('en-IN')} additional`}
                                  {plan.amount != null &&
                                    plan.durationMonths != null &&
                                    ' · '}
                                  {plan.durationMonths != null &&
                                    `${plan.durationMonths} month${
                                      Number(plan.durationMonths) === 1
                                        ? ''
                                        : 's'
                                    }`}
                                </div>
                              )}
                              {plan.featureList && plan.featureList.length > 0 && (
                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '0.25rem',
                                    marginTop: '0.35rem',
                                  }}
                                >
                                  {plan.featureList.slice(0, 2).map((feat, fIdx) => (
                                    <span
                                      key={fIdx}
                                      style={{
                                        fontSize: 'max(0.7rem, 11px)',
                                        background: '#e6f4f7',
                                        color: '#155e75',
                                        border: '1px solid #a5d8e3',
                                        borderRadius: '4px',
                                        padding: '0.1rem 0.35rem',
                                      }}
                                    >
                                      {feat}
                                    </span>
                                  ))}
                                  {plan.featureList.length > 2 && (
                                    <span
                                      style={{
                                        fontSize: 'max(0.7rem, 11px)',
                                        color: 'var(--color-slate-400)',
                                        alignSelf: 'center',
                                      }}
                                    >
                                      +{plan.featureList.length - 2} more
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td>
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '0.35rem',
                                }}
                              >
                                {shownDepts.map((dept) => (
                                  <span
                                    key={dept}
                                    className="dept-type-badge"
                                  >
                                    {dept.replace(/_/g, ' ')}
                                  </span>
                                ))}
                                {depts.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPlans((prev) => {
                                        const next = new Set(prev)
                                        if (next.has(plan.planTypeId)) {
                                          next.delete(plan.planTypeId)
                                        } else {
                                          next.add(plan.planTypeId)
                                        }
                                        return next
                                      })
                                    }
                                    style={{
                                      fontSize: 'max(0.75rem, 11px)',
                                      color: 'var(--color-blue-600)',
                                      background: 'none',
                                      border: 'none',
                                      cursor: 'pointer',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {isExpanded
                                      ? 'Show Less'
                                      : `+${depts.length - 2} More`}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPlanForSubservices(plan)
                                  setIsAddSubservicesOpen(false)
                                }}
                                style={{
                                  padding: '0.25rem 0.6rem',
                                  fontSize: 'max(0.75rem, 11px)',
                                  fontWeight: 600,
                                  borderRadius: '6px',
                                  backgroundColor: 'var(--color-blue-100)',
                                  color: 'var(--color-blue-700)',
                                  border: '1px solid var(--color-blue-300)',
                                  cursor: 'pointer',
                                }}
                              >
                                👁 View Subservices
                              </button>
                            </td>
                            <td>
                              {plan.updatedAt
                                ? new Date(plan.updatedAt).toLocaleDateString()
                                : '—'}
                            </td>
                            <td>
                              {plan.createdAt
                                ? new Date(plan.createdAt).toLocaleDateString()
                                : '—'}
                            </td>
                            <td className="align-right">
                              <div
                                className="action-group"
                                style={{
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'flex-end',
                                  gap: '8px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <button
                                  type="button"
                                  title="Edit plan"
                                  onClick={() => openEditPlanModal(plan)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--color-slate-200)',
                                    backgroundColor: '#ffffff',
                                    color: 'var(--color-slate-600)',
                                    cursor: 'pointer',
                                    transition: 'all 0.18s ease',
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.backgroundColor = '#eef2ff'
                                    e.currentTarget.style.borderColor = '#c7d2fe'
                                    e.currentTarget.style.color = '#4f46e5'
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.backgroundColor = '#ffffff'
                                    e.currentTarget.style.borderColor = 'var(--color-slate-200)'
                                    e.currentTarget.style.color = 'var(--color-slate-600)'
                                  }}
                                >
                                  <Pencil style={{ width: '14px', height: '14px' }} />
                                </button>
                                <button
                                  type="button"
                                  title={
                                    plan.enabled !== false
                                      ? 'Deactivate plan'
                                      : 'Activate plan'
                                  }
                                  onClick={() => handleTogglePlanActive(plan)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--color-slate-200)',
                                    backgroundColor: '#ffffff',
                                    color: 'var(--color-slate-600)',
                                    cursor: 'pointer',
                                    transition: 'all 0.18s ease',
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.backgroundColor = 'var(--color-slate-100)'
                                    e.currentTarget.style.borderColor = 'var(--color-slate-300)'
                                    e.currentTarget.style.color = 'var(--color-slate-900)'
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.backgroundColor = '#ffffff'
                                    e.currentTarget.style.borderColor = 'var(--color-slate-200)'
                                    e.currentTarget.style.color = 'var(--color-slate-600)'
                                  }}
                                >
                                  {plan.enabled !== false ? (
                                    <Pause style={{ width: '13px', height: '13px' }} />
                                  ) : (
                                    <Play style={{ width: '13px', height: '13px' }} />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  title="Delete plan"
                                  onClick={() => handleDeletePlan(plan)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--color-slate-200)',
                                    backgroundColor: '#ffffff',
                                    color: 'var(--color-slate-500)',
                                    cursor: 'pointer',
                                    transition: 'all 0.18s ease',
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.backgroundColor = '#eef0fd'
                                    e.currentTarget.style.borderColor = '#c7cbf6'
                                    e.currentTarget.style.color = '#4338ca'
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.backgroundColor = '#ffffff'
                                    e.currentTarget.style.borderColor = 'var(--color-slate-200)'
                                    e.currentTarget.style.color = 'var(--color-slate-500)'
                                  }}
                                >
                                  <Trash2 style={{ width: '14px', height: '14px' }} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>

                {plansQuery.data && plansQuery.data.totalPage > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: '1rem',
                    }}
                  >
                    <span style={{ fontSize: 'max(0.8rem, 11px)', color: 'var(--color-slate-500)' }}>
                      Page {planPage + 1} of {plansQuery.data.totalPage} (
                      {plansQuery.data.totalElements} plans)
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button
                        variant="secondary"
                        disabled={planPage === 0}
                        onClick={() => setPlanPage((p) => Math.max(0, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={planPage + 1 >= plansQuery.data.totalPage}
                        onClick={() => setPlanPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                      <select
                        value={planPageSize}
                        onChange={(e) => {
                          setPlanPageSize(Number(e.target.value))
                          setPlanPage(0)
                        }}
                        style={{
                          padding: '0.35rem 0.5rem',
                          borderRadius: '6px',
                          border: '1px solid var(--color-slate-300)',
                        }}
                      >
                        <option value={10}>10 / page</option>
                        <option value={25}>25 / page</option>
                        <option value={50}>50 / page</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        </div>
      </div>

      {/* Add / Edit Service Modal */}
      <AddAdminServiceModal
        open={showAddModal || Boolean(editingService)}
        editingService={editingService}
        onClose={() => {
          setShowAddModal(false)
          setEditingService(null)
        }}
        onCreated={(createdService) => {
          const wasEditing = Boolean(editingService)
          setShowAddModal(false)
          setEditingService(null)
          if (!wasEditing && onCreateDepartmentForService) {
            onCreateDepartmentForService(createdService)
          }
        }}
      />

      {/* Add / Edit Plan Modal */}
      <Modal
        open={isAddPlanOpen}
        onClose={() => {
          setIsAddPlanOpen(false)
          setEditingPlan(null)
        }}
        size="md"
        title={editingPlan ? 'Edit Plan' : 'Add New Plan'}
        description={
          editingPlan
            ? 'Update the plan details and department types.'
            : 'Create a new plan with selected department types.'
        }
      >
        <form
          onSubmit={handleSavePlan}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
        >
          <label style={{ fontSize: 'max(0.85rem, 11px)', fontWeight: 600 }}>
            Plan Name *
            <input
              type="text"
              required
              value={planForm.name}
              onChange={(e) =>
                setPlanForm({ ...planForm, name: e.target.value })
              }
              placeholder="Enter plan name"
              style={{
                width: '100%',
                marginTop: '0.25rem',
                padding: '0.55rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--color-slate-300)',
              }}
            />
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: '0.65rem',
            }}
          >
            <label style={{ fontSize: 'max(0.8rem, 11px)', fontWeight: 600 }}>
              Amount (₹)
              <input
                type="number"
                min={0}
                value={planForm.amount}
                onChange={(e) =>
                  setPlanForm({ ...planForm, amount: e.target.value })
                }
                placeholder="e.g. 6900"
                style={{
                  width: '100%',
                  marginTop: '0.25rem',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid var(--color-slate-300)',
                }}
              />
            </label>
            <label style={{ fontSize: 'max(0.8rem, 11px)', fontWeight: 600 }}>
              Additional (₹)
              <input
                type="number"
                min={0}
                value={planForm.additionalAmount}
                onChange={(e) =>
                  setPlanForm({
                    ...planForm,
                    additionalAmount: e.target.value,
                  })
                }
                placeholder="Optional"
                style={{
                  width: '100%',
                  marginTop: '0.25rem',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid var(--color-slate-300)',
                }}
              />
            </label>
            <label style={{ fontSize: 'max(0.8rem, 11px)', fontWeight: 600 }}>
              Duration (months)
              <input
                type="number"
                min={1}
                max={60}
                value={planForm.durationMonths}
                onChange={(e) =>
                  setPlanForm({ ...planForm, durationMonths: e.target.value })
                }
                placeholder="e.g. 15"
                style={{
                  width: '100%',
                  marginTop: '0.25rem',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid var(--color-slate-300)',
                }}
              />
            </label>
          </div>

          <div>
            <span
              style={{
                display: 'block',
                fontSize: 'max(0.85rem, 11px)',
                fontWeight: 600,
                marginBottom: '0.25rem',
              }}
            >
              Department Types *
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <select
                value={selectedDeptForPlan}
                onChange={(e) => setSelectedDeptForPlan(e.target.value)}
                style={{
                  flex: 1,
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--color-slate-300)',
                }}
              >
                <option value="">Select department type</option>
                {availableDepartmentTypes.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="secondary"
                disabled={
                  !selectedDeptForPlan ||
                  planForm.departmentTypes.includes(selectedDeptForPlan)
                }
                onClick={() => {
                  if (
                    selectedDeptForPlan &&
                    !planForm.departmentTypes.includes(selectedDeptForPlan)
                  ) {
                    setPlanForm({
                      ...planForm,
                      departmentTypes: [
                        ...planForm.departmentTypes,
                        selectedDeptForPlan,
                      ],
                    })
                    setSelectedDeptForPlan('')
                  }
                }}
              >
                + Add
              </Button>
            </div>

            {planForm.departmentTypes.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.35rem',
                  marginTop: '0.5rem',
                }}
              >
                {planForm.departmentTypes.map((dept) => (
                  <span
                    key={dept}
                    className="dept-type-badge"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    {dept.replace(/_/g, ' ')}
                    <button
                      type="button"
                      onClick={() =>
                        setPlanForm({
                          ...planForm,
                          departmentTypes: planForm.departmentTypes.filter(
                            (d) => d !== dept,
                          ),
                        })
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#4338ca',
                        fontWeight: 700,
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="form-group">
            <label>Feature List</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                placeholder="Enter plan feature (e.g. 24/7 Support, Free SSL)"
                value={featureInput}
                onChange={(e) => setFeatureInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddFeature()
                  }
                }}
                style={{
                  flex: 1,
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--color-slate-300)',
                }}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={
                  !featureInput.trim() ||
                  planForm.featureList.includes(featureInput.trim())
                }
                onClick={handleAddFeature}
              >
                + Add
              </Button>
            </div>

            {planForm.featureList.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.35rem',
                  marginTop: '0.5rem',
                }}
              >
                {planForm.featureList.map((feat) => (
                  <span
                    key={feat}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.25rem 0.5rem',
                      background: '#e6f4f7',
                      color: '#155e75',
                      border: '1px solid #a5d8e3',
                      borderRadius: '6px',
                      fontSize: 'max(0.75rem, 11px)',
                      fontWeight: 500,
                    }}
                  >
                    {feat}
                    <button
                      type="button"
                      onClick={() => handleRemoveFeature(feat)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#4338ca',
                        fontWeight: 700,
                        marginLeft: '0.2rem',
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="modal-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsAddPlanOpen(false)
                setEditingPlan(null)
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                managePlanMutation.isPending ||
                !planForm.name.trim() ||
                planForm.departmentTypes.length === 0
              }
            >
              {managePlanMutation.isPending
                ? 'Saving...'
                : editingPlan
                  ? 'Update Plan'
                  : 'Add Plan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View / Add Subservices Modal */}
      <Modal
        open={Boolean(selectedPlanForSubservices)}
        onClose={() => {
          setSelectedPlanForSubservices(null)
          setIsAddSubservicesOpen(false)
          setSelectedSubserviceIds([])
        }}
        size="lg"
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            {isAddSubservicesOpen
              ? 'Add Services to Plan'
              : 'Associated Services'}
            {isAddSubservicesOpen ? (
              <RefreshButton
                onRefresh={() => allAvailableSubservicesQuery.refetch()}
                isRefreshing={allAvailableSubservicesQuery.isFetching}
                label="available services"
              />
            ) : (
              <RefreshButton
                onRefresh={() => planSubservicesQuery.refetch()}
                isRefreshing={planSubservicesQuery.isFetching}
                label="associated services"
              />
            )}
          </span>
        }
        description={
          selectedPlanForSubservices
            ? `Services associated with "${selectedPlanForSubservices.planName}"`
            : ''
        }
      >
        {!isAddSubservicesOpen ? (
          <div style={refreshingStyle(planSubservicesQuery)}>
            {planSubservicesQuery.isLoading ? (
              <div style={{ padding: '1.5rem', textAlign: 'center' }}>
                Loading associated services...
              </div>
            ) : (planSubservicesQuery.data ?? []).length === 0 ? (
              <div
                style={{
                  padding: '1.5rem',
                  textAlign: 'center',
                  color: 'var(--color-slate-500)',
                }}
              >
                No services associated with this plan yet.
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  maxHeight: '340px',
                  overflowY: 'auto',
                }}
              >
                {(planSubservicesQuery.data ?? []).map((srv, idx) => (
                  <div
                    key={srv.departmentServiceId || idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid var(--color-slate-200)',
                    }}
                  >
                    <div>
                      <strong>{srv.departmentServiceName}</strong>
                      <div style={{ fontSize: 'max(0.75rem, 11px)', color: 'var(--color-slate-500)' }}>
                        {srv.departmentType || 'No department'}
                      </div>
                    </div>
                    <span className="dept-type-badge">Associated</span>
                  </div>
                ))}
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: '1rem' }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectedPlanForSubservices(null)}
              >
                Close
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setSelectedSubserviceIds([])
                  setIsAddSubservicesOpen(true)
                }}
              >
                + Add Services
              </Button>
            </div>
          </div>
        ) : (
          <div style={refreshingStyle(allAvailableSubservicesQuery)}>
            {allAvailableSubservicesQuery.isLoading ? (
              <div style={{ padding: '1.5rem', textAlign: 'center' }}>
                Loading available services...
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  maxHeight: '340px',
                  overflowY: 'auto',
                }}
              >
                {(allAvailableSubservicesQuery.data ?? []).map((srv) => {
                  const checked = selectedSubserviceIds.includes(
                    srv.departmentServiceId,
                  )
                  return (
                    <label
                      key={srv.departmentServiceId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem',
                        padding: '0.6rem 0.85rem',
                        borderRadius: '8px',
                        border: checked
                          ? '1px solid var(--color-blue-600)'
                          : '1px solid var(--color-slate-200)',
                        backgroundColor: checked ? 'var(--color-blue-50)' : '#fff',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedSubserviceIds((prev) =>
                            prev.includes(srv.departmentServiceId)
                              ? prev.filter(
                                  (id) => id !== srv.departmentServiceId,
                                )
                              : [...prev, srv.departmentServiceId],
                          )
                        }
                      />
                      <div>
                        <strong>{srv.departmentServiceName}</strong>
                        <div style={{ fontSize: 'max(0.75rem, 11px)', color: 'var(--color-slate-500)' }}>
                          Department: {srv.departmentType || 'None'}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: '1rem' }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddSubservicesOpen(false)}
              >
                Back
              </Button>
              <Button
                type="button"
                disabled={
                  selectedSubserviceIds.length === 0 ||
                  addSubservicesMutation.isPending
                }
                onClick={() => {
                  if (!selectedPlanForSubservices?.planTypeId) return
                  addSubservicesMutation.mutate({
                    planId: selectedPlanForSubservices.planTypeId,
                    serviceIds: selectedSubserviceIds,
                  })
                }}
              >
                {addSubservicesMutation.isPending
                  ? 'Adding...'
                  : `Add ${selectedSubserviceIds.length} Service(s)`}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Service Timelines Management Modal */}
      <Modal
        open={isTimelineModalOpen}
        onClose={() => setIsTimelineModalOpen(false)}
        size="lg"
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            ⏱ Service Timelines Management
            {/* Reloads only the active tab's list. */}
            {timelineTab === 'set' ? (
              <RefreshButton
                onRefresh={() => adminFlowsQuery.refetch()}
                isRefreshing={adminFlowsQuery.isFetching}
                label="service timelines"
              />
            ) : (
              <RefreshButton
                onRefresh={() => pendingTimelineQuery.refetch()}
                isRefreshing={pendingTimelineQuery.isFetching}
                label="pending approvals"
              />
            )}
          </span>
        }
        description="SuperAdmin direct control: Set or update turnaround timeline (in days) for any department service, or review pending approval requests."
      >
        {/* Tab switchers */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            borderBottom: '1px solid var(--color-slate-200)',
            marginBottom: '1.25rem',
            paddingBottom: '0.75rem',
          }}
        >
          <button
            type="button"
            onClick={() => setTimelineTab('set')}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: 'max(0.875rem, 11px)',
              border: 'none',
              cursor: 'pointer',
              backgroundColor: timelineTab === 'set' ? 'var(--color-blue-600)' : 'var(--color-slate-100)',
              color: timelineTab === 'set' ? '#ffffff' : 'var(--color-slate-600)',
              transition: 'all 0.15s ease',
            }}
          >
            ⚡ Set / Update Any Timeline
          </button>
          <button
            type="button"
            onClick={() => setTimelineTab('pending')}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: 'max(0.875rem, 11px)',
              border: 'none',
              cursor: 'pointer',
              backgroundColor:
                timelineTab === 'pending' ? 'var(--color-blue-600)' : 'var(--color-slate-100)',
              color: timelineTab === 'pending' ? '#ffffff' : 'var(--color-slate-600)',
              transition: 'all 0.15s ease',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            📋 Pending Requests
            {(pendingTimelineQuery.data ?? []).length > 0 && (
              <span
                style={{
                  background:
                    timelineTab === 'pending' ? '#ffffff' : '#4338ca',
                  color: timelineTab === 'pending' ? 'var(--color-blue-600)' : '#ffffff',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: '10px',
                }}
              >
                {(pendingTimelineQuery.data ?? []).length}
              </span>
            )}
          </button>
        </div>

        {/* Feedback alert */}
        {timelineFeedback && (
          <div
            style={{
              padding: '0.65rem 1rem',
              borderRadius: '8px',
              marginBottom: '1rem',
              fontSize: 'max(0.875rem, 11px)',
              fontWeight: 500,
              backgroundColor:
                timelineFeedback.type === 'ok' ? '#e6f4f7' : '#eef0fd',
              color: timelineFeedback.type === 'ok' ? '#134e5e' : '#312e81',
              border: `1px solid ${
                timelineFeedback.type === 'ok' ? '#a5d8e3' : '#c7cbf6'
              }`,
            }}
          >
            {timelineFeedback.type === 'ok' ? '✓ ' : '✕ '}
            {timelineFeedback.msg}
          </div>
        )}

        {/* TAB 1: Set / Update Any Timeline */}
        {timelineTab === 'set' && (
          <div style={refreshingStyle(adminFlowsQuery)}>
            <div
              style={{
                backgroundColor: 'var(--color-blue-50)',
                border: '1px solid var(--color-blue-200)',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: 'max(0.8125rem, 11px)',
                color: 'var(--color-blue-700)',
                marginBottom: '1rem',
                lineHeight: 1.5,
              }}
            >
              <strong>⚡ SuperAdmin Authority:</strong> When you set or update a
              timeline here, it is applied and marked as <strong>APPROVED</strong>{' '}
              immediately in the database for that department service. No second approval is needed.
            </div>

            {/* Filter and Search Bar */}
            <div
              style={{
                display: 'flex',
                gap: '0.75rem',
                flexWrap: 'wrap',
                marginBottom: '1rem',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <label
                  style={{
                    fontSize: 'max(0.85rem, 11px)',
                    fontWeight: 600,
                    color: 'var(--color-slate-700)',
                  }}
                >
                  Department:
                </label>
                <select
                  value={timelineDeptFilter}
                  onChange={(e) => setTimelineDeptFilter(e.target.value)}
                  style={{
                    padding: '0.45rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--color-slate-300)',
                    fontSize: 'max(0.875rem, 11px)',
                    background: '#fff',
                  }}
                >
                  <option value="ALL">All Departments</option>
                  {availableDepartmentTypes.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="search"
                value={timelineServiceSearch}
                onChange={(e) => setTimelineServiceSearch(e.target.value)}
                placeholder="Search services by name..."
                style={{
                  flex: '1 1 200px',
                  maxWidth: '320px',
                  padding: '0.45rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--color-slate-300)',
                  fontSize: 'max(0.875rem, 11px)',
                }}
              />
            </div>

            {/* Services Table */}
            {adminFlowsQuery.isLoading ? (
              <div
                style={{
                  padding: '2rem',
                  textAlign: 'center',
                  color: 'var(--color-slate-500)',
                }}
              >
                Loading department services and timelines...
              </div>
            ) : adminFlowsQuery.isError ? (
              <div
                style={{
                  padding: '1rem',
                  borderRadius: '8px',
                  backgroundColor: '#eef0fd',
                  color: '#3730a3',
                  fontSize: 'max(0.875rem, 11px)',
                }}
              >
                Failed to load services:{' '}
                {(adminFlowsQuery.error as Error)?.message}
              </div>
            ) : (() => {
              const q = timelineServiceSearch.trim().toLowerCase()
              const flowsList = (adminFlowsQuery.data ?? []).filter((item) => {
                if (!q) return true
                return (
                  item.departmentServiceName?.toLowerCase().includes(q) ||
                  item.departmentType?.toLowerCase().includes(q)
                )
              })

              if (flowsList.length === 0) {
                return (
                  <div
                    style={{
                      padding: '2rem',
                      textAlign: 'center',
                      color: 'var(--color-slate-500)',
                    }}
                  >
                    No services found for the selected department.
                  </div>
                )
              }

              return (
                <div
                  className="table-wrapper"
                  style={{ maxHeight: '420px', overflowY: 'auto' }}
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Service Name</th>
                        <th>Department</th>
                        <th>Current Timeline</th>
                        <th>Status</th>
                        <th style={{ width: '130px' }}>New TAT (Days)</th>
                        <th className="align-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {flowsList.map((flow) => {
                        const timeline = flow.serviceTimeline?.timeline
                        const currentDays = timeline?.time ?? 0
                        const status = timeline?.updation?.status
                        const inputVal =
                          customDaysMap[flow.departmentServiceId] ??
                          (currentDays > 0 ? currentDays : 3)
                        const isBusy =
                          processingTimelineId === flow.departmentServiceId

                        return (
                          <tr key={flow.departmentServiceId}>
                            <td>
                              <strong>{flow.departmentServiceName}</strong>
                            </td>
                            <td>
                              <span className="dept-type-badge">
                                {flow.departmentType}
                              </span>
                            </td>
                            <td>
                              {currentDays > 0 ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    backgroundColor: 'var(--color-blue-100)',
                                    color: 'var(--color-blue-700)',
                                    fontWeight: 600,
                                    fontSize: 'max(0.8125rem, 11px)',
                                  }}
                                >
                                  ⏱ {currentDays}{' '}
                                  {currentDays === 1 ? 'Day' : 'Days'}
                                </span>
                              ) : (
                                <span
                                  style={{
                                    color: 'var(--color-slate-400)',
                                    fontSize: 'max(0.8125rem, 11px)',
                                  }}
                                >
                                  — Not set
                                </span>
                              )}
                            </td>
                            <td>
                              {status ? (
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    fontSize: 'max(0.75rem, 11px)',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    backgroundColor:
                                      status === 'APPROVED'
                                        ? '#cfe9ef'
                                        : status === 'PENDING'
                                        ? '#dbe7fd'
                                        : '#e0e3fb',
                                    color:
                                      status === 'APPROVED'
                                        ? '#155e75'
                                        : status === 'PENDING'
                                        ? '#1e4fa8'
                                        : '#3730a3',
                                  }}
                                >
                                  {status}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--color-slate-400)' }}>—</span>
                              )}
                            </td>
                            <td>
                              <input
                                type="number"
                                min="1"
                                max="365"
                                value={inputVal}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10)
                                  setCustomDaysMap((prev) => ({
                                    ...prev,
                                    [flow.departmentServiceId]: isNaN(val)
                                      ? 0
                                      : val,
                                  }))
                                }}
                                style={{
                                  width: '85px',
                                  padding: '0.35rem 0.5rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--color-slate-300)',
                                  fontSize: 'max(0.875rem, 11px)',
                                  textAlign: 'center',
                                }}
                              />
                            </td>
                            <td className="align-right">
                              <Button
                                type="button"
                                disabled={isBusy || inputVal < 1}
                                onClick={() =>
                                  handleSetServiceTimeline(
                                    flow.departmentServiceId,
                                    inputVal,
                                    flow.departmentServiceName,
                                  )
                                }
                                style={{
                                  padding: '0.35rem 0.75rem',
                                  fontSize: 'max(0.8125rem, 11px)',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {isBusy ? 'Saving...' : '⚡ Set Timeline'}
                              </Button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            })()}
          </div>
        )}

        {/* TAB 2: Pending Approvals */}
        {timelineTab === 'pending' && (
          <div style={refreshingStyle(pendingTimelineQuery)}>
            {pendingTimelineQuery.isLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center' }}>
                Loading pending timeline requests...
              </div>
            ) : (pendingTimelineQuery.data ?? []).length === 0 ? (
              <div
                style={{
                  padding: '2rem',
                  textAlign: 'center',
                  color: 'var(--color-slate-500)',
                }}
              >
                No pending timeline requests. All timeline update requests have
                been processed.
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Service Name</th>
                      <th>Department</th>
                      <th>Requested By</th>
                      <th>Requested TAT</th>
                      <th className="align-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(pendingTimelineQuery.data ?? []).map((req) => {
                      const updation =
                        req.serviceTimeline?.timeline?.updation ?? {}
                      const isBusy =
                        processingTimelineId === req.departmentServiceId
                      return (
                        <tr key={req.departmentServiceId}>
                          <td>
                            <strong>
                              {req.departmentServiceName || 'N/A'}
                            </strong>
                          </td>
                          <td>
                            <span className="dept-type-badge">
                              {req.departmentType || 'N/A'}
                            </span>
                          </td>
                          <td>{updation.requestBy || 'N/A'}</td>
                          <td>
                            {updation.timetobe != null ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  backgroundColor: '#dbe7fd',
                                  color: '#1e4fa8',
                                  fontWeight: 600,
                                  fontSize: 'max(0.8125rem, 11px)',
                                }}
                              >
                                ⏱ {updation.timetobe} days
                              </span>
                            ) : (
                              'N/A'
                            )}
                          </td>
                          <td className="align-right">
                            <div className="action-group">
                              <Button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setProcessingTimelineId(
                                    req.departmentServiceId,
                                  )
                                  decideTimelineMutation.mutate(
                                    {
                                      serviceId: req.departmentServiceId,
                                      action: 'APPROVE',
                                    },
                                    {
                                      onSuccess: () => {
                                        showTimelineFeedback(
                                          `Request approved for ${
                                            req.departmentServiceName ||
                                            'service'
                                          }.`,
                                          'ok',
                                        )
                                      },
                                      onError: (err: any) => {
                                        showTimelineFeedback(
                                          err?.message || 'Failed to approve.',
                                          'err',
                                        )
                                      },
                                    },
                                  )
                                }}
                              >
                                ✓ Approve
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                disabled={isBusy}
                                onClick={() => {
                                  setProcessingTimelineId(
                                    req.departmentServiceId,
                                  )
                                  decideTimelineMutation.mutate(
                                    {
                                      serviceId: req.departmentServiceId,
                                      action: 'REJECT',
                                    },
                                    {
                                      onSuccess: () => {
                                        showTimelineFeedback(
                                          `Request rejected for ${
                                            req.departmentServiceName ||
                                            'service'
                                          }.`,
                                          'ok',
                                        )
                                      },
                                      onError: (err: any) => {
                                        showTimelineFeedback(
                                          err?.message || 'Failed to reject.',
                                          'err',
                                        )
                                      },
                                    },
                                  )
                                }}
                              >
                                ✕ Reject
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
