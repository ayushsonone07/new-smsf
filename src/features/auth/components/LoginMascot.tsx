import { useEffect, useRef, useState } from 'react'

export type MascotMood = 'idle' | 'typing' | 'hiding' | 'peeking' | 'error'

/**
 * Login mascot from the design (TaskCRM UI): a blue face whose eyes follow the pointer and
 * the email caret, and whose hands cover its eyes while the password is typed (it peeks
 * when the password is shown). Purely decorative: aria-hidden.
 */
export function LoginMascot({ mood, lookX = 0 }: { mood: MascotMood; lookX?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [look, setLook] = useState({ x: 0, y: 0 })

  // Eyes follow the pointer while the mascot is not busy.
  useEffect(() => {
    function onMove(event: PointerEvent) {
      const box = ref.current?.getBoundingClientRect()
      if (!box) return
      const dx = event.clientX - (box.left + box.width / 2)
      const dy = event.clientY - (box.top + box.height / 2)
      const len = Math.hypot(dx, dy) || 1
      const reach = Math.min(1, len / 260)
      setLook({ x: (dx / len) * reach, y: (dy / len) * reach })
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  // While typing the email, look down along the field (lookX: 0 = left, 1 = right).
  const eye = mood === 'typing' ? { x: -0.8 + lookX * 1.6, y: 0.9 } : look
  const pupil = { transform: `translate(${eye.x * 55}%, ${eye.y * 50}%)` }
  const handsUp = mood === 'hiding' || mood === 'peeking'

  return (
    <div ref={ref} className={`login-mascot login-mascot--${mood}`} aria-hidden="true">
      <div className="login-mascot__face">
        {(['left', 'right'] as const).map((side) => (
          <div key={side} className={`login-mascot__eye login-mascot__eye--${side}`}>
            <div className="login-mascot__pupil" style={pupil}>
              <span />
            </div>
            <div className="login-mascot__lid" />
          </div>
        ))}
        <span className="login-mascot__cheek login-mascot__cheek--left" />
        <span className="login-mascot__cheek login-mascot__cheek--right" />
        <div className="login-mascot__mouth" />
        <div className={`login-mascot__hand login-mascot__hand--left${handsUp ? ' is-up' : ''}`} />
        <div className={`login-mascot__hand login-mascot__hand--right${handsUp ? ' is-up' : ''}`} />
      </div>
    </div>
  )
}
