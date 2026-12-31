import { useEffect, useRef, type CSSProperties } from 'react'

const COLORS = ['#f59e0b', '#ec4899', '#3b82f6', '#22c55e', '#ef4444', '#a855f7', '#14b8a6']
/** Falling balloons: left %, seconds to fall, seconds before the first fall, colour. */
const BALLOONS = [
  [5, 7, 0, '#ef4444'], [16, 9, 2.5, '#3b82f6'], [27, 8, 5, '#f59e0b'], [39, 10, 1, '#22c55e'],
  [61, 8, 3.5, '#a855f7'], [73, 9, 0.5, '#ec4899'], [84, 7, 4, '#14b8a6'], [94, 10, 2, '#f59e0b'],
] as const

interface Dot { x: number; y: number; vx: number; vy: number; life: number; color: string; /** Height a rocket bursts at. */ top?: number }

/** Rockets that shoot up from the bottom and burst into falling sparks. Returns how to stop them. */
function shoot(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const dots: Dot[] = []
  let frame = 0
  let count = 0
  let request = 0
  const draw = () => {
    const scale = window.devicePixelRatio || 1
    const { clientWidth: width, clientHeight: height } = canvas
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    // Older drawing fades away, which leaves a tail behind every spark.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
    if (frame++ % 32 === 0) {
      dots.push({ x: width * (0.08 + Math.random() * 0.84), y: height, vx: Math.random() - 0.5, vy: -6 - Math.random(), life: 1, color: COLORS[count++ % COLORS.length], top: 45 + Math.random() * 70 })
    }
    for (let index = dots.length - 1; index >= 0; index--) {
      const dot = dots[index]
      const [fromX, fromY] = [dot.x, dot.y]
      dot.x += dot.vx
      dot.y += dot.vy
      if (dot.top === undefined) {
        dot.vx *= 0.96
        dot.vy = dot.vy * 0.96 + 0.06
        dot.life -= 0.014
      } else if (dot.y <= dot.top) {
        for (let spark = 0; spark < 56; spark++) {
          const angle = (spark / 56) * Math.PI * 2
          const speed = 1 + Math.random() * 3.2
          dots.push({ x: dot.x, y: dot.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color: spark % 7 === 0 ? '#facc15' : dot.color })
        }
        dot.life = 0
      }
      if (dot.life <= 0) {
        dots.splice(index, 1)
        continue
      }
      ctx.globalAlpha = dot.life
      ctx.strokeStyle = dot.color
      ctx.lineWidth = dot.top === undefined ? 2 : 3
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(fromX, fromY)
      ctx.lineTo(dot.x, dot.y)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    request = window.requestAnimationFrame(draw)
  }
  request = window.requestAnimationFrame(draw)
  return () => window.cancelAnimationFrame(request)
}

/** The celebration over and below a bar: fireworks, balloons and the new year. It takes no clicks. */
export function FireworksShow({ year }: { year?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => (canvas.current ? shoot(canvas.current) : undefined), [])
  return (
    <span className="crackers__party" aria-hidden="true">
      <canvas ref={canvas} className="crackers__sky" />
      {BALLOONS.map(([left, seconds, delay, color]) => (
        <span key={left} className="crackers__balloon" style={{ left: `${left}%`, '--colour': color, animationDuration: `${seconds}s`, animationDelay: `${delay}s` } as CSSProperties} />
      ))}
      {year && <span className="crackers__year">{year}</span>}
    </span>
  )
}
