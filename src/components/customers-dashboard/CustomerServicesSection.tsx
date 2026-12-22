import type { CustomerServiceItem } from './types/customer-dashboard.types'

interface CustomerServicesSectionProps {
  services: CustomerServiceItem[]
}

const SERVICE_ORDER = [
  ['onboarding'],
  ['website'],
  ['creative'],
  ['automation'],
  ['ads', 'advert', 'marketing'],
  ['billing', 'invoice', 'payment'],
  ['support', 'help'],
]

function getServiceOrder(name: string) {
  const normalized = name.toLowerCase()
  const rank = SERVICE_ORDER.findIndex((keywords) =>
    keywords.some((keyword) => normalized.includes(keyword)),
  )
  return rank === -1 ? Number.MAX_SAFE_INTEGER : rank
}

export function CustomerServicesSection({ services }: CustomerServicesSectionProps) {
  const sortedServices = [...services].sort(
    (a, b) => getServiceOrder(a.categoryName) - getServiceOrder(b.categoryName),
  )
  const allPending = services.length > 0 && services.every((service) => service.status === 'Pending')

  return (
    <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[18px] [font-weight:700] text-[#111c33]">Your services</h2>
        {allPending ? (
          <p className="text-[13px] text-[#56627a]">All {services.length} are waiting to start.</p>
        ) : null}
      </div>

      {sortedServices.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#56627a]">No services yet.</p>
      ) : (
        <div className="mt-3 divide-y divide-[#e3e8f0]">
          {sortedServices.map((service) => (
            <div
              key={service.id}
              className="flex h-[52px] min-h-[52px] items-center justify-between gap-3"
            >
              <span
                className="min-w-0 truncate text-[14px] font-medium text-[#111c33]"
                title={service.categoryName}
              >
                {service.categoryName}
              </span>
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#fff3d6] px-3 py-1 text-[13px] font-semibold leading-none text-[#7a4b00]">
                {service.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
