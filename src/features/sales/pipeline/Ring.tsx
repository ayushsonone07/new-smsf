const COLOR = (value: number) => (value >= 75 ? '#16A34A' : value >= 50 ? '#D97706' : '#DC2626')

/** A score of 100 as a ring with the number in it. */
export function Ring({ value, size = 50, text }: { value: number; size?: number; text?: string }) {
  const width = size / 9
  const radius = (size - width) / 2
  const around = 2 * Math.PI * radius
  const part = Math.max(0, Math.min(100, value))
  return (
    <svg width={size} height={size} role="img" aria-label={`${Math.round(value)} of 100`}>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-slate-200)" strokeWidth={width} />
      {part > 0 && (
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={COLOR(value)} strokeWidth={width} strokeLinecap="round"
          strokeDasharray={`${(part / 100) * around} ${around}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      )}
      <text x="50%" y="50%" dy="0.36em" textAnchor="middle" fill="var(--color-slate-900)" style={{ fontSize: size / 3.8, fontWeight: 600 }}>{text ?? Math.round(value)}</text>
    </svg>
  )
}
