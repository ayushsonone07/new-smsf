import { FireworksShow } from './FireworksShow'
import './Crackers.css'

/** A round "bomb" cracker with a burning fuse. */
function Bomb() {
  return (
    <svg viewBox="0 0 32 32" focusable="false">
      <circle cx="14" cy="20" r="10" fill="#f87171" />
      <circle cx="10.5" cy="16.5" r="3" fill="#fecaca" />
      <rect x="17" y="8" width="7" height="6" rx="1.5" transform="rotate(35 20.5 11)" fill="#fbbf24" />
      <path d="M22 9 Q25 4 28 6" fill="none" stroke="#a16207" strokeWidth="1.6" strokeLinecap="round" />
      <path className="crackers__spark" d="M28 2v3M28 8v2M24.5 6h2M30 6h2M25.5 3.5l1.4 1.4M29 7l1.5 1.5M30.5 3.5L29 5" stroke="#f59e0b" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

/** A long firecracker standing on its fuse. */
function Cracker() {
  return (
    <svg viewBox="0 0 20 32" focusable="false">
      <rect x="5" y="9" width="10" height="21" rx="2" fill="#a78bfa" />
      <path d="M5 15h10M5 23h10" stroke="#fde68a" strokeWidth="2.4" />
      <path d="M10 9 Q9 5 13 3" fill="none" stroke="#a16207" strokeWidth="1.5" strokeLinecap="round" />
      <path className="crackers__spark" d="M14 0v2M14 4v2M11 3h2M16 3h2M12 1l1 1M15.5 4.5l1 1" stroke="#f59e0b" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}

function Burst() {
  return (
    <svg viewBox="0 0 32 32" focusable="false">
      <path d="M16 2v8M16 22v8M2 16h8M22 16h8M6 6l6 6M20 20l6 6M26 6l-6 6M12 20l-6 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

const BURSTS = [[7, '#f472b6'], [24, '#f59e0b'], [41, '#60a5fa'], [58, '#34d399'], [75, '#f87171'], [91, '#a78bfa']] as const

/** Light New Year and Diwali decoration. A bar gets fireworks around it, a card crackers at both ends. It takes no clicks. */
export function Crackers({ celebrate, year }: { celebrate?: boolean; year?: string }) {
  if (celebrate) return <FireworksShow year={year} />
  return (
    <span className="crackers" aria-hidden="true">
      {BURSTS.map(([left, color], index) => (
        <span key={left} className="crackers__burst" style={{ left: `${left}%`, color, animationDelay: `${index * 0.35}s` }}><Burst /></span>
      ))}
      <span className="crackers__end crackers__end--left"><Bomb /><Cracker /></span>
      <span className="crackers__end crackers__end--right"><Cracker /><Bomb /></span>
    </span>
  )
}
