import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Icon } from '../../../components/head/shared/Icon'
import { Eye, EyeOff } from 'lucide-react'
import { setCustomerSessionFromAuth } from '../hooks/useCustomerSession'
import { setSession } from '../../../app/auth/session'
import { useLoginWithCredentials } from '../../auth/hooks/useLoginWithCredentials'
import { ForgotPasswordModal } from '../../auth/components/ForgotPasswordModal'
import {
  requestCustomerLoginOtp,
  verifyCustomerLoginOtp,
} from '../../../api/auth.api'
import './CustomerLoginPage.css'

export function CustomerLoginPage() {
  const navigate = useNavigate()
  const credentialsMutation = useLoginWithCredentials()

  const [loginMode, setLoginMode] = useState<'password' | 'otp'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpLoading, setOtpLoading] = useState(false)
  const [otpNotice, setOtpNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [error, setError] = useState('')
  const isLoading = credentialsMutation.isPending || otpLoading

  function validateIdentifier(raw: string): string | null {
    const trimmed = raw.trim()
    const isEmail = trimmed.includes('@')
    const digitsOnly = trimmed.replace(/\D/g, '')
    const isPhone = digitsOnly.length >= 10 && digitsOnly.length <= 13
    if (!trimmed || (!isEmail && !isPhone)) {
      return 'Please enter a valid email address or 10-digit mobile number'
    }
    return null
  }

  async function handleSendOtp() {
    setError('')
    setOtpNotice('')
    const validationError = validateIdentifier(email)
    if (validationError) {
      setError(validationError)
      return
    }
    setOtpLoading(true)
    try {
      await requestCustomerLoginOtp(email.trim())
      setOtpSent(true)
      setOtpNotice(
        email.includes('@')
          ? 'OTP sent to your registered email address.'
          : 'OTP sent to your WhatsApp number.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP. Please try again.')
    } finally {
      setOtpLoading(false)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const trimmedInput = email.trim()
    const validationError = validateIdentifier(trimmedInput)
    if (validationError) {
      setError(validationError)
      return
    }

    if (loginMode === 'otp') {
      if (!otpSent) {
        await handleSendOtp()
        return
      }
      if (!otp.trim()) {
        setError('Please enter the 6-digit OTP')
        return
      }
      setOtpLoading(true)
      try {
        const session = await verifyCustomerLoginOtp(trimmedInput, otp.trim())
        setSession(session)
        setCustomerSessionFromAuth(session)
        navigate({ to: '/customers' })
      } catch (otpError) {
        setError(otpError instanceof Error ? otpError.message : 'OTP verification failed.')
      } finally {
        setOtpLoading(false)
      }
      return
    }

    if (!password) {
      setError('Please enter your password')
      return
    }

    try {
      const session = await credentialsMutation.mutateAsync({ email: trimmedInput, password })
      if (session.user.role !== 'CUSTOMER') {
        throw new Error('This account is not a customer account.')
      }
      setSession(session)
      setCustomerSessionFromAuth(session)
      navigate({ to: '/customers' })
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Sign in failed. Please try again.')
    }
  }

  return (
    <main className="cust-auth-page">
      <div className="cust-auth-card">
        <div className="cust-auth-brand">
          <img className="cust-auth-brand-icon" src="/mbg-card-logo.svg" alt="MBG Card" />
          <div>
            <strong>MBG Card</strong>
            <span>Customer Portal</span>
          </div>
        </div>

        <h1>Sign in</h1>

        <p className="cust-auth-subtitle">
          Sign in to view your onboarding progress and communicate with your team.
        </p>

        <div className="flex gap-1 p-1 mb-4 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setLoginMode('password')
              setError('')
              setOtpNotice('')
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer border-0 ${
              loginMode === 'password'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'bg-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('otp')
              setError('')
              setOtpNotice('')
            }}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer border-0 ${
              loginMode === 'otp'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'bg-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Login with OTP
          </button>
        </div>

        {error && (
          <div className="cust-auth-error" role="alert">
            <Icon name="alert" size={16} strokeWidth={2} />
            <span>{error}</span>
          </div>
        )}

        {otpNotice && !error && (
          <div
            className="mb-4 px-3 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium"
            role="status"
          >
            {otpNotice}
          </div>
        )}

        <form className="cust-auth-form" onSubmit={handleSubmit}>
          <label className="cust-auth-label">
            Email or Mobile Number
            <Input
              type="text"
              required
              value={email}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                setEmail(e.target.value)
                if (otpSent) {
                  setOtpSent(false)
                  setOtp('')
                  setOtpNotice('')
                }
              }}
              placeholder="name@example.com or 10-digit mobile"
              autoComplete="username"
              disabled={isLoading}
            />
          </label>

          {loginMode === 'password' ? (
            <div className="cust-auth-label">
              <div className="flex items-center justify-between mb-1">
                {/* UI fix: was a plain <span>, so screen readers announced an unlabeled field. */}
                <label htmlFor="customer-login-password">Password</label>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(true)}
                  className="text-xs font-semibold text-[#2459e0] hover:underline cursor-pointer bg-transparent border-0 p-0"
                >
                  Forgot password?
                </button>
              </div>
              <div className="cust-auth-password-wrapper">
                <Input
                  id="customer-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  className="cust-auth-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {/* UI fix: was `showPassword ? 'eye' : 'eye'`, so the icon never changed state. */}
                  {showPassword ? (
                    <EyeOff size={18} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Eye size={18} strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          ) : (
            otpSent && (
              <div className="cust-auth-label">
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="customer-login-otp">Enter 6-digit OTP</label>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={isLoading}
                    className="text-xs font-semibold text-[#2459e0] hover:underline cursor-pointer bg-transparent border-0 p-0"
                  >
                    Resend OTP
                  </button>
                </div>
                <Input
                  id="customer-login-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  autoComplete="one-time-code"
                  disabled={isLoading}
                />
              </div>
            )
          )}

          <Button
            type="submit"
            variant="primary"
            className="cust-auth-submit"
            disabled={isLoading}
          >
            {loginMode === 'otp'
              ? !otpSent
                ? isLoading
                  ? 'Sending OTP...'
                  : 'Send OTP'
                : isLoading
                  ? 'Verifying...'
                  : 'Verify & Sign in'
              : isLoading
                ? 'Signing in...'
                : 'Sign in'}
          </Button>
        </form>
      </div>

      <ForgotPasswordModal
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
        initialContact={email}
      />
    </main>
  )
}
