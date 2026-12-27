import { useQuery } from '@tanstack/react-query'
import { fetchReportSetup } from '../../../api/sales-reports.api'
import { atSalesStart } from '../../../api/sales-start.api'

/** Whose work this person may see, and what the filters offer. */
export const useReportSetup = (enabled = true) =>
  useQuery({ queryKey: ['sales-reports', 'setup'], queryFn: () => atSalesStart('setup', fetchReportSetup), enabled, retry: 1 })
