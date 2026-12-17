import { useMemo, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  FileText,
  LogIn,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { fetchGstinDetails, fetchPlanAmounts } from '../../../api/register-business.api'
import { INDIAN_STATE_CITIES } from '../../../constants/indianStateCities'
import { formatApiDate } from '../../../utils/displayDate'
import type { PlanAmount } from '../types/register-business.types'
import {
  EMPTY_GST_AUTOFILL,
  fullAddress,
  gstAutofillFrom,
  isValidGstin,
  mergeAutofill,
  stateFromGstin,
  type GstAutofill,
} from '../gstAutofill'
import { findFormErrors, type NewRegisterErrors } from '../newRegisterForm'
import {
  createNewRegisterCheckout,
  validateNewRegisterCoupon,
  verifyNewRegisterPayment,
  type NewRegisterCouponResult,
  type NewRegisterVerifyResponse,
} from '../../../api/new-update-register.api'
import { StateSelect } from '../components/StateSelect'
import '@fontsource-variable/hanken-grotesk'
import './NewRegisterPage.css'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void }
  }
}

/* The shared list has no cities for the smaller union territories, but they can be billed too. */
const STATES = [
  ...Object.keys(INDIAN_STATE_CITIES),
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Lakshadweep',
].sort()

const monthsText = (count: number) => `${count} ${count === 1 ? 'month' : 'months'}`

const digitsOnly = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max)

const inr = (n: number) =>
  '₹' +
  n.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

function loadRazorpayCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout.'))
    document.body.appendChild(script)
  })
}

function resolvePlanBaseAmount(plan: PlanAmount | undefined): number {
  if (!plan) return 0
  if (plan.baseAmount != null && Number(plan.baseAmount) > 0) return Number(plan.baseAmount)
  return (Number(plan.amount) || 0) + (Number(plan.additionalAmount) || 0)
}

/* The name is also the key in the form errors. */
const controlId = (name: string) => `nr-${name}`

