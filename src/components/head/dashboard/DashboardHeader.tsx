import { useState, useRef, useEffect } from 'react'
import { Bell, RotateCw } from 'lucide-react'
import { useNotificationCenter } from '../layout/NotificationCenter'
import { getSession } from '../../../app/auth/session'
import { useHeadShell } from '../layout/HeadShellContext'
import { DateRangePicker } from '../customers-list/CustomersListFilters'
import { DashHeader, Segmented } from '../../dash/Dash'
import './HeadDash.css'

export interface DashboardHeaderProps {
  onRefresh?: () => void
  /** Shows a spinning refresh icon while data reloads. */
  refreshing?: boolean
  unreadNotifications?: number
  onToggleNotifications?: () => void
  datePeriod?: string
  onDatePeriodChange?: (period: string) => void
  customDateFrom?: string
  customDateTo?: string
  onCustomDateRangeChange?: (from: string, to: string) => void
  /** Page title (e.g. "Automation Department"). Older callers pass it as greetingName. */
  title?: string
  greetingName?: string
  /** Short line under the title — defaults to "<period> · <today>". */
  subtitle?: string
}

const PERIOD_CHIPS = [
  { value: 'Today', label: 'Today' },
  { value: 'Last 3 days', label: '3 days' },
  { value: 'This month', label: 'This month' },
  { value: 'Custom range', label: 'Custom' },
]

function shortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

/**
 * Dashboard header: title, one short line, date range, refresh and notifications.
 * (Was a gradient "Welcome back" banner; same props and behaviour.)
 */
export function DashboardHeader({
  onRefresh,
  refreshing = false,
  unreadNotifications = 3,
  onToggleNotifications,
  datePeriod = 'Today',
  onDatePeriodChange,
  customDateFrom = '',
  customDateTo = '',
  onCustomDateRangeChange,
  title,
  greetingName = 'Onboarding Department',
  subtitle,
}: DashboardHeaderProps) {
  const notificationCenter = useNotificationCenter()
  const canAccessNotifications = getSession()?.user.role !== 'USER'
  const shell = useHeadShell()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [draftFrom, setDraftFrom] = useState(customDateFrom)
  const [draftTo, setDraftTo] = useState(customDateTo)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const todayLabel = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  useEffect(() => {
    if (!dropdownOpen) return
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [dropdownOpen])

  const periodLabel =
    datePeriod === 'Custom range' && customDateFrom
      ? `${shortDate(customDateFrom)} – ${customDateTo ? shortDate(customDateTo) : '…'}`
      : datePeriod
  const unread = notificationCenter?.unreadCount ?? unreadNotifications

  return (
    <DashHeader title={title ?? greetingName} meta={subtitle ?? `${periodLabel} · ${todayLabel}`}>
      <div className="hd-range" ref={dropdownRef}>
        <Segmented<string>
          label="Date range"
          value={datePeriod}
          onChange={(value) => {
            if (value === 'Custom range') {
              setDraftFrom(customDateFrom)
              setDraftTo(customDateTo)
              setDropdownOpen((open) => !open)
              return
            }
            setDropdownOpen(false)
            onDatePeriodChange?.(value)
          }}
          options={PERIOD_CHIPS.map(({ value, label }) => ({
            value,
            label:
              value === 'Custom range' && datePeriod === value && customDateFrom
                ? periodLabel
                : label,
          }))}
        />

        {dropdownOpen && (
          <div className="hdb-banner__dropdown-menu hdb-banner__range-pop">
            <div className="hdb-custom-range hdb-custom-range--calendar">
              <DateRangePicker
                label="Dashboard"
                from={draftFrom}
                to={draftTo}
                autoOpen
                hideTrigger
                onChange={(from, to) => {
                  setDraftFrom(from)
                  setDraftTo(to)
                  onCustomDateRangeChange?.(from, to)
                  onDatePeriodChange?.('Custom range')
                  setDropdownOpen(false)
                }}
                onReset={() => {
                  setDraftFrom('')
                  setDraftTo('')
                }}
                onDismiss={() => setDropdownOpen(false)}
              />
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        className="dash-icon-btn"
        title="Refresh"
        aria-label="Refresh dashboard data"
        onClick={onRefresh}
        disabled={refreshing}
      >
        <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
      </button>

      {canAccessNotifications && !shell ? (
        <span className="hd-bell">
          <button
            type="button"
            className="dash-icon-btn"
            title="Notifications"
            aria-label="Notifications"
            onClick={onToggleNotifications ?? notificationCenter?.open}
          >
            <Bell className="w-4 h-4" />
          </button>
          {unread > 0 && <span className="hd-bell__count">{unread}</span>}
        </span>
      ) : null}
    </DashHeader>
  )
}
