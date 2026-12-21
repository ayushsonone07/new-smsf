import type { ReactNode } from 'react'
import { NotificationsMenu } from './NotificationsMenu'
import { Icon } from '../shared/Icon'
import { JumpToPage, type JumpTarget } from '../../layout/JumpToPage'

interface HeadTopbarProps {
  /** Small label above the title (design: portal name, e.g. "Onboarding head"). */
  portalLabel?: string
  title?: ReactNode
  subtitle?: ReactNode
  /**
   * Replaces the title block entirely — e.g. the
   * dashboard's blue welcome banner.
   */
  children?: ReactNode
  /** Buttons rendered before the bell (refresh, etc). */
  actions?: ReactNode
  onToggleSidebar?: () => void
  /** Design: "Jump to a page" search (sidebar pages). Hidden when empty. */
  jumpTargets?: JumpTarget[]
  impersonating?: { name: string; onExit: () => void } | null
}

/** Sticky translucent header: title + subtitle (or custom banner), actions, bell. */
export function HeadTopbar({
  portalLabel,
  title,
  subtitle,
  children,
  actions,
  onToggleSidebar,
  jumpTargets,
  impersonating,
}: HeadTopbarProps) {
  return (
    <header className="htop">
      {onToggleSidebar ? (
        <button
          type="button"
          className="htop__menu-btn"
          aria-label="Toggle navigation"
          title="Toggle navigation"
          onClick={onToggleSidebar}
        >
          <Icon name="menu" size={17} />
        </button>
      ) : null}
      {children ?? (
        portalLabel ? (
          <div className="shell-title htop__title--portal">
            <span className="shell-title__portal">{portalLabel}</span>
            <h1 className="shell-title__page">{title}</h1>
          </div>
        ) : (
          <div className="htop__title">
            <h1>{title}</h1>
            {subtitle ? <span>{subtitle}</span> : null}
          </div>
        )
      )}

      {jumpTargets && jumpTargets.length > 0 ? <JumpToPage targets={jumpTargets} /> : null}

      {actions}

      {impersonating ? (
        <div className="relative group inline-flex items-center">
          <button
            type="button"
            onClick={impersonating.onExit}
            aria-label="Exit to Superadmin"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer"
          >
            <Icon name="logout" size={16} />
          </button>
          <div
            role="tooltip"
            className="pointer-events-none absolute right-0 top-full mt-2 w-max max-w-[260px] rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity z-50"
          >
            <div>⚠ Are you sure to exit to Superadmin?</div>
            <div className="text-[11px] font-normal text-amber-700 truncate mt-0.5">
              Viewing as {impersonating.name}
            </div>
          </div>
        </div>
      ) : null}

      <NotificationsMenu />
    </header>
  )
}
