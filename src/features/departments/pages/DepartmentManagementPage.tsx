import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  RotateCw,
  Search,
  Plus,
} from 'lucide-react'
import { useUpdateDepartment } from '../hooks/useUpdateDepartment'
import { useUpdateDepartmentStatus } from '../hooks/useUpdateDepartmentStatus'
import { useDeleteDepartment } from '../hooks/useDeleteDepartment'
import { useLoginAsDepartment } from '../../auth/hooks/useLoginAsDepartment'
import {
  getSession,
  homeForRole,
  openSessionInNewTab,
  prepareLoginWindow,
} from '../../../app/auth/session'
import {
  getAdminAllDepartmentsSummary,
  toLocalDateTimeParam,
  type AdminDepartmentSummary,
} from '../../../api/admin-summary.api'
import { getAdminDepartments, getAdminDepartmentUserCounts } from '../../../api/admin-departments.api'
import {
  getDepartmentServiceStatuses,
  getDepartmentHelpCenterStatuses,
  updateDepartmentHelpCenterStatus,
  syncAllDepartmentsToHelpCenter,
} from '../../../api/departments.api'
import type {
  Department,
  UpdateDepartmentRequest,
} from '../types/department.types'
import {
  DepartmentTable,
  type EnrichedDepartment,
} from '../../../components/departments/DepartmentTable'
import { AllDepartmentsAnalytics } from '../../../components/departments/AllDepartmentsAnalytics'
import { DepartmentFormModal } from '../../../components/departments/DepartmentFormModal'
import { DeleteDepartmentDialog } from '../../../components/departments/DeleteDepartmentDialog'
import { uniqueDepartmentHeads } from '../utils/departmentHeads'
import { PageLayout } from '../../../components/layout/PageLayout'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'
import './DepartmentManagementPage.css'
import { notifyHeadDeleted } from '../../../api/notification-factory'

/** Distinct avatar theme color & initial per department */
function getDepartmentVisual(deptName: string) {
  const normalized = deptName.toLowerCase()
  if (normalized.includes('support')) return { initial: 'S', bg: 'bg-amber-100 text-amber-700 border-amber-200' }
  if (normalized.includes('billing')) return { initial: 'B', bg: 'bg-emerald-100 text-emerald-700 border-emerald-200' }
  if (normalized.includes('seo')) return { initial: 'S', bg: 'bg-cyan-100 text-cyan-700 border-cyan-200' }
  if (normalized.includes('advertisement') || normalized.includes('ad'))
    return { initial: 'A', bg: 'bg-blue-100 text-blue-700 border-blue-200' }
  if (normalized.includes('smo')) return { initial: 'S', bg: 'bg-rose-100 text-rose-700 border-rose-200' }
  if (normalized.includes('google')) return { initial: 'G', bg: 'bg-purple-100 text-purple-700 border-purple-200' }
  if (normalized.includes('onboarding')) return { initial: 'O', bg: 'bg-sky-100 text-sky-700 border-sky-200' }
  if (normalized.includes('automation')) return { initial: 'A', bg: 'bg-orange-100 text-orange-700 border-orange-200' }
  if (normalized.includes('sales')) return { initial: 'S', bg: 'bg-teal-100 text-teal-700 border-teal-200' }
  if (normalized.includes('website')) return { initial: 'W', bg: 'bg-indigo-100 text-indigo-700 border-indigo-200' }
  if (normalized.includes('marketing')) return { initial: 'M', bg: 'bg-pink-100 text-pink-700 border-pink-200' }
  if (normalized.includes('delivery')) return { initial: 'D', bg: 'bg-emerald-100 text-emerald-700 border-emerald-200' }
  return { initial: deptName.charAt(0).toUpperCase() || 'D', bg: 'bg-slate-100 text-slate-700 border-slate-200' }
}

function departmentLabel(type: string): string {
  if (!type) return 'Department'
  return type
    .replace(/_DEPARTMENT$/i, '')
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
}

