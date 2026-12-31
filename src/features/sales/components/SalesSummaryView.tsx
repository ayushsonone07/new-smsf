import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { RotateCw, ChevronDown, Check, X, ArrowUp, ArrowDown } from 'lucide-react'
import {
  fetchSalesHeadSummary,
  type SalesHeadSummaryResponse,
} from '../../../api/sales-summary.api'
import { useCrmLists } from '../utils/crmLists'
import { fetchPipeline } from '../../../api/sales-reports.api'
import { fetchMyTeam } from '../../../api/org.api'
import { getSession } from '../../../app/auth/session'
import { HierarchyFilter } from './HierarchyFilter'
import { NO_HIERARCHY, leaderOf, peopleIn } from '../utils/hierarchy'
import { assemble, groupBy, type Dates } from '../utils/pipeline'
import { DateRangePicker } from '../../../components/head/customers-list/CustomersListFilters'
import {
  DashCard,
  Kpi,
  KpiRow,
  Meter,
  Ring,
  SplitBar,
  Initial,
  type SplitPart,
} from '../../../components/dash/Dash'
import { fmt, pct } from '../../../components/dash/format'
import '../../customers/pages/AdminCustomersPage.css'
import './SalesSummaryView.css'

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

function formatRupees(amount?: number | string | null): string {
  const num = typeof amount === 'number' ? amount : Number(amount) || 0
  return rupees.format(num)
}

function formatRepLabel(name?: string, email?: string): string {
  const n = (name || '').trim()
  const e = (email || '').trim()

  if (n && !n.includes('@')) {
    return n
  }

  const target = n || e
  if (!target) return 'All agents'

  if (target.includes('@')) {
    const prefix = target.split('@')[0]
    const parts = prefix.split(/[._-]/).filter(Boolean)
    if (parts.length > 1) {
      return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
    }
    return prefix.charAt(0).toUpperCase() + prefix.slice(1)
  }

  return target
}

