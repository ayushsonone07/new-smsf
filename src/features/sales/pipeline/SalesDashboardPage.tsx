import { getSession } from '../../../app/auth/session'
import { useQuery } from '@tanstack/react-query'
import { fetchReportSetup } from '../../../api/sales-reports.api'
import { LoadingState } from '../../../components/ui/LoadingState'
import { canOpenDashboard } from '../utils/salesReports'
import { withStatusNames } from '../components/StatusNames'
import { SalesAgentDashboard } from './SalesAgentDashboard'
import { SalesHeadDashboard } from './SalesHeadDashboard'

/** Managers have the login of an agent, so the server says who leads a team. */
export const SalesDashboardPage = withStatusNames(function SalesDashboardPage() {
  const isUser = getSession()?.user.role === 'USER'
  const { data, isPending } = useQuery({ queryKey: ['sales-reports', 'setup'], queryFn: fetchReportSetup, enabled: isUser })
  if (isUser && isPending) return <LoadingState message="Loading your dashboard..." />
  return !isUser || canOpenDashboard(data) ? <SalesHeadDashboard /> : <SalesAgentDashboard />
})
