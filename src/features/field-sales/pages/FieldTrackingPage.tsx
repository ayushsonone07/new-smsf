import { ResponsiveTabs, StatGrid } from '../../../components/ui/Layout'
import { useCallback, useEffect, useState } from 'react'
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Target,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react'
import { getSession } from '../../../app/auth/session'
import type { FeaturePermission } from '../../permissions/types/permission.types'
import {
  getFieldSalesDashboard,
  getFieldSalesStatus,
  type FieldSalesDashboardEmployee,
} from '../../../api/field-sales.api'
import { formatDateTime, formatKm, formatMinutes, toLocalYmd } from '../fieldSalesUtils'
import {
  AttendanceBadge,
  KpiCard,
  MapLink,
  SectionEmpty,
  SectionError,
  SectionLoading,
} from '../components/FieldSalesUi'
import { btnSecondary, errorMessage, inputClass, tdClass, thClass } from '../components/fieldSalesStyles'
import { EmployeeTimelineDrawer } from '../components/EmployeeTimelineDrawer'
import { FieldTrackingMapTab } from '../components/FieldTrackingMapTab'
import { FieldSalesActivityFeedTab } from '../components/FieldSalesActivityFeedTab'
import type { TimelineTarget } from '../fieldTrackingUtils'
import {
  ContactsCollectedTab,
  CustomersVisitedTab,
  LiveLocationTab,
} from '../components/FieldSalesActivityTabs'
import { FieldSalesEmployeesTab } from '../components/FieldSalesEmployeesTab'

type TabKey = 'map' | 'overview' | 'activity' | 'live' | 'customers' | 'contacts' | 'employees'

interface FieldTrackingPageProps {
  /** Passed by the department portal screen registry; unused here. */
  feature?: FeaturePermission
  variant?: 'portal' | 'admin'
}

interface Notice {
  message: string
  tone: 'success' | 'error'
}

