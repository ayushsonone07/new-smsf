import { useMemo, useState, useRef, useEffect, type ChangeEvent } from 'react'
import { motion, type Variants } from 'framer-motion'
import { MeetingSearchBar } from '../../../../components/head/15-days-meeting/MeetingSearchBar'
import { MeetingFilters, type MeetingStatus } from '../../../../components/head/15-days-meeting/MeetingFilters'
import { MeetingList, type Meeting, type MeetingDepartment } from '../../../../components/head/15-days-meeting/MeetingList'
import { DepartmentFlowModal } from '../../../../components/head/15-days-meeting/DepartmentFlowModal'
import { IconButton } from '../../../../components/head/shared/IconButton'
import { Icon } from '../../../../components/head/shared/Icon'
import { Button } from '../../../../components/ui/Button'
import { LoadingState } from '../../../../components/ui/LoadingState'
import { RefreshButton } from '../../../../components/ui/RefreshButton'
import { TablePagination } from '../../../../components/ui/TablePagination'
import { useAssigningUsers } from '../../hooks/useAssigningUsers'
import {
  useFollowUpRecentMeetings,
  useFollowUpDueMeetings,
  useFollowUpMeetingCounts,
} from '../../hooks/useFollowUpMeetings'
import { markMeetingDone, type CustomerFollowUpItem } from '../../../../api/meetings.api'
import { getSession } from '../../../../app/auth/session'
import { isUserGoogle, resolveDeptFromPath } from '../utils/routeUtils'
import './MeetingPage.css'

const controlsVariants: Variants = {
  hidden: { opacity: 0, y: -6 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.24 } },
}

const panelVariants: Variants = {
  hidden: { opacity: 0, y: -5, scale: 0.97 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.14 } },
}

function toMeeting(item: CustomerFollowUpItem, isDone: boolean): Meeting {
  return {
    id: String(item.customerId),
    createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
    customer: {
      name: item.ownerName || 'Customer',
      company: item.businessName || 'Business',
      phone: item.phoneNumber || '',
      email: item.email || '',
    },
    departments: (item.departments ?? []).map((d, idx) => ({
      id: d.departmentType || `dept-${idx}`,
      name: d.serviceType || d.departmentType || 'Onboarding',
      status:
        d.status?.toLowerCase() === 'completed'
          ? 'completed'
          : d.status?.toLowerCase() === 'in_progress'
            ? 'in-progress'
            : 'pending',
    })),
    meetingDate: item.lastMeetingAt
      ? new Date(item.lastMeetingAt)
      : item.createdAt
        ? new Date(item.createdAt)
        : new Date(),
    isDone,
  }
}

/**
 * Head panel — 15 Days Meeting Tracker.
 * Connected to:
 * - GET /api/meetings/users/assigning-list?departmentType=ONBOARDING_DEPARTMENT
 * - GET /api/customer/follow-up/meeting/recent?page=0&size=10&days=15 (and size=1 for counts)
 * - GET /api/customer/follow-up/meeting/due?page=0&size=10 (and size=1 for counts)
 */
