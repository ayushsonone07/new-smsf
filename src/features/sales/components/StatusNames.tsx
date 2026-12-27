import type { ComponentType } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchLeadStatuses } from '../../../api/lead-statuses.api'
import { atSalesStart } from '../../../api/sales-start.api'
import { LoadingState } from '../../../components/ui/LoadingState'
import { applyStatuses } from '../utils/myLeads'

/** The page waits for the status names of the super admin. When they cannot be read, the standard names are used. */
export function withStatusNames<P extends object>(Page: ComponentType<P>) {
  return function WithStatusNames(props: P) {
    const { isPending } = useQuery({
      queryKey: ['lead-statuses', 'names'],
      queryFn: async () => {
        applyStatuses(await atSalesStart('statuses', fetchLeadStatuses))
        return true
      },
      staleTime: 300_000,
      retry: false,
    })
    return isPending ? <LoadingState message="Loading..." /> : <Page {...props} />
  }
}
