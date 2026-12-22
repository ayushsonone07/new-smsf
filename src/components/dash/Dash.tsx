import { Children, type ReactNode } from 'react'
import { fmt, pct } from './format'
import './dash.css'

/**
 * Small, shared dashboard pieces (numbers first, few words, percentages everywhere).
 *
 * Status colours have one meaning on every dashboard:
 *   done = green · active = blue · waiting = slate · late = red · muted = light slate
 * A colour never stands alone: every bar has a legend or a label with the number.
 */

/** alt = amber: a second 'in work' colour (e.g. follow up) next to blue; checked for colour-blind separation. */
export type DashTone = 'done' | 'active' | 'alt' | 'waiting' | 'late' | 'muted' | 'brand'

/* ------------------------------------------------------------------ */
/* Page header: title, one short line, controls on the right           */
/* ------------------------------------------------------------------ */

export function DashHeader({
  title,
  meta,
  children,
}: {
  title: ReactNode
  meta?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="dash-header">
      <div className="dash-header__text">
        <h1 className="dash-header__title">{title}</h1>
        {meta ? <p className="dash-header__meta">{meta}</p> : null}
      </div>
      {children ? <div className="dash-header__actions">{children}</div> : null}
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Segmented control (date range, sort)                                */
/* ------------------------------------------------------------------ */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode; title?: string }[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div className="dash-seg" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          title={option.title}
          className={`dash-seg__btn${option.value === value ? ' is-on' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Card section                                                        */
/* ------------------------------------------------------------------ */

export function DashCard({
  title,
  aside,
  children,
  className,
}: {
  title?: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={['dash-card', className].filter(Boolean).join(' ')}>
      {title || aside ? (
        <div className="dash-card__head">
          {title ? <h2 className="dash-card__title">{title}</h2> : <span />}
          {aside ? <div className="dash-card__aside">{aside}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* KPI tile: label, big number, optional meter with a percent          */
/* ------------------------------------------------------------------ */

export function Kpi({
  label,
  value,
  percent,
  note,
  icon,
  tone = 'brand',
  loading,
  onClick,
}: {
  label: ReactNode
  value: ReactNode
  /** 0..100: draws a thin meter under the number. */
  percent?: number
  /** One short line, e.g. "of all services". */
  note?: ReactNode
  icon?: ReactNode
  tone?: DashTone
  loading?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <span className="dash-kpi__head">
        {icon ? <span className={`dash-kpi__icon dash-kpi__icon--${tone}`}>{icon}</span> : null}
        <span className="dash-kpi__label">{label}</span>
      </span>
      <span className="dash-kpi__value">{loading ? <span className="dash-skel dash-skel--num" /> : value}</span>
      {percent != null ? (
        <span className="dash-kpi__meter">
          <Meter value={loading ? 0 : percent} tone={tone} />
        </span>
      ) : null}
      {note ? <span className="dash-kpi__note">{loading ? '\u00a0' : note}</span> : null}
    </>
  )
  if (onClick) {
    return (
      <button type="button" className={`dash-kpi dash-kpi--${tone} is-link`} onClick={onClick}>
        {body}
      </button>
    )
  }
  return <div className={`dash-kpi dash-kpi--${tone}`}>{body}</div>
}

/**
 * Row of KPI tiles. Columns follow the space the row really has (a container query), so
 * 4 tiles show as 4 or 2+2 and never as 3+1. `min` is kept for old callers and not used.
 */
export function KpiRow({ children }: { children: ReactNode; min?: number }) {
  const count = Children.toArray(children).filter(Boolean).length
  return (
    <div className="dash-kpis-wrap">
      <div className="dash-kpis" data-count={Math.min(count, 6)}>
        {children}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Meter: one thin bar for a single percent                            */
/* ------------------------------------------------------------------ */

export function Meter({ value, tone = 'brand', label }: { value: number; tone?: DashTone; label?: string }) {
  const width = Math.max(0, Math.min(100, value))
  return (
    <span
      className="dash-meter"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      aria-label={label}
    >
      <span className={`dash-meter__fill dash-fill--${tone}`} style={{ width: `${width}%` }} />
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Ring: one percent, big number in the middle                         */
/* ------------------------------------------------------------------ */

export function Ring({
  percent,
  tone = 'done',
  size = 132,
  caption,
  loading,
}: {
  percent: number
  tone?: DashTone
  size?: number
  caption?: ReactNode
  loading?: boolean
}) {
  const stroke = Math.max(8, Math.round(size / 11))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const value = loading ? 0 : Math.max(0, Math.min(100, percent))
  return (
    <div className="dash-ring" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${Math.round(value)}%`}>
        <circle className="dash-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        {value > 0 ? (
          <circle
            className={`dash-ring__arc dash-stroke--${tone}`}
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={stroke}
            strokeDasharray={`${(value / 100) * c} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </svg>
      <span className="dash-ring__center">
        <span className="dash-ring__value">{loading ? '–' : `${Math.round(value)}%`}</span>
        {caption ? <span className="dash-ring__caption">{caption}</span> : null}
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* SplitBar: parts of one whole, with a legend that shows the percent   */
/* ------------------------------------------------------------------ */

export interface SplitPart {
  key: string
  label: string
  value: number
  tone: DashTone
}

export function SplitBar({
  parts,
  legend = true,
  size = 'md',
  label,
}: {
  parts: SplitPart[]
  legend?: boolean
  size?: 'sm' | 'md' | 'lg'
  label?: string
}) {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0)
  return (
    <div className="dash-split">
      <div className={`dash-split__bar dash-split__bar--${size}`} role="img" aria-label={label ?? splitSummary(parts, total)}>
        {total > 0 ? (
          parts
            .filter((part) => part.value > 0)
            .map((part) => (
              <span
                key={part.key}
                className={`dash-split__seg dash-fill--${part.tone}`}
                style={{ flexGrow: part.value }}
                title={`${part.label}: ${fmt(part.value)} (${pct(part.value, total)}%)`}
              />
            ))
        ) : (
          <span className="dash-split__empty" />
        )}
      </div>
      {legend ? (
        <ul className="dash-legend">
          {parts.map((part) => (
            <li key={part.key}>
              <i className={`dash-dot dash-fill--${part.tone}`} aria-hidden="true" />
              <span className="dash-legend__label">{part.label}</span>
              <b className="dash-legend__pct">{pct(part.value, total)}%</b>
              <span className="dash-legend__num">{fmt(part.value)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function splitSummary(parts: SplitPart[], total: number): string {
  return parts.map((part) => `${part.label} ${pct(part.value, total)}%`).join(', ')
}

/* ------------------------------------------------------------------ */
/* BarList: ranked rows, one bar each, value and percent on the right   */
/* ------------------------------------------------------------------ */

export interface BarRow {
  key: string
  label: ReactNode
  sub?: ReactNode
  value: number
  /** Shown on the right in bold; defaults to the value. */
  display?: ReactNode
  /** Small grey text after the display value, e.g. "62%". */
  hint?: ReactNode
  tone?: DashTone
  onClick?: () => void
}

export function BarList({
  rows,
  max,
  empty = 'Nothing to show',
  loading,
  rowsWhileLoading = 4,
}: {
  rows: BarRow[]
  max?: number
  empty?: ReactNode
  loading?: boolean
  rowsWhileLoading?: number
}) {
  if (loading) {
    return (
      <ul className="dash-bars" aria-busy="true">
        {Array.from({ length: rowsWhileLoading }, (_, i) => (
          <li key={i} className="dash-bars__row">
            <span className="dash-skel dash-skel--text" />
            <span className="dash-bars__track" />
            <span className="dash-skel dash-skel--short" />
          </li>
        ))}
      </ul>
    )
  }
  if (rows.length === 0) return <p className="dash-empty">{empty}</p>
  const top = max ?? Math.max(...rows.map((row) => row.value), 1)
  return (
    <ul className="dash-bars">
      {rows.map((row) => {
        const width = top > 0 ? Math.max(row.value > 0 ? 2 : 0, (row.value / top) * 100) : 0
        const content = (
          <>
            <span className="dash-bars__label">
              <span className="dash-bars__name">{row.label}</span>
              {row.sub ? <span className="dash-bars__sub">{row.sub}</span> : null}
            </span>
            <span className="dash-bars__track">
              <span className={`dash-bars__fill dash-fill--${row.tone ?? 'brand'}`} style={{ width: `${width}%` }} />
            </span>
            <span className="dash-bars__value">
              <b>{row.display ?? fmt(row.value)}</b>
              {row.hint != null ? <span>{row.hint}</span> : null}
            </span>
          </>
        )
        return (
          <li key={row.key}>
            {row.onClick ? (
              <button type="button" className="dash-bars__row is-link" onClick={row.onClick}>
                {content}
              </button>
            ) : (
              <div className="dash-bars__row">{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Columns: a small vertical bar chart (e.g. per day)                  */
/* ------------------------------------------------------------------ */

export function Columns({
  items,
  tone = 'brand',
  height = 120,
  highlightMax = true,
}: {
  items: { key: string; label: string; value: number }[]
  tone?: DashTone
  height?: number
  highlightMax?: boolean
}) {
  const top = Math.max(...items.map((item) => item.value), 0)
  return (
    <div className="dash-cols" style={{ ['--dash-cols-h' as string]: `${height}px` }}>
      {items.map((item) => {
        const h = top > 0 ? (item.value / top) * 100 : 0
        const isTop = highlightMax && top > 0 && item.value === top
        return (
          <div key={item.key} className="dash-cols__col" title={`${item.label}: ${fmt(item.value)}`}>
            <span className="dash-cols__num">{item.value > 0 ? fmt(item.value) : ''}</span>
            <span className="dash-cols__area">
              <span
                className={`dash-cols__bar dash-fill--${isTop ? tone : 'muted'}${item.value > 0 ? '' : ' is-zero'}`}
                style={{ height: `${Math.max(item.value > 0 ? 3 : 0, h)}%` }}
              />
            </span>
            <span className="dash-cols__label">{item.label}</span>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export function Chip({ tone = 'muted', children }: { tone?: DashTone; children: ReactNode }) {
  return <span className={`dash-chip dash-chip--${tone}`}>{children}</span>
}

export function Initial({ name }: { name: string }) {
  return (
    <span className="dash-initial" aria-hidden="true">
      {(name.trim().charAt(0) || '?').toUpperCase()}
    </span>
  )
}
