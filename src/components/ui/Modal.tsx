import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full'

interface ModalProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  title?: ReactNode
  description?: ReactNode
  showCloseButton?: boolean
  /** Max width preset. Default `sm` (440px) keeps old behaviour. */
  size?: ModalSize
  /**
   * Edge-to-edge content (no inner padding, clipped
   * corners). Use with a custom header like
   * <ProfileHeader />.
   */
  flush?: boolean
  /** Close on Escape key. Default true. */
  closeOnEscape?: boolean
}

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: '',
  md: 'modal--md',
  lg: 'modal--lg',
  xl: 'modal--xl',
  full: 'modal--full',
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Modal({
  open,
  onClose,
  children,
  className,
  title,
  description,
  showCloseButton = true,
  size = 'sm',
  flush = false,
  closeOnEscape = true,
}: ModalProps) {
  // UI STANDARD (extended, backward-compatible). Added because the kit modal had:
  //  - no scroll lock: the page behind kept scrolling on phones;
  //  - no focus handling: keyboard focus stayed behind the modal and was lost on close;
  //  - no aria-labelledby: screen readers announced an unnamed dialog;
  //  - no phone layout: a 420px box on a 375px screen. On phones it is now a bottom sheet
  //    (CSS in styles/ui-standards.css), with a scrolling body capped at 90dvh.
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    document.body.classList.add('ui-scroll-locked')

    const focusTimer = window.setTimeout(() => {
      const root = dialogRef.current
      if (!root || root.contains(document.activeElement)) return
      const first = root.querySelector<HTMLElement>(FOCUSABLE)
      ;(first ?? root).focus({ preventScroll: true })
    }, 0)

    function trapTab(event: KeyboardEvent) {
      if (event.key !== 'Tab' || !dialogRef.current) return
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      )
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', trapTab)

    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', trapTab)
      // Only unlock if no other modal is still open.
      if (document.querySelectorAll('.modal-backdrop').length <= 1) {
        document.body.classList.remove('ui-scroll-locked')
      }
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    if (!open || !closeOnEscape) {
      return
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKey)

    return () =>
      window.removeEventListener(
        'keydown',
        handleKey,
      )
  }, [open, closeOnEscape, onClose])

  const classes = [
    'modal',
    SIZE_CLASSES[size],
    flush ? 'modal--flush' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="modal-backdrop"
          onMouseDown={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.32, ease: 'easeInOut' }}
        >
          <motion.div
            ref={dialogRef}
            className={classes}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            onMouseDown={(event) =>
              event.stopPropagation()
            }
            initial={{ opacity: 0, scale: 0.88, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.88, y: 24 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          >
        {title ? (
          <div className="modal-header">
            <div>
              <h2 id={titleId}>{title}</h2>

              {description ? (
                <p>{description}</p>
              ) : null}
            </div>

            {showCloseButton ? (
              <button
                type="button"
                className="close-button"
                onClick={onClose}
                aria-label="Close"
              >
                <X size={18} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}

        {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
