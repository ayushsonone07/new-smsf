import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  RotateCw,
  Search,
  Plus,
  Clock,
  Layers3,
  ListChecks,
  Timer,
  Zap,
} from 'lucide-react'
import {
  fetchAdminServiceFlows,
  updateAdminServiceTimeline,
  getAdminServices,
  fetchPendingTimelineRequests,
} from '../../../api/admin-services.api'
import { PageLayout } from '../../../components/layout/PageLayout'
import { LoadingState } from '../../../components/ui/LoadingState'
import { PendingApprovalsModal } from '../components/PendingApprovalsModal'
import { AddAdminServiceModal } from '../../../components/departments/AddAdminServiceModal'
import { FlowBuilderModal } from '../head/components/FlowBuilderModal'
import type { ServiceFlowItem } from '../../../api/service-flow.api'
import './AdminTimelinesPage.css'
import './admin-service-workspace.css'

function formatDeptName(deptType: string): string {
  if (!deptType) return 'General'
  const clean = deptType.replace(/_DEPARTMENT$/i, '')
  if (clean.toUpperCase() === 'SMO') return 'SMO'
  if (clean.toUpperCase() === 'SEO') return 'SEO'
  return clean
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

export function AdminTimelinesPage() {
  const queryClient = useQueryClient()

  const [deptFilter, setDeptFilter] = useState('ALL')
  const [serviceSearch, setServiceSearch] = useState('')
  const [customDaysMap, setCustomDaysMap] = useState<Record<string, number>>({})
  const [processingId, setProcessingId] = useState<string | null>(null)

  // Modals
  const [isApprovalsModalOpen, setIsApprovalsModalOpen] = useState(false)
  const [isAddServiceOpen, setIsAddServiceOpen] = useState(false)
  const [editingFlow, setEditingFlow] = useState<ServiceFlowItem | null>(null)

  const [feedback, setFeedback] = useState<{
    msg: string
    type: 'ok' | 'err'
  } | null>(null)

  const pendingTimelineQuery = useQuery({
    queryKey: ['pending-timeline-requests'],
    queryFn: fetchPendingTimelineRequests,
    staleTime: 60_000,
  })

  const pendingCount = pendingTimelineQuery.data?.length ?? 0

  const servicesQuery = useQuery({
    queryKey: ['admin-services'],
    queryFn: getAdminServices,
    staleTime: 60_000,
  })

  const flowsQuery = useQuery({
    queryKey: ['admin-service-flows', deptFilter],
    queryFn: () =>
      fetchAdminServiceFlows({
        departmentType: deptFilter !== 'ALL' ? deptFilter : undefined,
      }),
    staleTime: 60_000,
  })

  const updateTimelineMutation = useMutation({
    mutationFn: updateAdminServiceTimeline,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-service-flows'] })
      queryClient.invalidateQueries({ queryKey: ['pending-timeline-requests'] })
      queryClient.invalidateQueries({ queryKey: ['service-flows'] })
    },
    onSettled: () => {
      setProcessingId(null)
    },
  })

  const availableDepartmentTypes = useMemo(() => {
    const list = servicesQuery.data ?? []
    return Array.from(new Set(list.map((s) => s.departmentType).filter(Boolean)))
  }, [servicesQuery.data])

  function showFeedback(msg: string, type: 'ok' | 'err' = 'ok') {
    setFeedback({ msg, type })
    setTimeout(() => setFeedback(null), 4000)
  }

  async function handleSetTimeline(
    serviceId: string,
    days: number,
    serviceName?: string,
  ) {
    if (!days || days < 1) {
      showFeedback('Please enter a valid timeline (minimum 1 day).', 'err')
      return
    }
    setProcessingId(serviceId)
    try {
      await updateTimelineMutation.mutateAsync({ serviceId, time: days })
      showFeedback(
        `Timeline for "${serviceName || 'service'}" set to ${days} days and approved!`,
        'ok',
      )
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'Failed to update service timeline.'
      showFeedback(errMsg, 'err')
    }
  }

  const isRefreshing =
    (flowsQuery.isFetching && !flowsQuery.isLoading) ||
    pendingTimelineQuery.isFetching

  const allFlows = flowsQuery.data ?? []

  const flowsList = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase()
    return allFlows.filter((item) => {
      if (!q) return true
      return (
        item.departmentServiceName?.toLowerCase().includes(q) ||
        item.departmentType?.toLowerCase().includes(q)
      )
    })
  }, [allFlows, serviceSearch])

  return (
    <PageLayout>
      <div className="sop-page-container">
        <div className="sop-main-card admin-service-workspace">
          <h1 className="sr-only">SOP &amp; timeline</h1>

          {!flowsQuery.isError && (
            <div className="service-admin-metrics" role="group" aria-label="Summary of matching services">
              <div className="service-admin-metric">
                <span className="service-admin-metric-label">Services shown</span>
                <strong>{flowsQuery.isLoading ? '—' : flowsList.length}</strong>
                <span className="service-admin-metric-icon" aria-hidden="true"><Layers3 /></span>
              </div>
              <div className="service-admin-metric">
                <span className="service-admin-metric-label">SOP configured</span>
                <strong>{flowsQuery.isLoading ? '—' : flowsList.filter((flow) => Object.keys(flow.serviceFlow ?? {}).length > 0).length}</strong>
                <span className="service-admin-metric-icon is-positive" aria-hidden="true"><ListChecks /></span>
              </div>
              <div className="service-admin-metric">
                <span className="service-admin-metric-label">Timelines set</span>
                <strong>{flowsQuery.isLoading ? '—' : flowsList.filter((flow) => (flow.serviceTimeline?.timeline?.time ?? 0) > 0).length}</strong>
                <span className="service-admin-metric-icon is-neutral" aria-hidden="true"><Timer /></span>
              </div>
            </div>
          )}

          <div className="sop-toolbar">
            <div className="sop-toolbar-left">

              {/* Search Input */}
              <div className="sop-search-wrap">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  aria-label="Search services"
                  placeholder="Search services..."
                  className="sop-search-input"
                />
              </div>
            </div>

            <div className="sop-toolbar-right">
              {/* Approvals button if pending count exists */}
              {pendingCount > 0 && (
                <button
                  type="button"
                  className="sop-approvals-pill-btn"
                  onClick={() => setIsApprovalsModalOpen(true)}
                  title={`${pendingCount} Pending Timeline Approvals`}
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Approvals ({pendingCount})</span>
                </button>
              )}

              {/* Department Filter Dropdown */}
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="sop-dept-select"
                aria-label="Filter by department"
                title="Filter by department"
              >
                <option value="ALL">All departments</option>
                {availableDepartmentTypes.map((dt) => (
                  <option key={dt} value={dt}>
                    {formatDeptName(dt)}
                  </option>
                ))}
              </select>

              {/* + Add Service Button */}
              <button
                type="button"
                className="sop-add-service-btn"
                onClick={() => setIsAddServiceOpen(true)}
              >
                <Plus className="w-4 h-4" />
                <span>Add Service</span>
              </button>

              {/* Refresh Button */}
              <button
                type="button"
                className="sop-refresh-btn"
                onClick={() => {
                  flowsQuery.refetch()
                  pendingTimelineQuery.refetch()
                }}
                title="Refresh services"
                disabled={isRefreshing}
              >
                <RotateCw
                  style={{ width: '15px', height: '15px' }}
                  className={isRefreshing ? 'animate-spin' : ''}
                />
              </button>
            </div>
          </div>

          <div className="sop-authority-banner">
            <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Super Admin authority:</strong> timelines you set here are approved immediately — no second approval needed.
            </span>
          </div>

          {/* Toast Feedback */}
          {feedback && (
            <div
              className={`sop-feedback-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
              role={feedback.type === 'ok' ? 'status' : 'alert'}
            >
              <span>{feedback.type === 'ok' ? '✓' : '✕'}</span>
              <span>{feedback.msg}</span>
            </div>
          )}

          {flowsQuery.isLoading ? (
            <LoadingState message="Loading department services and SOP timelines..." />
          ) : flowsQuery.isError ? (
            <div className="sop-empty-state text-red-500">
              Failed to load services: {(flowsQuery.error as Error)?.message}
            </div>
          ) : flowsList.length === 0 ? (
            <div className="sop-empty-state">
              No services found matching your criteria.
            </div>
          ) : (
            <div
              className={`sop-table-wrap transition-opacity duration-200 ${
                isRefreshing ? 'pointer-events-none opacity-60' : ''
              }`}
              tabIndex={0}
              role="region"
              aria-label="Service SOPs and timelines"
              aria-busy={isRefreshing}
            >
              <table className="sop-table">
                <thead>
                  <tr>
                    <th className="sop-th-service">Service</th>
                    <th className="sop-th-dept">Department</th>
                    <th className="sop-th-statuses">SOP statuses</th>
                    <th className="sop-th-tat">Current TAT</th>
                    <th className="sop-th-settat">Set TAT (days)</th>
                    <th className="sop-th-action" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {flowsList.map((flow) => {
                    const timeline = flow.serviceTimeline?.timeline
                    const currentDays = timeline?.time ?? 0
                    const status = timeline?.updation?.status
                    const isApproved = status === 'APPROVED' || currentDays > 0

                    const inputVal =
                      customDaysMap[flow.departmentServiceId] ??
                      (currentDays > 0 ? currentDays : 3)
                    const isBusy = processingId === flow.departmentServiceId

                    // Extract SOP flow step names in order
                    const stepEntries = Object.entries(flow.serviceFlow ?? {})
                      .sort((a, b) => (a[1]?.order ?? 0) - (b[1]?.order ?? 0))
                      .map(([name]) => name)

                    const visibleSteps = stepEntries.slice(0, 3)
                    const extraCount = stepEntries.length - visibleSteps.length

                    const handleOpenFlowModal = () => {
                      const asItem: ServiceFlowItem = {
                        departmentServiceId: flow.departmentServiceId,
                        departmentServiceName: flow.departmentServiceName,
                        departmentType: flow.departmentType,
                        serviceFlow: (flow.serviceFlow ?? {}) as any,
                        serviceTimeline: flow.serviceTimeline as any,
                      }
                      setEditingFlow(asItem)
                    }

                    return (
                      <tr key={flow.departmentServiceId} className="sop-row">
                        {/* 1. Service Name */}
                        <td>
                          <span className="sop-service-name">
                            {flow.departmentServiceName}
                          </span>
                        </td>

                        {/* 2. Department */}
                        <td>
                          <span className="sop-dept-name">
                            {formatDeptName(flow.departmentType)}
                          </span>
                        </td>

                        {/* 3. SOP Statuses Pills */}
                        <td>
                          <div className="sop-statuses-wrap">
                            {visibleSteps.length > 0 ? (
                              <>
                                {visibleSteps.map((step) => (
                                  <span key={step} className="sop-status-pill">
                                    {step}
                                  </span>
                                ))}
                                <button
                                  type="button"
                                  className="sop-status-edit-btn"
                                  onClick={handleOpenFlowModal}
                                >
                                  {extraCount > 0 ? `+${extraCount} Edit` : 'Edit'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="sop-status-edit-btn"
                                onClick={handleOpenFlowModal}
                              >
                                + Add SOP
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 4. Current TAT */}
                        <td>
                          {currentDays > 0 ? (
                            <span className="sop-tat-badge-approved">
                              {currentDays} {currentDays === 1 ? 'day' : 'days'}
                              {isApproved ? ' · Approved' : ''}
                            </span>
                          ) : (
                            <span className="sop-tat-not-set">Not set</span>
                          )}
                        </td>

                        {/* 5. Set TAT (Days) Input */}
                        <td className="text-center">
                          <input
                            type="number"
                            min="1"
                            max="365"
                            value={inputVal}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10)
                              setCustomDaysMap((prev) => ({
                                ...prev,
                                [flow.departmentServiceId]: isNaN(val) ? 0 : val,
                              }))
                            }}
                            className="sop-days-input"
                            aria-label={`Timeline in days for ${flow.departmentServiceName}`}
                          />
                        </td>

                        {/* 6. Action: Set Button */}
                        <td className="text-right">
                          <button
                            type="button"
                            className="sop-set-btn"
                            disabled={isBusy || inputVal < 1}
                            onClick={() =>
                              handleSetTimeline(
                                flow.departmentServiceId,
                                inputVal,
                                flow.departmentServiceName,
                              )
                            }
                          >
                            {isBusy ? 'Saving...' : 'Set'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal 1: Flow Builder (SOP steps edit) */}
        {editingFlow && (
          <FlowBuilderModal
            isOpen={Boolean(editingFlow)}
            onClose={() => setEditingFlow(null)}
            flow={editingFlow}
            departmentType={editingFlow.departmentType}
            onSuccess={() => {
              flowsQuery.refetch()
              setEditingFlow(null)
            }}
          />
        )}

        {/* Modal 2: Add Service */}
        <AddAdminServiceModal
          open={isAddServiceOpen}
          onClose={() => setIsAddServiceOpen(false)}
          onCreated={() => {
            setIsAddServiceOpen(false)
            flowsQuery.refetch()
            servicesQuery.refetch()
          }}
        />

        {/* Modal 3: Pending Approvals */}
        <PendingApprovalsModal
          open={isApprovalsModalOpen}
          onClose={() => setIsApprovalsModalOpen(false)}
        />
      </div>
    </PageLayout>
  )
}
