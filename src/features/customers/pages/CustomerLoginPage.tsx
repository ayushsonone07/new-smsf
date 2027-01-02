import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Smartphone, Sparkles, Store } from 'lucide-react'
import { useLoginWithCredentials } from '../../auth/hooks/useLoginWithCredentials'
import { setSession } from '../../../app/auth/session'
import { ApiError } from '../../../api/client'
import { LoginLockedPage } from '../../system/LoginLockedPage'
import { setCustomerSessionFromAuth } from '../hooks/useCustomerSession'
import type { AuthSession } from '../../auth/types/auth.types'
import {
  requestCustomerLoginOtp,
  requestCustomerMagicLink,
  verifyCustomerLoginOtp,
  verifyCustomerMagicLink,
} from '../../../api/auth.api'
import { ForgotPasswordModal } from '../../auth/components/ForgotPasswordModal'
import { LoginMascot, type MascotMood } from '../../auth/components/LoginMascot'
import '../../auth/pages/LoginPage.css'

export function CustomerLoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [focused, setFocused] = useState<'email' | 'password' | null>(null)
  const [shake, setShake] = useState(false)
  const [loginMode, setLoginMode] = useState<'password' | 'otp' | 'magic'>('magic')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpLoading, setOtpLoading] = useState(false)
  const [magicLoading, setMagicLoading] = useState(false)
  const [verifyingMagicLink, setVerifyingMagicLink] = useState(false)
  const [magicSent, setMagicSent] = useState(false)
  const [alternativeError, setAlternativeError] = useState('')
  const [alternativeNotice, setAlternativeNotice] = useState('')
  const [lockedSeconds, setLockedSeconds] = useState<number | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('mbg-lock-end') || 'null')
      if (saved && saved.end > Date.now()) {
        return Math.max(10, Math.ceil((saved.end - Date.now()) / 1000))
      }
    } catch {
      // ignore storage errors
    }
    return null
  })
  const credentialsMutation = useLoginWithCredentials()

  function parseLockoutSeconds(err: unknown): number | null {
    const status = err instanceof ApiError ? err.status : undefined
    const msg = err instanceof Error ? err.message : ''
    const isLocked =
      status === 429 ||
      /too many|locked|lockout|try again in|rate limit/i.test(msg)
    if (!isLocked) return null
    const minMatch = msg.match(/(\d+)\s*(?:minute|min)/i)
    if (minMatch) return Number(minMatch[1]) * 60
    const secMatch = msg.match(/(\d+)\s*(?:second|sec)/i)
    if (secMatch) return Number(secMatch[1])
    return 60
  }

  useEffect(() => {
    if (lockedSeconds == null) return
    try {
      sessionStorage.setItem(
        'mbg-lock-end',
        JSON.stringify({ end: Date.now() + lockedSeconds * 1000, total: lockedSeconds }),
      )
    } catch {
      // ignore
    }
  }, [lockedSeconds])

  const handleSessionCreated = useCallback((session: AuthSession) => {
    setSession(session)
    setCustomerSessionFromAuth(session)
    navigate({ to: '/customers' })
  }, [navigate])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const magicToken = params.get('magicToken')?.trim()
    if (!magicToken) return

    let active = true
    setLoginMode('magic')
    setVerifyingMagicLink(true)
    setAlternativeError('')
    setAlternativeNotice('Verifying your magic sign-in link...')

    verifyCustomerMagicLink(magicToken)
      .then((session) => {
        if (!active) return
        handleSessionCreated(session)
      })
      .catch((err) => {
        if (!active) return
        setAlternativeNotice('')
        setAlternativeError(err instanceof Error ? err.message : 'Magic link is invalid or has expired.')
        window.history.replaceState({}, '', window.location.pathname)
      })
      .finally(() => {
        if (active) setVerifyingMagicLink(false)
      })

    return () => {
      active = false
    }
  }, [handleSessionCreated])

  function changeLoginMode(mode: 'password' | 'otp' | 'magic') {
    credentialsMutation.reset()
    setLoginMode(mode)
    setAlternativeError('')
    setAlternativeNotice('')
    setOtp('')
    setOtpSent(false)
    setMagicSent(false)
  }

  function triggerShake() {
    setShake(true)
    window.setTimeout(() => setShake(false), 600)
  }

  async function handleResendOtp() {
    const identifier = email.trim()
    setAlternativeError('')
    setOtpLoading(true)
    try {
      await requestCustomerLoginOtp(identifier)
      setOtp('')
      setAlternativeNotice(identifier.includes('@')
        ? 'A new OTP was sent to your registered email address.'
        : 'A new OTP was sent to your WhatsApp number.')
    } catch (err) {
      setAlternativeError(err instanceof Error ? err.message : 'Failed to resend OTP. Please try again.')
    } finally {
      setOtpLoading(false)
    }
  }

  async function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAlternativeError('')
    setAlternativeNotice('')

    if (loginMode === 'otp') {
      const identifier = email.trim()
      const digits = identifier.replace(/\D/g, '')
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)
      if (!isEmail && (digits.length < 10 || digits.length > 13)) {
        setAlternativeError('Enter a valid registered email address or mobile number.')
        triggerShake()
        return
      }
      setOtpLoading(true)
      try {
        if (!otpSent) {
          await requestCustomerLoginOtp(identifier)
          setOtpSent(true)
          setAlternativeNotice(identifier.includes('@')
            ? 'OTP sent to your registered email address.'
            : 'OTP sent to your WhatsApp number.')
          return
        }
        if (!otp.trim()) {
          setAlternativeError('Enter the 6-digit OTP.')
          triggerShake()
          return
        }
        handleSessionCreated(await verifyCustomerLoginOtp(identifier, otp.trim()))
      } catch (err) {
        setAlternativeError(err instanceof Error ? err.message : 'OTP sign-in failed. Please try again.')
        triggerShake()
      } finally {
        setOtpLoading(false)
      }
      return
    }

    if (loginMode === 'magic') {
      const identifier = email.trim()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        setAlternativeError('Enter a valid registered email address for Magic link sign-in.')
        triggerShake()
        return
      }
      setMagicLoading(true)
      try {
        await requestCustomerMagicLink(identifier)
        setMagicSent(true)
        setAlternativeNotice('Magic sign-in link sent. Check your email; the link is valid for 15 minutes.')
      } catch (err) {
        setAlternativeError(err instanceof Error ? err.message : 'Failed to send Magic link. Please try again.')
        triggerShake()
      } finally {
        setMagicLoading(false)
      }
      return
    }

    credentialsMutation.mutate(
      { email: email.trim(), password },
      {
        onSuccess: (session) => {
          if (session.user.role !== 'CUSTOMER') {
            setAlternativeError('This account is not a customer account.')
            triggerShake()
            return
          }
          handleSessionCreated(session)
        },
        onError: (err) => {
          const lockSec = parseLockoutSeconds(err)
          if (lockSec != null) {
            setLockedSeconds(lockSec)
            return
          }
          triggerShake()
        },
      },
    )
  }

  const credentialsError = alternativeError || (loginMode === 'password' ? credentialsMutation.error?.message : '')
  const isLoading = credentialsMutation.isPending || otpLoading || magicLoading || verifyingMagicLink

  const mood: MascotMood = shake
    ? 'error'
    : focused === 'password'
      ? showPassword ? 'peeking' : 'hiding'
      : focused === 'email' ? 'typing' : 'idle'

  function clearLockout() {
    setLockedSeconds(null)
    try {
      sessionStorage.removeItem('mbg-lock-end')
    } catch {
      // ignore
    }
  }

  if (lockedSeconds != null) {
    return (
      <LoginLockedPage
        seconds={lockedSeconds}
        onRetry={() => {
          clearLockout()
          credentialsMutation.reset()
        }}
        onUseOtp={() => {
          clearLockout()
          changeLoginMode('otp')
        }}
        onUseMagicLink={() => {
          clearLockout()
          changeLoginMode('magic')
        }}
        onResetPassword={() => {
          clearLockout()
          setShowForgotPassword(true)
        }}
      />
    )
  }

  return (
    <main className="login-sky">
      <section className="login-card" aria-labelledby="customer-login-title">
        <LoginMascot mood={mood} lookX={Math.min(1, email.length / 28)} />
        <img src="/mbg-card-logo.svg" alt="MBG Card" className="login-card__logo" />
        <h1 id="customer-login-title" className="login-card__title">
          {loginMode === 'password' ? 'Sign in with email' : loginMode === 'otp' ? 'Sign in with OTP' : 'Sign in with Magic link'}
        </h1>

        <form onSubmit={handleCredentialsSubmit} className="login-form">
          <label className="login-field" htmlFor="customer-login-email">
            <Mail size={18} aria-hidden="true" />
            <input
              id="customer-login-email"
              required
              type="text"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setAlternativeError('')
                if (otpSent) { setOtpSent(false); setOtp(''); setAlternativeNotice('') }
                if (magicSent) { setMagicSent(false); setAlternativeNotice('') }
              }}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              placeholder="Email or mobile number"
              aria-label="Email or mobile number"
              autoComplete="username"
              disabled={isLoading}
            />
          </label>
          {loginMode === 'password' ? (
            <>
              <label className="login-field login-field--password" htmlFor="customer-login-password">
                <Lock size={18} aria-hidden="true" />
                <input
                  id="customer-login-password"
                  required
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setAlternativeError('')
                  }}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused(null)}
                  placeholder="Password"
                  aria-label="Password"
                  autoComplete="current-password"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  className="login-field__eye"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  disabled={isLoading}
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </label>
              <div className="login-form__meta">
                <span className="login-form__hint"><ShieldCheck size={14} aria-hidden="true" />Customer Portal sign-in</span>
                <button type="button" className="login-form__forgot" onClick={() => setShowForgotPassword(true)}>
                  Forgot password?
                </button>
              </div>
            </>
          ) : loginMode === 'otp' && otpSent ? (
            <label className="login-field" htmlFor="customer-login-otp">
              <ShieldCheck size={18} aria-hidden="true" />
              <input
                id="customer-login-otp"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                aria-label="Enter 6-digit OTP"
                disabled={isLoading}
              />
              <button type="button" className="login-form__forgot" onClick={() => void handleResendOtp()} disabled={isLoading}>
                Resend
              </button>
            </label>
          ) : null}

          {alternativeNotice && <p role="status" className="login-notice">{alternativeNotice}</p>}

          {credentialsError && <p role="alert" className="login-error">{credentialsError}</p>}

          <button type="submit" disabled={isLoading} className="login-submit">
            {isLoading ? (
              <>
                <span className="login-submit__spin" />
                {verifyingMagicLink
                  ? 'Verifying Magic link…'
                  : loginMode === 'password'
                    ? 'Signing in…'
                    : loginMode === 'otp'
                      ? (otpSent ? 'Verifying…' : 'Sending OTP…')
                      : 'Sending Magic link…'}
              </>
            ) : loginMode === 'password' ? (
              'Get Started'
            ) : loginMode === 'otp' ? (
              otpSent ? 'Verify & Sign in' : 'Send OTP'
            ) : (
              magicSent ? 'Resend Magic link' : 'Send Magic link'
            )}
          </button>
        </form>

        <div className="login-divider login-divider--alternatives">or use another sign-in method</div>
        <div className="login-alternatives">
          <button
            type="button"
            onClick={() => changeLoginMode(loginMode === 'otp' ? 'magic' : 'otp')}
            aria-pressed={loginMode === 'otp'}
            className={`login-alternative ${loginMode === 'otp' ? 'is-active' : ''}`}
          >
            {loginMode === 'otp' ? <Sparkles size={17} aria-hidden="true" /> : <Smartphone size={17} aria-hidden="true" />}
            {loginMode === 'otp' ? 'Magic link' : 'OTP'}
          </button>
          <button
            type="button"
            onClick={() => changeLoginMode(loginMode === 'password' ? 'magic' : 'password')}
            aria-pressed={loginMode === 'password'}
            className={`login-alternative ${loginMode === 'password' ? 'is-active' : ''}`}
          >
            {loginMode === 'password' ? <Sparkles size={17} aria-hidden="true" /> : <Lock size={17} aria-hidden="true" />}
            {loginMode === 'password' ? 'Magic link' : 'Use password'}
          </button>
        </div>

        <div className="login-divider">New business?</div>
        <button type="button" className="login-register" onClick={() => navigate({ to: '/register-business' })}>
          <Store size={17} aria-hidden="true" />Register your business
        </button>
      </section>

      <ForgotPasswordModal
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
        initialContact={email}
      />
    </main>
  )
}
