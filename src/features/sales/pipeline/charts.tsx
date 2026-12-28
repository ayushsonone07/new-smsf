import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PipelineCell } from '../../../api/sales-reports.api'
import { fmt } from '../../../components/dash/format'
import { OUTCOMES, add, groupBy, outcomes, shortDay, type Group, type Outcome } from '../utils/pipeline'
import { percent, share } from '../utils/salesReports'
import { Badge, Empty } from './parts'

/** Order checked for colour-blind separation. Types past the fourth are added up in "Other types". */
const TYPE_COLORS = ['#2563EB', '#DB2777', '#0EA5E9', '#7C3AED']
const OTHER_COLOR = '#94A3B8'

/** The width the chart really has, so its text is never scaled. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

interface Tip { x: number; y: number; content: ReactNode }

function TipBox({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null
  const left = Math.max(0, Math.min(tip.x + 12, width - 200))
  return <div className="sp-tip" role="status" style={{ left, top: Math.max(0, tip.y - 12) }}>{tip.content}</div>
}

const NoLeads = () => <Empty title="No leads came in these dates">Choose longer dates, or add leads in All leads. The chart then fills by itself.</Empty>

/** Lead types on the left, where those leads are now on the right. */
export function FlowChart({ cells }: { cells: PipelineCell[] }) {
  const { ref, width } = useWidth()
  const [tip, setTip] = useState<Tip | null>(null)
  const types = groupBy(cells, 'type', []).filter((group) => group.came > 0)
  const total = add(cells).came
  if (total === 0) return <NoLeads />

  const cut = types.length > TYPE_COLORS.length + 1 ? TYPE_COLORS.length : types.length
  const names = types.slice(0, cut).map((type) => type.key)
  const sources = [
    ...names.map((name, index) => ({
      name, color: TYPE_COLORS[index] ?? OTHER_COLOR, parts: outcomes(cells.filter((cell) => cell.type === name)),
    })),
    ...(cut < types.length
      ? [{ name: 'Other types', color: OTHER_COLOR, parts: outcomes(cells.filter((cell) => !names.includes(cell.type))) }]
      : []),
  ].map((source) => ({ ...source, total: Object.values(source.parts).reduce((a, b) => a + b, 0) }))
  const ends = OUTCOMES.map((end) => ({ ...end, total: sources.reduce((sum, source) => sum + source.parts[end.id], 0) }))
    .filter((end) => end.total > 0)

  const height = 380
  const gap = 18
  const bar = 10
  const scale = (height - gap * Math.max(sources.length, ends.length)) / total
  const stack = <T extends { total: number }>(items: T[]) => {
    const used = items.reduce((sum, item) => sum + item.total * scale, 0)
    const space = items.length > 1 ? (height - used) / (items.length - 1) : 0
    let y = items.length > 1 ? 0 : (height - used) / 2
    return items.map((item) => {
      const placed = { ...item, y, h: item.total * scale }
      y += placed.h + space
      return placed
    })
  }
  const left = stack(sources)
  const right = stack(ends)
  const filled = new Map<Outcome, number>()
  const links = left.flatMap((source) => {
    let y = source.y
    return right.flatMap((end) => {
      const count = source.parts[end.id]
      if (!count) return []
      const h = count * scale
      const to = end.y + (filled.get(end.id) ?? 0)
      filled.set(end.id, to - end.y + h)
      const from = y
      y += h
      const middle = width / 2
      return [{
        key: `${source.name}-${end.id}`, source, end, count,
        path: `M${bar},${from} C${middle},${from} ${middle},${to} ${width - bar},${to} L${width - bar},${to + h}`
          + ` C${middle},${to + h} ${middle},${from + h} ${bar},${from + h} Z`,
      }]
    })
  })
  const show = (event: { clientX: number; clientY: number }, content: ReactNode) => {
    const box = ref.current!.getBoundingClientRect()
    setTip({ x: event.clientX - box.left, y: event.clientY - box.top, content })
  }

  return (
    <div className="sp-plot sp-chart" ref={ref} onMouseLeave={() => setTip(null)}>
      <svg width={width} height={height} role="img" aria-label={`Where the ${fmt(total)} leads are now. The table shows the same numbers.`} style={{ overflow: 'visible' }}>
        {links.map((link) => (
          <path
            key={link.key}
            className="sp-flow"
            d={link.path}
            fill={link.source.color}
            onMouseMove={(event) => show(event, <>{link.source.name} → {link.end.label}<br /><b>{fmt(link.count)} leads</b>, {percent(share(link.count, link.source.total))} of this type</>)}
          />
        ))}
        {left.map((source) => (
          <g key={source.name}>
            <rect x={0} y={source.y} width={bar} height={Math.max(2, source.h)} rx={2} fill={source.color} />
            <text className="is-ink" x={bar + 8} y={source.y + Math.max(12, source.h / 2 + 4)}>{source.name} <tspan>{fmt(source.total)}</tspan></text>
          </g>
        ))}
        {right.map((end) => (
          <g key={end.id}>
            <rect x={width - bar} y={end.y} width={bar} height={Math.max(2, end.h)} rx={2} fill={end.color} />
            <text className="is-ink" textAnchor="end" x={width - bar - 8} y={end.y + Math.max(12, end.h / 2 + 4)}>{end.label} <tspan>{fmt(end.total)}</tspan></text>
          </g>
        ))}
      </svg>
      <TipBox tip={tip} width={width} />
    </div>
  )
}

