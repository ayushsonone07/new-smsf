import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'

type Props = {
  label: string
  value: string
  min?: string
  max?: string
  onChange: (value: string) => void
}

const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const parseDate = (value: string) => value ? new Date(`${value}T12:00:00`) : new Date()

export function OverviewDatePicker({ label, value, min, max, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => new Date(parseDate(value).getFullYear(), parseDate(value).getMonth(), 1))
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const cells = Array.from({ length: 42 }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - offset + 1))

  return <div className="overview-date-picker" ref={root}>
    <button type="button" className="overview-date-picker__trigger" aria-label={label} aria-expanded={open} onClick={() => {
      setMonth(new Date(parseDate(value).getFullYear(), parseDate(value).getMonth(), 1))
      setOpen(!open)
    }}>
      <span>{value ? parseDate(value).toLocaleDateString('en-GB') : 'Select date'}</span>
      <CalendarDays size={16} />
    </button>
    {open && <div className="overview-date-picker__popover" role="dialog" aria-label={`${label} calendar`}>
      <div className="overview-date-picker__heading">
        <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={18} /></button>
        <strong>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
        <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={18} /></button>
      </div>
      <div className="overview-date-picker__grid">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day}>{day}</span>)}
        {cells.map(date => {
          const day = dateString(date)
          return <button key={day} type="button" className={`${date.getMonth() !== month.getMonth() ? 'is-outside ' : ''}${day === value ? 'is-selected' : ''}`} disabled={Boolean((min && day < min) || (max && day > max))} aria-label={date.toDateString()} aria-pressed={day === value} onClick={() => { onChange(day); setOpen(false) }}>{date.getDate()}</button>
        })}
      </div>
    </div>}
  </div>
}
