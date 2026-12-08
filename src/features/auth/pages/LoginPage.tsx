import { useCallback, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Store } from 'lucide-react'
import { useLoginWithCredentials } from '../hooks/useLoginWithCredentials'
import { homeForRole, setSession } from '../../../app/auth/session'
import { setCustomerSessionFromAuth } from '../../customers/hooks/useCustomerSession'
import type { AuthSession } from '../types/auth.types'
import { ForgotPasswordModal } from '../components/ForgotPasswordModal'
import { LoginMascot, type MascotMood } from '../components/LoginMascot'
import './LoginPage.css'

/**
 * Sign-in (design "TaskCRM UI (1)"): one card for every role on a sky background. The role is
 * read from the account, so after sign-in admins, department heads, team members and customers
 * each land on their own home (homeForRole). New customers open the registration form from here.
 */
export function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [focused, setFocused] = useState<'email' | 'password' | null>(null)
  const [shake, setShake] = useState(false)
  const credentialsMutation = useLoginWithCredentials()

  const handleSessionCreated = useCallback((session: AuthSession) => {
    setSession(session)
    if (session.user.role === 'CUSTOMER') setCustomerSessionFromAuth(session)
    navigate({ to: homeForRole(session.user.role as never, session.user.departmentType) as never })
  }, [navigate])

  function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    credentialsMutation.mutate(
      { email, password },
      {
        onSuccess: handleSessionCreated,
        // The mascot shakes its head once for each failed attempt.
        onError: () => {
          setShake(true)
          window.setTimeout(() => setShake(false), 600)
        },
      },
    )
  }

  const credentialsError = credentialsMutation.error?.message

  const mood: MascotMood = shake
    ? 'error'
    : focused === 'password'
      ? showPassword ? 'peeking' : 'hiding'
      : focused === 'email' ? 'typing' : 'idle'

  return (
    <main className="login-sky">
      <section className="login-card" aria-labelledby="login-title">
        <LoginMascot mood={mood} lookX={Math.min(1, email.length / 28)} />
        <img src="/mbg-card-logo.svg" alt="MBG Card" className="login-card__logo" />
        <div>
          <h1 id="login-title" className="login-card__title">Sign in with email</h1>
          <p className="login-card__sub">One sign-in for admins, department heads, team members and customers.</p>
        </div>

        <form onSubmit={handleCredentialsSubmit} className="login-form">
          <label className="login-field" htmlFor="login-email">
            <Mail size={18} aria-hidden="true" />
            <input
              id="login-email"
              required
              type="text"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              placeholder="Email or mobile number"
              aria-label="Email or mobile number"
              autoComplete="username"
            />
          </label>
          <label className="login-field login-field--password" htmlFor="login-password">
            <Lock size={18} aria-hidden="true" />
            <input
              id="login-password"
              required
              type={showPassword ? 'text' : 'password'}
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onFocus={() => setFocused('password')}
              onBlur={() => setFocused(null)}
              placeholder="Password"
              aria-label="Password"
              autoComplete="current-password"
            />
            <button
              type="button"
              className="login-field__eye"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          </label>
          <div className="login-form__meta">
            <span className="login-form__hint"><ShieldCheck size={14} aria-hidden="true" />Your role is detected automatically</span>
            <button type="button" className="login-form__forgot" onClick={() => setShowForgotPassword(true)}>
              Forgot password?
            </button>
          </div>

          {credentialsError && <p role="alert" className="login-error">{credentialsError}</p>}

          <button type="submit" disabled={credentialsMutation.isPending} className="login-submit">
            {credentialsMutation.isPending ? <><span className="login-submit__spin" />Signing in…</> : 'Get Started'}
          </button>
        </form>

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
