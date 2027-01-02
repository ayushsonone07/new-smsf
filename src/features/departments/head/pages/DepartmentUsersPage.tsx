import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useDebounce } from '../../../../hooks/useDebounce'
import { Button } from '../../../../components/ui/Button'
import { Pill } from '../../../../components/ui/Pill'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { Modal } from '../../../../components/ui/Modal'
import { SearchBar } from '../../../../components/head/shared/SearchBar'
import { SectionCard } from '../../../../components/head/shared/SectionCard'
import { LearningButton } from '../../../../components/head/shared/LearningButton'
import { ImpersonationBanner } from '../../../../components/head/layout/ImpersonationBanner'
import { DepartmentUsersTable } from '../../../../components/head/users/DepartmentUsersTable'
import { UserDetails } from '../../../../components/head/users/UserDetails'
import { UserFormModal } from '../../../../components/head/users/UserFormModal'
import { notify } from '../../../../components/ui/Toaster'
import { showToast } from '../../../../components/ui/showToast'
import { BulkAssignModal } from '../../../../components/head/users/BulkAssignModal'
import { StaffReportModal } from '../../../../components/reports/StaffReportModal'
import { Icon } from '../../../../components/head/shared/Icon'
import '../../../../components/head/customers-list/CustomersList.css'
import { useColumnFeatures } from '../../../permissions/hooks/useColumnFeatures'
import { useDynamicColumns } from '../../../permissions/hooks/useDynamicPermissions'
import { useHeadDepartmentId } from '../hooks/useHeadDepartmentId'
import { useDepartmentUsersList } from '../../hooks/useDepartmentUsersList'
import { TablePagination } from '../../../../components/ui/TablePagination'
import {
  createDepartmentUser,
  updateDepartmentUser,
  updateUserRoundRobin,
  deleteDepartmentUser,
  updateUserAttendance,
  performUserAction,
  type UserActionPayload,
  type DepartmentUserApiItem,
} from '../../../../api/department-users.api'
import { useMemberDetails } from '../../hooks/useMemberDetails'
import { useLoginAs } from '../../../auth/hooks/useLoginAs'
import { useSalesTeamColumns } from '../../../sales/components/salesTeamColumns'
import { getSession } from '../../../../app/auth/session'
import {
  resolveUserColumnKey,
  USER_TABLE_COLUMN_KEYS,
} from '../utils/userColumnMatch'
import { resolveDeptFromPath } from '../utils/routeUtils'
import { useQuery } from '@tanstack/react-query'
import { ORG_KEY, fetchMyTeam, fetchOrg } from '../../../../api/org.api'
import { teamLevels } from '../../../config/teamTree'
import { AddPersonDialog } from '../../../config/tabs/AddPersonDialog'
import { RemovePeopleDialog } from '../../../config/tabs/RemovePeopleDialog'
import {
  fetchUsersByDepartmentType,
  fetchAutowebEmployeeOffboardingCheck,
  updateAutowebEmployeeStatus,
} from '../../../../api/autowebsion.api'
import { normalizeDepartmentTypeName } from '../../../../api/dynamic-permission.api'
import { notifyUserCreated, notifyUserDeleted, notifyUserUpdated } from '../../../../api/notification-factory'
import { Building, Download, BookOpen, UsersRound, UserRoundX, Loader2, CircleAlert } from 'lucide-react'
import type { DepartmentUserColumnKey } from '../../../../components/head/users/DepartmentUsersTable'
import type { OnboardingDashboardCustomerDTO } from '../../../../api/onboarding-dashboard.api'
import type {
  Attendance,
  DelaySide,
  WorkItemStatus,
  WorkReportItem,
} from '../../../../features/reports/types/staff-report.types'
import type {
  DepartmentUser,
  DepartmentUserFormValues,
  DepartmentUserRole,
} from '../types/head.types'

type ModalState =
  | { kind: 'none' }
  | { kind: 'create' }
  | { kind: 'bulkAssign' }
  | { kind: 'edit'; user: DepartmentUser }
  | { kind: 'delete'; user: DepartmentUser; error?: string; isDeleting?: boolean }
  | { kind: 'cannotDelete'; user: DepartmentUser; message: string }
  | { kind: 'report'; user: DepartmentUser }

function toLocalDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/**
 * Head panel — Department Users. Wired to:
 * - GET /api/auth/department/users?page=0&size=10
 * - GET /api/onboarding/dashboard/member/{userId} (on view click)
 */
