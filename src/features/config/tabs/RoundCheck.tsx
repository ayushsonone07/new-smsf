import { Check } from 'lucide-react'

interface RoundCheckProps {
  checked: boolean
  onChange: (checked: boolean) => void
  className?: string
  disabled?: boolean
}

/** Accessible circular checkbox styled as a rounded tick button. */
export function RoundCheck({ checked, onChange, className = '', disabled }: RoundCheckProps) {
  return (
    <span className={`relative inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/30 ${
          checked
            ? 'border-blue-600 bg-blue-600 text-white'
            : 'border-slate-300 bg-white text-transparent hover:border-blue-400'
        } ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
      >
        <Check className="h-3 w-3" strokeWidth={3} />
      </span>
    </span>
  )
}
