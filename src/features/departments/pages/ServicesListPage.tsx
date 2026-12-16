import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { AdminServiceListCard } from '../../../components/departments/AdminServiceListCard'
import { AddAdminServiceModal } from '../../../components/departments/AddAdminServiceModal'
import { PageLayout } from '../../../components/layout/PageLayout'
import { PageTabs } from '../../../components/ui/PageTabs'
import './ServicesListPage.css'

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

/** Dedicated page for creating a service from the admin sidebar. */
export function NewServicePage() {
  const navigate = useNavigate()
  const goToServices = () => navigate({ to: '/admin/services' })

  return (
    <PageLayout>
      <div className="service-create-page">
        <button
          type="button"
          className="service-create-back"
          onClick={goToServices}
        >
          <ArrowLeft size={17} aria-hidden="true" />
          <span>Back to Service List</span>
        </button>
        <div className="service-create-card">
          <AddAdminServiceModal
            open
            embedded
            onClose={goToServices}
            onCreated={goToServices}
          />
        </div>
      </div>
    </PageLayout>
  )
}
