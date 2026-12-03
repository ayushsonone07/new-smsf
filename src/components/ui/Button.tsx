import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

/**
 * Standard button.
 *
 * UI STANDARD (extended, backward-compatible): existing calls `<Button variant="primary">` keep
 * working exactly as before. New optional props:
 *  - `variant="ghost"` / `"link"` — low-emphasis actions
 *  - `size` sm (32px) / md (36px, default) / lg (44px, use on mobile forms)
 *  - `loading` — shows a spinner, disables the button and sets aria-busy
 *  - `leftIcon` / `rightIcon`, `fullWidth`
 * Why: the app had 1,471 hand-written <button>s with ~5 different "primary" styles; this one
 * component should be used for every new button so colour, height and focus are consistent.
 */
type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'ghost'
  | 'link'
  | 'icon'
  | 'action-features'
  | 'action-edit'
  | 'action-delete'
  | 'action-dashboard'

export type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  fullWidth?: boolean
  children: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'primary-button',
  secondary: 'secondary-button',
  danger: 'danger-button',
  ghost: 'ui-btn-ghost',
  link: 'ui-btn-link',
  icon: 'icon-button',
  'action-features': 'action-button features',
  'action-edit': 'action-button edit',
  'action-delete': 'action-button delete',
  'action-dashboard': 'action-button dashboard',
}

export function Button({
  variant = 'primary',
  size,
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  type = 'button',
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = [
    VARIANT_CLASSES[variant],
    size ? `ui-btn--${size}` : null,
    fullWidth ? 'ui-btn--full' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <Loader2 className="ui-btn__spinner" size={16} aria-hidden="true" />
      ) : (
        leftIcon
      )}
      {children}
      {!loading ? rightIcon : null}
    </button>
  )
}
