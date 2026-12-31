import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import { fetchMyTeam } from '../../../api/org.api'
import { fetchReportSetup, fetchSalesReport, type ReportFilter, type SalesReport } from '../../../api/sales-reports.api'
import { BarList, DashCard, Kpi, KpiRow, Segmented } from '../../../components/dash/Dash'
import { fmt } from '../../../components/dash/format'
import { STATUS_LABEL } from '../utils/myLeads'
import { NO_HIERARCHY, hierarchyLists } from '../utils/hierarchy'
import { PERIODS, average, percent, periodDates, rupees, share, type Period } from '../utils/salesReports'
import { AgingTable, ConversionTable, PendingTable, SalesTables, TeamTable } from './SalesReportTables'
import { SalesAlertsPanel } from './SalesAlertsPanel'
import { SalesTeamPanel } from './SalesTeamPanel'
import './SalesDashboardView.css'

type Section = 'overview' | 'team' | 'conversion' | 'sales' | 'pending' | 'setup' | 'alerts'

const FUNNEL: MyLeadStatus[] = [
  'PENDING', 'NOT_CONNECTED', 'CONNECTED', 'FOLLOW_UP', 'MEETING_SCHEDULED_AT', 'DONE', 'NOT_INTERESTED',
]

function Overview({ report, loading, onPending }: { report?: SalesReport; loading: boolean; onPending: () => void }) {
  const s = report?.summary
  const target = s?.target
  return (
    <>
      <KpiRow>
        <Kpi
          label="Revenue"
          value={rupees(s?.revenue)}
          percent={target ? share(s.revenue, target) : undefined}
          tone="done"
          note={target ? <><b>{percent(share(s.revenue, target))}</b> of {rupees(target)}</> : 'No target for this view'}
          loading={loading}
        />
        <Kpi
          label="Sales won"
          value={fmt(s?.sales)}
          note={<>Average {rupees(average(s?.revenue ?? 0, s?.priced ?? 0))}{s && s.sales > s.priced && <>, <b>{fmt(s.sales - s.priced)}</b> without an amount</>}</>}
          loading={loading}
        />
        <Kpi label="New leads" value={fmt(s?.leads)} note={<><b>{fmt(s?.won)}</b> of them won</>} loading={loading} />
        <Kpi label="Conversion" value={percent(share(s?.won ?? 0, s?.leads))} note="Won ÷ new leads" loading={loading} />
      </KpiRow>
      <KpiRow>
        <Kpi label="Late calls now" value={fmt(s?.late)} tone={s?.late ? 'late' : 'brand'} note="Call or meeting time passed" loading={loading} onClick={onPending} />
        <Kpi label="Not called, now" value={fmt(s?.untouched)} tone={s?.untouched ? 'late' : 'brand'} note="New for 7+ days" loading={loading} onClick={onPending} />
        <Kpi label="All-time revenue" value={rupees(s?.totalRevenue)} note={<>{fmt(s?.totalLeads)} leads</>} loading={loading} />
        <Kpi label="Revenue per lead" value={rupees(average(s?.totalRevenue ?? 0, s?.totalLeads ?? 0))} note="All time" loading={loading} />
      </KpiRow>
      <div className="dash-grid-2">
        <DashCard title="Where the new leads are" aside={<span>{fmt(s?.leads)} leads</span>}>
          <BarList
            loading={loading}
            rowsWhileLoading={FUNNEL.length}
            rows={FUNNEL.map((status) => {
              const count = report?.stages[status] ?? 0
              return {
                key: status,
                label: STATUS_LABEL[status],
                value: count,
                hint: percent(share(count, s?.leads)),
                tone: status === 'DONE' ? 'done' : 'brand',
              }
            })}
          />
        </DashCard>
        <AgingTable aging={report?.aging ?? []} />
      </div>
      <p className="sales-rep__note">
        Revenue counts sales won in this period: the amount the sales person entered, or else the price of the package. New leads and conversion count leads that came in this period.
      </p>
    </>
  )
}

