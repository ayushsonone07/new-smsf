import { CustomerDashboardLayout } from '../../../components/customers-dashboard/CustomerDashboardLayout'
import { Icon } from '../../../components/head/shared/Icon'

/**
 * Bug list: AI Service shows "Coming Soon" for customers for now. The full AI tools view
 * (components/customers-dashboard/CustomerAiServiceView.tsx) is kept and can be switched back here.
 */
export function CustomerAiServicePage() {
  return (
    <CustomerDashboardLayout activeKey="ai-service">
      <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
        <span className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-blue-600">
          <Icon name="bot" size={30} />
        </span>
        <h1 className="text-2xl font-bold text-slate-900">Coming Soon</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-500">
          AI Service is being prepared for your account. We will let you know as soon as it is ready.
        </p>
      </section>
    </CustomerDashboardLayout>
  )
}
