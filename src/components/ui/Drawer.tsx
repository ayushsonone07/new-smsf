import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/**
 * Side panel (details, timelines, filters).
 *
 * UI STANDARD (new). Why: the app had many hand-made drawers, each with its own z-index
 * (50, 1000, 4000, 9999…), width rule and Escape handling, and none locked page scroll. This one:
 *  - is full width on phones and `width` (default 640px) from 640px up;
 *  - locks page scroll, closes on Escape / backdrop, restores focus on close;
 *  - sits on the standard drawer layer (`--z-drawer`), below modals and toasts.
 *
 * Pass `header` for a custom header (e.g. avatar + actions), or `title` for the default one.
 */
interface DrawerProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  title?: ReactNode
  header?: ReactNode
  side?: 'right' | 'left'
  /** Max width from 640px up, in px. */
  width?: number
  className?: string
  /** Accessible name when no visible `title` is given. */
  ariaLabel?: string
}

export function Drawer({
  open,
  onClose,
  children,
  title,
  header,
  side = 'right',
  width = 640,
  className,
  ariaLabel,
}: DrawerProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    document.body.classList.add('ui-scroll-locked')
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const t = window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('ui-scroll-locked')
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className={`ui-drawer-backdrop ui-drawer-backdrop--${side}`} onMouseDown={onClose}>
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title && !header ? titleId : undefined}
        aria-label={!title || header ? ariaLabel : undefined}
        tabIndex={-1}
        className={['ui-drawer', className].filter(Boolean).join(' ')}
        style={{ maxWidth: width }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {header ?? (
          <header className="ui-drawer__header">
            <h2 id={titleId} className="ui-drawer__title">
              {title}
            </h2>
            <button type="button" className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md" onClick={onClose} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </header>
        )}
        <div className="ui-drawer__body">{children}</div>
      </aside>
    </div>,
    document.body,
  )
}