/** CEO, city head and manager dashboard. The server decides whose numbers each person gets. */
export function SalesDashboardView() {
  const { data: setup } = useQuery({ queryKey: ['sales-reports', 'setup'], queryFn: fetchReportSetup })
  const [section, setSection] = useState<Section>('overview')
  const [period, setPeriod] = useState<Period>('MONTH')
  const [dates, setDates] = useState(() => periodDates('MONTH'))
  const [city, setCity] = useState('')
  const [leadType, setLeadType] = useState('')
  const [pickedManager, setPickedManager] = useState('')
  const [teamLeader, setTeamLeader] = useState('')
  const { data: myTeam } = useQuery({ queryKey: ['org', 'my-team'], queryFn: fetchMyTeam, retry: false, staleTime: 5 * 60_000 })
  // The team leaders to choose from: only those under the manager chosen, if one is.
  const teamLeaders = useMemo(() => {
    const everyone = myTeam?.people ?? []
    const level = hierarchyLists(everyone, NO_HIERARCHY).levels.find(({ name }) => /team\s*lead/i.test(name))
    if (!level) return []
    const above = pickedManager.trim().toLowerCase()
    return level.people.filter((person) => !above || person.leaders?.includes(above))
  }, [myTeam, pickedManager])
  // The numbers are those of the lowest leader chosen.
  const manager = teamLeader || pickedManager
  const setManager = (email: string) => { setPickedManager(email); setTeamLeader('') }
  const filter: ReportFilter = useMemo(
    () => ({ ...(period === 'CUSTOM' ? dates : periodDates(period)), city, leadType, manager }),
    [period, dates, city, leadType, manager],
  )
  const ready = period !== 'CUSTOM' || Boolean(dates.from && dates.to)
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['sales-reports', 'report', filter],
    queryFn: () => fetchSalesReport(filter),
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  const filtered = Boolean(city || leadType || manager)
  const sections: Array<{ value: Section; label: string }> = [
    { value: 'overview', label: 'Overview' },
    { value: 'team', label: 'Team' },
    { value: 'conversion', label: 'Conversion' },
    { value: 'sales', label: 'Sales' },
    { value: 'pending', label: 'Needs action' },
    ...(setup?.scope === 'ALL' ? [{ value: 'setup' as const, label: 'Team setup' }, { value: 'alerts' as const, label: 'Alerts' }] : []),
  ]
  const choice = (
    label: string, all: string, value: string, onChange: (value: string) => void,
    options: Array<{ value: string; label: string }>,
  ) => (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={value ? 'is-set' : undefined}
    >
      <option value="">{all}</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  )
  const plain = (values: string[] = []) => values.map((value) => ({ value, label: value }))
  const filters = (
    <div className="sales-rep__filters" role="group" aria-label="Filters">
      {section !== 'pending' && (
        <select
          aria-label="Period"
          value={period}
          onChange={(event) => {
            const next = event.target.value as Period
            // "Choose dates" starts from the dates on screen.
            if (next === 'CUSTOM') setDates(period === 'ALL' ? periodDates('MONTH') : periodDates(period))
            setPeriod(next)
          }}
        >
          {PERIODS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      )}
      {section !== 'pending' && period === 'CUSTOM' && (
        <>
          <input type="date" aria-label="From" value={dates.from ?? ''} max={dates.to} onChange={(event) => setDates({ ...dates, from: event.target.value })} />
          <input type="date" aria-label="To" value={dates.to ?? ''} min={dates.from} onChange={(event) => setDates({ ...dates, to: event.target.value })} />
        </>
      )}
      {choice('City', 'All cities', city, setCity, plain(setup?.cities))}
      {choice('Lead type', 'All lead types', leadType, setLeadType, plain(setup?.leadTypes))}
      {(setup?.managers.length ?? 0) > 0 &&
        choice('Manager', 'All managers', pickedManager, setManager,
          setup!.managers.map(({ email, name }) => ({ value: email, label: name })))}
      {teamLeaders.length > 0 &&
        choice('Team leader', 'All team leaders', teamLeader, setTeamLeader,
          teamLeaders.map(({ email, name }) => ({ value: email, label: name })))}
      {filtered && (
        <button type="button" className="sales-rep__clear" onClick={() => { setCity(''); setLeadType(''); setManager('') }}>
          Clear filters
        </button>
      )}
    </div>
  )

  return (
    <div className={`dash-page sales-rep${isFetching && data ? ' is-loading' : ''}`}>
      {/* The title is in the top bar. Sections and filters share one line. */}
      <div className="sales-rep__bar">
        <Segmented<Section> label="Section" value={section} onChange={setSection} options={sections} />
        {section !== 'setup' && section !== 'alerts' && filters}
        {isFetching && <Loader2 aria-label="Loading" className="h-4 w-4 animate-spin text-slate-400" />}
        {setup?.scope === 'TEAM' && <span className="sales-rep__scope">You and your team</span>}
      </div>

      {section === 'setup' ? (
        <SalesTeamPanel seesSalary={Boolean(setup?.seesSalary)} />
      ) : section === 'alerts' ? (
        <SalesAlertsPanel />
      ) : (
        <>
          {section === 'pending' ? (
            <PendingTable key={`${city}|${leadType}|${manager}`} filter={filter} />
          ) : error ? (
            <DashCard>
              <p role="alert" className="dash-empty">
                {error.message}{' '}
                <button type="button" className="sales-rep__link" onClick={() => void refetch()}>Try again</button>
              </p>
            </DashCard>
          ) : (
            <div className="sales-rep__body dash-page" aria-busy={isFetching}>
              {section === 'overview' && (
                <Overview report={data} loading={!data} onPending={() => setSection('pending')} />
              )}
              {section !== 'overview' && !data && <DashCard><p className="dash-empty">Loading...</p></DashCard>}
              {section === 'team' && data && (
                <TeamTable rows={data.team} seesSalary={Boolean(setup?.seesSalary)} onManager={setManager} />
              )}
              {section === 'conversion' && data && <ConversionTable report={data} />}
              {section === 'sales' && data && <SalesTables report={data} />}
            </div>
          )}
        </>
      )}
    </div>
  )
}
