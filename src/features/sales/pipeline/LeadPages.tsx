import type { ReactNode } from 'react'
import { CustomerPaymentView } from '../../payment/components/CustomerPaymentView'
import { LeadAgentsView } from '../components/LeadAgentsView'
import { SalesDashboardView } from '../components/SalesDashboardView'
import { SalesSummaryView } from '../components/SalesSummaryView'
import { withStatusNames } from '../components/StatusNames'

const Sheet = ({ children }: { children: ReactNode }) => <div className="space-y-3 px-0 py-1 font-sans sm:px-2">{children}</div>

/** The pages that were tabs of the leads page. */
export const SalesNumbersPage = withStatusNames(() => <Sheet><SalesDashboardView /></Sheet>)
export const SalesSummaryPage = withStatusNames(() => <Sheet><SalesSummaryView /></Sheet>)
export const CustomerPaymentsPage = () => <Sheet><CustomerPaymentView /></Sheet>
export const LeadAgentsPage = () => <Sheet><LeadAgentsView /></Sheet>
