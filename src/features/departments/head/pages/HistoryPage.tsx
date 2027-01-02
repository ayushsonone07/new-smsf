import { useState, useMemo } from 'react'
import { motion, type Variants } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { Check, ExternalLink, Hourglass, Search } from 'lucide-react'
import { useDebounce } from '../../../../hooks/useDebounce'
import { getSession } from '../../../../app/auth/session'
import { useTaskHistory } from '../../hooks/useTaskHistory'
import { useAssigningUsers } from '../../hooks/useAssigningUsers'
import { getStatusHistory, type StatusHistoryItem } from '../../../../api/status-history.api'
import { fetchUsersByDepartmentType } from '../../../../api/autowebsion.api'
import { normalizeDepartmentTypeName } from '../../../../api/dynamic-permission.api'
import {
  AssigneeDropdown,
  type OnboardingAssignee,
} from '../../../../components/head/customers-list/CustomersList'
import { Pill } from '../../../../components/ui/Pill'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { ErrorState } from '../../../../components/ui/ErrorState'
import type { FeaturePermission } from '../../../permissions/types/permission.types'
import { useDepartmentColumnPermissions } from '../../../permissions/hooks/useDepartmentColumnPermissions'
import { isUserGoogle, resolveDeptFromPath } from '../utils/routeUtils'
import './MeetingPage.css'
import './HistoryPage.css'
import '../../../../components/head/customers-list/CustomersList.css'

const containerVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05 } },
}

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25 } },
}

type StatusTab = 'all' | 'ACTIVE' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
type HistoryView = 'task-history' | 'status-history'

function getEffectiveUserEmail(session: ReturnType<typeof getSession>): string {
  if (session?.user?.email && session.user.email.includes('@')) {
    return session.user.email.trim()
  }
  if (session?.user?.username && session.user.username.includes('@')) {
    return session.user.username.trim()
  }
  if (session?.token) {
    try {
      const parts = session.token.split('.')
      if (parts.length === 3) {
        const payload = JSON.parse(
          atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')),
        )
        const found = payload.sub || payload.username || payload.email
        if (found && String(found).includes('@')) {
          return String(found).trim()
        }
      }
    } catch {
      // ignore
    }
  }
  return (session?.user?.email || session?.user?.username || '').trim()
}