export function DepartmentUsersPage() {
  const departmentId = useHeadDepartmentId()
  const session = getSession()
  const deptType = session?.user.departmentType || resolveDeptFromPath() || undefined
  const columnFeatures = useColumnFeatures(departmentId, 'users', deptType)
  const canManageUsers = columnFeatures.canEdit('actions')
  const dynamicColumnsQuery = useDynamicColumns(deptType)
  // Sales people get an office, a level and a leader at once, and their leads go to someone else before they leave.
  const isSales = ['SALES_DEPARTMENT', 'FIELD_SALES_DEPARTMENT'].includes(deptType ?? '')
  const isSalesHead = canManageUsers && isSales && session?.user.role !== 'USER'
  const { data: org } = useQuery({ queryKey: ORG_KEY, queryFn: fetchOrg, enabled: isSalesHead, retry: false })
  const salesOrg = isSalesHead ? org : undefined
  const { data: myTeam } = useQuery({ queryKey: ['org', 'my-team'], queryFn: fetchMyTeam, enabled: isSales && !isSalesHead, retry: false })
  const levelFor = useMemo(() => (isSales ? teamLevels(isSalesHead ? org : undefined, myTeam) : undefined), [isSales, isSalesHead, org, myTeam])
  const isUser = session?.user.role === 'USER'
  // Which leads someone gets by themselves, and how long they talked.
  const salesTeam = useSalesTeamColumns(isSales && !isUser)
  // The server lets only admins and heads add users.
  const canAddUsers = canManageUsers && !isUser

  // Map the API columns onto the table's fixed columns: a fixed column is
  // hidden only when the API explicitly disables it for this department and
  // role. Columns not configured in the DB stay visible (fails open).
  const mappedHiddenColumns = useMemo<DepartmentUserColumnKey[]>(() => {
    const dynamic = dynamicColumnsQuery.data ?? []

    return USER_TABLE_COLUMN_KEYS.filter((key) => {
      const matches = dynamic.filter(
        (column) => resolveUserColumnKey(column.columnName) === key,
      )
      // Not configured for this department yet → keep the column visible.
      if (matches.length === 0) return false

      const anyEnabled = matches.some((column) => {
        if (column.visibility === false) return false
        return isUser
          ? column.enableUser === true && column.roleBPermission !== '0'
          : column.enableHead === true && column.roleAPermission !== '0'
      })

      return !anyEnabled
    })
  }, [dynamicColumnsQuery.data, isUser])

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [modal, setModal] = useState<ModalState>({ kind: 'none' })
  const [viewingAs, setViewingAs] =
    useState<DepartmentUser | null>(null)
  const { loginAs, busy: loggingInUserId } = useLoginAs()
  // Messages go to the app-wide toaster (components/ui/Toaster).
  const setToast = showToast
  const [updatingAttendanceFor, setUpdatingAttendanceFor] = useState<string | null>(null)
  const [updatingSeniorFor, setUpdatingSeniorFor] = useState<string | null>(null)
  const [updatingHelpTicketsFor, setUpdatingHelpTicketsFor] = useState<string | null>(null)
  const [updatingRoundRobinFor, setUpdatingRoundRobinFor] = useState<string | null>(null)
  const [autowebUserTab, setAutowebUserTab] = useState<'active' | 'exEmployees'>('active')
  const [updatingEmploymentFor, setUpdatingEmploymentFor] = useState<string | null>(null)
  const [offboardingReview, setOffboardingReview] = useState<{
    user: DepartmentUser
    isLoading: boolean
    blockers: Array<{ customerId: number | null; businessName: string; serviceType: string; status: string }>
    error?: string
  } | null>(null)


  // Update search state
  const handleSearchChange = (value: string) => {
    setSearch(value)
  }

  const isSalesDept = Boolean(deptType && deptType.toUpperCase().includes('SALES'))
  const isAutowebsionDept = useMemo(() => {
    if (!deptType) return false
    const norm = normalizeDepartmentTypeName(deptType)
    return (
      norm === 'AUTOWEBSION_DEPARTMENT' ||
      norm === 'WEBSITE_DEPARTMENT' ||
      norm === 'AUTOMATION_DEPARTMENT' ||
      deptType.toUpperCase().includes('AUTOWEB') ||
      deptType.toUpperCase().includes('WEBSITE') ||
      deptType.toUpperCase().includes('AUTOMATION')
    )
  }, [deptType])

  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  // Reset page when the search or active/ex-employee tab changes.
  useEffect(() => {
    setPage(0)
  }, [debouncedSearch, autowebUserTab])

  // Hit exact Autowebsion user endpoint: GET /api/autowebision/users/department/{departmentType}?page=0&size=10
  const autowebUsersQuery = useQuery({
    queryKey: ['autowebisionUsersDept', autowebUserTab, debouncedSearch.trim(), page, pageSize],
    queryFn: () =>
      fetchUsersByDepartmentType(
        'AUTOWEBSION_DEPARTMENT',
        page,
        pageSize,
        debouncedSearch.trim() || undefined,
        autowebUserTab === 'active',
      ),
    enabled: isAutowebsionDept,
  })

  // Live tab badges count
  const autowebTabCountsQuery = useQuery({
    queryKey: ['autowebisionDeptTabCounts'],
    queryFn: async () => {
      const [activeResponse, exResponse] = await Promise.all([
        fetchUsersByDepartmentType('AUTOWEBSION_DEPARTMENT', 0, 1, undefined, true),
        fetchUsersByDepartmentType('AUTOWEBSION_DEPARTMENT', 0, 1, undefined, false),
      ])
      return {
        autowebCount: activeResponse?.totalElements ?? 0,
        exEmployeeCount: exResponse?.totalElements ?? 0,
      }
    },
    enabled: isAutowebsionDept,
    staleTime: 30_000,
  })

  // Standard paginated query for Department Users
  const departmentUsersQuery = useDepartmentUsersList(
    {
      page,
      size: pageSize,
      search: debouncedSearch.trim() || undefined,
    },
    { enabled: !isAutowebsionDept },
  )

  // Load each member's customer activity for the latest seven calendar days.
  const reportStart = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    d.setHours(0, 0, 0, 0)
    return toLocalDateTime(d)
  }, [])
  const reportEnd = useMemo(() => {
    const d = new Date()
    d.setHours(23, 59, 59, 999)
    return toLocalDateTime(d)
  }, [])

  // Member details query - triggered when modal.kind === 'report'
  const memberDetailsQuery = useMemberDetails({
    userId: modal.kind === 'report' ? Number(modal.user.id) : 0,
    department: session?.user?.departmentType || 'GOOGLE_DEPARTMENT',
    startDate: reportStart,
    endDate: reportEnd,
    page: 0,
    size: 50,
  })

  // Convert backend member details to frontend WorkReportItem format
  const convertToWorkReportItems = (customers: OnboardingDashboardCustomerDTO[] = []): WorkReportItem[] => {
    return customers.map((c) => {
      const status = c.status === 'COMPLETED' ? 'COMPLETED' : c.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'PENDING'
      const delaySide = c.delaySide === 'CLIENT' ? 'CLIENT' : c.delaySide === 'OURS' ? 'OURS' : c.delaySide === 'TECH' ? 'TECH' : undefined
      
      return {
        id: String(c.customerId ?? Math.random()),
        customerName: c.customerName ?? c.ownerName ?? 'Customer',
        contactName: c.ownerName,
        city: c.city,
        status: status as WorkItemStatus,
        delayDays: c.delayDays ?? 0,
        delaySide: delaySide as DelaySide | undefined,
        reason: c.delayReason,
        remark: c.remark,
      }
    })
  }

  // Build person info from member details or fallback to modal user
  const person = useMemo(() => {
    if (memberDetailsQuery.data?.member) {
      return {
        name: memberDetailsQuery.data.member.name,
        email: memberDetailsQuery.data.member.email,
        dateLabel: 'Last 7 days',
        attendance: (memberDetailsQuery.data.statistics?.attendance === 'Present' ? 'PRESENT' : 'ABSENT') as Attendance,
        avatarText: memberDetailsQuery.data.member.name?.charAt(0).toUpperCase(),
        avatarSrc: memberDetailsQuery.data.member.avatar,
      }
    }
    // Fallback to modal user data
    if (modal.kind === 'report' && modal.user) {
      return {
        name: modal.user.name,
        email: modal.user.email,
        dateLabel: 'Last 7 days',
        attendance: (modal.user.isPresentToday ? 'PRESENT' : 'ABSENT') as Attendance,
        avatarText: modal.user.name?.charAt(0).toUpperCase(),
      }
    }
    return null
  }, [memberDetailsQuery.data, modal])

  // Get items from member details
  const items = useMemo(() => {
    if (memberDetailsQuery.data?.customers?.length) {
      return convertToWorkReportItems(memberDetailsQuery.data.customers)
    }
    return []
  }, [memberDetailsQuery.data])

  // Get target from member details
  const target = useMemo(() => {
    if (memberDetailsQuery.data?.statistics?.target) {
      return memberDetailsQuery.data.statistics.target
    }
    return 0
  }, [memberDetailsQuery.data])

  const reportSummary = useMemo(() => {
    const statistics = memberDetailsQuery.data?.statistics
    if (!statistics) return undefined
    return {
      target: statistics.target ?? 0,
      completed: statistics.completed ?? 0,
      achievedPercent: statistics.achievedPercentage ?? 0,
      delayed: statistics.delayed ?? 0,
      present: statistics.presentDays ?? 0,
      absent: statistics.absentDays ?? 0,
      clientSide: statistics.delaySideCounts?.clientSide ?? 0,
      ourSide: statistics.delaySideCounts?.ourSide ?? 0,
      techSide: statistics.delaySideCounts?.techSide ?? 0,
    }
  }, [memberDetailsQuery.data])

  // Map API users to DepartmentUser table structure
  const apiUsersList = useMemo<DepartmentUser[]>(() => {
    const allUsers: DepartmentUserApiItem[] = departmentUsersQuery.data?.data ?? []

    return allUsers.map((u, idx) => {
      const isPresent =
        u.isPresentToday !== undefined
          ? u.isPresentToday
          : (u as any).absent !== undefined
            ? !(u as any).absent
            : (u as any).isAbsent !== undefined
              ? !(u as any).isAbsent
              : u.absentDays !== undefined
                ? u.absentDays === 0
                : true

      const isSeniorUser = Boolean(
        u.isSeniorUser ?? (u as any).seniorUser ?? u.role === 'SENIOR_EXECUTIVE'
      )
      const isAddUserDb = Boolean(
        u.isAddUserDb ?? (u as any).addUserDb
      )

      const role = (
        u.role === 'HEAD' || u.isHead
          ? 'TEAM_LEAD'
          : isSeniorUser
            ? 'SENIOR_EXECUTIVE'
            : 'ONBOARDING_EXECUTIVE'
      ) as DepartmentUserRole

      return {
        id: String(u.id ?? u.username ?? `u-${idx}`),
        name: u.username || u.email,
        phone: u.contact || '—',
        email: u.email,
        role,
        rawRole: (u.role as string) || (u as any).rawRole,
        isSeniorUser,
        isAddUserDb,
        isRoundRobin: u.isRoundRobin !== false,
        departmentType: u.departmentType,
        joinedLabel: u.createdAt
          ? new Date(u.createdAt).toLocaleDateString('en-IN', {
              month: 'short',
              year: 'numeric',
            })
          : '—',
        target: u.target ?? 0,
        achievedPercent:
          u.achievedPercent ??
          (u.totalCompletedCustomers && u.target
            ? Math.round((u.totalCompletedCustomers / u.target) * 100)
            : 0),
        presentDays: u.presentDays ?? (isPresent ? 1 : 0),
        absentDays: u.absentDays ?? (isPresent ? 0 : 1),
        isPresentToday: isPresent,
        dynamicValues: { ...u } as Record<string, unknown>,
      }
    })
  }, [departmentUsersQuery.data?.data])

  const autowebUsersList = useMemo<DepartmentUser[]>(() => {
    if (!isAutowebsionDept) return []
    const rawData = autowebUsersQuery.data?.data || []
    return rawData.map((u: any, idx: number) => {
      const isPresent =
        u.isPresentToday !== undefined
          ? u.isPresentToday
          : u.absent !== undefined
            ? !u.absent
            : u.isAbsent !== undefined
              ? !u.isAbsent
              : u.absentDays !== undefined
                ? u.absentDays === 0
                : true

      const isSeniorUser = Boolean(
        u.isSeniorUser ?? u.seniorUser ?? String(u.role || '').toUpperCase().includes('SENIOR')
      )
      const isAddUserDb = Boolean(
        u.isAddUserDb ?? u.addUserDb
      )

      const roleStr = String(u.role || '').toUpperCase()
      const role = (
        roleStr.includes('HEAD')
          ? 'TEAM_LEAD'
          : roleStr.includes('SUB') || roleStr.includes('USER_2')
            ? 'ONBOARDING_EXECUTIVE'
            : isSeniorUser
              ? 'SENIOR_EXECUTIVE'
              : 'DEPARTMENT_USER'
      ) as DepartmentUserRole

      return {
        id: String(u.id ?? u.username ?? `auto-u-${idx}`),
        name: u.username || u.email || 'User',
        phone: u.contact || u.phoneNumber || '—',
        email: u.email || '—',
        role,
        rawRole: u.role,
        isSeniorUser,
        isAddUserDb,
        isRoundRobin: u.isRoundRobin !== false,
        departmentType: u.departmentType,
        joinedLabel: u.createdAt
          ? new Date(u.createdAt).toLocaleDateString('en-IN', {
              month: 'short',
              year: 'numeric',
            })
          : '—',
        target: u.target ?? 0,
        achievedPercent: u.achievedPercent ?? 0,
        presentDays: u.presentDays ?? (isPresent ? 1 : 0),
        absentDays: u.absentDays ?? (isPresent ? 0 : 1),
        isPresentToday: isPresent,
        isEmployeeActive: u.isEmployeeActive !== false,
        uncompletedCustomerCount: Number(u.uncompletedCustomerCount ?? 0),
        dynamicValues: { ...u } as Record<string, unknown>,
      }
    })
  }, [isAutowebsionDept, autowebUsersQuery.data])

  const users = useMemo(() => {
    const list = isAutowebsionDept ? autowebUsersList : apiUsersList
    return levelFor ? list.map((user) => ({ ...user, level: levelFor(user.email) })) : list
  }, [isAutowebsionDept, autowebUsersList, apiUsersList, levelFor])

  const isUsersRefreshing = isAutowebsionDept
    ? autowebUsersQuery.isFetching || autowebTabCountsQuery.isFetching
    : departmentUsersQuery.isFetching
  const usersListQuery = isAutowebsionDept ? autowebUsersQuery : departmentUsersQuery
  const isUsersListDimmed =
    usersListQuery.isFetching && !usersListQuery.isLoading

  const totalUsers = isAutowebsionDept
    ? (autowebUsersQuery.data?.totalElements ?? users.length)
    : (departmentUsersQuery.data?.totalElements ?? users.length)

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase()

    if (!term) {
      return users
    }

    return users.filter((user) =>
      [user.name, user.phone, user.email].some((field) =>
        field.toLowerCase().includes(term),
      ),
    )
  }, [users, search])

  const presentToday = users.filter(
    (user) => user.isPresentToday,
  ).length

  function handleExportCSV() {
    if (filteredUsers.length === 0) {
      notify.error('No users found to export.')
      return
    }
    const headers = ['Name', 'Phone', 'Email', 'Role', 'Target', 'Achieved %', 'Present Days', 'Absent Days']
    const rows = filteredUsers.map((u) => [
      `"${u.name.replace(/"/g, '""')}"`,
      `"${u.phone.replace(/"/g, '""')}"`,
      `"${u.email.replace(/"/g, '""')}"`,
      `"${(u.level?.name ?? u.role).replace(/"/g, '""')}"`,
      u.target,
      `${u.achievedPercent}%`,
      u.presentDays,
      u.absentDays,
    ])
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${isAutowebsionDept ? 'autowebsion-users' : 'department-users'}-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function closeModal() {
    setModal({ kind: 'none' })
  }

  async function handleCreate(values: DepartmentUserFormValues) {
    try {
      const currentUser = session?.user
      const deptType =
        isAutowebsionDept
          ? 'AUTOWEBSION_DEPARTMENT'
          : currentUser?.departmentType ||
            (departmentId === 'google' ? 'GOOGLE_DEPARTMENT' : 'ONBOARDING_DEPARTMENT')

      await createDepartmentUser({
        username: (values.username || values.name || '').trim(),
        email: (values.email || '').trim(),
        password: values.password || '',
        phoneNumber: values.phoneNumber || values.phone || '',
        calendlyLink: values.calendlyLink?.trim() || null,
        departmentType: deptType,
        role: 'DEPARTMENT_USER',
        isHead: false,
        headUser: currentUser?.email || '',
      })
      notifyUserCreated(values.username || values.name || '', values.email || '')

      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
        await autowebTabCountsQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
      closeModal()
      notify.success('User created successfully')
    } catch (err: unknown) {
      console.error('Failed to create department user:', err)
      const msg = err instanceof Error ? err.message : 'Unable to create user'
      notify.error('Failed to add user', { description: msg })
    }
  }

  async function handleEdit(
    user: DepartmentUser,
    values: DepartmentUserFormValues,
  ) {
    try {
      const currentUser = session?.user
      const deptType =
        currentUser?.departmentType ||
        (departmentId === 'google' ? 'GOOGLE_DEPARTMENT' : 'ONBOARDING_DEPARTMENT')

      await updateDepartmentUser({
        id: user.id,
        username: (values.username || values.name || '').trim(),
        email: (values.email || '').trim(),
        password: values.password || undefined,
        phoneNumber: values.phoneNumber || values.phone || undefined,
        target: values.target || undefined,
        role: values.role || 'DEPARTMENT_USER',
        departmentType: deptType,
        isHead: false,
      })
      notifyUserUpdated(values.username || values.name || user.name || '', values.email || user.email || '')

      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
        await autowebTabCountsQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
      closeModal()
    } catch (err: unknown) {
      console.error('Failed to update department user:', err)
      const msg = err instanceof Error ? err.message : 'Unable to update user'
      notify.error('Failed to update user', { description: msg })
    }
  }


  function resolveUserId(targetUser: DepartmentUser): number | undefined {
    const candidates = [
      targetUser.id,
      targetUser.dynamicValues?.id,
      targetUser.dynamicValues?.userId,
      targetUser.dynamicValues?.departmentId,
    ]
    for (const c of candidates) {
      if (c !== undefined && c !== null && c !== '') {
        const n = Number(c)
        if (Number.isFinite(n) && n > 0) return n
      }
    }
    const currentSession = getSession()
    if (
      currentSession?.user?.id &&
      (targetUser.email?.toLowerCase() === currentSession.user.email?.toLowerCase() ||
       targetUser.name?.toLowerCase() === currentSession.user.username?.toLowerCase() ||
       targetUser.name?.toLowerCase() === currentSession.user.name?.toLowerCase())
    ) {
      const n = Number(currentSession.user.id)
      if (Number.isFinite(n) && n > 0) return n
    }
    return undefined
  }

  async function handleAttendanceToggle(targetUser: DepartmentUser, isPresent: boolean) {
    const numericId = resolveUserId(targetUser)
    if (!numericId) {
      console.error('[Attendance] Could not resolve numeric user ID for:', targetUser)
      setToast({ type: 'error', title: 'Error', message: 'Valid user ID is required to update attendance.' })
      return
    }

    setUpdatingAttendanceFor(targetUser.id)
    try {
      await updateUserAttendance(numericId, isPresent)
      setToast({
        type: 'success',
        title: isPresent ? 'Marked Present' : 'Marked Absent',
        message: `Attendance for ${targetUser.name} updated to ${isPresent ? 'Present' : 'Absent'} successfully!`,
      })
      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
    } catch (err: unknown) {
      console.error('Failed to update attendance:', err)
      const msg = err instanceof Error ? err.message : 'Failed to update attendance'
      setToast({ type: 'error', title: 'Attendance Error', message: msg })
    } finally {
      setUpdatingAttendanceFor(null)
    }
  }

  async function handleReviewOffboarding(targetUser: DepartmentUser) {
    const numericId = resolveUserId(targetUser)
    if (!numericId) {
      notify.error('Unable to open customer completion details for this user.')
      return
    }
    setOffboardingReview({ user: targetUser, isLoading: true, blockers: [] })
    try {
      const response = await fetchAutowebEmployeeOffboardingCheck(numericId)
      const data = response?.data ?? response
      setOffboardingReview({
        user: targetUser,
        isLoading: false,
        blockers: Array.isArray(data?.blockers) ? data.blockers : [],
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to load assigned customers.'
      setOffboardingReview({ user: targetUser, isLoading: false, blockers: [], error: message })
    }
  }

  async function handleEmploymentStatusToggle(targetUser: DepartmentUser, isEmployeeActive: boolean) {
    const numericId = resolveUserId(targetUser)
    if (!numericId) {
      notify.error('A valid user ID is required to update employment status.')
      return
    }
    if (!isEmployeeActive && Number(targetUser.uncompletedCustomerCount ?? 0) > 0) {
      await handleReviewOffboarding(targetUser)
      return
    }

    setUpdatingEmploymentFor(targetUser.id)
    try {
      await updateAutowebEmployeeStatus(numericId, isEmployeeActive)
      notify.success(isEmployeeActive ? 'Employee status restored.' : 'User marked as ex employee.')
      await Promise.all([autowebUsersQuery.refetch(), autowebTabCountsQuery.refetch()])
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to update employment status.'
      notify.error('Failed to update employee status', { description: message })
      if (!isEmployeeActive) await handleReviewOffboarding(targetUser)
    } finally {
      setUpdatingEmploymentFor(null)
    }
  }

  async function handleSeniorUserToggle(targetUser: DepartmentUser, isSenior: boolean) {
    const numericId = resolveUserId(targetUser)
    const rawDept =
      targetUser.departmentType ||
      (targetUser.dynamicValues?.departmentType as string) ||
      session?.user?.departmentType ||
      'ONBOARDING_DEPARTMENT'

    const rawRole = (targetUser.dynamicValues?.role as string) || targetUser.rawRole
    const validBackendRole =
      rawRole === 'DEPARTMENT_HEAD' ||
      rawRole === 'DEPARTMENT_SUB_USER' ||
      rawRole === 'SUPERADMIN' ||
      rawRole === 'DEPARTMENT_SFP'
        ? rawRole
        : 'DEPARTMENT_USER'

    setUpdatingSeniorFor(targetUser.id)
    try {
      await updateDepartmentUser({
        id: numericId ?? targetUser.id,
        username: targetUser.name,
        email: targetUser.email,
        isSeniorUser: isSenior,
        departmentType: rawDept,
        role: validBackendRole,
      })
      setToast({
        type: 'success',
        title: 'Senior Status Updated',
        message: `Senior user status updated to ${isSenior ? 'Yes' : 'No'} for ${targetUser.name}!`,
      })
      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
    } catch (err: unknown) {
      console.error('Failed to update senior user status:', err)
      const msg = err instanceof Error ? err.message : 'Failed to update senior user status'
      setToast({ type: 'error', title: 'Senior Status Error', message: msg })
    } finally {
      setUpdatingSeniorFor(null)
    }
  }

  async function handleRoundRobinToggle(targetUser: DepartmentUser, enabled: boolean) {
    const numericId = resolveUserId(targetUser)
    if (!numericId) {
      notify.error('A valid user ID is required to update round robin.')
      return
    }

    setUpdatingRoundRobinFor(targetUser.id)
    try {
      await updateUserRoundRobin(numericId, enabled)
      notify.success(
        enabled
          ? `${targetUser.name} will get new customers in round robin.`
          : `${targetUser.name} is skipped in round robin.`,
      )
      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
    } catch (err: unknown) {
      notify.error('Failed to update round robin', {
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setUpdatingRoundRobinFor(null)
    }
  }

  async function handleHelpTicketsToggle(targetUser: DepartmentUser, enabled: boolean) {
    const numericId = resolveUserId(targetUser)
    const rawDept =
      targetUser.departmentType ||
      (targetUser.dynamicValues?.departmentType as string) ||
      session?.user?.departmentType ||
      'ONBOARDING_DEPARTMENT'

    setUpdatingHelpTicketsFor(targetUser.id)
    try {
      const payload: UserActionPayload = enabled
        ? {
            action: 'ADD',
            userId: numericId,
            name: targetUser.name || '',
            email: targetUser.email,
            password: (targetUser.dynamicValues?.password as string) || 'SYNC_LOCKED',
            phone: targetUser.phone !== '—' ? targetUser.phone : null,
            role: (targetUser.dynamicValues?.role as string) || 'CUSTOMER',
            status: 'ACTIVE',
            timezone: (targetUser.dynamicValues?.timezone as string) || 'Asia/Kolkata',
            departmentName: rawDept,
            departmentType: rawDept,
          }
        : {
            action: 'DELETE',
            userId: numericId,
            email: targetUser.email,
          }

      const res = await performUserAction(payload)
      if (res && res.success === false) {
        throw new Error(res.message || 'Action failed')
      }

      setToast({
        type: 'success',
        title: 'Ticket DB Updated',
        message: `User ${targetUser.name} ${enabled ? 'added to' : 'removed from'} Help Tickets database successfully!`,
      })
      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
    } catch (err: unknown) {
      console.error('Failed to update Help Tickets database status:', err)
      const msg = err instanceof Error ? err.message : 'Failed to update ticket database access'
      setToast({ type: 'error', title: 'Ticket DB Error', message: msg })
    } finally {
      setUpdatingHelpTicketsFor(null)
    }
  }


  async function handleDelete(user: DepartmentUser) {
    setModal((prev) =>
      prev.kind === 'delete' ? { ...prev, isDeleting: true, error: undefined } : prev,
    )
    try {
      await deleteDepartmentUser({
        id: user.id,
      })
      notifyUserDeleted(user.name || '', user.email || '')
      if (isAutowebsionDept) {
        await autowebUsersQuery.refetch()
        await autowebTabCountsQuery.refetch()
      } else {
        await departmentUsersQuery.refetch()
      }
      closeModal()
      setToast({
        type: 'success',
        title: 'User removed',
        message: `${user.name || user.email || 'User'} was removed successfully.`,
      })
    } catch (err: unknown) {
      console.error('Failed to delete department user:', err)
      const rawMsg = err instanceof Error ? err.message : String(err)
      const isAssignedConflict =
        rawMsg.toLowerCase().includes('assigned') ||
        rawMsg.toLowerCase().includes('assign') ||
        rawMsg.toLowerCase().includes('customer') ||
        rawMsg.toLowerCase().includes('lead')

      if (isAssignedConflict) {
        const conflictMsg = isSalesDept
          ? 'First you need to assign leads of this user to another user.'
          : 'First you need to assign customer of this user to another user.'
        setModal({
          kind: 'cannotDelete',
          user,
          message: conflictMsg,
        })
        setToast({
          type: 'error',
          title: 'Cannot Remove User',
          message: conflictMsg,
        })
      } else {
        setModal((prev) =>
          prev.kind === 'delete' ? { ...prev, isDeleting: false, error: rawMsg } : prev,
        )
        setToast({ type: 'error', title: 'Failed to remove user', message: rawMsg })
      }
    }
  }

  return (
    <>
      {viewingAs ? (
        <ImpersonationBanner
          name={viewingAs.name}
          onExit={() => setViewingAs(null)}
        />
      ) : null}

      {isAutowebsionDept ? (
        <div className="space-y-4 mb-4">
          {/* Top Toolbar: Tabs on left, Actions on right */}
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
            {/* Active and former employees have separate views. */}
            <div className="flex w-full items-center gap-1 rounded-xl bg-slate-100/90 p-1.5 border border-slate-200/80 sm:inline-flex sm:w-auto">
              <button
                type="button"
                title="AUTOWEBSION"
                onClick={() => setAutowebUserTab('active')}
                className={`relative h-9 inline-flex items-center justify-center rounded-lg px-3.5 text-sm font-semibold transition-colors ${autowebUserTab === 'active' ? 'text-purple-600' : 'text-slate-600 hover:bg-white/60'}`}
              >
                {autowebUserTab === 'active' ? (
                  <motion.span
                    layoutId="autoweb-user-tab-pill"
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                ) : null}
                <span className="relative z-10 inline-flex items-center">
                  <Building className="h-4 w-4 shrink-0 sm:mr-1.5" aria-hidden="true" />
                  <span>AUTOWEBSION</span>
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${autowebUserTab === 'active' ? 'bg-purple-100 text-purple-800' : 'bg-slate-200 text-slate-600'}`}
                  >
                    {autowebTabCountsQuery.data?.autowebCount ?? '…'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                title="Ex employees"
                onClick={() => setAutowebUserTab('exEmployees')}
                className={`relative h-9 inline-flex items-center justify-center rounded-lg px-3.5 text-sm font-semibold transition-colors ${autowebUserTab === 'exEmployees' ? 'text-rose-600' : 'text-slate-600 hover:bg-white/60'}`}
              >
                {autowebUserTab === 'exEmployees' ? (
                  <motion.span
                    layoutId="autoweb-user-tab-pill"
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                ) : null}
                <span className="relative z-10 inline-flex items-center">
                  <UserRoundX className="h-4 w-4 shrink-0 sm:mr-1.5" aria-hidden="true" />
                  <span>Ex employees</span>
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${autowebUserTab === 'exEmployees' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-600'}`}>
                    {autowebTabCountsQuery.data?.exEmployeeCount ?? '…'}
                  </span>
                </span>
              </button>
            </div>

            {/* Action Buttons: Export, Department Learning, Bulk Assign, Add User — always one row
                (bug list); the row scrolls sideways on a narrow phone instead of wrapping. */}
            <div className="flex flex-nowrap items-center gap-2.5 max-w-full overflow-x-auto whitespace-nowrap [&>*]:shrink-0">
              <Button
                type="button"
                variant="secondary"
                onClick={handleExportCSV}
                className="h-10 rounded-xl border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-none hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <Download className="mr-2 h-4 w-4 text-slate-500" />
                Export
              </Button>

              <Button
                type="button"
                className="h-10 rounded-xl border border-amber-300 bg-amber-400 px-4 text-xs sm:text-sm font-semibold text-amber-950 opacity-100 shadow-none"
                title="Department Learning"
              >
                <BookOpen className="mr-2 h-4 w-4" />
                Department Learning
              </Button>

              {canManageUsers ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setModal({ kind: 'bulkAssign' })}
                    className="h-10 rounded-xl border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-none hover:bg-slate-50"
                  >
                    <UsersRound className="mr-2 h-4 w-4 text-blue-600" />
                    Bulk Assign
                  </Button>
                  {canAddUsers ? (
                    <Button
                      className="head-primary-button"
                      onClick={() => setModal({ kind: 'create' })}
                    >
                      <Icon name="userPlus" size={16} />
                      Add User
                    </Button>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>

          <SearchBar
            value={search}
            onChange={handleSearchChange}
            placeholder="Search by name, number or email..."
          />
        </div>
      ) : (
        <div className="head-toolbar">
          <SearchBar
            value={search}
            onChange={handleSearchChange}
            placeholder="Search by name, number or email"
          />

          <LearningButton newCount={2} />
          {salesTeam.importButton}

          {canManageUsers ? (
            <>
              <Button
                variant="secondary"
                onClick={() => setModal({ kind: 'bulkAssign' })}
                className="inline-flex items-center gap-2"
              >
                <UsersRound className="h-4 w-4" />
                Bulk Assign
              </Button>
              {canAddUsers ? (
                <Button
                  className="head-primary-button"
                  onClick={() => setModal({ kind: 'create' })}
                >
                  <Icon name="userPlus" size={16} />
                  Add User
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      )}

      <SectionCard
        title={
          isAutowebsionDept
            ? autowebUserTab === 'active' ? 'AUTOWEBSION Users' : 'Ex Employees'
            : isSales ? 'Sales team' : 'Department Users'
        }
        meta={
          <>
            <Pill tone="info" size="sm">
              {filteredUsers.length} users
            </Pill>

            <Pill tone="success" size="sm">
              {presentToday} present today
            </Pill>
          </>
        }
        hint={salesTeam.hint ?? 'Attendance & achievement · this month'}
      >
        <div
          className={`transition-opacity${isUsersListDimmed ? ' opacity-60 pointer-events-none' : ''}`}
          aria-busy={isUsersListDimmed}
        >
          <DepartmentUsersTable
            users={filteredUsers}
            emptyMessage={
              isAutowebsionDept
                ? autowebUsersQuery.isLoading
                  ? 'Loading users…'
                  : autowebUsersQuery.isError
                    ? 'Unable to load users. Please try again.'
                    : autowebUserTab === 'active'
                      ? 'No active Autowebsion users found.'
                      : 'No ex employees found.'
                : departmentUsersQuery.isLoading
                  ? 'Loading users…'
                  : departmentUsersQuery.isError
                    ? 'Unable to load users. Please try again.'
                    : 'No users found.'
            }
            hiddenColumns={[
              ...columnFeatures.hiddenColumns,
              ...mappedHiddenColumns,
            ]}
            canEditActions={canManageUsers}
            totalUsers={totalUsers}
            onView={(user) => setModal({ kind: 'report', user })}
            onEdit={(user) => setModal({ kind: 'edit', user })}
            onDelete={(user) =>
              setModal({ kind: 'delete', user })
            }
            onLoginAs={(user) => void loginAs(user, user.id)}
            loggingInUserId={loggingInUserId}
            extraColumns={salesTeam.columns}
            renderExpanded={(user) => (
              <UserDetails
                user={user}
                onAttendanceToggle={handleAttendanceToggle}
                onSeniorUserToggle={handleSeniorUserToggle}
                onHelpTicketsToggle={handleHelpTicketsToggle}
                onRoundRobinToggle={isSalesDept || user.role === 'TEAM_LEAD' ? undefined : handleRoundRobinToggle}
                isUpdatingRoundRobin={updatingRoundRobinFor === user.id}
                onEmployeeStatusChange={isAutowebsionDept && user.rawRole !== 'DEPARTMENT_HEAD' ? handleEmploymentStatusToggle : undefined}
                onReviewOffboarding={isAutowebsionDept && user.rawRole !== 'DEPARTMENT_HEAD' ? handleReviewOffboarding : undefined}
                isUpdatingAttendance={updatingAttendanceFor === user.id}
                isUpdatingSenior={updatingSeniorFor === user.id}
                isUpdatingHelpTickets={updatingHelpTicketsFor === user.id}
                isUpdatingEmployment={updatingEmploymentFor === user.id}
                canManage={canManageUsers}
              />
            )}
          />
          <div className="p-4 border-t border-slate-200 bg-[#fafcff]/60">
            <TablePagination
              page={page}
              pageSize={pageSize}
              totalResults={totalUsers}
              onPageChange={setPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize)
                setPage(0)
              }}
              pageSizeOptions={[10, 20, 50, 100]}
              disabled={isUsersRefreshing}
            />
          </div>
        </div>
      </SectionCard>

      {salesTeam.below}

      {salesOrg && modal.kind === 'create' ? (
        <AddPersonDialog
          org={salesOrg}
          team={deptType || 'SALES_DEPARTMENT'}
          onClose={closeModal}
          onAdded={(name) => {
            closeModal()
            void departmentUsersQuery.refetch()
            notify.success(`${name} added.`)
          }}
        />
      ) : null}

      {salesOrg && modal.kind === 'delete' ? (
        <RemovePeopleDialog
          org={salesOrg}
          emails={[modal.user.email]}
          onClose={closeModal}
          onRemoved={() => {
            closeModal()
            void departmentUsersQuery.refetch()
            notify.success('User removed.')
          }}
        />
      ) : null}

      {canManageUsers && !salesOrg ? (
        <UserFormModal
          open={modal.kind === 'create'}
          mode="create"
          onClose={closeModal}
          onSubmit={handleCreate}
          departmentType={session?.user?.departmentType || ''}
        />
      ) : null}

      {canManageUsers ? (
        <BulkAssignModal
          open={modal.kind === 'bulkAssign'}
          onClose={closeModal}
          onTransferred={async () => {
            if (isAutowebsionDept) {
              await autowebUsersQuery.refetch()
            } else {
              await departmentUsersQuery.refetch()
            }
          }}
        />
      ) : null}

      {canManageUsers && modal.kind === 'edit' ? (
        <UserFormModal
          open
          mode="edit"
          initialValues={{
            name: modal.user.name,
            phone: modal.user.phone,
            target: modal.user.target,
            email: modal.user.email,
            role: modal.user.role,
          }}
          onClose={closeModal}
          onSubmit={(values) =>
            handleEdit(modal.user, values)
          }
        />
      ) : null}

      {canManageUsers && !salesOrg && modal.kind === 'delete' ? (
        <ConfirmDialog
          open
          title="Remove user?"
          message={`${modal.user.name} will lose access to the department panel.`}
          confirmLabel="Remove"
          confirmLoadingLabel="Removing..."
          isLoading={modal.isDeleting}
          error={modal.error}
          onClose={closeModal}
          onConfirm={() => handleDelete(modal.user)}
        />
      ) : null}

      {modal.kind === 'cannotDelete' ? (
        <ConfirmDialog
          open
          title="Cannot Remove User"
          message={
            <div className="space-y-2">
              <p className="font-semibold text-amber-700 text-sm">
                {modal.message}
              </p>
              <p className="text-xs text-slate-500">
                <strong>{modal.user.name || modal.user.email}</strong> currently has{' '}
                {isSalesDept ? 'leads' : 'customers'} assigned in this department. Please reassign their{' '}
                {isSalesDept ? 'leads' : 'customers'} to another user before removing them.
              </p>
            </div>
          }
          confirmLabel={isSalesDept ? 'Reassign Leads' : 'Reassign Customers'}
          cancelLabel="Close"
          onClose={closeModal}
          onConfirm={() => setModal({ kind: 'bulkAssign' })}
        />
      ) : null}

      {modal.kind === 'report' && person ? (
        <StaffReportModal
          open
          onClose={closeModal}
          person={person}
          items={items}
          target={target}
          summary={reportSummary}
          hint={memberDetailsQuery.isLoading ? 'Loading the last 7 days…' : 'Showing customer activity from the last 7 days'}
          onRefresh={() => memberDetailsQuery.refetch()}
          isRefreshing={memberDetailsQuery.isFetching && !memberDetailsQuery.isLoading}
        />
      ) : null}

      <Modal
        open={Boolean(offboardingReview)}
        onClose={() => setOffboardingReview(null)}
        title="Complete customers first"
        description={offboardingReview?.user.name || offboardingReview?.user.email}
        size="md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <p>Marking this user as an ex employee is available only after every assigned customer service is marked <strong>Completed</strong>. Pending and in-progress services must be finished first.</p>
          </div>
          {offboardingReview?.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading assigned customers…
            </div>
          ) : offboardingReview?.error ? (
            <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{offboardingReview.error}</p>
          ) : offboardingReview?.blockers.length ? (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {offboardingReview.blockers.map((blocker, index) => (
                <div key={`${blocker.customerId ?? 'customer'}-${blocker.serviceType}-${index}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{blocker.businessName || 'Customer'}</p>
                    <p className="text-xs text-slate-500">{blocker.serviceType}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">{blocker.status.replaceAll('_', ' ')}</span>
                </div>
              ))}
            </div>
          ) : offboardingReview ? (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">All assigned customer services are completed. Refresh the users list to update the toggle.</p>
          ) : null}
          <div className="flex justify-end border-t border-slate-100 pt-3">
            <Button variant="secondary" onClick={() => setOffboardingReview(null)}>Close</Button>
          </div>
        </div>
      </Modal>

    </>
  )
}
