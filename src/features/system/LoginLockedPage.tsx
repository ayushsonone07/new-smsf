import { useEffect, useState } from 'react'
import './SystemStatusPage.css'

export interface LoginLockedPageProps {
  seconds: number
  onRetry: () => void
  onUseOtp: () => void
  onUseMagicLink: () => void
  onResetPassword: () => void
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/**
 * Shown after too many wrong passwords. Password sign-in is paused for `seconds`; the other
 * sign-in options stay available.
 */
export function LoginLockedPage({
  seconds,
  onRetry,
  onUseOtp,
  onUseMagicLink,
  onResetPassword,
}: LoginLockedPageProps) {
  const total = Math.max(10, Math.round(seconds || 60))
  const [endsAt] = useState(() => Date.now() + total * 1_000)
  const [left, setLeft] = useState(total)

  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1_000))
      setLeft(remaining)
      if (remaining === 0) window.clearInterval(timer)
    }, 500)
    return () => window.clearInterval(timer)
  }, [endsAt])

  const done = left === 0
  const progress = ((total - left) / total) * 100

  return (
    <div className="sys-page sys-page--top" role="alertdialog" aria-modal="true" aria-labelledby="sys-lock-title">
      <header className="sys-page__bar">
        <img className="sys-page__logo" src="/mbg-card-logo.svg" alt="MBG Card" />
      </header>
      <main className="sys-page__main">
        <section className="sys-card">
          <div className="sys-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>
          <p className={`sys-status ${done ? 'sys-status--ok' : 'sys-status--wait'}`} role="status" aria-live="polite">
            <span className="sys-status__dot" aria-hidden="true" />
            {done ? 'You can sign in again' : 'Sign-in paused'}
          </p>
          <h1 id="sys-lock-title">Too many sign-in attempts</h1>
          <p className="sys-card__text">
            For the security of your account, password sign-in is paused for a short time.
            You can wait, or use one of the other sign-in options below.
          </p>

          <div className="sys-meter">
            <div className="sys-meter__row">
              <span>{done ? 'Pause over' : <>Try again in <b>{formatClock(left)}</b></>}</span>
            </div>
            <div className="sys-meter__track" aria-hidden="true">
              <div className="sys-meter__fill" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="sys-actions">
            <button type="button" className="sys-btn sys-btn--primary sys-btn--grow" onClick={onRetry} disabled={!done}>
              {done ? 'Sign in with password' : `Wait ${formatClock(left)}`}
            </button>
          </div>

          <div className="sys-divider">or sign in another way</div>
          <div className="sys-actions">
            <button type="button" className="sys-btn sys-btn--grow" onClick={onUseOtp}>Sign in with OTP</button>
            <button type="button" className="sys-btn sys-btn--grow" onClick={onUseMagicLink}>Email me a sign-in link</button>
          </div>

          <p className="sys-foot">
            Forgot your password?{' '}
            <a href="#reset" onClick={(event) => { event.preventDefault(); onResetPassword() }}>Reset it</a>.
          </p>
        </section>
      </main>
    </div>
  )
}
