import type { ReactNode } from 'react'

export interface PageTab<T extends string> {
  value: T
  label: ReactNode
  icon?: ReactNode
}

interface PageTabsProps<T extends string> {
  tabs: PageTab<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel?: string
  className?: string
}

/**
 * Design tab row for switching sections of one page (Leads: Leads Management / Sales Summary /
 * Customer Payments, Services & SOP: Service List / SOP & timeline). One look everywhere:
 * Geist 500, brand-blue active tab, scrolls sideways on narrow screens. Styles: `.ptabs` in
 * styles/design-shell.css.
 */
export function PageTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel = 'Page sections',
  className,
}: PageTabsProps<T>) {
  return (
    <div className={['ptabs', className].filter(Boolean).join(' ')} role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const active = tab.value === value
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? 'ptabs__tab is-active' : 'ptabs__tab'}
            onClick={() => onChange(tab.value)}
          >
            {tab.icon ? <span className="ptabs__icon" aria-hidden="true">{tab.icon}</span> : null}
            <span>{tab.label}</span>
          </button>
        )
      })}
    </div>
  )
}
