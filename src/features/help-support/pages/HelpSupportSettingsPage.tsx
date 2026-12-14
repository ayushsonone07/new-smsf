import { PageHeader } from '../../../components/layout/PageHeader'
import { PageLayout } from '../../../components/layout/PageLayout'
import { ObdAckConfigCard } from '../components/ObdAckConfigCard'

export function HelpSupportSettingsPage() {
  return (
    <PageLayout>
      <PageHeader
        title="Help & Support Settings"
        description="Configure customer acknowledgement and automated ticket retry behaviour."
      />
      <ObdAckConfigCard />
    </PageLayout>
  )
}
