import { useCallback, useEffect, useRef, useState } from 'react'
import { isServiceReachable } from '../../api/client'
import './SystemStatusPage.css'

export interface ServiceDownPageProps {
  onRecovered: () => void
}

/** Seconds between automatic checks. */
const CHECK_EVERY = 20
const SUPPORT_EMAIL = 'support@mbgcard.com'

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/**
 * Shown over the app when SMSB cannot be reached. Checks again every 20 seconds (or on
 * "Try again") and returns to the page the user was on as soon as the service answers.
 */
export function ServiceDownPage({ onRecovered }: ServiceDownPageProps) {
  const [secondsLeft, setSecondsLeft] = useState(CHECK_EVERY)
  const [checking, setChecking] = useState(false)
  const [lastChecked, setLastChecked] = useState<Date | null>(null)
  const [recovered, setRecovered] = useState(false)
  const busy = useRef(false)
  const nextCheckAt = useRef(0)
  const onRecoveredRef = useRef(onRecovered)
  useEffect(() => {
    onRecoveredRef.current = onRecovered
  })

  const check = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setChecking(true)
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 8_000)
    const up = await isServiceReachable(controller.signal)
    window.clearTimeout(timeout)
    busy.current = false
    setChecking(false)
    setLastChecked(new Date())
    nextCheckAt.current = Date.now() + CHECK_EVERY * 1_000
    setSecondsLeft(CHECK_EVERY)
    if (up) {
      setRecovered(true)
      onRecoveredRef.current()
    }
  }, [])

  useEffect(() => {
    if (recovered) return undefined
    nextCheckAt.current = Date.now() + CHECK_EVERY * 1_000
    const timer = window.setInterval(() => {
      const left = Math.ceil((nextCheckAt.current - Date.now()) / 1_000)
      if (left <= 0) {
        nextCheckAt.current = Date.now() + CHECK_EVERY * 1_000
        void check()
        return
      }
      setSecondsLeft(left)
    }, 1_000)
    return () => window.clearInterval(timer)
  }, [check, recovered])

  const progress = ((CHECK_EVERY - secondsLeft) / CHECK_EVERY) * 100

  return (
    <div className="sys-page" role="alertdialog" aria-modal="true" aria-labelledby="sys-down-title">
      <header className="sys-page__bar">
        <img className="sys-page__logo" src="/mbg-card-logo.svg" alt="MBG Card" />
      </header>
      <main className="sys-page__main">
        <section className="sys-card">
          <div className="sys-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.55a11 11 0 0 1 14.08 0" />
              <path d="M1.42 9a16 16 0 0 1 21.16 0" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
              <path d="M12 20h.01" />
              <path d="M3 3l18 18" />
            </svg>
          </div>
          <p className={`sys-status ${recovered ? 'sys-status--ok' : ''}`} role="status" aria-live="polite">
            <span className="sys-status__dot" aria-hidden="true" />
            {recovered ? 'Service restored' : 'Service unavailable'}
          </p>
          <h1 id="sys-down-title">We can’t reach the MBG server right now</h1>
          <p className="sys-card__text">
            This is usually short. Your saved work is safe. We check again automatically and
            take you back to where you were as soon as the service responds.
          </p>

          <div className="sys-meter">
            <div className="sys-meter__row">
              <span>{checking ? 'Checking…' : <>Next check in <b>{secondsLeft}s</b></>}</span>
              <span>{lastChecked ? <>Last checked <b>{formatTime(lastChecked)}</b></> : null}</span>
            </div>
            <div className="sys-meter__track" aria-hidden="true">
              <div className="sys-meter__fill" style={{ width: `${checking ? 100 : progress}%` }} />
            </div>
          </div>

          <div className="sys-actions">
            <button type="button" className="sys-btn sys-btn--primary sys-btn--grow" onClick={() => void check()} disabled={checking}>
              {checking ? 'Checking…' : 'Try again now'}
            </button>
            <a className="sys-btn sys-btn--grow" href={`mailto:${SUPPORT_EMAIL}`}>Contact support</a>
          </div>

          <p className="sys-foot">
            If this continues for more than a few minutes, please write to{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
        </section>
      </main>
    </div>
  )
}
