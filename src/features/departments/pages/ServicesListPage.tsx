import { useNavigate } from '@tanstack/react-router'
import { AdminServiceListCard } from '../../../components/departments/AdminServiceListCard'
import { AddAdminServiceModal } from '../../../components/departments/AddAdminServiceModal'
import { PageLayout } from '../../../components/layout/PageLayout'
import './ServicesListPage.css'
import './admin-service-workspace.css'

/** Services & SOP → Service List page. */
export function ServicesListPage() {
  return (
    <PageLayout>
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
        <div className="service-create-card">
          <AddAdminServiceModal
            open
            embedded
            onClose={goToServices}
          />
        </div>
      </div>
    </PageLayout>
  )
}
