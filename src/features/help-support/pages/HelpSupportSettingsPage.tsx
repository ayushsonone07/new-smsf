import { Headset } from 'lucide-react'
import { PageLayout } from '../../../components/layout/PageLayout'
import { ObdAckConfigCard } from '../components/ObdAckConfigCard'

export function HelpSupportSettingsPage() {
  return (
    <PageLayout>
      <div className="@container rounded-2xl bg-[#f3f6fc] p-3 text-[#111c38] sm:p-4">
        <header className="mb-3 flex items-center gap-4 px-1 sm:px-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-600 sm:size-14">
            <Headset size={30} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Help &amp; Support Settings</h1>
            <p className="mt-0.5 text-sm text-slate-600 sm:text-base">
              Configure customer confirmation and automated call retries.
            </p>
          </div>
        </header>
        <ObdAckConfigCard />
      </div>
    </PageLayout>
  )
}