const controlProps = (name: string, error?: string) => ({
  id: controlId(name),
  className: 'nr-control',
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${controlId(name)}-error` : undefined,
})

function Field({
  name,
  label,
  required,
  optional,
  error,
  span,
  children,
}: {
  name: string
  label: string
  required?: boolean
  optional?: boolean
  error?: string
  span?: 'two' | 'full'
  children: ReactNode
}) {
  return (
    <div className={`nr-field ${span ? `nr-span-${span}` : ''}`}>
      <label htmlFor={controlId(name)} className="nr-label">
        {label}
        {required && <span className="nr-req" aria-hidden="true"> *</span>}
        {optional && <span className="nr-opt"> (optional)</span>}
      </label>
      {children}
      {error && <small id={`${controlId(name)}-error`} className="nr-err">{error}</small>}
    </div>
  )
}

function TextField({
  name,
  label,
  error,
  prefix,
  onChange,
  ...input
}: {
  name: string
  label: string
  error?: string
  prefix?: string
  onChange: (value: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'prefix'>) {
  const control = <input {...input} {...controlProps(name, error)} onChange={(e) => onChange(e.target.value)} />
  return (
    <Field name={name} label={label} required={input.required} error={error}>
      {prefix ? (
        <div className="nr-prefixed">
          <span className="nr-prefix" aria-hidden="true">{prefix}</span>
          {control}
        </div>
      ) : (
        control
      )}
    </Field>
  )
}

function ChoiceField<T extends string>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string
  label: string
  value: T
  options: ReadonlyArray<readonly [NoInfer<T>, string]>
  onChange: (value: NoInfer<T>) => void
}) {
  return (
    <div className="nr-field">
      <span className="nr-label" id={controlId(name)}>{label}</span>
      <div className="nr-seg" role="radiogroup" aria-labelledby={controlId(name)}>
        {options.map(([option, text]) => (
          <label key={option}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

function ReviewItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export function NewRegisterPage() {
  const plansQuery = useQuery({
    queryKey: ['new-register', 'plan-amounts'],
    queryFn: fetchPlanAmounts,
  })

  const availablePlans = useMemo(
    () => (plansQuery.data ?? []).filter((p) => p.enabled && resolvePlanBaseAmount(p) > 0),
    [plansQuery.data],
  )

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [plansOpen, setPlansOpen] = useState(false)
  const [exploreOpen, setExploreOpen] = useState(false)

  // Billing / GST
  const [billUsing, setBillUsing] = useState<'gstin' | 'address'>('gstin')
  const [gstin, setGstin] = useState('')
  const [completeAddress, setCompleteAddress] = useState('')

  // Customer & business
  const [ownerName, setOwnerName] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [email, setEmail] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [zipCode, setZipCode] = useState('')
  const [onboardingCity, setOnboardingCity] = useState<'Jabalpur' | 'Delhi'>('Jabalpur')
  const [remark, setRemark] = useState('')

  // Sales person, optional
  const [salesPersonName, setSalesPersonName] = useState('')
  const [salesPersonPhone, setSalesPersonPhone] = useState('')
  const [salesEmployeeId, setSalesEmployeeId] = useState('')

  // Coupon (shared by the step 1 and step 2 summaries) & payment
  const [couponOpen, setCouponOpen] = useState(false)
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<NewRegisterCouponResult | null>(null)
  const [couponError, setCouponError] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [paying, setPaying] = useState(false)

  // Step 3 confirmation
  const [verifiedResult, setVerifiedResult] = useState<NewRegisterVerifyResponse | null>(null)
  const [docTab, setDocTab] = useState<'proposal' | 'invoice'>('proposal')
  const [invoiceGenerated, setInvoiceGenerated] = useState(false)

  const selectedPlan = useMemo(
    () => availablePlans.find((p) => p.planTypeId === selectedPlanId) ?? availablePlans[0],
    [availablePlans, selectedPlanId],
  )

  const durationMonths = selectedPlan?.durationMonths || 12

  // GSTIN lookup via SMSB GET /api/gstin/{gstin}
  const normalizedGstin = gstin.trim().toUpperCase()
  const [gstLoading, setGstLoading] = useState(false)
  const [gstNote, setGstNote] = useState<{ text: string; failed: boolean } | null>(null)
  const [gstInvalid, setGstInvalid] = useState(false)
  /* The values the last lookup put in the form. */
  const gstAutofill = useRef(EMPTY_GST_AUTOFILL)

  const applyGstAutofill = (next: GstAutofill) => {
    const previous = gstAutofill.current
    gstAutofill.current = next
    setOwnerName((current) => mergeAutofill(current, previous.ownerName, next.ownerName))
    setBusinessName((current) => mergeAutofill(current, previous.businessName, next.businessName))
    setCity((current) => mergeAutofill(current, previous.city, next.city))
    setState((current) => mergeAutofill(current, previous.state, next.state))
    setZipCode((current) => mergeAutofill(current, previous.pincode, next.pincode))
    setCompleteAddress((current) =>
      mergeAutofill(current, previous.completeAddress, next.completeAddress),
    )
  }

  const handleGstinChange = (value: string) => {
    setGstin(value.toUpperCase())
    setGstNote(null)
    setGstInvalid(false)
    // Details of the previous GSTIN must not stay with a new one.
    applyGstAutofill(EMPTY_GST_AUTOFILL)
  }

  const handleFetchGst = async () => {
    if (gstLoading) return
    setGstNote(null)
    if (!isValidGstin(normalizedGstin)) {
      setGstInvalid(true)
      document.getElementById(controlId('gstin'))?.focus()
      return
    }
    setGstLoading(true)
    try {
      applyGstAutofill(gstAutofillFrom(await fetchGstinDetails(normalizedGstin)))
      setGstNote({ text: 'Details fetched. Check them before you continue.', failed: false })
    } catch (err) {
      applyGstAutofill({ ...EMPTY_GST_AUTOFILL, state: stateFromGstin(normalizedGstin) })
      const reason = err instanceof Error ? err.message : 'Could not fetch the details.'
      setGstNote({ text: `${reason} You can also fill in the details yourself.`, failed: true })
    } finally {
      setGstLoading(false)
    }
  }

  const isInterState = useMemo(() => {
    const s = state.trim().toLowerCase()
    if (!s) return false
    const home = onboardingCity === 'Delhi' ? 'delhi' : 'madhya pradesh'
    return s !== home
  }, [state, onboardingCity])

  const pricing = useMemo(() => {
    const base = resolvePlanBaseAmount(selectedPlan)
    const discount =
      appliedCoupon && base > 0
        ? +((base * appliedCoupon.discountPercent) / 100).toFixed(2)
        : 0
    const taxable = Math.max(0, +(base - discount).toFixed(2))
    const totalGst = +(taxable * 0.18).toFixed(2)
    const cgst = isInterState ? 0 : +(totalGst / 2).toFixed(2)
    const sgst = isInterState ? 0 : +(totalGst - cgst).toFixed(2)
    const igst = isInterState ? totalGst : 0
    const total = +(taxable + totalGst).toFixed(2)
    const standardTotal = +(base * 1.18).toFixed(2)
    const savings = Math.max(0, +(standardTotal - total).toFixed(2))
    return { base, discount, taxable, totalGst, cgst, sgst, igst, total, savings }
  }, [selectedPlan, appliedCoupon, isInterState])

  const expiryText = useMemo(() => {
    const d = new Date()
    d.setMonth(d.getMonth() + durationMonths)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  }, [durationMonths])

  const formErrors = findFormErrors({
    billUsing,
    gstin,
    ownerName,
    businessName,
    email,
    phoneNumber,
    completeAddress,
    city,
    state,
    zipCode,
    salesPersonPhone,
  })
  // Nothing is marked red until the first try to continue.
  const errors: NewRegisterErrors = submitted ? formErrors : {}
  const gstinError = gstInvalid ? formErrors.gstin : errors.gstin
  const completedCount = [
    Boolean(ownerName.trim() && businessName.trim()),
    Boolean(/^\S+@\S+\.\S+$/.test(email.trim()) && phoneNumber.replace(/\D/g, '').length === 10),
    Boolean(city.trim() && state && (billUsing !== 'address' || completeAddress.trim())),
    step >= 2,
  ].filter(Boolean).length
  const progressPct = (completedCount / 4) * 100

  const handleContinueToPurchase = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    setSubmitted(true)
    const [firstInvalid] = Object.keys(formErrors)
    if (firstInvalid) {
      const control = document.getElementById(controlId(firstInvalid))
      control?.focus({ preventScroll: true })
      control?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    if (!selectedPlan) return
    setStep(2)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase()
    setCouponError('')
    if (!code) {
      setAppliedCoupon(null)
      return
    }
    setCouponLoading(true)
    try {
      const coupon = await validateNewRegisterCoupon(code)
      setAppliedCoupon(coupon)
    } catch (err) {
      setAppliedCoupon(null)
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.')
    } finally {
      setCouponLoading(false)
    }
  }

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null)
    setCouponInput('')
    setCouponError('')
    setCouponOpen(false)
  }

  const handlePayNow = async () => {
    if (!selectedPlan) return
    setFormError('')
    setPaying(true)
    try {
      await loadRazorpayCheckoutScript()
      const checkout = await createNewRegisterCheckout({
        planTypeId: selectedPlan.planTypeId,
        couponCode: appliedCoupon?.code ?? '',
        interState: isInterState,
        ownerName: ownerName.trim(),
        businessName: businessName.trim(),
        email: email.trim(),
        phoneNumber: phoneNumber.replace(/\D/g, ''),
        city: city.trim(),
        zipCode: zipCode.trim(),
        gstin: billUsing === 'gstin' ? gstin.trim().toUpperCase() : '',
        completeAddress: fullAddress(completeAddress, city, state, zipCode),
        state,
        onboardingCity,
        // The plan decides the website work; 'yes' here would add it to every plan.
        websiteRequired: 'no',
        isWebinarClient: 'NO',
        salesPersonName: salesPersonName.trim(),
        salesPersonPhone,
        salesEmployeeId: salesEmployeeId.trim(),
        remark: remark.trim(),
      })

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout failed to initialize.')
      }

      const rzp = new window.Razorpay({
        key: checkout.razorpayKey,
        amount: checkout.amountPaise,
        currency: checkout.currency || 'INR',
        name: 'MBG Card India',
        description: selectedPlan.planName,
        order_id: checkout.razorpayOrderId,
        prefill: {
          name: ownerName.trim(),
          email: email.trim(),
          contact: phoneNumber.replace(/\D/g, ''),
        },
        theme: { color: '#0f1d45' },
        modal: {
          ondismiss: () => {
            setPaying(false)
            setFormError('Payment cancelled. Your business was NOT registered.')
          },
        },
        handler: async (rzpRes: {
          razorpay_payment_id: string
          razorpay_order_id: string
          razorpay_signature: string
        }) => {
          try {
            const verified = await verifyNewRegisterPayment({
              draftId: checkout.draftId,
              razorpayOrderId: rzpRes.razorpay_order_id,
              razorpayPaymentId: rzpRes.razorpay_payment_id,
              razorpaySignature: rzpRes.razorpay_signature,
              paymentMethod: 'Razorpay',
            })
            setVerifiedResult(verified)
            setStep(3)
            setDocTab('proposal')
            window.scrollTo({ top: 0, behavior: 'smooth' })
          } catch (verifyErr) {
            setFormError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed.',
            )
          } finally {
            setPaying(false)
          }
        },
      })
      rzp.open()
    } catch (err) {
      setPaying(false)
      setFormError(err instanceof Error ? err.message : 'Unable to start payment.')
    }
  }

  /* Shown in step 1 and again beside the payment button. */
  const couponBox = appliedCoupon ? (
    <div className="nr-coupon-on">
      <span>{appliedCoupon.code} applied ({appliedCoupon.discountPercent}% off)</span>
      <button type="button" onClick={handleRemoveCoupon} className="nr-link">Remove</button>
    </div>
  ) : couponOpen ? (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void handleApplyCoupon()
      }}
    >
      <div className="nr-coupon">
        <input
          autoFocus
          autoComplete="off"
          aria-label="Coupon code"
          value={couponInput}
          onChange={(e) => {
            setCouponInput(e.target.value.toUpperCase())
            setCouponError('')
          }}
          placeholder="Coupon code"
        />
        <button type="submit" disabled={couponLoading || !couponInput.trim()} className="nr-ghost">
          {couponLoading ? 'Checking...' : 'Apply'}
        </button>
      </div>
      {couponError && <p role="alert" className="nr-alert">{couponError}</p>}
    </form>
  ) : (
    <button type="button" onClick={() => setCouponOpen(true)} className="nr-link">
      Have a coupon code?
    </button>
  )

  const discountRow = pricing.discount > 0 && (
    <div className="nr-good">
      <dt>Coupon ({appliedCoupon?.code})</dt>
      <dd>−{inr(pricing.discount)}</dd>
    </div>
  )

  const savingsRow = pricing.savings > 0.01 && (
    <div className="nr-good">
      <dt>You save</dt>
      <dd>{inr(pricing.savings)}</dd>
    </div>
  )

  return (
    <div className="nr">
      <header className="nr-topbar">
        <div className="nr-topbar__inner">
          <button
            type="button"
            className="nr-topbar__back"
            aria-label="Back"
            onClick={() => {
              if (window.history.length > 1) {
                window.history.back()
              } else {
                window.location.href = '/login'
              }
            }}
          >
            <ArrowLeft aria-hidden="true" />
          </button>
          <img src="/mbg-card-logo.svg" alt="MBG Card" className="nr-topbar__logo" />
          <span className="nr-topbar__divider" aria-hidden="true" />
          <div className="nr-topbar__title">
            <h1>Register your business</h1>
            <p>New customer · no login needed</p>
          </div>
          <div
            className="nr-topbar__progress"
            role="progressbar"
            aria-label="Registration progress"
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={completedCount}
          >
            <span className="nr-topbar__track">
              <span style={{ width: `${progressPct}%` }} />
            </span>
            <span className="nr-topbar__count">{completedCount}/4 done</span>
          </div>
          <a className="nr-topbar__hrm" href="/hrm/login">HRM Login</a>
          <a className="nr-topbar__signin" href="/login">
            <LogIn aria-hidden="true" />
            <span>Sign in</span>
          </a>
        </div>
        <div className="nr-topbar__mobile-track" aria-hidden="true">
          <span style={{ width: `${progressPct}%` }} />
        </div>
      </header>
      <main className="nr-page">
        {step === 1 && (
          <header className="nr-head">
            <h1>Register your business</h1>
            <p>Fields marked <span className="nr-req">*</span> are required.</p>
          </header>
        )}
        {step === 2 && (
          <header className="nr-head">
            <h1>Review and pay</h1>
            <p>The customer is registered only after the payment succeeds.</p>
          </header>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div className="nr-layout nr-layout--form">
            <form id="nr-order" className="nr-card" noValidate onSubmit={handleContinueToPurchase}>
              <h2>Customer &amp; business</h2>
              <div className="nr-grid">
                <ChoiceField
                  name="billUsing"
                  label="Do you have a GST number?"
                  value={billUsing}
                  options={[['gstin', 'Yes'], ['address', 'No']]}
                  onChange={setBillUsing}
                />
                {billUsing === 'gstin' && (
                  <Field name="gstin" label="GST number (GSTIN)" required error={gstinError} span="two">
                    <div className="nr-with-action">
                      <input
                        {...controlProps('gstin', gstinError)}
                        className="nr-control nr-control--upper"
                        required
                        readOnly={gstLoading}
                        maxLength={15}
                        autoComplete="off"
                        spellCheck={false}
                        value={gstin}
                        onChange={(e) => handleGstinChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return
                          e.preventDefault()
                          void handleFetchGst()
                        }}
                        placeholder="15-character GSTIN"
                      />
                      <button type="button" disabled={gstLoading} onClick={() => void handleFetchGst()} className="nr-inline">
                        {gstLoading ? 'Fetching...' : 'Fetch details'}
                      </button>
                    </div>
                    {gstNote && (
                      <small role="status" className={`nr-note ${gstNote.failed ? 'nr-note--failed' : ''}`}>
                        {gstNote.text}
                      </small>
                    )}
                  </Field>
                )}
                <TextField
                  name="ownerName"
                  label="Owner / client name"
                  required
                  autoComplete="name"
                  value={ownerName}
                  onChange={setOwnerName}
                  error={errors.ownerName}
                  placeholder="Full name"
                />
                <TextField
                  name="businessName"
                  label="Business name"
                  required
                  autoComplete="organization"
                  value={businessName}
                  onChange={setBusinessName}
                  error={errors.businessName}
                  placeholder="Registered business name"
                />
                <TextField
                  name="email"
                  label="Email address"
                  required
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={setEmail}
                  error={errors.email}
                  placeholder="name@company.com"
                />
                <TextField
                  name="phoneNumber"
                  label="Mobile number"
                  prefix="+91"
                  required
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phoneNumber}
                  onChange={(value) => setPhoneNumber(digitsOnly(value, 10))}
                  error={errors.phoneNumber}
                  placeholder="10-digit mobile number"
                />
                <Field
                  name="completeAddress"
                  label="Complete address"
                  required={billUsing === 'address'}
                  error={errors.completeAddress}
                  span="two"
                >
                  <textarea
                    {...controlProps('completeAddress', errors.completeAddress)}
                    rows={1}
                    required={billUsing === 'address'}
                    autoComplete="street-address"
                    value={completeAddress}
                    onChange={(e) => setCompleteAddress(e.target.value)}
                    placeholder="Building, street, area"
                  />
                </Field>
                <TextField
                  name="city"
                  label="City"
                  required
                  autoComplete="address-level2"
                  value={city}
                  onChange={setCity}
                  error={errors.city}
                  placeholder="City"
                />
                <Field name="state" label="State" required error={errors.state}>
                  <StateSelect
                    {...controlProps('state', errors.state)}
                    states={STATES}
                    value={state}
                    onChange={setState}
                  />
                </Field>
                <TextField
                  name="zipCode"
                  label="PIN code"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  value={zipCode}
                  onChange={(value) => setZipCode(digitsOnly(value, 6))}
                  error={errors.zipCode}
                  placeholder="482001"
                />
                <Field name="remark" label="Remark" optional span="full">
                  <textarea
                    {...controlProps('remark')}
                    rows={2}
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="Any additional information"
                  />
                </Field>
              </div>
            </form>

            <aside className="nr-side">
              <section className="nr-package" aria-labelledby="nr-package-title">
                <h2 id="nr-package-title">Package</h2>
                <div className="nr-plan">
                  <div>
                    <div className="nr-plan-name">
                      {selectedPlan?.planName ??
                        (plansQuery.isLoading
                          ? 'Loading plans...'
                          : plansQuery.isError
                            ? 'Plans could not be loaded'
                            : 'No plan available')}
                    </div>
                    {selectedPlan && <div className="nr-plan-term">{monthsText(durationMonths)}</div>}
                  </div>
                  {plansQuery.isError ? (
                    <button type="button" onClick={() => void plansQuery.refetch()} className="nr-ghost">
                      {plansQuery.isFetching ? 'Trying...' : 'Try again'}
                    </button>
                  ) : (
                    availablePlans.length > 1 && (
                      <button
                        type="button"
                        aria-expanded={plansOpen}
                        onClick={() => setPlansOpen((open) => !open)}
                        className="nr-ghost"
                      >
                        {plansOpen ? 'Close' : 'Change plan'}
                      </button>
                    )
                  )}
                </div>

                {plansOpen && (
                  <ul className="nr-plans" aria-label="Available plans">
                    {availablePlans.map((plan) => (
                      <li key={plan.planTypeId}>
                        <button
                          type="button"
                          aria-pressed={plan.planTypeId === selectedPlan?.planTypeId}
                          onClick={() => {
                            setSelectedPlanId(plan.planTypeId)
                            setPlansOpen(false)
                          }}
                        >
                          <strong>{plan.planName}</strong>
                          <span>
                            {inr(resolvePlanBaseAmount(plan))} + GST · {monthsText(plan.durationMonths || 12)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {selectedPlan && (
                  <>
                    <button
                      type="button"
                      aria-expanded={exploreOpen}
                      onClick={() => setExploreOpen((open) => !open)}
                      className="nr-link"
                    >
                      {exploreOpen ? 'Hide what is included' : 'View what is included'}
                    </button>
                    {exploreOpen && (
                      <ul className="nr-included">
                        {selectedPlan.featureList && selectedPlan.featureList.length > 0 ? (
                          selectedPlan.featureList.map((feature) => (
                            <li key={feature}>
                              <Check />
                              <span>{feature}</span>
                            </li>
                          ))
                        ) : (
                          <li>No feature list is added to this plan yet.</li>
                        )}
                      </ul>
                    )}

                    <dl className="nr-price">
                      <div><dt>Plan runs until</dt><dd>{expiryText}</dd></div>
                      <div><dt>Base price</dt><dd>{inr(pricing.base)}</dd></div>
                      {discountRow}
                      <div><dt>GST (18%)</dt><dd>{inr(pricing.totalGst)}</dd></div>
                      {savingsRow}
                    </dl>

                    <div className="nr-total">
                      <div className="nr-total-label">Total <small>including GST</small></div>
                      <div className="nr-total-value">{inr(pricing.total)}</div>
                    </div>

                    {couponBox}

                    <button type="submit" form="nr-order" className="nr-primary nr-primary--desktop">
                      Continue to purchase
                    </button>
                  </>
                )}
              </section>

              <section className="nr-card nr-sales" aria-labelledby="nr-sales-title">
                <h2 id="nr-sales-title">Sales information <span className="nr-opt">(optional)</span></h2>
                <div className="nr-grid">
                  <TextField
                    name="salesPersonName"
                    label="Sales person name"
                    maxLength={120}
                    value={salesPersonName}
                    onChange={setSalesPersonName}
                    form="nr-order"
                    placeholder="Name"
                  />
                  <TextField
                    name="salesEmployeeId"
                    label="Employee ID"
                    maxLength={40}
                    value={salesEmployeeId}
                    onChange={setSalesEmployeeId}
                    form="nr-order"
                    placeholder="Employee ID"
                  />
                  <TextField
                    name="salesPersonPhone"
                    label="Sales person number"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={salesPersonPhone}
                    onChange={(value) => setSalesPersonPhone(digitsOnly(value, 10))}
                    error={errors.salesPersonPhone}
                    form="nr-order"
                    placeholder="10-digit number"
                  />
                  <ChoiceField
                    name="onboardingCity"
                    label="Onboarding city"
                    value={onboardingCity}
                    options={[['Jabalpur', 'Jabalpur'], ['Delhi', 'Delhi']]}
                    onChange={setOnboardingCity}
                  />
                </div>
              </section>
            </aside>

            {selectedPlan && (
              <div className="nr-paybar">
                <div>
                  <small>Total including GST</small>
                  <strong>{inr(pricing.total)}</strong>
                </div>
                <button type="submit" form="nr-order" className="nr-primary">Continue to purchase</button>
              </div>
            )}
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && selectedPlan && (
          <div className="nr-layout">
            <div className="nr-card">
              <section className="nr-section" aria-labelledby="nr-review-customer">
                <h2 id="nr-review-customer">Customer</h2>
                <dl className="nr-review">
                  <ReviewItem label="Client">{ownerName}</ReviewItem>
                  <ReviewItem label="Business">{businessName}</ReviewItem>
                  <ReviewItem label="Email">{email}</ReviewItem>
                  <ReviewItem label="Mobile">{phoneNumber}</ReviewItem>
                  {billUsing === 'gstin' && <ReviewItem label="GSTIN">{normalizedGstin}</ReviewItem>}
                  <ReviewItem label="Address">{fullAddress(completeAddress, city, state, zipCode)}</ReviewItem>
                  <ReviewItem label="Onboarding city">{onboardingCity}</ReviewItem>
                  {(salesPersonName || salesPersonPhone || salesEmployeeId) && (
                    <ReviewItem label="Sales person">
                      {[salesPersonName, salesPersonPhone, salesEmployeeId].filter(Boolean).join(' · ')}
                    </ReviewItem>
                  )}
                </dl>
              </section>
              <section className="nr-section" aria-labelledby="nr-review-package">
                <h2 id="nr-review-package">Package</h2>
                <dl className="nr-review">
                  <ReviewItem label="Plan">{selectedPlan.planName}</ReviewItem>
                  <ReviewItem label="Duration">{monthsText(durationMonths)}, runs until {expiryText}</ReviewItem>
                </dl>
              </section>
            </div>

            <aside className="nr-side">
              <section className="nr-package" aria-labelledby="nr-payment-title">
                <h2 id="nr-payment-title">Payment summary</h2>
                <dl className="nr-price">
                  <div><dt>Base price</dt><dd>{inr(pricing.base)}</dd></div>
                  {discountRow}
                  <div><dt>Taxable amount</dt><dd>{inr(pricing.taxable)}</dd></div>
                  {isInterState ? (
                    <div><dt>IGST (18%)</dt><dd>{inr(pricing.igst)}</dd></div>
                  ) : (
                    <>
                      <div><dt>CGST (9%)</dt><dd>{inr(pricing.cgst)}</dd></div>
                      <div><dt>SGST (9%)</dt><dd>{inr(pricing.sgst)}</dd></div>
                    </>
                  )}
                  {savingsRow}
                </dl>

                <div className="nr-total">
                  <div className="nr-total-label">Total <small>including GST</small></div>
                  <div className="nr-total-value">{inr(pricing.total)}</div>
                </div>

                {couponBox}

                <button type="button" disabled={paying} onClick={handlePayNow} className="nr-primary">
                  {paying ? 'Processing payment...' : `Pay ${inr(pricing.total)}`}
                </button>
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => {
                    setFormError('')
                    setStep(1)
                  }}
                  className="nr-ghost nr-ghost--wide"
                >
                  Edit details
                </button>
                {formError && <p role="alert" className="nr-alert">{formError}</p>}
              </section>
            </aside>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && verifiedResult && selectedPlan && (
          <div className="space-y-4">
            <div className="rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-500 p-6 text-white shadow-md flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-xl font-bold">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Congratulations! Payment successful &amp; Registered</h1>
                <p className="text-xs text-emerald-50">
                  Welcome aboard, {ownerName}! {inr(Number(verifiedResult.pricing.finalPayable))} received and registered in SMSB (Customer ID #{verifiedResult.customerId}).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] text-slate-500">Payment ID</div>
                <div className="text-xs font-bold text-slate-900 break-all">{verifiedResult.paymentId}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] text-slate-500">Amount paid</div>
                <div className="text-xs font-bold text-emerald-700">{inr(Number(verifiedResult.pricing.finalPayable))}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] text-slate-500">Customer ID</div>
                <div className="text-xs font-bold text-slate-900">#{verifiedResult.customerId}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] text-slate-500">Valid till</div>
                <div className="text-xs font-bold text-slate-900">{formatApiDate(verifiedResult.expirationDate) || expiryText}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
              <div>
                <div className="mb-3 flex gap-2 border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDocTab('proposal')}
                    className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                      docTab === 'proposal' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500'
                    }`}
                  >
                    Proposal
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocTab('invoice')}
                    className={`px-4 py-2 text-xs font-semibold border-b-2 cursor-pointer ${
                      docTab === 'invoice' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500'
                    }`}
                  >
                    Tax Invoice
                  </button>
                </div>

                {(docTab === 'proposal' || invoiceGenerated) ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs text-xs space-y-4">
                    <div className="flex flex-wrap justify-between gap-4 border-b-2 border-slate-900 pb-4">
                      <div>
                        <div className="text-base font-bold text-slate-900">MBG Card India Pvt. Ltd.</div>
                        <div className="text-slate-500">Service Management · Verified Payment</div>
                      </div>
                      <div className="text-right">
                        <div className="text-base font-bold uppercase tracking-wide">
                          {docTab === 'invoice' ? 'TAX INVOICE' : 'PROPOSAL'}
                        </div>
                        <div className="text-slate-600">
                          {docTab === 'invoice' ? verifiedResult.invoiceNumber : verifiedResult.proposalNumber}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div><span className="text-slate-500">Client:</span> <strong>{ownerName}</strong></div>
                      <div><span className="text-slate-500">Business:</span> <strong>{businessName}</strong></div>
                      <div><span className="text-slate-500">Email:</span> {email}</div>
                      <div><span className="text-slate-500">Phone:</span> {phoneNumber}</div>
                      <div><span className="text-slate-500">Package:</span> {selectedPlan.planName}</div>
                      <div><span className="text-slate-500">Runs until:</span> {formatApiDate(verifiedResult.expirationDate) || expiryText} ({monthsText(durationMonths)})</div>
                      <div><span className="text-slate-500">Payment Ref:</span> {verifiedResult.paymentId}</div>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3 space-y-1">
                      {Number(verifiedResult.pricing.discountAmount) > 0 && (
                        <>
                          <div className="flex justify-between"><span>Base Price</span><span>{inr(Number(verifiedResult.pricing.baseAmount))}</span></div>
                          <div className="flex justify-between"><span>Coupon ({verifiedResult.pricing.couponCode})</span><span>−{inr(Number(verifiedResult.pricing.discountAmount))}</span></div>
                        </>
                      )}
                      <div className="flex justify-between"><span>Taxable Base</span><span>{inr(Number(verifiedResult.pricing.taxableBase))}</span></div>
                      <div className="flex justify-between"><span>Total GST (18%)</span><span>{inr(Number(verifiedResult.pricing.totalGst))}</span></div>
                      <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-sm">
                        <span>Paid Total</span>
                        <span className="text-emerald-700">{inr(Number(verifiedResult.pricing.finalPayable))}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                    Click <strong>Generate invoice</strong> on the right to view and print your GST Tax Invoice.
                  </div>
                )}
              </div>

              <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Invoice</span>
                </div>
                <p className="text-xs text-slate-600">
                  {invoiceGenerated
                    ? `Invoice ${verifiedResult.invoiceNumber} is ready.`
                    : 'Generate the tax invoice for this payment.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceGenerated(true)
                    setDocTab('invoice')
                  }}
                  className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-black cursor-pointer"
                >
                  {invoiceGenerated ? 'View Tax Invoice' : 'Generate invoice'}
                </button>
                {invoiceGenerated && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print / Save PDF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="w-full rounded-lg bg-slate-100 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Start new onboarding
                </button>
                <div className="flex items-center gap-1.5 pt-1 text-[11px] text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verified &amp; saved in SMSB</span>
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
