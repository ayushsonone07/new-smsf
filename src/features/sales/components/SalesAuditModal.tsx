import { useQuery } from '@tanstack/react-query'
import { fetchLeadAudits } from '../../../api/sales-audit.api'
import { AuditDialog } from './AuditDialog'
import { LeadCallAudits } from './LeadCallAudits'

/** The lead's calls and meeting: the form until transcripts are added, then only the results. */
export function SalesAuditModal({
  leadId,
  leadName,
  onClose,
}: {
  leadId: string
  leadName: string
  onClose: () => void
}) {
  const { data: audits } = useQuery({
    queryKey: ['sales-audit', 'lead', leadId],
    queryFn: () => fetchLeadAudits(leadId),
  })
  return (
    <AuditDialog title={audits?.length ? 'Call and meeting audit' : 'Add transcript'} subtitle={leadName} onClose={onClose}>
      <LeadCallAudits leadId={leadId} />
    </AuditDialog>
  )
}
