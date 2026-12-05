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

      <NotificationsMenu />
    </header>
  )
}
