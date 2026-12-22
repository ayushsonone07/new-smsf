import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Chip, DashCard } from '../../dash/Dash'
import { fmt } from '../../dash/format'
import './HeadDash.css'

export interface OnboardingTrendProps {
  /** Kept for older callers; the legend shows the totals of each line instead. */
  total?: number
  /** e.g. "▲ 12.5%" (new vs previous period). Hidden when empty or "—". */
  growth?: string
  labels?: string[]
  newCustomers?: number[]
  completed?: number[]
  previousPeriod?: number[]
  title?: string
}

type Tone = 'brand' | 'done' | 'waiting'

interface Series {
  key: string
  name: string
  values: number[]
  tone: Tone
  dashed?: boolean
}

function niceMax(value: number): number {
  // Round the top of the axis up so the 4 grid labels are whole, distinct numbers.
  return Math.max(4, Math.ceil(value / 4) * 4)
}

/**
 * Line chart: new customers and completed per time slot, previous period dashed.
 * Lines are drawn in a 0..100 SVG box stretched to the card; labels are HTML so they
 * stay readable on phones.
 */
export function OnboardingTrend({
  growth,
  labels = [],
  newCustomers = [],
  completed = [],
  previousPeriod = [],
  title = 'Trend',
}: OnboardingTrendProps) {
  const [active, setActive] = useState<number | null>(null)

  const series: Series[] = (
    [
      { key: 'new', name: 'New', values: newCustomers, tone: 'brand' },
      { key: 'done', name: 'Done', values: completed, tone: 'done' },
      { key: 'prev', name: 'Last period', values: previousPeriod, tone: 'waiting', dashed: true },
    ] as Series[]
  ).filter((item) => item.values.length > 0)

  const count = Math.max(labels.length, ...series.map((item) => item.values.length), 0)
  const hasData = count > 0 && series.some((item) => item.values.some((v) => v > 0))
  const top = niceMax(Math.max(1, ...series.flatMap((item) => item.values.filter(Number.isFinite))))

  const xAt = (index: number) => (count <= 1 ? 50 : (index / (count - 1)) * 100)
  const yAt = (value: number) => 100 - (Math.max(0, value) / top) * 100

  const ticks = [top, (top * 3) / 4, top / 2, top / 4, 0]
  const axisIndexes = Array.from(
    new Set(
      Array.from({ length: Math.min(count, 6) }, (_, i) =>
        Math.round((i / Math.max(1, Math.min(count, 6) - 1)) * (count - 1)),
      ),
    ),
  )

  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasData) return
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width))
    setActive(Math.round(ratio * (count - 1)))
  }

  const showGrowth = growth && growth !== '—'

  return (
    <DashCard
      title={title}
      aside={
        <div className="hd-trend__legend">
          {series.map((item) => (
            <span key={item.key}>
              <i
                className={`hd-trend__key-line hd-tone--${item.tone}${item.dashed ? ' hd-trend__key-line--dashed' : ''}`}
                aria-hidden="true"
              />
              {item.name} <b>{fmt(item.values.reduce((a, b) => a + (b || 0), 0))}</b>
            </span>
          ))}
          {showGrowth ? <Chip tone="muted">{growth}</Chip> : null}
        </div>
      }
    >
      {!hasData ? (
        <p className="dash-empty">No activity in this range</p>
      ) : (
        <div className="hd-trend__chart">
          <div className="hd-trend__y" aria-hidden="true">
            {ticks.map((tick, i) => (
              <span key={i}>{fmt(tick)}</span>
            ))}
          </div>
          <div
            className="hd-trend__plot"
            onPointerMove={onMove}
            onPointerLeave={() => setActive(null)}
            role="img"
            aria-label={series
              .map((item) => `${item.name}: ${fmt(item.values.reduce((a, b) => a + (b || 0), 0))}`)
              .join(', ')}
          >
            <div className="hd-trend__grid" aria-hidden="true">
              {ticks.map((_, i) => (
                <i key={i} />
              ))}
            </div>
            <div className="hd-trend__bars" aria-hidden="true">
              {Array.from({ length: count }, (_, i) => {
                const newVal = newCustomers[i] ?? 0
                const doneVal = completed[i] ?? 0
                const newH = top > 0 ? (Math.max(0, newVal) / top) * 100 : 0
                const doneH = top > 0 ? (Math.max(0, doneVal) / top) * 100 : 0
                return (
                  <div key={i} className="hd-trend__bar-group">
                    {newCustomers.length > 0 && (
                      <span
                        className="hd-trend__bar is-new"
                        style={{ height: `${Math.max(newVal > 0 ? 3 : 0, newH)}%` }}
                      />
                    )}
                    {completed.length > 0 && (
                      <span
                        className="hd-trend__bar is-done"
                        style={{ height: `${Math.max(doneVal > 0 ? 3 : 0, doneH)}%` }}
                      />
                    )}
                  </div>
                )
              })}
            </div>
            <svg className="hd-trend__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {previousPeriod.length > 0 && (
                <polyline
                  className="hd-trend__line dash-stroke--waiting hd-trend__line--dashed"
                  points={previousPeriod.map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ')}
                />
              )}
            </svg>

            {active !== null && (
              <>
                <span className="hd-trend__cursor" style={{ left: `${xAt(active)}%` }} />
                {series.map((item) =>
                  item.values[active] != null ? (
                    <span
                      key={item.key}
                      className={`hd-trend__dot dash-fill--${item.tone}`}
                      style={{ left: `${xAt(active)}%`, top: `${yAt(item.values[active])}%` }}
                    />
                  ) : null,
                )}
                <div
                  className="hd-trend__tip"
                  style={
                    xAt(active) > 60
                      ? { right: `${100 - xAt(active) + 2}%` }
                      : { left: `${xAt(active) + 2}%` }
                  }
                >
                  <span className="hd-trend__tip-title">{labels[active] || `Point ${active + 1}`}</span>
                  {series.map((item) => (
                    <span key={item.key} className="hd-trend__tip-row">
                      <span>
                        <i className={`dash-dot dash-fill--${item.tone}`} aria-hidden="true" />
                        {item.name}
                      </span>
                      <b>{fmt(item.values[active] ?? 0)}</b>
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="hd-trend__x" aria-hidden="true">
            {axisIndexes.map((index) => (
              <span key={index} style={{ left: `${xAt(index)}%` }}>
                {labels[index] || ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </DashCard>
  )
}
