import { useQuery } from '@tanstack/react-query'
import { fetchMyMonth, fetchReportSetup } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { SalesAlertsPanel } from '../components/SalesAlertsPanel'
import { SalesAuditView } from '../components/SalesAuditView'
import { SalesTeamPanel } from '../components/SalesTeamPanel'
import { average, percent, rupees, share } from '../utils/salesReports'
import { Card, Empty, Page, Waiting } from './parts'
import { Ring } from './Ring'

export function SalesAuditPage() {
  return <Page title="AI audit" meta="What the AI found in the sales calls"><SalesAuditView /></Page>
}

/** Office, role, manager and target of each person, and who gets told about late leads. */
export function SalesSetupPage() {
  const { data, error, refetch } = useQuery({ queryKey: ['sales-reports', 'setup'], queryFn: fetchReportSetup })
  return (
    <Page title="Offices and targets" meta="These settings are used in every sales number">
      {!data ? <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
        : data.scope !== 'ALL' ? <Card><Empty title="Only the department head or an admin can change this" /></Card>
          : <div className="space-y-4"><SalesTeamPanel seesSalary={data.seesSalary} cities={data.cities} /><SalesAlertsPanel /></div>}
    </Page>
  )
}

export function SalesTargetPage() {
  const { data, error, refetch } = useQuery({ queryKey: ['my-leads', 'month'], queryFn: fetchMyMonth })
  const done = share(data?.revenue ?? 0, data?.target)
  return (
    <Page title="Target" meta={new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
      {!data ? <Card><Waiting error={error} onRetry={() => void refetch()} /></Card> : (
        <div className="sp-grid">
          <Card className="sp-5" title="Target this month">
            {!data.target ? <Empty title="No target is set">Your head sets it in Offices and targets.</Empty> : (
              <div className="sp-empty">
                <div>
                  <Ring value={done} size={150} text={`${Math.round(done)}%`} />
                  <b>{rupees(data.revenue)} of {rupees(data.target)}</b>
                  {data.revenue >= data.target ? 'Target reached' : `${rupees(data.target - data.revenue)} to go`}
                </div>
              </div>
            )}
          </Card>
          <Card className="sp-7" title="My numbers">
            <ul className="sp-list">
              {[
                ['Sold this month', 'Value of sales won', rupees(data.revenue)],
                ['Sales this month', 'Number of sales won', fmt(data.sales)],
                ['One sale on average', 'Sales with an amount', rupees(average(data.revenue, data.priced))],
                ['Leads to sale', `${fmt(data.totalWon)} won of ${fmt(data.totalLeads)} leads, all time`, percent(share(data.totalWon, data.totalLeads))],
              ].map(([label, note, value]) => (
                <li key={label}><div className="sp-list__row"><div><b>{label}</b><small>{note}</small></div><b>{value}</b></div></li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </Page>
  )
}