/** The same numbers as the flow chart, for every lead type. */
export function FlowTable({ cells }: { cells: PipelineCell[] }) {
  const rows = groupBy(cells, 'type', []).filter((group) => group.came > 0)
  if (rows.length === 0) return <NoLeads />
  return (
    <div className="sp-scroll">
      <table>
        <thead>
          <tr><th>Lead type</th><th className="is-num">Came</th>{OUTCOMES.map((end) => <th key={end.id} className="is-num">{end.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const parts = outcomes(cells.filter((cell) => cell.type === row.key))
            return (
              <tr key={row.key}>
                <td><b>{row.name}</b></td>
                <td className="is-num">{fmt(row.came)}</td>
                {OUTCOMES.map((end) => <td key={end.id} className="is-num">{fmt(parts[end.id])}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const STEPS = [
  { id: 'came', label: 'Came', color: '#1D4ED8' },
  { id: 'called', label: 'Called', color: '#2563EB' },
  { id: 'talked', label: 'Talked', color: '#3B82F6' },
  { id: 'met', label: 'Meeting', color: '#0EA5E9' },
  { id: 'won', label: 'Sale', color: '#16A34A' },
] as const

/** Each funnel shows how many leads reached a step, and the share of the step before it. */
export function Funnels({ groups, limit = 4 }: { groups: Group[]; limit?: number }) {
  const [all, setAll] = useState(false)
  const rows = groups.filter((group) => group.came > 0)
  if (rows.length === 0) return <NoLeads />
  const shown = all ? rows : rows.slice(0, limit)
  const rate = (group: Group) => share(group.won, group.came)
  const rates = shown.map(rate)
  const best = Math.max(...rates)
  const lowest = Math.min(...rates)
  return (
    <>
      <div className="sp-funnels">
        {shown.map((group) => (
          <div key={group.key} className="sp-funnel">
            <div className="sp-funnel__head">
              <h3>{group.name}</h3>
              {best > lowest && rate(group) === best && <Badge tone="green">Best</Badge>}
              {best > lowest && rate(group) === lowest && <Badge tone="red">Lowest</Badge>}
            </div>
            {STEPS.map((step, index) => {
              const count = group[step.id]
              const before = index ? group[STEPS[index - 1].id] : 0
              return (
                <div key={step.id} className="sp-funnel__step">
                  <span>{step.label}</span>
                  <span className="sp-funnel__bar" style={{ width: `${share(count, group.came)}%`, background: count ? step.color : 'var(--color-slate-200)' }} />
                  <b>{fmt(count)}</b>
                  <em>{before ? `${Math.round(share(count, before))}%` : ''}</em>
                </div>
              )
            })}
            <p className="sp-funnel__end"><b>{percent(rate(group))}</b> of leads became a sale</p>
          </div>
        ))}
      </div>
      {rows.length > limit && (
        <button type="button" className="sp-toggle" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${fmt(rows.length)}`}
        </button>
      )}
    </>
  )
}

export function Donut({ parts, unit }: { parts: Array<{ label: string; value: number; color: string }>; unit: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total === 0) return <Empty title="Nothing in these dates">Waiting for data. Choose longer dates to see more.</Empty>
  const radius = 56
  const around = 2 * Math.PI * radius
  const shown = parts.filter((part) => part.value > 0)
  const gap = shown.length > 1 ? 2 : 0
  let start = 0
  return (
    <div className="sp-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={parts.map((part) => `${part.label} ${fmt(part.value)}`).join(', ')}>
        {shown.map((part) => {
          const length = (part.value / total) * around
          const offset = start
          start += length
          return (
            <circle
              key={part.label} cx={70} cy={70} r={radius} fill="none" stroke={part.color} strokeWidth={22}
              strokeDasharray={`${Math.max(1, length - gap)} ${around}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)"
            >
              <title>{`${part.label}: ${fmt(part.value)} (${percent(share(part.value, total))})`}</title>
            </circle>
          )
        })}
        <text x={70} y={72} textAnchor="middle" style={{ fontSize: 22, fontWeight: 650 }} fill="var(--color-slate-900)">{fmt(total)}</text>
        <text x={70} y={88} textAnchor="middle" style={{ fontSize: 11 }} fill="#55657A">{unit}</text>
      </svg>
      <ul>
        {parts.map((part) => (
          <li key={part.label}>
            <i className="sp-dot" style={{ background: part.color }} />
            <span>{part.label}</span>
            <b>{fmt(part.value)}</b>
            <em>{Math.round(share(part.value, total))}%</em>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const OutcomeDonut = ({ cells }: { cells: PipelineCell[] }) => {
  const parts = outcomes(cells)
  return <Donut unit="leads" parts={OUTCOMES.map(({ id, label, color }) => ({ label, color, value: parts[id] }))} />
}

/** A round number at or above the highest value, so that four lines are easy to read. */
function top(value: number): number {
  const base = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  const step = [1, 2, 4, 5, 8, 10].find((times) => times * base >= value)! * base
  return Math.max(4, step)
}

/** One bar for each day or week. */
export function DayBars({ points, value, format, color, byWeek, height = 230 }: {
  points: Array<{ day: string }>
  value: (index: number) => number
  format: (value: number) => string
  color: string
  byWeek: boolean
  height?: number
}) {
  const { ref, width } = useWidth()
  const [tip, setTip] = useState<Tip | null>(null)
  const values = points.map((_, index) => value(index))
  if (!values.some((count) => count > 0)) return <Empty title="Nothing in these dates">Waiting for data. Choose longer dates to see more.</Empty>
  const high = top(Math.max(...values))
  const left = 52
  const bottom = 24
  const plot = height - bottom - 8
  const slot = (width - left) / points.length
  const bar = Math.max(1, Math.min(24, slot * 0.7))
  const labels = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor((width - left) / 80))))
  const y = (count: number) => 8 + plot - (count / high) * plot
  return (
    <div className="sp-plot sp-chart" ref={ref} onMouseLeave={() => setTip(null)}>
      <svg width={width} height={height} role="img" aria-label={`${points.length} ${byWeek ? 'weeks' : 'days'}, highest ${format(Math.max(...values))}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((part) => (
          <g key={part}>
            <line className="sp-gridline" x1={left} x2={width} y1={y(high * part)} y2={y(high * part)} />
            <text x={left - 8} y={y(high * part) + 4} textAnchor="end">{format(high * part)}</text>
          </g>
        ))}
        {points.map((point, index) => {
          const x = left + slot * index
          const count = values[index]
          return (
            <g key={point.day}>
              {count > 0 && <rect x={x + (slot - bar) / 2} y={y(count)} width={bar} height={8 + plot - y(count)} rx={Math.min(3, bar / 2)} fill={color} />}
              {index % labels === 0 && <text x={x + slot / 2} y={height - 6} textAnchor={index === 0 ? 'start' : 'middle'}>{shortDay(point.day)}</text>}
              <rect
                className="sp-hit" x={x} y={8} width={slot} height={plot}
                onMouseEnter={() => setTip({ x: x + slot / 2, y: y(count), content: <>{byWeek ? 'Week of ' : ''}{shortDay(point.day)}<br /><b>{format(count)}</b></> })}
              />
            </g>
          )
        })}
      </svg>
      <TipBox tip={tip} width={width} />
    </div>
  )
}

/** The band of the analytics page: it gets thinner where leads are lost. */
export function Band({ counts }: { counts: number[] }) {
  const most = Math.max(counts[0], 1)
  const step = 1000 / counts.length
  const half = counts.map((count) => Math.max(count ? 2 : 0, (count / most) * 56))
  const edge = (side: 1 | -1) => half.map((h, index) => {
    const at = 60 + side * h
    const next = index + 1 < half.length ? 60 + side * half[index + 1] : at
    const x = step * index
    return { flat: `${x + step * 0.7},${at}`, curve: `C${x + step * 0.85},${at} ${x + step * 0.85},${next} ${x + step},${next}`, at, next, x }
  })
  const down = edge(1)
  const up = edge(-1)
  const back = [...down].reverse().map((part) =>
    `L${part.x + step},${part.next} C${part.x + step * 0.85},${part.next} ${part.x + step * 0.85},${part.at} ${part.flat} L${part.x},${part.at}`)
  return (
    <svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0,${up[0].at} ${up.map((part) => `L${part.flat} ${part.curve}`).join(' ')} ${back.join(' ')} Z`} fill="#93C5FD" />
      {counts.slice(1).map((_, index) => <line key={index} x1={step * (index + 1)} x2={step * (index + 1)} y1={0} y2={120} stroke="#fff" strokeOpacity={0.25} />)}
    </svg>
  )
}
