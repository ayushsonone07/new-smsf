import { Icon } from '../head/shared/Icon'
import type { RecentUpdate } from './types/customer-dashboard.types'

interface LatestUpdatesCardProps {
  updates: RecentUpdate[]
}

export function LatestUpdatesCard({ updates }: LatestUpdatesCardProps) {
  function renderIcon(iconType: RecentUpdate['iconType']) {
    if (iconType === 'help') {
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eaf1ff] text-[#1d4ed8]">
          <Icon name="help" size={14} strokeWidth={2} />
        </span>
      )
    }

    if (iconType === 'check') {
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f4f7] text-[#0e7490]">
          <Icon name="check" size={14} strokeWidth={2.5} />
        </span>
      )
    }

    return (
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e3e8f0] text-[#56627a]">
        <Icon name="progress" size={14} strokeWidth={2} />
      </span>
    )
  }

  return (
    <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
      <h3 className="text-[18px] [font-weight:700] text-[#111c33]">Latest updates</h3>

      {updates.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#56627a]">No updates yet.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {updates.map((update) => (
            <div key={update.id} className="flex items-start gap-3">
              {renderIcon(update.iconType)}
              <div className="min-w-0">
                <h4 className="text-[14px] font-semibold text-[#111c33]">{update.title}</h4>
                <p className="mt-0.5 text-[13px] text-[#56627a]">{update.category}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
