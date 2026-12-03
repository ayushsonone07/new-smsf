import { cloneElement, isValidElement, useId } from 'react'
import type { ReactElement, ReactNode } from 'react'

/**
 * Form field wrapper: label + control + hint + error, wired for accessibility.
 *
 * UI STANDARD (new). Why: most forms used `<label>` without `htmlFor` (so the label wasn't linked
 * to its input), showed errors only in a toast far from the field, and every page styled inputs
 * differently (46 / 44 / 40 / 38 / 34px tall). Wrap any input/select/textarea:
 *
 *   <Field label="Business name" required error={errors.name}>
 *     <input className="ui-input" value={name} onChange={...} />
 *   </Field>
 *
 * The child gets `id`, `aria-invalid` and `aria-describedby` automatically.
 * `.ui-input` (styles/ui-standards.css) is the standard look: 40px tall, 16px text on phones.
 */
interface FieldProps {
  label: ReactNode
  children: ReactElement<Record<string, unknown>>
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
  /** Use your own id instead of a generated one. */
  id?: string
}

export function Field({ label, children, hint, error, required, className, id }: FieldProps) {
  const autoId = useId()
  const controlId = id ?? (children.props.id as string | undefined) ?? `field-${autoId}`
  const hintId = hint ? `${controlId}-hint` : undefined
  const errorId = error ? `${controlId}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  const control = isValidElement(children)
    ? cloneElement(children, {
        id: controlId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        required: required ?? children.props.required,
      })
    : children

  return (
    <div className={['ui-field', error ? 'ui-field--error' : null, className].filter(Boolean).join(' ')}>
      <label className="ui-field__label" htmlFor={controlId}>
        {label}
        {required ? (
          <span className="ui-field__required" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {control}
      {hint ? (
        <p id={hintId} className="ui-field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="ui-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Responsive form grid: 1 column on phones, `cols` columns from 640px. */
export function FormGrid({
  cols = 2,
  children,
  className,
}: {
  cols?: 2 | 3
  children: ReactNode
  className?: string
}) {
  return <div className={['ui-form-grid', `ui-form-grid--${cols}`, className].filter(Boolean).join(' ')}>{children}</div>
}
