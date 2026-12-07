export interface TeamTargetAchievementProps {
  percentage?: number
  target?: number
  achieved?: number
  remaining?: number
  title?: string
}

/**
 * Team Target Achievement card with an arc gauge (design: TaskCRM UI).
 */
export function TeamTargetAchievement({
  percentage = 92,
  target = 36,
  achieved = 33,
  remaining = 3,
  title = 'Team Target Achievement',
}: TeamTargetAchievementProps) {
  const safePercentage = Number.isFinite(percentage) ? percentage : 0
  const displayPercentage = safePercentage.toLocaleString('en-US', {
    maximumFractionDigits: safePercentage > 0 && safePercentage < 1 ? 1 : 0,
  })
  // Design gauge: a 240° arc, grey track + blue value with round caps.
  const cx = 110
  const cy = 112
  const r = 84
  const sweep = 240
  const startAngle = 150 // degrees, measured clockwise from 3 o'clock
  const arcLength = (2 * Math.PI * r * sweep) / 360
  const filled = (Math.max(0, Math.min(100, safePercentage)) / 100) * arcLength
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy + r * Math.sin(rad)).toFixed(2)}`
  }
  const arcPath = `M ${point(startAngle)} A ${r} ${r} 0 1 1 ${point(startAngle + sweep)}`

  return (
    <div className="hdb-card">
      <div className="hdb-card__header">
        <h3 className="hdb-card__title">{title}</h3>
        <span className="hdb-card__badge hdb-card__badge--yellow">Today</span>
      </div>

      <div className="hdb-gauge-wrap">
        <div className="hdb-gauge__svg-box">
          <svg viewBox="0 0 220 170" aria-hidden="true">
            <path d={arcPath} fill="none" stroke="#e3e9f2" strokeWidth="16" strokeLinecap="round" />
            {filled > 0 ? <path
              className="hdb-gauge__value"
              d={arcPath}
              fill="none"
              stroke="#2563eb"
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${arcLength}`}
            /> : null}
          </svg>

          <div className="hdb-gauge__center">
            <div className="hdb-gauge__percent">{displayPercentage}%</div>
            <div className="hdb-gauge__subtext">On track for target</div>
          </div>
        </div>

        <div className="hdb-gauge__stats">
          <div>
            <div className="hdb-gauge__stat-val">{target}</div>
            <div className="hdb-gauge__stat-lbl">Target</div>
          </div>
          <div>
            <div className="hdb-gauge__stat-val">{achieved}</div>
            <div className="hdb-gauge__stat-lbl">Achieved</div>
          </div>
          <div>
            <div className="hdb-gauge__stat-val">{remaining}</div>
            <div className="hdb-gauge__stat-lbl">Remaining</div>
          </div>
        </div>
      </div>
    </div>
  )
}