/** "2026-12-01" -> "1 Dec 2026", built from the parts so the day never shifts. */
function formatDay(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

interface SearchableDropdownOption {
  value: string
  label: string
  subLabel?: string
  initial?: string
}

interface SearchableDropdownProps {
  value: string
  onChange: (value: string) => void
  options: SearchableDropdownOption[]
  allLabel: string
  ariaLabel: string
  searchPlaceholder?: string
}

function SearchableDropdown({
  value,
  onChange,
  options,
  allLabel,
  ariaLabel,
  searchPlaceholder = 'Search…',
}: SearchableDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const selectedOption = options.find(
    (opt) => opt.value.toLowerCase() === (value || '').toLowerCase()
  )
  const displayLabel = !value || value === 'all' ? allLabel : selectedOption?.label || value

  const handleOpen = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const menuHeight = 250
      const openUpwards = spaceBelow < menuHeight && rect.top > menuHeight
      const width = Math.max(rect.width, 220)
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8)
      setMenuPos({
        top: openUpwards ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left,
        width,
      })
      setSearch('')
      setIsOpen(true)
    }
  }

  useEffect(() => {
    if (!isOpen) return

    const handleClose = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }

    const handleScroll = (e: Event) => {
      if (
        menuRef.current &&
        (menuRef.current === e.target || menuRef.current.contains(e.target as Node))
      ) {
        return
      }
      setIsOpen(false)
    }

    const handleResize = () => setIsOpen(false)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', handleClose)
    document.addEventListener('touchstart', handleClose)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClose)
      document.removeEventListener('touchstart', handleClose)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options
    const q = search.toLowerCase().trim()
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.subLabel && opt.subLabel.toLowerCase().includes(q))
    )
  }, [options, search])

  const isSelectedActive = Boolean(value && value !== 'all')
  const isAll = !value || value === 'all'

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : handleOpen())}
        className={`sales-dd__trigger${isSelectedActive ? ' is-set' : ''}${isOpen ? ' is-open' : ''}`}
        title={displayLabel}
        aria-label={`${ariaLabel}: ${displayLabel}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="sales-dd__value">{displayLabel}</span>
        <ChevronDown className="sales-dd__chev" aria-hidden="true" />
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            className="sales-dd__menu"
            style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }}
          >
            {options.length > 5 && (
              <div className="sales-dd__search">
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                />
                {search && (
                  <button type="button" onClick={() => setSearch('')} aria-label="Clear search">
                    <X aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            <div onScroll={(e) => e.stopPropagation()} className="sales-dd__list" role="listbox">
              <button
                type="button"
                role="option"
                aria-selected={isAll}
                onClick={() => {
                  onChange('')
                  setIsOpen(false)
                }}
                className={`sales-dd__opt${isAll ? ' is-on' : ''}`}
              >
                <span className="sales-dd__opt-text">{allLabel}</span>
                {isAll && <Check className="sales-dd__check" aria-hidden="true" />}
              </button>

              {filteredOptions.length === 0 ? (
                <div className="sales-dd__empty">No results</div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = Boolean(value && opt.value.toLowerCase() === value.toLowerCase())

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value)
                        setIsOpen(false)
                      }}
                      className={`sales-dd__opt${isSelected ? ' is-on' : ''}`}
                    >
                      <span className="sales-dd__opt-main">
                        {opt.initial ? <Initial name={opt.initial} /> : null}
                        <span className="sales-dd__opt-text">
                          <span>{opt.label}</span>
                          {opt.subLabel && <small>{opt.subLabel}</small>}
                        </span>
                      </span>
                      {isSelected && <Check className="sales-dd__check" aria-hidden="true" />}
                    </button>
                  )
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

/** Month-on-month change, shown only when both months have a number and last month is above zero. */
function MonthChange({ current, last }: { current?: number | null; last?: number | null }) {
  if (current == null || last == null || !(last > 0)) return null
  const change = Math.round(((current - last) / last) * 100)
  const up = change >= 0
  return (
    <span className={`sales-sum__delta ${up ? 'is-up' : 'is-down'}`}>
      {up ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
      {Math.abs(change)}%
      <span className="sales-sum__delta-note">vs last month</span>
    </span>
  )
}

/** The same numbers as on the sales dashboard, person by person, so that they add up to the cards above. */
function AgentsTable({ dates, agent, funnel, only }: { dates: Dates; agent: string; funnel: string; only?: Set<string> | null }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['sales-reports', 'pipeline', dates],
    queryFn: () => fetchPipeline(dates),
  })
  const rows = useMemo(() => {
    if (!data) return []
    const { cells, people } = assemble(data)
    const chosen = cells.filter((cell) =>
      (!only || only.has(cell.agent.toLowerCase())) &&
      (!agent || cell.agent.toLowerCase() === agent.toLowerCase()) && cell.funnel.toLowerCase().includes(funnel.toLowerCase()))
    return groupBy(chosen, 'agent', people)
      .filter((row) => row.came || row.sales)
      .map((row) => {
        const came = (status: string) =>
          chosen.reduce((sum, cell) => (cell.agent === row.key && cell.status === status ? sum + cell.came : sum), 0)
        return { ...row, done: came('DONE'), followUp: came('FOLLOW_UP'), pending: came('PENDING'), notConnected: came('NOT_CONNECTED') }
      })
  }, [data, agent, funnel, only])

  if (error) {
    return (
      <DashCard title="Agents">
        <p role="alert">
          The numbers of the agents could not be loaded.{' '}
          <button type="button" className="underline" onClick={() => void refetch()}>Try again</button>
        </p>
      </DashCard>
    )
  }
  if (rows.length === 0) return null
  return (
    <DashCard title="Agents" aside={<span>Sales and revenue count on the day of the sale</span>}>
      <div className="sales-sum__table-wrap">
        <table className="sales-sum__table">
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col" className="is-num">Assigned</th>
              <th scope="col" className="sales-sum__done-col">Completed</th>
              <th scope="col" className="is-num">Follow up</th>
              <th scope="col" className="is-num">Pending</th>
              <th scope="col" className="is-num">Not connected</th>
              <th scope="col" className="is-num">Sales</th>
              <th scope="col" className="is-num">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const rate = pct(row.done, row.came)
              return (
                <tr key={row.key}>
                  <td>
                    <div className="sales-sum__agent">
                      <Initial name={row.name} />
                      <span className="sales-sum__agent-text">
                        <span className="sales-sum__agent-name">{row.name}</span>
                        {row.key && row.key !== row.name && <span className="sales-sum__agent-sub">{row.key}</span>}
                      </span>
                    </div>
                  </td>
                  <td className="is-num is-strong">{fmt(row.came)}</td>
                  <td>
                    <div className="sales-sum__done" title={`${fmt(row.done)} of ${fmt(row.came)} completed`}>
                      <Meter value={rate} tone="done" label={`${row.name} completed ${rate}%`} />
                      <b>{rate}%</b>
                      <span>{fmt(row.done)}</span>
                    </div>
                  </td>
                  <td className="is-num">{fmt(row.followUp)}</td>
                  <td className="is-num">{fmt(row.pending)}</td>
                  <td className="is-num">{fmt(row.notConnected)}</td>
                  <td className="is-num">{fmt(row.sales)}</td>
                  <td className="is-num is-strong">{row.revenue ? formatRupees(row.revenue) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </DashCard>
  )
}

export function SalesSummaryView() {
  const [data, setData] = useState<SalesHeadSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [totalSummary, setTotalSummary] = useState(true)
  const [departmentUser, setDepartmentUser] = useState<string>('')
  const [startDate, setStartDate] = useState<string>('')
  const [endDate, setEndDate] = useState<string>('')
  const [selectedFunnel, setSelectedFunnel] = useState<string>('all')
  const { filters: { funnels } } = useCrmLists()
  const user = getSession()?.user
  const { data: myTeam } = useQuery({ queryKey: ['org', 'my-team'], queryFn: fetchMyTeam, retry: false, staleTime: 5 * 60_000 })
  const [hierarchy, setHierarchy] = useState(NO_HIERARCHY)
  const leader = leaderOf(hierarchy)
  const hierarchyOn = Boolean(hierarchy.office || leader)
  const team = myTeam?.scope === 'ALL' || myTeam?.scope === 'TEAM' ? myTeam.people : []
  // Who is inside the chosen city and leader: the agents list and the table below follow it.
  const inHierarchy = useMemo(
    () => (hierarchyOn ? new Set(peopleIn(team, hierarchy).map((person) => person.email.trim().toLowerCase())) : null),
    [hierarchyOn, team, hierarchy],
  )

  useEffect(() => {
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const formatIsoStart = (d?: string) => {
        if (!d) return undefined
        if (d.includes('T')) return d
        return new Date(`${d}T00:00:00`).toISOString()
      }
      const formatIsoEnd = (d?: string) => {
        if (!d) return undefined
        if (d.includes('T')) return d
        return new Date(`${d}T23:59:59.999`).toISOString()
      }

      const res = await fetchSalesHeadSummary({
        // Without dates the server would count today only, while the page says "All time".
        totalSummary: totalSummary || (!startDate && !endDate),
        departmentUser: departmentUser || undefined,
        startDate: formatIsoStart(startDate),
        endDate: formatIsoEnd(endDate),
        funnelType: selectedFunnel !== 'all' ? selectedFunnel : undefined,
        office: hierarchy.office || undefined,
        leader: leader || undefined,
      })
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch sales summary')
    } finally {
      setLoading(false)
    }
  }, [totalSummary, departmentUser, startDate, endDate, selectedFunnel, hierarchy.office, leader])

  useEffect(() => {
    loadData()
  }, [loadData])

  const totalLeads = data?.totalLeads ?? 0
  const completedLeads = data?.completedLeads ?? 0
  const doneLeads = data?.doneLeads ?? 0
  const followUpLeads = data?.followUpLeads ?? 0
  const onProcessLeads = data?.onProcessLeads ?? 0
  const pendingLeads = data?.pendingLeads ?? 0
  const notConnectedLeads = data?.notConnectedLeads ?? 0
  const notInterestedLeads = data?.notInterestedLeads ?? 0
  const wonLeads = completedLeads + doneLeads

  const deptUsers = useMemo<string[]>(
    () => (data?.departmentUsers || []).filter((user) => !inHierarchy || inHierarchy.has(user.trim().toLowerCase())),
    [data, inHierarchy],
  )

  const agentOptions: SearchableDropdownOption[] = useMemo(() => {
    return deptUsers.map((user) => {
      const formatted = formatRepLabel('', user)
      return {
        value: user,
        label: formatted,
        subLabel: formatted !== user ? user : undefined,
        initial: user.charAt(0).toUpperCase(),
      }
    })
  }, [deptUsers])

  const funnelOptions: SearchableDropdownOption[] = useMemo(() => {
    return funnels.map((name) => ({ value: name, label: name }))
  }, [funnels])

  const conversionPct = pct(wonLeads, totalLeads)

  const stageParts: SplitPart[] = [
    { key: 'won', label: 'Won', value: wonLeads, tone: 'done' },
    { key: 'process', label: 'On process', value: onProcessLeads, tone: 'active' },
    { key: 'follow', label: 'Follow up', value: followUpLeads, tone: 'alt' },
    { key: 'pending', label: 'Pending', value: pendingLeads, tone: 'waiting' },
    { key: 'connected', label: 'Connected', value: data?.connectedLeads ?? 0, tone: 'active' },
    { key: 'not-connected', label: 'Not connected', value: notConnectedLeads, tone: 'muted' },
    { key: 'not-interested', label: 'Not interested', value: notInterestedLeads, tone: 'late' },
  ]

  const isAllTime =
    totalSummary && !startDate && !endDate && !departmentUser && !hierarchyOn && selectedFunnel === 'all'

  const rangeLabel =
    startDate && endDate
      ? `${formatDay(startDate)} – ${formatDay(endDate)}`
      : startDate || endDate
        ? formatDay(startDate || endDate)
        : 'All time'
  const firstLoad = loading && !data
  const totalRevenue = data?.totalRevenue ?? data?.overallRevenue ?? 0
  const showThisMonth = firstLoad || data?.currentMonthRevenue != null
  const showLastMonth = firstLoad || data?.lastMonthRevenue != null

  const monthNote = firstLoad ? null : (
    <MonthChange current={data?.currentMonthRevenue} last={data?.lastMonthRevenue} />
  )

  return (
    <div className="dash-page sales-sum">
      <div className="sales-sum__filters" role="group" aria-label="Filters">
        {team.length > 0 && (
          <HierarchyFilter
            people={team} me={user?.email} value={hierarchy}
            onChange={(next) => {
              setHierarchy(next)
              setDepartmentUser('')
              setTotalSummary(false)
            }}
          />
        )}
        {deptUsers.length > 0 && (
          <SearchableDropdown
            value={departmentUser}
            onChange={(val) => {
              setDepartmentUser(val)
              setTotalSummary(false)
            }}
            options={agentOptions}
            allLabel="All agents"
            ariaLabel="Agent"
            searchPlaceholder="Search agent"
          />
        )}

        <SearchableDropdown
          value={selectedFunnel === 'all' ? '' : selectedFunnel}
          onChange={(val) => {
            setSelectedFunnel(val || 'all')
            setTotalSummary(false)
          }}
          options={funnelOptions}
          allLabel="All funnels"
          ariaLabel="Funnel"
          searchPlaceholder="Search funnel"
        />

        <div className="leads-filter-date-picker sales-sum__date">
          <DateRangePicker
            label="Date range"
            from={startDate}
            to={endDate}
            onChange={(start, end) => {
              setStartDate(start)
              setEndDate(end)
              setTotalSummary(false)
            }}
            onReset={() => {
              setStartDate('')
              setEndDate('')
            }}
          />
        </div>

        <button
          type="button"
          aria-pressed={isAllTime}
          onClick={() => {
            setTotalSummary(true)
            setStartDate('')
            setEndDate('')
            setDepartmentUser('')
            setSelectedFunnel('all')
          }}
          className={`sales-sum__alltime${isAllTime ? ' is-on' : ''}`}
        >
          All time
        </button>
        {/* An agent gets no list to choose from: the server answers with their own leads only. */}
        {data?.assignedUser && !deptUsers.length && <span className="sales-sum__own">Your leads</span>}
        <button
          type="button"
          className="dash-icon-btn sales-sum__refresh"
          onClick={() => loadData()}
          disabled={loading}
          title="Refresh"
          aria-label="Refresh sales summary"
        >
          <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="sales-sum__error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => loadData()}>
            Retry
          </button>
        </div>
      )}

      <div className="sales-sum__kpis">
        <KpiRow min={190}>
          <Kpi label="Revenue" value={formatRupees(totalRevenue)} note={data?.salesWon == null ? undefined : <><b>{fmt(data.salesWon)}</b> sales won</>} loading={firstLoad} />
          {showThisMonth && (
            <Kpi
              label="This month"
              value={formatRupees(data?.currentMonthRevenue)}
              note={monthNote}
              loading={firstLoad}
            />
          )}
          {showLastMonth && (
            <Kpi label="Last month" value={formatRupees(data?.lastMonthRevenue)} loading={firstLoad} />
          )}
          <Kpi
            label="Leads"
            value={fmt(totalLeads)}
            note={
              <>
                <b>{fmt(wonLeads)}</b> won
              </>
            }
            loading={firstLoad}
          />
        </KpiRow>
      </div>

      <DashCard title="Lead stages" aside={<span>{fmt(totalLeads)} leads</span>}>
        <div className="sales-sum__stages">
          <Ring percent={conversionPct} tone="done" caption="won" loading={firstLoad} />
          <div className="sales-sum__split">
            <SplitBar parts={stageParts} size="lg" />
          </div>
        </div>
      </DashCard>

      {deptUsers.length > 0 && (
        <AgentsTable
          dates={{ from: startDate || undefined, to: endDate || undefined }}
          agent={departmentUser}
          funnel={selectedFunnel === 'all' ? '' : selectedFunnel}
          only={inHierarchy}
        />
      )}
    </div>
  )
}
