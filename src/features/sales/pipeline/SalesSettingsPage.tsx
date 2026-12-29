import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchReportSetup } from '../../../api/sales-reports.api'
import { PageTabs, type PageTab } from '../../../components/ui/PageTabs'
import { notify } from '../../../components/ui/Toaster'
import { CrmListsTab } from '../../config/tabs/CrmListsTab'
import { LeadStatusesTab } from '../../config/tabs/LeadStatusesTab'
import { LeadTimeTab } from '../../config/tabs/LeadTimeTab'
import { OldLeadsTab } from '../../config/tabs/OldLeadsTab'
import { withStatusNames } from '../components/StatusNames'
import { Card, Empty, Page, Waiting } from './parts'

type Section = 'lists' | 'statuses' | 'time' | 'old'
const TABS: Array<PageTab<Section>> = [
  { value: 'lists', label: 'CRM setting' },
  { value: 'statuses', label: 'Lead statuses' },
  { value: 'time', label: 'Lead time limits' },
  { value: 'old', label: 'Old leads' },
]
const onNotify = (message: string, type?: 'success' | 'error') => (type === 'error' ? notify.error(message) : notify.success(message))

/** What the sales head may change of the admin settings: only what is about leads. */
export const SalesSettingsPage = withStatusNames(function SalesSettingsPage() {
  const [section, setSection] = useState<Section>('lists')
  const { data, error, refetch } = useQuery({ queryKey: ['sales-reports', 'setup'], queryFn: fetchReportSetup })
  return (
    <Page>
      {!data ? <Card><Waiting error={error} onRetry={() => void refetch()} /></Card>
        : data.scope !== 'ALL' ? <Card><Empty title="Only the sales head or an admin can change this" /></Card> : (
          <div className="space-y-3">
            <PageTabs<Section> tabs={TABS} value={section} onChange={setSection} ariaLabel="Sales settings" />
            {section === 'lists' && <CrmListsTab plansLocked onNotify={onNotify} />}
            {section === 'statuses' && <LeadStatusesTab onNotify={onNotify} />}
            {section === 'time' && <LeadTimeTab officeLocked onNotify={onNotify} />}
            {section === 'old' && <OldLeadsTab onNotify={onNotify} />}
          </div>
        )}
    </Page>
  )
})