export function DepartmentManagementPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE')
  const [viewMode, setViewMode] = useState<'TABLE' | 'ANALYTICS'>('TABLE')
  const [analyticsAnimKey, setAnalyticsAnimKey] = useState(0)
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null)
  const [departmentToDelete, setDepartmentToDelete] = useState<Department | null>(null)

  const updateMutation = useUpdateDepartment()
  const updateStatusMutation = useUpdateDepartmentStatus()
  const deleteMutation = useDeleteDepartment()
  const loginAsMutation = useLoginAsDepartment()

  const departmentHeadsQuery = useQuery({
    queryKey: ['admin-department-heads'],
    queryFn: () => getAdminDepartments({ isHead: true, size: 100 }),
    staleTime: 120_000,
  })

  const userCountsQuery = useQuery({
    queryKey: ['admin-departments-users-count'],
    queryFn: getAdminDepartmentUserCounts,
    staleTime: 120_000,
  })

  const serviceStatusesQuery = useQuery({
    queryKey: ['department-service-statuses'],
    queryFn: getDepartmentServiceStatuses,
    staleTime: 120_000,
  })

  const helpCenterStatusesQuery = useQuery({
    queryKey: ['department-help-center-statuses'],
    queryFn: getDepartmentHelpCenterStatuses,
    staleTime: 120_000,
  })

  const queryClient = useQueryClient()
  const updateHelpCenterStatusMutation = useMutation({
    mutationFn: ({
      departmentType,
      showInHelpCenter,
    }: {
      departmentType: string
      showInHelpCenter: boolean
    }) => updateDepartmentHelpCenterStatus(departmentType, showInHelpCenter),
    onMutate: async ({ departmentType, showInHelpCenter }) => {
      await queryClient.cancelQueries({ queryKey: ['department-help-center-statuses'] })
      const previous = queryClient.getQueryData<Record<string, boolean>>(['department-help-center-statuses'])
      const upper = departmentType.toUpperCase()
      const base = upper.replace(/_DEPARTMENT$/, '')
      queryClient.setQueryData<Record<string, boolean>>(['department-help-center-statuses'], (old) => ({
        ...old,
        [upper]: showInHelpCenter,
        [base]: showInHelpCenter,
        [`${base}_DEPARTMENT`]: showInHelpCenter,
      }))
      return { previous }
    },
    onError: (err: any, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['department-help-center-statuses'], context.previous)
      }
      alert(`Failed to update Help Center status: ${err?.message || err}`)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['department-help-center-statuses'] })
    },
  })

  const [isSyncingHelpCenter, setIsSyncingHelpCenter] = useState(false)
  async function handleSyncAllToHelpCenter() {
    setIsSyncingHelpCenter(true)
    try {
      const res = await syncAllDepartmentsToHelpCenter()
      alert(res.message || `Synced ${res.syncedCount ?? 0} departments to Help Center successfully!`)
      queryClient.invalidateQueries({ queryKey: ['department-help-center-statuses'] })
    } catch (err: any) {
      alert(`Sync failed: ${err?.message || err}`)
    } finally {
      setIsSyncingHelpCenter(false)
    }
  }

  // Map departmentType -> user count (normalized uppercase)
  const userCountByDept = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of userCountsQuery.data ?? []) {
      if (item.departmentType) map.set(item.departmentType.toUpperCase(), item.userCount)
    }
    return map
  }, [userCountsQuery.data])

  const statusByDepartment = useMemo(() => {
    const map = new Map<string, boolean>()
    for (const item of serviceStatusesQuery.data ?? []) {
      const key = item.departmentType.toUpperCase()
      map.set(key, (map.get(key) ?? true) && item.isActive)
    }
    return map
  }, [serviceStatusesQuery.data])

  const helpCenterStatusByDept = useMemo(() => {
    const map = new Map<string, boolean>()
    for (const [key, value] of Object.entries(helpCenterStatusesQuery.data ?? {})) {
      const upper = key.toUpperCase()
      map.set(upper, value)
      const base = upper.replace(/_DEPARTMENT$/, '')
      map.set(base, value)
      map.set(`${base}_DEPARTMENT`, value)
    }
    return map
  }, [helpCenterStatusesQuery.data])

  const getHelpCenterStatus = (deptType?: string): boolean => {
    if (!deptType) return false
    const upper = deptType.toUpperCase()
    if (helpCenterStatusByDept.has(upper)) return helpCenterStatusByDept.get(upper)!
    const base = upper.replace(/_DEPARTMENT$/, '')
    if (helpCenterStatusByDept.has(base)) return helpCenterStatusByDept.get(base)!
    const suffixed = `${base}_DEPARTMENT`
    if (helpCenterStatusByDept.has(suffixed)) return helpCenterStatusByDept.get(suffixed)!
    return false
  }

  const allDepartments = useMemo<Department[]>(
    () => (departmentHeadsQuery.data?.data ?? []).map((user) => {
      const type = user.departmentType || ''
      return {
        id: String(user.departmentId ?? user.email),
        name: user.username || user.email,
        type,
        username: user.username,
        email: user.email,
        contact: user.contact,
        status: statusByDepartment.get(type.toUpperCase()) === false ? 'INACTIVE' : 'ACTIVE',
        createdAt: user.createdAt || '',
        role: user.role || (user.isHead ? 'DEPARTMENT_HEAD' : 'DEPARTMENT_USER'),
      }
    }),
    [departmentHeadsQuery.data, statusByDepartment],
  )

  // Deduplicate: only show department heads, grouped by department type
  const uniqueHeads = useMemo(() => uniqueDepartmentHeads(allDepartments), [allDepartments])

  // 2. Fetch all-time summaries for each department (pass explicit startDate so backend does not default to 1 month)
  const range = useMemo(() => {
    const end = new Date()
    return { startDate: '2020-01-01T00:00:00', endDate: toLocalDateTimeParam(end) }
  }, [])

  const summaryAllQuery = useQuery({
    queryKey: ['admin-summary-all', 'all-time'],
    queryFn: () => getAdminAllDepartmentsSummary(range),
    staleTime: 60_000,
  })

  const summaryByDept = useMemo(() => {
    const map = new Map<string, AdminDepartmentSummary>()
    const list = summaryAllQuery.data?.departments ?? []
    for (const item of list) {
      if (item.departmentType) {
        map.set(item.departmentType.toUpperCase(), item)
      }
    }
    // Include AUTOWEBSION_DEPARTMENT counts under AUTOMATION_DEPARTMENT and WEBSITE_DEPARTMENT
    const autowebsion = map.get('AUTOWEBSION_DEPARTMENT')
    if (autowebsion) {
      for (const targetKey of ['AUTOMATION_DEPARTMENT', 'WEBSITE_DEPARTMENT']) {
        const existing = map.get(targetKey)
        if (existing) {
          map.set(targetKey, {
            ...existing,
            totalCustomers: existing.totalCustomers + autowebsion.totalCustomers,
            pendingServices: existing.pendingServices + autowebsion.pendingServices,
            inProgressServices: existing.inProgressServices + autowebsion.inProgressServices,
            completedServices: existing.completedServices + autowebsion.completedServices,
            cancelledServices: existing.cancelledServices + autowebsion.cancelledServices,
            delayedServices: existing.delayedServices + autowebsion.delayedServices,
          })
        } else {
          map.set(targetKey, { ...autowebsion, departmentType: targetKey })
        }
      }
    }
    return map
  }, [summaryAllQuery.data])

  // 3. Build Enriched Department list
  const enrichedList: EnrichedDepartment[] = useMemo(() => {
    return uniqueHeads.map((dept) => {
      const type = dept.type || 'UNKNOWN'
      const summary = summaryByDept.get(type.toUpperCase())

      const label = departmentLabel(type)
      const headName = dept.name || dept.username || `${label} Head`
      const headEmail = dept.email || ''
      const upperType = type.toUpperCase()
      const autowebsionUsers =
        (userCountByDept.get('AUTOWEBSION_DEPARTMENT') ?? 0) +
        (userCountByDept.get('AUTOWEBISION_DEPARTMENT') ?? 0)
      const baseUserCount = userCountByDept.get(upperType) ?? 0
      const userCount =
        upperType === 'AUTOMATION_DEPARTMENT' || upperType === 'WEBSITE_DEPARTMENT'
          ? baseUserCount + autowebsionUsers
          : baseUserCount

      const customers = summary?.totalCustomers ?? 0
      const completed = summary?.completedServices ?? 0
      const inProgress = summary?.inProgressServices ?? 0
      const pending = summary?.pendingServices ?? 0
      const cancelled = summary?.cancelledServices ?? 0
      // "Delayed" on this overview = all not-completed services (pending + in-progress)
      const delayed = pending + inProgress

      const totalServices =
        completed + inProgress + pending + cancelled || customers

      const completionPercent =
        totalServices > 0 ? Math.round((completed / totalServices) * 100) : 0

      return {
        id: dept.id,
        department: dept,
        type,
        label,
        code: type,
        headName,
        headEmail,
        userCount,
        customers,
        completionPercent,
        delayed,
        status: dept.status || 'ACTIVE',
        showInHelpCenter: getHelpCenterStatus(type),
        visual: getDepartmentVisual(label),
      }
    })
  }, [uniqueHeads, summaryByDept, userCountByDept, helpCenterStatusByDept])

  // Filtered by Search & Status
  const filteredDepartments = useMemo(() => {
    const term = search.trim().toLowerCase()

    return enrichedList.filter((item) => {
      // Status filter
      if (item.status !== statusFilter) {
        return false
      }

      // Search query
      if (!term) return true

      return [
        item.label,
        item.code,
        item.headName,
        item.headEmail,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    })
  }, [enrichedList, search, statusFilter])

  // Status counts for pills
  const activeCount = enrichedList.filter((d) => d.status === 'ACTIVE').length
  const inactiveCount = enrichedList.filter((d) => d.status === 'INACTIVE').length

  function handleUpdate(data: UpdateDepartmentRequest) {
    if (!editingDepartment) return

    updateMutation.mutate(
      {
        id: editingDepartment.id,
        data,
      },
      {
        onSuccess: () => {
          setEditingDepartment(null)
        },
      },
    )
  }

  function handleToggleStatus(department: Department) {
    if (!department.type || updateStatusMutation.isPending) return
    updateStatusMutation.mutate({
      departmentType: department.type,
      active: department.status !== 'ACTIVE',
    })
  }

  function handleToggleHelpCenter(department: Department) {
    if (!department.type || updateHelpCenterStatusMutation.isPending) return
    const current = getHelpCenterStatus(department.type)
    updateHelpCenterStatusMutation.mutate({
      departmentType: department.type,
      showInHelpCenter: !current,
    })
  }

  function handleViewFeatures(department: Department) {
    navigate({
      to: '/admin/departments/$departmentId',
      params: { departmentId: department.id },
    })
  }

  function handleLoginAsDepartment(department: Department) {
    loginAsMutation.reset()

    const newWindow = window.open('', '_blank')
    prepareLoginWindow(newWindow)
    const adminSession = getSession()

    loginAsMutation.mutate(department.email, {
      onSuccess: (session) => {
        const targetRoute = homeForRole(
          session.user.role,
          session.user.departmentType,
        )

        openSessionInNewTab(session, targetRoute, newWindow, adminSession)
      },
      onError: (err) => {
        if (newWindow) {
          newWindow.close()
        }
        console.error('Failed to log in as department:', err)
        alert(`Login failed: ${err.message}`)
      },
    })
  }

  function handleDelete() {
    if (!departmentToDelete) return

    const targetEmail =
      departmentToDelete.email ||
      departmentToDelete.username ||
      departmentToDelete.id

    deleteMutation.mutate(
      targetEmail,
      {
        onSuccess: () => {
          notifyHeadDeleted(
            departmentToDelete.name || departmentToDelete.username || '',
            departmentToDelete.email || '',
          )
          setDepartmentToDelete(null)
          handleRefreshAll()
        },
      },
    )
  }

  const isRefreshing =
    departmentHeadsQuery.isFetching || userCountsQuery.isFetching ||
    serviceStatusesQuery.isFetching || helpCenterStatusesQuery.isFetching ||
    summaryAllQuery.isFetching

  const handleRefreshAll = () => {
    setAnalyticsAnimKey((k) => k + 1)
    departmentHeadsQuery.refetch()
    userCountsQuery.refetch()
    serviceStatusesQuery.refetch()
    helpCenterStatusesQuery.refetch()
    summaryAllQuery.refetch()
  }

  if (departmentHeadsQuery.isPending || userCountsQuery.isPending || serviceStatusesQuery.isPending) {
    return (
      <PageLayout>
        <LoadingState message="Loading departments..." />
      </PageLayout>
    )
  }

  if (departmentHeadsQuery.isError || userCountsQuery.isError || serviceStatusesQuery.isError) {
    return (
      <PageLayout>
        <ErrorState
          title="Unable to load departments"
          message={(departmentHeadsQuery.error || userCountsQuery.error || serviceStatusesQuery.error)?.message || 'Unknown error'}
          onRetry={handleRefreshAll}
        />
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <div className="dept-page-container">
        {/* MAIN WHITE CARD WITH TOOLBAR & TABLE */}
        <div className="dept-main-card">
          {/* Single Toolbar Line: Departments Title + Search + Filter Pills + Create Dept + Refresh */}
          <div className="dept-toolbar">
            {/* Left: Departments Title + Search Input */}
            <div className="flex items-center gap-4 flex-1 min-w-[280px]">
              <h1 className="dept-page-title whitespace-nowrap">Departments</h1>
              <div className="dept-search-wrapper">
                <Search className="dept-search-icon" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search department, head or email"
                  className="dept-search-input"
                />
              </div>
            </div>

            {/* Right Controls: Pills + Create Button + Refresh */}
            <div className="dept-toolbar-right">
              {/* View Switcher: Table vs Analytics */}
              <div className="dept-status-pills">
                <button
                  type="button"
                  className={`dept-pill-btn ${viewMode === 'TABLE' ? 'is-active' : ''}`}
                  onClick={() => setViewMode('TABLE')}
                >
                  {viewMode === 'TABLE' ? (
                    <motion.span
                      layoutId="dept-view-pill"
                      className="dept-pill-slider"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  ) : null}
                  <span className="dept-pill-label">Table</span>
                </button>
                <button
                  type="button"
                  className={`dept-pill-btn ${viewMode === 'ANALYTICS' ? 'is-active' : ''}`}
                  onClick={() => {
                    setViewMode('ANALYTICS')
                    setAnalyticsAnimKey((k) => k + 1)
                  }}
                >
                  {viewMode === 'ANALYTICS' ? (
                    <motion.span
                      layoutId="dept-view-pill"
                      className="dept-pill-slider"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  ) : null}
                  <span className="dept-pill-label">Analytics</span>
                </button>
              </div>

              {/* Status Filter Pills */}
              <div className="dept-status-pills">
                <button
                  type="button"
                  className={`dept-pill-btn ${statusFilter === 'ACTIVE' ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter('ACTIVE')}
                >
                  {statusFilter === 'ACTIVE' ? (
                    <motion.span
                      layoutId="dept-status-pill"
                      className="dept-pill-slider"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  ) : null}
                  <span className="dept-pill-label">
                    Active <span className="dept-pill-count">{activeCount}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className={`dept-pill-btn ${statusFilter === 'INACTIVE' ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter('INACTIVE')}
                >
                  {statusFilter === 'INACTIVE' ? (
                    <motion.span
                      layoutId="dept-status-pill"
                      className="dept-pill-slider"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  ) : null}
                  <span className="dept-pill-label">
                    Inactive <span className="dept-pill-count">{inactiveCount}</span>
                  </span>
                </button>
              </div>

              {/* + Create Department Button */}
              <button
                type="button"
                className="dept-create-btn"
                onClick={() => navigate({ to: '/admin/create-department' })}
              >
                <Plus className="w-4 h-4" />
                <span>Create Department</span>
              </button>

              {/* Sync Help Center Button */}
              <button
                type="button"
                className="dept-header-icon-btn"
                onClick={handleSyncAllToHelpCenter}
                title="Sync all departments to Help Center"
                disabled={isSyncingHelpCenter || isRefreshing}
              >
                <RotateCw className={`w-4 h-4 text-sky-600 ${isSyncingHelpCenter ? 'animate-spin' : ''}`} />
              </button>

              {/* Refresh Button */}
              <button
                type="button"
                className="dept-header-icon-btn"
                onClick={handleRefreshAll}
                title="Refresh departments"
                disabled={isRefreshing}
              >
                <RotateCw className={`w-4 h-4 text-slate-600 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Department Table or Analytics */}
          {viewMode === 'ANALYTICS' ? (
            <div
              className={`transition-opacity duration-200 flex-1 min-h-0 overflow-y-auto ${
                isRefreshing ? 'pointer-events-none opacity-60' : ''
              }`}
              aria-busy={isRefreshing}
            >
              <AllDepartmentsAnalytics
                departments={enrichedList}
                animKey={analyticsAnimKey}
              />
            </div>
          ) : (
            <div
              className={`transition-opacity duration-200 flex-1 min-h-0 flex flex-col ${
                isRefreshing ? 'pointer-events-none opacity-60' : ''
              }`}
              aria-busy={isRefreshing}
            >
              <DepartmentTable
                departments={filteredDepartments}
                onEdit={setEditingDepartment}
                onDelete={setDepartmentToDelete}
                onViewFeatures={handleViewFeatures}
                onViewDashboard={handleLoginAsDepartment}
                onToggleStatus={handleToggleStatus}
                onToggleHelpCenter={handleToggleHelpCenter}
                loggingInId={
                  loginAsMutation.isPending
                    ? (uniqueHeads.find(
                        (item) => item.email === loginAsMutation.variables,
                      )?.id ?? '')
                    : null
                }
              />
            </div>
          )}
        </div>

        {/* Edit Modal */}
        {editingDepartment ? (
          <DepartmentFormModal
            open
            department={editingDepartment}
            existingDepartments={uniqueHeads}
            isSubmitting={updateMutation.isPending}
            error={updateMutation.error?.message}
            onClose={() => {
              setEditingDepartment(null)
              updateMutation.reset()
            }}
            onCreate={() => {}}
            onUpdate={handleUpdate}
            onViewFeatures={handleViewFeatures}
            onViewDashboard={handleLoginAsDepartment}
          />
        ) : null}

        {/* Delete Dialog */}
        {departmentToDelete ? (
          <DeleteDepartmentDialog
            department={departmentToDelete}
            isDeleting={deleteMutation.isPending}
            error={deleteMutation.error?.message}
            onClose={() => {
              setDepartmentToDelete(null)
              deleteMutation.reset()
            }}
            onConfirm={handleDelete}
          />
        ) : null}
      </div>
    </PageLayout>
  )
}
