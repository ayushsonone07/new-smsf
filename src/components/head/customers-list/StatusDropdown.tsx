import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../shared/Icon'
import type { IconName } from '../shared/iconPaths'

export type StatusDropdownValue = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'

interface StatusOptionMeta {
  value: StatusDropdownValue
  label: string
  icon: IconName
  btnClass: string
}

const STATUS_OPTIONS: StatusOptionMeta[] = [
  {
    value: 'PENDING',
    label: 'Pending',
    icon: 'hourglass',
    btnClass: 'cl-status-btn--pending',
  },
  {
    value: 'IN_PROGRESS',
    label: 'In progress',
    icon: 'clock',
    btnClass: 'cl-status-btn--in-progress',
  },
  {
    value: 'COMPLETED',
    label: 'Completed',
    icon: 'done',
    btnClass: 'cl-status-btn--completed',
  },
]

function normalizeStatus(raw: string): StatusDropdownValue {
  const upper = (raw || '').toUpperCase().replace(/[\s-]+/g, '_')
  if (upper === 'COMPLETED' || upper === 'DONE') return 'COMPLETED'
  if (upper === 'IN_PROGRESS' || upper === 'INPROGRESS') return 'IN_PROGRESS'
  return 'PENDING'
}

interface MenuPosition {
  left: number
  top?: number
  bottom?: number
}

export interface StatusDropdownProps {
  value: string
  disabled?: boolean
  onChange: (nextStatus: StatusDropdownValue) => void
}

/**
 * Custom status dropdown matching Customer List's pill + portal popover menu.
 */
export function StatusDropdown({ value, disabled = false, onChange }: StatusDropdownProps) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const current = normalizeStatus(value)
  const meta = STATUS_OPTIONS.find((opt) => opt.value === current) ?? STATUS_OPTIONS[0]

  useEffect(() => {
    if (!open) return

    function updatePosition() {
      const trigger = wrapRef.current?.querySelector('.cl-status-btn')
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const menuWidth = 170
      const estimatedHeight = 136
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - menuWidth - 8)
      setMenuPos(
        openUp
          ? { left, bottom: window.innerHeight - rect.top + 6 }
          : { left, top: rect.bottom + 6 },
      )
    }

    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    updatePosition()
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open])

  return (
    <div className="cl-status-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`cl-status-btn ${meta.btnClass}`}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={(event) => {
          event.stopPropagation()
          if (!disabled) setOpen((prev) => !prev)
        }}
      >
        <Icon name={meta.icon} size={13} strokeWidth={2} />
        {meta.label}
        <Icon name="chevronDown" size={12} strokeWidth={2.5} />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            className="cl-status-menu"
            role="listbox"
            style={{
              position: 'fixed',
              left: menuPos.left,
              top: menuPos.top,
              bottom: menuPos.bottom,
            }}
            onClick={(event) => event.stopPropagation()}
          >
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={current === opt.value}
                className={`cl-status-opt${opt.value === 'COMPLETED' ? ' cl-status-opt--ready' : ''}`}
                onClick={() => {
                  setOpen(false)
                  if (opt.value !== current) {
                    onChange(opt.value)
                  }
                }}
              >
                <Icon name={opt.icon} size={13} strokeWidth={1.8} />
                {opt.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}
