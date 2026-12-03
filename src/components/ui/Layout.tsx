import type { ReactNode } from 'react'

/**
 * Small layout building blocks (UI STANDARD, new).
 *
 * Why: pages each invented their own wrapper (`p-6`, `p-4 md:p-6 lg:p-8`, `min-h-screen p-6`,
 * inline `padding: '24px 32px'`, `max-w-7xl` without `mx-auto`…), their own KPI grid and their
 * own tab strip that wrapped into 3–6 rows on phones. Use these instead.
 */

/** Page wrapper with the standard gutter: 16px phone / 20px tablet / 24px desktop. */
export function PageContainer({
  children,
  className,
  maxWidth,
}: {
  children: ReactNode
  className?: string
  /** Optional max width in px; the page is centred when set. */
  maxWidth?: number
}) {
  return (
    <div
      className={['ui-page', className].filter(Boolean).join(' ')}
      style={maxWidth ? { maxWidth, marginInline: 'auto' } : undefined}
    >
      {children}
    </div>
  )
}

/**
 * KPI / stat card grid: 2 columns on phones, then auto-fit columns of at least `min` px.
 * Cards never get narrower than the screen allows (no sideways scroll).
 */
export function StatGrid({
  children,
  min = 180,
  className,
}: {
  children: ReactNode
  min?: number
  className?: string
}) {
  return (
    <div
      className={['ui-stat-grid', className].filter(Boolean).join(' ')}
      style={{ ['--ui-stat-min' as string]: `${min}px` }}
    >
      {children}
    </div>
  )
}

export interface ResponsiveTab<K extends string = string> {
  key: K
  label: ReactNode
  icon?: ReactNode
  badge?: ReactNode
}

/**
 * Tab strip that scrolls sideways on small screens instead of wrapping into many rows.
 * Proper `role="tablist"` / `role="tab"` / `aria-selected` for screen readers.
 */
export function ResponsiveTabs<K extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  className,
}: {
  tabs: ResponsiveTab<K>[]
  active: K
  onChange: (key: K) => void
  ariaLabel: string
  className?: string
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={['ui-tabs ui-scroll-x', className].filter(Boolean).join(' ')}>
      {tabs.map((tab) => {
        const selected = tab.key === active
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={`ui-tab${selected ? ' is-active' : ''}`}
            onClick={() => onChange(tab.key)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
              event.preventDefault()
              const idx = tabs.findIndex((t) => t.key === active)
              const next = tabs[(idx + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
              onChange(next.key)
              const strip = event.currentTarget.parentElement
              window.setTimeout(() => strip?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus(), 0)
            }}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge != null ? <span className="ui-tab__badge">{tab.badge}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
