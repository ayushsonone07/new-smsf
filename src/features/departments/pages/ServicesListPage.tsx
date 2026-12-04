import { useNavigate } from '@tanstack/react-router'
import { AdminServiceListCard } from '../../../components/departments/AdminServiceListCard'
import { PageLayout } from '../../../components/layout/PageLayout'
import { PageTabs } from '../../../components/ui/PageTabs'

/** Services & SOP → "Service List" tab (the sidebar has one entry for both tabs). */
export function ServicesListPage() {
  const navigate = useNavigate()
  return (
    <PageLayout>
      <PageTabs
        className="ptabs--page"
        ariaLabel="Services sections"
        value="list"
        onChange={(tab) => {
          if (tab === 'sop') navigate({ to: '/admin/timelines' as never })
        }}
        tabs={[
          { value: 'list', label: 'Service List' },
          { value: 'sop', label: 'SOP & timeline' },
        ]}
      />

      <AdminServiceListCard onlyServiceList={true} />
    </PageLayout>
  )
}
