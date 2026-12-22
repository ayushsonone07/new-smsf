import { Icon } from '../head/shared/Icon'
import type { CustomerProfile } from './types/customer-dashboard.types'

interface CustomerWelcomeBannerProps {
  profile: CustomerProfile
}

export function CustomerWelcomeBanner({ profile }: CustomerWelcomeBannerProps) {
  const { status, packageName, packageDuration, executive } = profile
  const expiryText = packageDuration
    ? packageDuration.toLowerCase().startsWith('expires')
      ? packageDuration
      : `Expires ${packageDuration}`
    : 'Expires —'

  return (
    <section
      className="flex flex-col gap-5 rounded-xl bg-[#1d4ed8] px-6 py-5 text-white [outline:4px_solid_#c7d7fe] min-[701px]:flex-row min-[701px]:items-center min-[701px]:justify-between"
      aria-label="Your plan"
    >
      <div className="flex min-w-0 flex-col items-start gap-3 text-left">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-medium text-white/85">Your plan</span>
          <span className="inline-flex items-center rounded-full bg-[#fff3d6] px-3 py-1 text-[13px] font-semibold leading-none text-[#7a4b00]">
            {status}
          </span>
        </div>
        <h2 className="text-[22px] [font-weight:700] leading-tight text-white">{packageName}</h2>
        <p className="text-[13px] text-white/85">{expiryText}</p>
      </div>

      <div className="flex min-w-0 flex-col items-start gap-2 text-left min-[701px]:items-end min-[701px]:text-right">
        <span className="text-[13px] font-normal text-white/85">
          {executive.roleTitle || 'Your onboarding executive'}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[18px] [font-weight:700] text-white">{executive.name}</span>
          {executive.phone ? (
            <a
              href={`tel:${executive.phone}`}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/25 text-white transition hover:bg-white/10"
              title={`Call ${executive.name}`}
              aria-label={`Call ${executive.name}`}
            >
              <Icon name="phone" size={16} />
            </a>
          ) : null}
          {executive.whatsapp ? (
            <a
              href={`https://wa.me/${executive.whatsapp.replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/25 text-white transition hover:bg-white/10"
              title={`WhatsApp ${executive.name}`}
              aria-label={`WhatsApp ${executive.name}`}
            >
              <Icon name="mail" size={16} />
            </a>
          ) : null}
        </div>
      </div>
    </section>
  )
}
