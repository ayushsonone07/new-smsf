import { useState, useRef, useEffect } from 'react'
import { Icon } from '../shared/Icon'
import { useNotificationCenter } from '../layout/NotificationCenter'
import { getSession } from '../../../app/auth/session'
import { useHeadShell } from '../layout/HeadShellContext'
import { DateRangePicker } from '../customers-list/CustomersListFilters'

export interface DashboardHeaderProps {
  onRefresh?: () => void
  unreadNotifications?: number
  onToggleNotifications?: () => void
  datePeriod?: string
  onDatePeriodChange?: (period: string) => void
  customDateFrom?: string
  customDateTo?: string
  onCustomDateRangeChange?: (from: string, to: string) => void
  /** Name after "Welcome back,". */
  greetingName?: string
  /** Line under the greeting — defaults to "Showing <period> · <today>". */
  subtitle?: string
}

const PERIOD_CHIPS = [
  { value: 'Today', label: 'Today' },
  { value: 'Last 3 days', label: '3 days' },
  { value: 'This month', label: 'This month' },
  { value: 'Custom range', label: 'Custom' },
]

/**
 * Top Blue Header Banner for the Head Dashboard.
 * Displays greeting, current date/period, period selector, refresh, and notification trigger.
 */
export function DashboardHeader({
  onRefresh,
  unreadNotifications = 3,
  onToggleNotifications,
  datePeriod = 'Today',
  onDatePeriodChange,
  customDateFrom = '',
  customDateTo = '',
  onCustomDateRangeChange,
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

  const todayLabel = new Date().toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    },
  )

  useEffect(() => {
    if (!dropdownOpen) return
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [dropdownOpen])

  return (
    <div className="hdb-banner">
      <div className="hdb-banner__left">
        <div className="hdb-banner__icon-box">
          <Icon name="bar" size={22} strokeWidth={2.2} />
        </div>
        <div className="hdb-banner__text">
          <h1>Welcome back, {greetingName}</h1>
          <p>
            {subtitle ??
              `Showing ${datePeriod.toLowerCase()} · ${todayLabel}`}
          </p>
        </div>
      </div>

      <div className="hdb-banner__right">
        {/* Period chips (design). Values are the periods the backend accepts. */}
        <div className="hdb-banner__chips" role="tablist" aria-label="Date range" ref={dropdownRef}>
          {PERIOD_CHIPS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={datePeriod === value}
              className={`hdb-banner__chip${datePeriod === value ? ' is-active' : ''}`}
              onClick={() => {
                if (value === 'Custom range') {
                  setDraftFrom(customDateFrom)
                  setDraftTo(customDateTo)
                  setDropdownOpen((o) => !o)
                  return
                }
                setDropdownOpen(false)
                onDatePeriodChange?.(value)
              }}
            >
              {value === 'Custom range' && datePeriod === value && customDateFrom
                ? `${customDateFrom} → ${customDateTo || '…'}`
                : label}
            </button>
          ))}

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

        {/* Refresh Button */}
        <button
          type="button"
          className="hdb-banner__btn"
          title="Refresh dashboard"
          aria-label="Refresh dashboard data"
          onClick={onRefresh}
        >
          <Icon name="refresh" size={16} strokeWidth={2} />
        </button>

        {/* Bell Button */}
        {canAccessNotifications && !shell ? <div className="hdb-banner__bell-wrap">
          <button
            type="button"
            className="hdb-banner__btn"
            title="Notifications"
            aria-label="Notifications"
            onClick={onToggleNotifications ?? notificationCenter?.open}
          >
            <Icon name="bell" size={16} strokeWidth={2} />
          </button>
          {(notificationCenter?.unreadCount ?? unreadNotifications) > 0 && (
            <span className="hdb-banner__badge">
              {notificationCenter?.unreadCount ?? unreadNotifications}
            </span>
          )}
        </div> : null}
      </div>
    </div>
  )
}
