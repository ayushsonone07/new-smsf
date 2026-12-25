import type { InputHTMLAttributes, ReactNode } from 'react'
import { controlId, controlProps } from '../orderForm'

/** Fields of the order pages (/new-register and /offer), styled by NewRegisterPage.css. */
export function Field({
  name,
  label,
  required,
  optional,
  error,
  span,
  children,
}: {
  name: string
  label: string
  required?: boolean
  optional?: boolean
  error?: string
  span?: 'two' | 'full'
  children: ReactNode
}) {
  return (
    <div className={`nr-field ${span ? `nr-span-${span}` : ''}`}>
      <label htmlFor={controlId(name)} className="nr-label">
        {label}
        {required && <span className="nr-req" aria-hidden="true"> *</span>}
        {optional && <span className="nr-opt"> (optional)</span>}
      </label>
      {children}
      {error && <small id={`${controlId(name)}-error`} className="nr-err">{error}</small>}
    </div>
  )
}

export function TextField({
  name,
  label,
  error,
  prefix,
  onChange,
  ...input
}: {
  name: string
  label: string
  error?: string
  prefix?: string
  onChange: (value: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'prefix'>) {
  const control = <input {...input} {...controlProps(name, error)} onChange={(e) => onChange(e.target.value)} />
  return (
    <Field name={name} label={label} required={input.required} error={error}>
      {prefix ? (
        <div className="nr-prefixed">
          <span className="nr-prefix" aria-hidden="true">{prefix}</span>
          {control}
        </div>
      ) : (
        control
      )}
    </Field>
  )
}

export function ChoiceField<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string
  label: string
  value: T
  options: ReadonlyArray<readonly [NoInfer<T>, string]>
  onChange: (value: NoInfer<T>) => void
}) {
  return (
    <div className="nr-field">
      <span className="nr-label" id={controlId(name)}>{label}</span>
      <div className="nr-seg" role="radiogroup" aria-labelledby={controlId(name)}>
        {options.map(([option, text]) => (
          <label key={option}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