export function HistoryPage(_props?: { feature?: FeaturePermission }) {
  const session = getSession()
  const role = (session?.user?.role || '').toUpperCase()
  const isDepartmentUser =
    role === 'USER' ||
    role === 'DEPARTMENT_USER' ||
    (typeof window !== 'undefined' &&
      (window.location.pathname.includes('/onboarding-user') ||
        window.location.pathname.includes('/google-user') ||
        window.location.pathname.includes('/users')))
  const isHead = !isDepartmentUser

  const deptFromUrl = typeof window !== 'undefined' ? resolveDeptFromPath(window.location.pathname) : null
  const isGoogle = isUserGoogle(session?.user?.departmentType || deptFromUrl)
  const currentDepartment = isGoogle
    ? 'GOOGLE_DEPARTMENT'
    : (deptFromUrl
        ? normalizeDepartmentTypeName(deptFromUrl)
        : (session?.user?.departmentType ? normalizeDepartmentTypeName(session.user.departmentType) : 'ONBOARDING_DEPARTMENT'))

  const { isColumnEnabled } = useDepartmentColumnPermissions(currentDepartment)

  const isCustomerVisible = isColumnEnabled('Customer', 'history')
  const isAssignedToVisible = isColumnEnabled('Assigned To', 'history')
  const isServiceVisible = isColumnEnabled('Service', 'history')
  const isPhaseVisible = isColumnEnabled('Phase', 'history')
  const isServiceStatusVisible = isColumnEnabled('Service Status', 'history')
  const isStatusVisible = isColumnEnabled('Status', 'history')
  const isTimelineVisible = isColumnEnabled('Timeline', 'history')
  const isRemarksVisible = isColumnEnabled('Remarks', 'history')
  const isRecordVisible = isColumnEnabled('Record', 'history')

  const visibleColumnsCount = [
    isCustomerVisible,
    isAssignedToVisible,
    isServiceVisible || isPhaseVisible,
    isServiceStatusVisible,
    isStatusVisible,
    isTimelineVisible,
    isRemarksVisible,
    isRecordVisible,
  ].filter(Boolean).length || 1

  const isOldStatusVisible = isColumnEnabled('Old Status', 'history')
  const isNewStatusVisible = isColumnEnabled('New Status', 'history')
  const isUpdatedByVisible = isColumnEnabled('Updated By', 'history')
  const isDateTimeVisible = isColumnEnabled('Date & Time', 'history')

  const visibleStatusColumnsCount = [
    true,
    isCustomerVisible,
    isOldStatusVisible,
    isNewStatusVisible,
    isUpdatedByVisible,
    isDateTimeVisible,
  ].filter(Boolean).length || 1

  const userEmail = useMemo(() => getEffectiveUserEmail(session), [session])

  const [activeView, setActiveView] = useState<HistoryView>('task-history')
  const [selectedUser, setSelectedUser] = useState<string>('')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [statusFilter, setStatusFilter] = useState<StatusTab>('all')
  const [page, setPage] = useState(0)
  const pageSize = 10

  // Load the complete department roster; the selector paginates it locally.
  const normalizedDeptType = normalizeDepartmentTypeName(currentDepartment)
  const isAutowebsionDept =
    normalizedDeptType === 'AUTOWEBSION_DEPARTMENT' ||
    normalizedDeptType === 'WEBSITE_DEPARTMENT' ||
    normalizedDeptType === 'AUTOMATION_DEPARTMENT'

  // Automation/Website/Autowebsion members live behind a dedicated endpoint;
  // the generic department-users endpoint does not return them.
  const autowebUsersQuery = useQuery({
    queryKey: ['history-autowebision-users', normalizedDeptType],
    queryFn: () => fetchUsersByDepartmentType(normalizedDeptType, 0, 1000),
    enabled: isHead && isAutowebsionDept,
    staleTime: 30_000,
  })

  const assigningUsersQuery = useAssigningUsers(currentDepartment, {
    enabled: isHead && !isAutowebsionDept,
  })

  const departmentUsers = useMemo<OnboardingAssignee[]>(() => {
    if (isAutowebsionDept) {
      const source = autowebUsersQuery.data?.data ?? autowebUsersQuery.data
      const list: Array<{ email?: string; username?: string }> = Array.isArray(source)
        ? source
        : Array.isArray(source?.data)
          ? source.data
          : []
      return list
        .filter((user) => Boolean(user.email))
        .map((user) => ({
          id: user.email as string,
          name: user.username
            ? `${user.username} (${user.email})`
            : (user.email as string),
        }))
    }
    const list = assigningUsersQuery.data ?? []
    return list
      .filter((user) => Boolean(user.email))
      .map((user) => ({
        id: user.email,
        name: user.username ? `${user.username} (${user.email})` : user.email,
      }))
  }, [isAutowebsionDept, autowebUsersQuery.data, assigningUsersQuery.data])

  const usersLoading = isAutowebsionDept
    ? autowebUsersQuery.isPending
    : assigningUsersQuery.isPending

  const departmentUserFilter = isHead
    ? (selectedUser || undefined)
    : (userEmail || undefined)

  // Only pass backend-supported statuses (ACTIVE, COMPLETED, etc.) to backend
  const backendTaskStatus =
    statusFilter === 'ACTIVE' || statusFilter === 'COMPLETED'
      ? statusFilter
      : undefined

  // 2. Task History Query: /api/task-history/department?pageNumber=0&pageSize=10
  const historyQuery = useTaskHistory({
    departmentUserFilter,
    taskState: backendTaskStatus,
    customerName: debouncedSearch || undefined,
    pageNumber: page,
    pageSize,
  })

  // 3. Status History Query: /api/status-history/get-all?page=0&size=10
  const statusHistoryQuery = useQuery({
    queryKey: ['status-history', { page, size: pageSize, search: debouncedSearch }],
    queryFn: () =>
      getStatusHistory({
        page,
        size: pageSize,
        customerName: debouncedSearch || undefined,
        leadName: debouncedSearch || undefined,
      }),
    enabled: activeView === 'status-history',
    staleTime: 30_000,
  })

  const rawHistoryItems = historyQuery.data?.data ?? []
  const historyItems = useMemo(() => {
    if (statusFilter === 'PENDING') {
      return rawHistoryItems.filter(
        (i) =>
          String(i.serviceStatus || '').toUpperCase() === 'PENDING' ||
          String(i.status || '').toUpperCase() === 'PENDING',
      )
    }
    if (statusFilter === 'IN_PROGRESS') {
      return rawHistoryItems.filter(
        (i) =>
          String(i.serviceStatus || '').toUpperCase() === 'IN_PROGRESS' ||
          String(i.status || '').toUpperCase() === 'IN_PROGRESS',
      )
    }
    return rawHistoryItems
  }, [rawHistoryItems, statusFilter])

  const totalElements =
    statusFilter === 'PENDING' || statusFilter === 'IN_PROGRESS'
      ? historyItems.length
      : (historyQuery.data?.totalElements ?? 0)

  const statusHistoryItems = statusHistoryQuery.data?.data ?? []
  const totalStatusElements = statusHistoryQuery.data?.totalElements ?? statusHistoryItems.length

  const activeCount = rawHistoryItems.filter(
    (i) => String(i.status || '').toUpperCase() === 'ACTIVE' || i.isActive,
  ).length
  const completedCount = rawHistoryItems.filter(
    (i) => String(i.status || '').toUpperCase() === 'COMPLETED',
  ).length
  const pendingCount = rawHistoryItems.filter(
    (i) =>
      String(i.serviceStatus || '').toUpperCase() === 'PENDING' ||
      String(i.status || '').toUpperCase() === 'PENDING',
  ).length
  const inProgressCount = rawHistoryItems.filter(
    (i) =>
      String(i.serviceStatus || '').toUpperCase() === 'IN_PROGRESS' ||
      String(i.status || '').toUpperCase() === 'IN_PROGRESS',
  ).length

  function handleSearchChange(val: string) {
    setSearch(val)
    setPage(0)
  }

  function handleStatusTab(tab: StatusTab) {
    setStatusFilter(tab)
    setPage(0)
  }

  function handleRefresh() {
    void historyQuery.refetch()
    void statusHistoryQuery.refetch()
  }

  if (activeView === 'task-history' && historyQuery.isPending && !historyQuery.data) {
    return <LoadingState message="Loading task history..." />
  }

  if (activeView === 'task-history' && historyQuery.isError) {
    return (
      <ErrorState
        title="Unable to load task history"
        message={historyQuery.error.message}
        onRetry={handleRefresh}
      />
    )
  }

  return (
    <motion.div
      className="meeting-page history-page"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      {/* ── View Switcher: Task History vs Status History ── */}
      <motion.nav variants={sectionVariants} className="history-tabs" aria-label="History views">
        <button
          type="button"
          className={activeView === 'task-history' ? 'is-on' : ''}
          aria-current={activeView === 'task-history' ? 'page' : undefined}
          onClick={() => {
            setActiveView('task-history')
            setPage(0)
          }}
        >
          Task History
        </button>
        <button
          type="button"
          className={activeView === 'status-history' ? 'is-on' : ''}
          aria-current={activeView === 'status-history' ? 'page' : undefined}
          onClick={() => {
            setActiveView('status-history')
            setPage(0)
          }}
        >
          Status History
        </button>
      </motion.nav>

      {/* ── Toolbar: Filters, Search & User Selector ── */}
      <motion.section className="history-card history-flt" variants={sectionVariants} aria-label="Filters">
        {activeView === 'task-history' && (
          <div className="history-pills" role="tablist" aria-label="Task status">
            {(
              [
                { key: 'all', label: 'All tasks', count: historyQuery.data?.totalElements ?? totalElements },
                { key: 'ACTIVE', label: 'Active', count: activeCount },
                { key: 'PENDING', label: 'Pending', count: pendingCount },
                { key: 'IN_PROGRESS', label: 'In progress', count: inProgressCount > 0 ? inProgressCount : null },
                { key: 'COMPLETED', label: 'Completed', count: completedCount },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.key}
                className={`history-pill${statusFilter === tab.key ? ' is-on' : ''}`}
                onClick={() => handleStatusTab(tab.key)}
              >
                {tab.label}
                {tab.count !== null && <i>{tab.count.toLocaleString('en-IN')}</i>}
              </button>
            ))}
          </div>
        )}

        <div className="history-fr">
          <label className="history-find">
            <Search size={17} aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={
                activeView === 'task-history'
                  ? 'Search by customer name or phone'
                  : 'Search by customer or lead name'
              }
              aria-label="Search history"
            />
          </label>

          {isHead && activeView === 'task-history' && (
            <div className="history-user-sel">
              <AssigneeDropdown
                assigneeId={selectedUser || null}
                assignees={departmentUsers}
                isEditable={!usersLoading}
                pageSize={10}
                emptyLabel="All Department Users"
                searchPlaceholder="Search department users..."
                onAssigneeChange={(email) => {
                  setSelectedUser(email || '')
                  setPage(0)
                }}
              />
            </div>
          )}
        </div>
      </motion.section>

      {/* ── Task History View ── */}
      {activeView === 'task-history' && (
        <motion.section variants={sectionVariants} className="history-card" aria-label="Task History">
          <div className="history-th">
            <div>
              <h2>Task History</h2>
              <small>
                Showing {historyItems.length} of {totalElements.toLocaleString('en-IN')} tasks ·{' '}
                {selectedUser ? `Filtered for ${selectedUser}` : isHead ? 'All users' : `History for ${userEmail}`}
              </small>
            </div>
          </div>

          <div
            className={`history-tw transition-opacity${historyQuery.isFetching ? ' opacity-60 pointer-events-none' : ''}`}
            aria-busy={historyQuery.isFetching}
          >
            <table className="history-t">
              <thead>
                <tr>
                  {isCustomerVisible && <th scope="col">Customer</th>}
                  {isAssignedToVisible && <th scope="col">Assigned to</th>}
                  {(isServiceVisible || isPhaseVisible) && <th scope="col">Service</th>}
                  {isServiceStatusVisible && <th scope="col">Service status</th>}
                  {isStatusVisible && <th scope="col">Status</th>}
                  {isTimelineVisible && <th scope="col">Timeline</th>}
                  {isRemarksVisible && <th scope="col">Remarks</th>}
                  {isRecordVisible && <th scope="col" style={{ textAlign: 'center' }}>Record</th>}
                </tr>
              </thead>
              <tbody>
                {historyItems.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumnsCount} style={{ padding: 36, textAlign: 'center', color: '#55627f' }}>
                      No task history records found
                    </td>
                  </tr>
                ) : (
                  historyItems.map((item, index) => {
                    const serviceStatus = (item.serviceStatus || 'ACTIVE').toUpperCase()
                    const status = item.status || 'Pending'
                    const assignedName = item.assignedTo || item.username || item.departmentUserFilter || '—'
                    const assignedInitial = assignedName !== '—' ? assignedName.trim().charAt(0).toUpperCase() : '?'

                    const assignedDateStr = (item.assignedAt || item.createdAt || item.startedAt)
                      ? new Date(item.assignedAt || item.createdAt || item.startedAt || '').toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : null

                    const endedDateStr = item.endedAt
                      ? new Date(item.endedAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : null

                    const isPendingServiceStatus = serviceStatus === 'PENDING'
                    const isCompletedServiceStatus = serviceStatus === 'COMPLETED'
                    const isPendingStatus = status.toLowerCase() === 'pending'
                    const isCompletedStatus = status.toLowerCase() === 'completed' || status.toLowerCase() === 'done'
                    const remarkText = item.remarks || 'Assigned manually'

                    return (
                      <tr key={item.id ?? index}>
                        {isCustomerVisible && (
                          <td>
                            <div className="history-cv">
                              <b>{item.customerName || '—'}</b>
                            </div>
                          </td>
                        )}
                        {isAssignedToVisible && (
                          <td>
                            <div className="history-who">
                              <span className="history-av" aria-hidden="true">{assignedInitial}</span>
                              <span>{assignedName}</span>
                            </div>
                          </td>
                        )}
                        {(isServiceVisible || isPhaseVisible) && (
                          <td>
                            <div className="history-cv">
                              {isServiceVisible && (
                                <b>{item.departmentServiceName || item.serviceType || 'Onboarding customer'}</b>
                              )}
                              {isPhaseVisible && <small>Phase: {item.phaseName || 'Default'}</small>}
                            </div>
                          </td>
                        )}
                        {isServiceStatusVisible && (
                          <td>
                            <span
                              className={`history-chip ${
                                isPendingServiceStatus
                                  ? 'history-chip--pending'
                                  : isCompletedServiceStatus
                                    ? 'history-chip--done'
                                    : serviceStatus === 'ACTIVE' || serviceStatus === 'REASSIGNED'
                                      ? 'history-chip--info'
                                      : 'history-chip--neutral'
                              }`}
                            >
                              {serviceStatus.charAt(0) + serviceStatus.slice(1).toLowerCase()}
                            </span>
                          </td>
                        )}
                        {isStatusVisible && (
                          <td>
                            <span
                              className={`history-chip ${
                                isPendingStatus
                                  ? 'history-chip--pending'
                                  : isCompletedStatus
                                    ? 'history-chip--done'
                                    : 'history-chip--active'
                              }`}
                            >
                              {isPendingStatus ? (
                                <Hourglass size={12} aria-hidden="true" />
                              ) : (
                                <Check size={13} aria-hidden="true" />
                              )}
                              {status}
                            </span>
                          </td>
                        )}
                        {isTimelineVisible && (
                          <td>
                            <div className="history-cv">
                              {assignedDateStr && (
                                <>
                                  <small>Assigned</small>
                                  <b>{assignedDateStr}</b>
                                </>
                              )}
                              {endedDateStr && (
                                <small style={{ color: '#0e7490', marginTop: 2 }}>Ended {endedDateStr}</small>
                              )}
                              {!assignedDateStr && !endedDateStr && '—'}
                            </div>
                          </td>
                        )}
                        {isRemarksVisible && (
                          <td>
                            <span className="history-rm" title={remarkText}>
                              {remarkText}
                            </span>
                          </td>
                        )}
                        {isRecordVisible && (
                          <td style={{ textAlign: 'center' }}>
                            <a
                              href="#"
                              className="history-rec-btn"
                              aria-label={`Open record for ${item.customerName || 'customer'}`}
                              onClick={(e) => e.preventDefault()}
                            >
                              <ExternalLink size={18} aria-hidden="true" />
                            </a>
                          </td>
                        )}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalElements > 0 && (
            <div className="history-pg">
              <span>
                Showing {historyItems.length === 0 ? 0 : page * pageSize + 1}–
                {Math.min(page * pageSize + historyItems.length, totalElements)} of{' '}
                {totalElements.toLocaleString('en-IN')}
              </span>
              <div className="history-pb">
                <button
                  type="button"
                  className="history-btn"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="history-btn"
                  disabled={(page + 1) * pageSize >= totalElements}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </motion.section>
      )}

      {/* ── Status History View: /api/status-history/get-all?page=0&size=10 ── */}
      {activeView === 'status-history' && (
        <motion.section variants={sectionVariants} className="history-card" aria-label="Status Change History">
          <div className="history-th">
            <div>
              <h2>Status Change History</h2>
              <small>
                {totalStatusElements.toLocaleString('en-IN')} logs · System status audit logs
              </small>
            </div>
          </div>

          {statusHistoryQuery.isPending && !statusHistoryQuery.data ? (
            <LoadingState message="Loading status history..." />
          ) : statusHistoryQuery.isError ? (
            <ErrorState
              title="Unable to load status history"
              message={statusHistoryQuery.error.message}
              onRetry={handleRefresh}
            />
          ) : (
            <div
              className={`history-tw transition-opacity${statusHistoryQuery.isFetching ? ' opacity-60 pointer-events-none' : ''}`}
              aria-busy={statusHistoryQuery.isFetching}
            >
              <table className="history-t">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    {isCustomerVisible && <th scope="col">Customer / Lead</th>}
                    {isOldStatusVisible && <th scope="col">Old Status</th>}
                    {isNewStatusVisible && <th scope="col">New Status</th>}
                    {isUpdatedByVisible && <th scope="col">Updated By</th>}
                    {isDateTimeVisible && <th scope="col">Date &amp; Time</th>}
                  </tr>
                </thead>
                <tbody>
                  {statusHistoryItems.length === 0 ? (
                    <tr>
                      <td colSpan={visibleStatusColumnsCount} style={{ padding: 36, textAlign: 'center', color: '#55627f' }}>
                        No status history logs found
                      </td>
                    </tr>
                  ) : (
                    statusHistoryItems.map((item: StatusHistoryItem, idx) => (
                      <tr key={item.id ?? idx}>
                        <td style={{ color: '#55627f' }}>{page * pageSize + idx + 1}</td>
                        {isCustomerVisible && (
                          <td>
                            <div className="history-cv">
                              <b>{item.customerName || item.leadName || `ID: ${item.customerId || item.leadId || '—'}`}</b>
                            </div>
                          </td>
                        )}
                        {isOldStatusVisible && (
                          <td>
                            <Pill tone="neutral" size="sm">
                              {item.oldStatus || '—'}
                            </Pill>
                          </td>
                        )}
                        {isNewStatusVisible && (
                          <td>
                            <Pill tone="success" size="sm">
                              {item.newStatus || '—'}
                            </Pill>
                          </td>
                        )}
                        {isUpdatedByVisible && (
                          <td>
                            <div className="history-who">
                              <span className="history-av" aria-hidden="true">
                                {(item.updatedBy || 'S').trim().charAt(0).toUpperCase()}
                              </span>
                              <span>{item.updatedBy || 'System'}</span>
                            </div>
                          </td>
                        )}
                        {isDateTimeVisible && (
                          <td style={{ color: '#55627f' }}>
                            {item.createdAt
                              ? new Date(item.createdAt).toLocaleString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </motion.section>
      )}
    </motion.div>
  )
}