function EmployeesTable({
  employees,
  onSelect,
}: {
  employees: FieldSalesDashboardEmployee[]
  onSelect: (employee: FieldSalesDashboardEmployee) => void
}) {
  if (employees.length === 0) {
    return <SectionEmpty message="No field employees found for this date." />
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="bg-slate-50">
          <tr>
            <th className={thClass}>Name</th>
            <th className={thClass}>Phone</th>
            <th className={thClass}>Branch</th>
            <th className={thClass}>Attendance</th>
            <th className={thClass}>Late</th>
            <th className={thClass}>First login</th>
            <th className={thClass}>Last logout</th>
            <th className={thClass}>Worked</th>
            <th className={thClass}>Distance</th>
            <th className={thClass}>Check-ins</th>
            <th className={thClass}>Leads (asg / conv)</th>
            <th className={thClass}>Calls</th>
            <th className={thClass}>CRM user</th>
            <th className={thClass}>Last location</th>
            <th className={thClass}>Last seen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {employees.map((employee) => (
            <tr
              key={employee.empId}
              className="cursor-pointer hover:bg-indigo-50/40"
              onClick={() => onSelect(employee)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(employee)
                }
              }}
              tabIndex={0}
              title="View timeline"
            >
              <td className={tdClass}>
                <div className="font-semibold text-slate-900">{employee.name || '—'}</div>
                <div className="text-xs text-slate-500">Emp ID {employee.empId}</div>
              </td>
              <td className={tdClass}>{employee.phone || '—'}</td>
              <td className={tdClass}>{employee.branch || '—'}</td>
              <td className={tdClass}>
                <AttendanceBadge value={employee.attendance} />
              </td>
              <td className={tdClass}>{employee.lateTime || '—'}</td>
              <td className={tdClass}>{formatDateTime(employee.firstLogin)}</td>
              <td className={tdClass}>{formatDateTime(employee.lastLogout)}</td>
              <td className={tdClass}>{employee.totalWorkedHours || '—'}</td>
              <td className={tdClass}>
                {employee.distanceKm !== null && employee.distanceKm !== undefined
                  ? formatKm(employee.distanceKm)
                  : employee.totalDistance || '—'}
              </td>
              <td className={tdClass}>{employee.checkinCount ?? 0}</td>
              <td className={tdClass}>
                {employee.leadsAssigned ?? 0} / {employee.leadsConverted ?? 0}
              </td>
              <td className={tdClass}>{employee.callsMade ?? 0}</td>
              <td className={tdClass}>
                {employee.crmUserId !== null && employee.crmUserId !== undefined ? (
                  <div>
                    <div className="font-semibold text-slate-900">
                      {employee.crmUserName || `User #${employee.crmUserId}`}
                    </div>
                    {employee.crmUserEmail ? (
                      <div className="text-xs text-slate-500">{employee.crmUserEmail}</div>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-amber-600">Not linked</span>
                )}
              </td>
              <td className="max-w-xs px-3 py-2 text-sm text-slate-700">
                {employee.lastLocation ? (
                  <div className="space-y-0.5">
                    <div className="line-clamp-2 text-xs">{employee.lastLocation.address || '—'}</div>
                    <MapLink lat={employee.lastLocation.latitude} lng={employee.lastLocation.longitude} />
                  </div>
                ) : (
                  '—'
                )}
              </td>
              <td className={tdClass}>{formatDateTime(employee.lastLocation?.lastSeen)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function FieldTrackingPage({ variant = 'portal' }: FieldTrackingPageProps) {
  const session = getSession()
  const role = session?.user.role
  const isAdmin = role === 'ADMIN'
  const canManage = isAdmin || role === 'HEAD'
  const queryClient = useQueryClient()

  const today = toLocalYmd()
  const [date, setDate] = useState(today)
  const [empFilter, setEmpFilter] = useState('')
  const [tab, setTab] = useState<TabKey>('map')
  const [selected, setSelected] = useState<TimelineTarget | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), notice.tone === 'error' ? 7000 : 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  const notify = (message: string, tone: 'success' | 'error' = 'success') => setNotice({ message, tone })
  const openTimeline = useCallback((target: TimelineTarget) => setSelected(target), [])
  const closeTimeline = useCallback(() => setSelected(null), [])

  const statusQuery = useQuery({
    queryKey: ['field-sales', 'status'],
    queryFn: getFieldSalesStatus,
    staleTime: 5 * 60_000,
  })
  const configured = statusQuery.data?.configured === true

  const dashboardQuery = useQuery({
    queryKey: ['field-sales', 'dashboard', date],
    queryFn: () => getFieldSalesDashboard(date),
    enabled: configured,
    staleTime: 30_000,
  })

  const fetchingCount = useIsFetching({ queryKey: ['field-sales'] })
  const refreshing = fetchingCount > 0

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['field-sales'] })
  }

  const employees = dashboardQuery.data?.employees ?? []
  const summary = dashboardQuery.data?.summary
  const empId = empFilter || undefined

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'map', label: 'Map' },
    { key: 'overview', label: 'Overview' },
    { key: 'activity', label: 'Activity' },
    { key: 'live', label: 'Live location' },
    { key: 'customers', label: 'Customers visited' },
    { key: 'contacts', label: 'Contacts collected' },
    ...(canManage ? [{ key: 'employees' as TabKey, label: 'Employees' }] : []),
  ]

  return (
    <div className={`space-y-4 ${variant === 'admin' ? 'p-4 sm:p-6' : ''}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {/* UI standard: inside the department portal the shell topbar already shows the page
              title (h1); a second h1 here duplicated it. Only the admin page renders its own. */}
          {variant === 'admin' ? <h1 className="text-xl font-bold text-slate-900">Field Tracking</h1> : null}
          {/* Inside the department portal the shell's page header already shows this line. */}
          {variant === 'admin' ? (
            <p className="text-sm text-slate-500">
              Lystloc attendance, visits, distance and live location
              {canManage ? ' for your field sales team' : ''}.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold text-slate-600">
            <span className="mb-1 flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" /> Date
            </span>
            <input
              type="date"
              className={inputClass}
              value={date}
              max={today}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value)
              }}
            />
          </label>
          {canManage && configured && employees.length > 0 ? (
            <label className="text-xs font-semibold text-slate-600">
              <span className="mb-1 block">Employee</span>
              <select className={inputClass} value={empFilter} onChange={(e) => setEmpFilter(e.target.value)}>
                <option value="">All employees</option>
                {employees.map((e) => (
                  <option key={e.empId} value={e.empId}>
                    {e.name || e.empId}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button type="button" className={`${btnSecondary} h-[38px]`} onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {notice ? (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-2 text-sm font-medium ${
            notice.tone === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {notice.message}
        </div>
      ) : null}

      {statusQuery.isPending ? (
        <SectionLoading message="Checking Lystloc connection..." />
      ) : statusQuery.isError ? (
        <SectionError message={errorMessage(statusQuery.error)} onRetry={() => void statusQuery.refetch()} />
      ) : !configured ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-4 text-amber-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />
          <div>
            <div className="font-bold">Lystloc API key not configured on the server</div>
            <div className="text-sm">
              Ask the backend administrator to set the Lystloc API key in the server configuration, then refresh this page.
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* UI standard: shared ResponsiveTabs (scrolls sideways on phones instead of wrapping into
              3 rows; arrow-key navigation; brand colour). */}
          <ResponsiveTabs<TabKey>
            ariaLabel="Field tracking sections"
            tabs={tabs}
            active={tab}
            onChange={setTab}
          />

          {tab === 'overview' ? (
            dashboardQuery.isPending ? (
              <SectionLoading message="Loading field tracking dashboard..." />
            ) : dashboardQuery.isError ? (
              <SectionError message={errorMessage(dashboardQuery.error)} onRetry={() => void dashboardQuery.refetch()} />
            ) : (
              <div className="space-y-4">
                <StatGrid min={170}>
                  <KpiCard label="Total employees" value={summary?.totalEmployees ?? 0} icon={<Users className="h-4 w-4" />} />
                  <KpiCard label="Present" value={summary?.present ?? 0} icon={<UserCheck className="h-4 w-4" />} />
                  <KpiCard label="Absent" value={summary?.absent ?? 0} icon={<UserX className="h-4 w-4" />} />
                  <KpiCard label="Late" value={summary?.late ?? 0} icon={<Clock className="h-4 w-4" />} />
                  <KpiCard label="Check-ins (visits)" value={summary?.totalCheckins ?? 0} icon={<MapPin className="h-4 w-4" />} />
                  <KpiCard label="Distance" value={formatKm(summary?.totalDistanceKm ?? 0)} icon={<Navigation className="h-4 w-4" />} />
                  <KpiCard label="Worked hours" value={formatMinutes(summary?.totalWorkedMinutes ?? 0)} icon={<Clock className="h-4 w-4" />} />
                  <KpiCard label="Leads assigned" value={summary?.leadsAssigned ?? 0} icon={<Target className="h-4 w-4" />} />
                  <KpiCard label="Leads converted" value={summary?.leadsConverted ?? 0} icon={<TrendingUp className="h-4 w-4" />} />
                  <KpiCard label="Calls made" value={summary?.callsMade ?? 0} icon={<Phone className="h-4 w-4" />} />
                </StatGrid>
                <EmployeesTable
                  employees={empFilter ? employees.filter((e) => e.empId === empFilter) : employees}
                  onSelect={(employee) => openTimeline({ empId: employee.empId, name: employee.name })}
                />
              </div>
            )
          ) : null}

          {tab === 'map' ? <FieldTrackingMapTab date={date} empId={empId} onSelect={openTimeline} /> : null}
          {tab === 'activity' ? <FieldSalesActivityFeedTab date={date} empId={empId} onSelect={openTimeline} /> : null}
          {tab === 'live' ? <LiveLocationTab empId={empId} /> : null}
          {tab === 'customers' ? <CustomersVisitedTab key={`${date}-${empFilter}`} date={date} empId={empId} /> : null}
          {tab === 'contacts' ? <ContactsCollectedTab date={date} empId={empId} onNotify={notify} /> : null}
          {tab === 'employees' && canManage ? <FieldSalesEmployeesTab isAdmin={isAdmin} onNotify={notify} /> : null}
        </>
      )}

      {selected ? (
        <EmployeeTimelineDrawer
          key={`${selected.empId}-${selected.date ?? date}`}
          target={selected}
          defaultDate={date}
          onClose={closeTimeline}
        />
      ) : null}
    </div>
  )
}
