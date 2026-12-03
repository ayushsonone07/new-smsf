import type { ButtonHTMLAttributes, ReactNode } from 'react'

/**
 * Icon-only button with a REQUIRED accessible label.
 *
 * UI STANDARD (new). Why: 19 icon-only buttons had no aria-label (screen readers said just
 * "button") and most were 24–30px, too small to tap. This one is a 36px visual with a 40px+ hit
 * area on touch screens (see `.ui-icon-btn` in styles/ui-standards.css).
 *
 * Not to be confused with `components/head/shared/IconButton` (head-shell icon set), which stays
 * as it is.
 */
interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Spoken by screen readers and shown as tooltip. */
  label: string
  icon: ReactNode
  tone?: 'default' | 'danger' | 'brand'
  size?: 'sm' | 'md'
}

export function IconButton({
  label,
  icon,
  tone = 'default',
  size = 'md',
  type = 'button',
  className,
  title,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={title ?? label}
      className={['ui-icon-btn', `ui-icon-btn--${tone}`, `ui-icon-btn--${size}`, className]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {icon}
    </button>
  )
}