export function MeetingPage() {
  const [selectedDepartmentFlow, setSelectedDepartmentFlow] = useState<{
    meeting: Meeting
    department: MeetingDepartment
  } | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<MeetingStatus>('all')
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const filterDropdownRef = useRef<HTMLDivElement>(null)

  // Reset page when any filter changes
  useEffect(() => {
    setPage(0)
  }, [search, statusFilter, selectedUser, dateFrom, dateTo])

  const session = getSession()
  const isUser = session?.user?.role === 'USER'
  const userEmail = session?.user?.email || session?.user?.username || ''

  const deptFromUrl = typeof window !== 'undefined' ? resolveDeptFromPath(window.location.pathname) : null
  const isGoogle = isUserGoogle(session?.user?.departmentType || deptFromUrl)
  const currentDepartment = isGoogle ? 'GOOGLE_DEPARTMENT' : (session?.user?.departmentType || deptFromUrl || 'ONBOARDING_DEPARTMENT')

  // 1. Assigning users list API (only for head/admin, disabled for department user)
  const assigningUsersQuery = useAssigningUsers(currentDepartment, {
    enabled: !isUser,
  })

  // Common query params
  const baseParams = useMemo(
    () => ({
      departmentType: currentDepartment,
      searchParam: search || undefined,
      filteredUser: isUser ? userEmail : (selectedUser || undefined),
      createdAtFrom: dateFrom || undefined,
      createdAtTo: dateTo || undefined,
    }),
    [currentDepartment, isUser, userEmail, search, selectedUser, dateFrom, dateTo],
  )

  // 2. Counts API (/recent?size=1&days=15 and /due?size=1)
  const counts = useFollowUpMeetingCounts(baseParams)

  // 3. Lists API
  const recentQuery = useFollowUpRecentMeetings({
    ...baseParams,
    page: statusFilter === 'all' ? 0 : page,
    size: statusFilter === 'all' ? Math.max(pageSize * (page + 1), 50) : pageSize,
    days: 15,
  })

  const dueQuery = useFollowUpDueMeetings({
    ...baseParams,
    page: statusFilter === 'all' ? 0 : page,
    size: statusFilter === 'all' ? Math.max(pageSize * (page + 1), 50) : pageSize,
  })

  // Assemble meetings list
  const liveMeetings = useMemo<Meeting[]>(() => {
    const recentItems = (recentQuery.data?.data ?? []).map((item) =>
      toMeeting(item, true),
    )
    const dueItems = (dueQuery.data?.data ?? []).map((item) =>
      toMeeting(item, false),
    )

    if (statusFilter === 'done') {
      return recentItems
    }
    if (statusFilter === 'not-done') {
      return dueItems
    }
    return [...dueItems, ...recentItems]
  }, [recentQuery.data?.data, dueQuery.data?.data, statusFilter])

  const totalResults = useMemo(() => {
    if (statusFilter === 'done') {
      return recentQuery.data?.totalElements ?? counts.doneCount
    }
    if (statusFilter === 'not-done') {
      return dueQuery.data?.totalElements ?? counts.notDoneCount
    }
    const dCount = counts.doneCount || (recentQuery.data?.totalElements ?? 0)
    const ndCount = counts.notDoneCount || (dueQuery.data?.totalElements ?? 0)
    return dCount + ndCount
  }, [statusFilter, recentQuery.data?.totalElements, dueQuery.data?.totalElements, counts.doneCount, counts.notDoneCount])

  const displayedMeetings = useMemo(() => {
    if (statusFilter === 'all') {
      return liveMeetings.slice(page * pageSize, (page + 1) * pageSize)
    }
    return liveMeetings
  }, [liveMeetings, statusFilter, page, pageSize])

  const meetings = displayedMeetings

  const doneCount =
    counts.doneCount > 0
      ? counts.doneCount
      : meetings.filter((m) => m.isDone).length
  const notDoneCount =
    counts.notDoneCount > 0
      ? counts.notDoneCount
      : meetings.filter((m) => !m.isDone).length

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        filterDropdownRef.current &&
        !filterDropdownRef.current.contains(event.target as Node)
      ) {
        setFilterDropdownOpen(false)
      }
    }

    if (filterDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () =>
      document.removeEventListener('mousedown', handleClickOutside)
  }, [filterDropdownOpen])

  async function handleMarkDone(meetingId: string) {
    try {
      await markMeetingDone(meetingId)
    } catch (err) {
      console.warn('Mark done API call:', err)
    }
    counts.refetch()
    recentQuery.refetch()
    dueQuery.refetch()
  }

  function handleRefresh() {
    setSearch('')
    setStatusFilter('all')
    setSelectedUser('')
    setDateFrom('')
    setDateTo('')
    setFilterDropdownOpen(false)
    counts.refetch()
    recentQuery.refetch()
    dueQuery.refetch()
    assigningUsersQuery.refetch()
  }

  // Reloads only the meeting lists and their done / not-done counts (filters are kept).
  function handleRefreshMeetings() {
    counts.refetch()
    return Promise.all([recentQuery.refetch(), dueQuery.refetch()])
  }

  const isMeetingsRefreshing = recentQuery.isFetching || dueQuery.isFetching
  const isMeetingsInitialLoading = recentQuery.isPending || dueQuery.isPending
  const isMeetingsDimmed = isMeetingsRefreshing && !isMeetingsInitialLoading

  function handleFilterStatusChange(status: MeetingStatus) {
    setStatusFilter(status)
  }

  function handleFilterReset() {
    setStatusFilter('all')
    setSelectedUser('')
    setDateFrom('')
    setDateTo('')
    setFilterDropdownOpen(false)
  }

  function handlePhoneClick(meeting: Meeting) {
    console.log('Call:', meeting.customer.phone)
  }

  function handleMessageClick(meeting: Meeting) {
    console.log('Message:', meeting.customer.email)
  }

  function handleHistoryClick(meeting: Meeting) {
    console.log('History for:', meeting.id)
  }

  return (
    <>
      <motion.div
        className="meeting-page__controls"
        initial="hidden"
        animate="visible"
        variants={controlsVariants}
      >
        <div className="meeting-page__controls-left">
          <MeetingFilters
            status={statusFilter}
            onStatusChange={setStatusFilter}
            doneCount={doneCount}
            notDoneCount={notDoneCount}
          />
        </div>

        <div className="meeting-page__controls-center">
          <MeetingSearchBar
            value={search}
            onChange={setSearch}
            className="meeting-page__search"
          />
        </div>

        <div
          className="meeting-page__controls-right"
          ref={filterDropdownRef}
        >
          <div className="filter-dropdown">
            <button
              type="button"
              className="filter-dropdown__trigger"
              onClick={() => setFilterDropdownOpen(!filterDropdownOpen)}
              aria-expanded={filterDropdownOpen}
              aria-haspopup="dialog"
            >
              <Icon name="flow" size={16} strokeWidth={2} />
              <span>Filters</span>
            </button>

            {filterDropdownOpen && (
              <motion.div
                className="filter-dropdown__panel"
                role="dialog"
                aria-label="Meeting filters"
                initial="hidden"
                animate="visible"
                variants={panelVariants}
              >
                <div className="filter-dropdown__panel-header">
                  <h3>Filters</h3>
                  <button
                    type="button"
                    className="filter-dropdown__panel-close"
                    onClick={() => setFilterDropdownOpen(false)}
                  >
                    <Icon name="x" size={18} strokeWidth={2} />
                  </button>
                </div>
                <div className="filter-dropdown__panel-body">
                  <div className="filter-dropdown__field">
                    <label>Meeting Status</label>
                    <select
                      className="filter-dropdown__select"
                      value={statusFilter}
                      onChange={(
                        e: ChangeEvent<HTMLSelectElement>,
                      ) =>
                        handleFilterStatusChange(
                          e.target.value as MeetingStatus,
                        )
                      }
                    >
                      <option value="all">All</option>
                      <option value="done">Meeting Done</option>
                      <option value="not-done">
                        Meeting Not Done
                      </option>
                    </select>
                  </div>

                  {!isUser && (
                    <div className="filter-dropdown__field">
                      <label>Assigned User</label>
                      <select
                        className="filter-dropdown__select"
                        value={selectedUser}
                        onChange={(e) =>
                          setSelectedUser(e.target.value)
                        }
                      >
                        <option value="">All Users</option>
                        {(assigningUsersQuery.data ?? []).map(
                          (user) => (
                            <option
                              key={user.email}
                              value={user.email}
                            >
                              {user.username} ({user.email})
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  )}

                  <div className="filter-dropdown__field">
                    <label>Date Range</label>
                    <div className="filter-dropdown__date-row">
                      <input
                        type="date"
                        className="filter-dropdown__date"
                        value={dateFrom}
                        onChange={(e) =>
                          setDateFrom(e.target.value)
                        }
                        placeholder="From"
                      />
                      <span className="filter-dropdown__date-separator">
                        to
                      </span>
                      <input
                        type="date"
                        className="filter-dropdown__date"
                        value={dateTo}
                        onChange={(e) =>
                          setDateTo(e.target.value)
                        }
                        placeholder="To"
                      />
                    </div>
                  </div>
                </div>
                <div className="filter-dropdown__panel-footer">
                  <Button
                    variant="secondary"
                    className="filter-dropdown__reset-btn"
                    onClick={handleFilterReset}
                  >
                    Reset
                  </Button>
                </div>
              </motion.div>
            )}
          </div>

          <RefreshButton
            onRefresh={handleRefreshMeetings}
            isRefreshing={isMeetingsRefreshing}
            label="meetings"
          />

          <IconButton
            icon="refresh"
            label="Reset all filters"
            size={36}
            iconSize={18}
            variant="outline"
            className="meeting-page__refresh-btn"
            onClick={handleRefresh}
          />
        </div>
      </motion.div>

      <div
        className={`transition-opacity${isMeetingsDimmed ? ' opacity-60 pointer-events-none' : ''}`}
        aria-busy={isMeetingsDimmed}
      >
        {isMeetingsInitialLoading ? (
          <LoadingState message="Loading meetings..." />
        ) : (
          <>
            <MeetingList
              departmentType={currentDepartment}
              meetings={meetings}
              statusFilter={statusFilter}
              searchQuery={search}
              onMarkDone={handleMarkDone}
              onDepartmentClick={(meeting, department) =>
                setSelectedDepartmentFlow({ meeting, department })
              }
              onPhoneClick={handlePhoneClick}
              onMessageClick={handleMessageClick}
              onHistoryClick={handleHistoryClick}
            />
            {totalResults > 0 && (
              <div className="mt-4 rounded-xl border border-[#e3e9f2] bg-white p-3.5 shadow-xs">
                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalResults={totalResults}
                  onPageChange={setPage}
                  onPageSizeChange={(newSize) => {
                    setPageSize(newSize)
                    setPage(0)
                  }}
                  pageSizeOptions={[10, 20, 50, 100]}
                  disabled={isMeetingsRefreshing}
                />
              </div>
            )}
          </>
        )}
      </div>
      <DepartmentFlowModal
        selection={selectedDepartmentFlow}
        onClose={() => setSelectedDepartmentFlow(null)}
      />
    </>
  )
}