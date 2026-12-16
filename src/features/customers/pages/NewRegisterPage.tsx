import { useEffect, useId, useMemo, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  FileText,
  Printer,
  ShieldCheck,
  Sparkles,
  Tag,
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
} from '../gstAutofill'
import {
  createNewRegisterCheckout,
  validateNewRegisterCoupon,
  verifyNewRegisterPayment,
  type NewRegisterCouponResult,
  type NewRegisterVerifyResponse,
} from '../../../api/new-update-register.api'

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

const LABEL = 'block text-xs font-medium text-slate-600 mb-1'
const FIELD = 'w-full rounded-lg border border-slate-300 px-3 text-xs'
const INPUT = `h-9 ${FIELD}`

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

function TextField({
  label,
  onChange,
  ...input
}: {
  label: string
  onChange: (value: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input {...input} id={id} onChange={(e) => onChange(e.target.value)} className={INPUT} />
    </div>
  )
}

function ChoiceField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: ReadonlyArray<readonly [NoInfer<T>, string]>
  onChange: (value: NoInfer<T>) => void
}) {
  return (
    <div role="group" aria-label={label}>
      <span className={LABEL}>{label}</span>
      <div className="flex gap-2">
        {options.map(([option, text]) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={`flex-1 rounded-full border py-1.5 text-xs font-semibold cursor-pointer ${
              value === option
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-600'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

const STATE_MENU_MAX_HEIGHT = 224
const STATE_OPTIONS = ['', ...STATES]

function getStateMenuPlacement(trigger: HTMLButtonElement) {
  const { top, bottom } = trigger.getBoundingClientRect()
  const spaceAbove = top - 8
  const spaceBelow = window.innerHeight - bottom - 8
  const above = spaceBelow < STATE_MENU_MAX_HEIGHT && spaceAbove > spaceBelow
  return { above, maxHeight: Math.max(0, Math.min(STATE_MENU_MAX_HEIGHT, above ? spaceAbove : spaceBelow)) }
}

function StateField({ value, onChange }: { value: string; onChange: (state: string) => void }) {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', time: 0 })
  const [menu, setMenu] = useState<ReturnType<typeof getStateMenuPlacement> | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const open = menu !== null
  const options = value && !STATES.includes(value) ? ['', value, ...STATES] : STATE_OPTIONS
  const listId = `${id}-options`

  function openMenu() {
    if (!triggerRef.current) return
    typed.current = { text: '', time: 0 }
    setActiveIndex(options.indexOf(value))
    setMenu(getStateMenuPlacement(triggerRef.current))
  }

  function selectState(option: string) {
    onChange(option)
    setMenu(null)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null)
    }
    const updatePlacement = () => {
      if (triggerRef.current) setMenu(getStateMenuPlacement(triggerRef.current))
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    window.addEventListener('resize', updatePlacement)
    window.addEventListener('scroll', updatePlacement)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      window.removeEventListener('resize', updatePlacement)
      window.removeEventListener('scroll', updatePlacement)
    }
  }, [open])

  useEffect(() => {
    const list = listRef.current
    const option = list?.children[activeIndex] as HTMLLIElement | undefined
    if (!list || !option) return
    const end = option.offsetTop + option.offsetHeight
    if (option.offsetTop < list.scrollTop) {
      list.scrollTop = option.offsetTop
    } else if (end > list.scrollTop + list.clientHeight) {
      list.scrollTop = end - list.clientHeight
    }
  }, [open, activeIndex])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        if (!open) {
          openMenu()
        } else {
          const step = event.key === 'ArrowDown' ? 1 : -1
          setActiveIndex((index) => Math.min(options.length - 1, Math.max(0, index + step)))
        }
        return
      case 'Home':
      case 'End':
        if (!open) return
        event.preventDefault()
        setActiveIndex(event.key === 'Home' ? 0 : options.length - 1)
        return
      case 'Enter':
      case ' ':
        if (!open) return
        event.preventDefault()
        selectState(options[activeIndex] ?? value)
        return
      case 'Escape':
        if (!open) return
        event.preventDefault()
        setMenu(null)
        return
    }

    if (event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey) return
    const time = Date.now()
    const key = event.key.toLowerCase()
    const text = time - typed.current.time < 650 ? typed.current.text + key : key
    typed.current = { time, text }
    const index = options.findIndex((option) => option.toLowerCase().startsWith(text))
    if (index < 0) return
    event.preventDefault()
    if (open) setActiveIndex(index)
    else onChange(options[index])
  }

  return (
    <div ref={rootRef} className="min-w-0">
      <label id={`${id}-label`} htmlFor={id} className={LABEL}>State *</label>
      <div className="relative">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-labelledby={`${id}-label`}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
          aria-required="true"
          onClick={() => open ? setMenu(null) : openMenu()}
          onKeyDown={handleKeyDown}
          onBlur={() => setMenu(null)}
          className={`${FIELD} flex min-h-9 items-center justify-between gap-2 bg-white py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600`}
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{value || 'Select state'}</span>
          <ChevronDown className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
        </button>

        {menu && (
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={`${id}-label`}
            className={`absolute inset-x-0 z-20 min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg ${menu.above ? 'bottom-full mb-1' : 'top-full mt-1'}`}
            style={{ maxHeight: menu.maxHeight }}
          >
            {options.map((option, index) => (
              <li
                key={option}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={value === option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectState(option)}
                className={`flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-blue-50 ${activeIndex === index ? 'bg-blue-50' : ''} ${value === option ? 'font-semibold text-blue-700' : 'text-slate-700'}`}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{option || 'Select state'}</span>
                {value === option && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
              </li>
            ))}
          </ul>
        )}
      </div>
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
  const [websiteRequired, setWebsiteRequired] = useState<'yes' | 'no'>('yes')
  const [isWebinarClient, setIsWebinarClient] = useState<'YES' | 'NO'>('NO')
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
  const gstinQuery = useQuery({
    queryKey: ['register-business', 'gstin', normalizedGstin],
    queryFn: () => fetchGstinDetails(normalizedGstin),
    enabled: billUsing === 'gstin' && isValidGstin(normalizedGstin),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const gstDetails = gstinQuery.data

  /* GSTIN the form was last filled for, and the values it put there. */
  const gstFilledFor = useRef('')
  const gstAutofill = useRef(EMPTY_GST_AUTOFILL)

  useEffect(() => {
    if (billUsing !== 'gstin' || gstFilledFor.current === normalizedGstin) return
    if (!gstDetails && !gstFilledFor.current) return

    // Another GSTIN: its details replace the old ones, or clear them until they arrive.
    const previous = gstAutofill.current
    const next = gstDetails ? gstAutofillFrom(gstDetails) : EMPTY_GST_AUTOFILL
    gstFilledFor.current = gstDetails ? normalizedGstin : ''
    gstAutofill.current = next

    setOwnerName((current) => mergeAutofill(current, previous.ownerName, next.ownerName))
    setBusinessName((current) => mergeAutofill(current, previous.businessName, next.businessName))
    setCity((current) => mergeAutofill(current, previous.city, next.city))
    setState((current) => mergeAutofill(current, previous.state, next.state))
    setZipCode((current) => mergeAutofill(current, previous.pincode, next.pincode))
    setCompleteAddress((current) =>
      mergeAutofill(current, previous.completeAddress, next.completeAddress),
    )
  }, [billUsing, normalizedGstin, gstDetails])

  const gstMsg = gstinQuery.isFetching
    ? 'Fetching GST details...'
    : gstDetails
      ? '✓ Filled from GST portal. Please check the details.'
      : ''
  const gstError =
    normalizedGstin.length === 15 && !isValidGstin(normalizedGstin)
      ? 'This is not a valid GSTIN. Please check it for a typing mistake.'
      : gstinQuery.isError && !gstinQuery.isFetching
        ? gstinQuery.error instanceof Error
          ? gstinQuery.error.message
          : 'Unable to fetch GSTIN details'
        : ''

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

  const handleContinueToPurchase = () => {
    setFormError('')
    if (!selectedPlan) return setFormError('Please select a package.')
    if (!ownerName.trim() || !businessName.trim() || !city.trim() || !state) {
      return setFormError('Please fill Owner Name, Business Name, City, and State.')
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      return setFormError('Please enter a valid email address.')
    }
    const digits = phoneNumber.replace(/\D/g, '')
    if (digits.length !== 10) {
      return setFormError('Please enter a valid 10-digit mobile number.')
    }
    if (salesPersonPhone && salesPersonPhone.length !== 10) {
      return setFormError('Sales person number must be 10 digits, or leave it empty.')
    }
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
        websiteRequired,
        isWebinarClient,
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
        theme: { color: '#18181b' },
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
      <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        <span className="flex items-center gap-1.5 font-semibold">
          <Tag className="h-3.5 w-3.5" />
          {appliedCoupon.code} applied ({appliedCoupon.discountPercent}% off)
        </span>
        <button
          type="button"
          onClick={handleRemoveCoupon}
          className="font-semibold text-slate-600 underline hover:text-slate-900 cursor-pointer"
        >
          Remove
        </button>
      </div>
    ) : couponOpen ? (
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          void handleApplyCoupon()
        }}
      >
        <div className="flex gap-2">
          <input
            autoFocus
            aria-label="Coupon code"
            value={couponInput}
            onChange={(e) => {
              setCouponInput(e.target.value.toUpperCase())
              setCouponError('')
            }}
            placeholder="Enter coupon code"
            className="min-w-0 flex-1 h-9 rounded-lg border border-slate-300 px-3 text-xs uppercase"
          />
          <button
            type="submit"
            disabled={couponLoading || !couponInput.trim()}
            className="rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-black disabled:opacity-50 cursor-pointer"
          >
            {couponLoading ? 'Checking...' : 'Apply'}
          </button>
        </div>
        {couponError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {couponError}
          </p>
        )}
      </form>
    ) : (
      <button
        type="button"
        onClick={() => setCouponOpen(true)}
        className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
      >
        <Tag className="h-3.5 w-3.5" />
        Have a coupon code?
      </button>
  )

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900">
      <main className="mx-auto max-w-6xl px-4 py-6">
        <img src="/mbg-card-logo.svg" alt="MBG Card" className="mb-4 h-14 w-auto" />
        {/* STEP 1 */}
        {step === 1 && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)] items-start">
            <h1 className="sr-only">New customer registration</h1>

            <div className="space-y-4 lg:sticky lg:top-6">
              {/* Package: what is being bought and for how much */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">Package</h2>

                <button
                  type="button"
                  aria-expanded={plansOpen}
                  disabled={availablePlans.length < 2}
                  onClick={() => setPlansOpen((open) => !open)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left enabled:cursor-pointer enabled:hover:border-blue-600"
                >
                  <span className="block text-sm font-bold text-slate-900">
                    {selectedPlan?.planName ?? (plansQuery.isLoading ? 'Loading plans...' : plansQuery.isError ? 'Plans could not be loaded' : 'No plan available')}
                  </span>
                  {selectedPlan && (
                    <span className="block text-xs text-slate-500">
                      {monthsText(durationMonths)}{availablePlans.length > 1 && ' · Click to change plan'}
                    </span>
                  )}
                </button>

                {plansOpen && (
                  <ul className="max-h-72 space-y-1.5 overflow-y-auto" aria-label="Available plans">
                    {availablePlans.map((plan) => {
                      const selected = plan.planTypeId === selectedPlan?.planTypeId
                      return (
                        <li key={plan.planTypeId}>
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedPlanId(plan.planTypeId)
                              setPlansOpen(false)
                            }}
                            className={`w-full rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${
                              selected
                                ? 'border-blue-600 bg-blue-50'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <span className="block font-semibold text-slate-900">{plan.planName}</span>
                            <span className="text-slate-500">
                              {inr(resolvePlanBaseAmount(plan))} + GST · {monthsText(plan.durationMonths || 12)}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}

                {selectedPlan && (
                  <button
                    type="button"
                    aria-expanded={exploreOpen}
                    onClick={() => setExploreOpen((open) => !open)}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    {exploreOpen ? 'Hide details' : 'View what is included'}
                  </button>
                )}
                {exploreOpen && selectedPlan && (
                  <ul className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    {selectedPlan.featureList && selectedPlan.featureList.length > 0 ? (
                      selectedPlan.featureList.map((feature) => (
                        <li key={feature} className="flex gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{feature}</span>
                        </li>
                      ))
                    ) : (
                      <li className="text-slate-500">No feature list is added to this plan yet.</li>
                    )}
                  </ul>
                )}

                {plansQuery.isError && (
                  <button
                    type="button"
                    onClick={() => void plansQuery.refetch()}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    {plansQuery.isFetching ? 'Trying again...' : 'Try again'}
                  </button>
                )}

                {selectedPlan && (
                  <>
                    <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Plan runs until</span>
                        <span className="font-medium">{expiryText}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Base price</span>
                        <span className="font-medium">{inr(pricing.base)}</span>
                      </div>
                      {pricing.discount > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Coupon ({appliedCoupon?.code})</span>
                          <span className="font-medium">−{inr(pricing.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-slate-500">GST (18%)</span>
                        <span className="font-medium">{inr(pricing.totalGst)}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                        <span>Total</span>
                        <span>{inr(pricing.total)}</span>
                      </div>
                      {pricing.savings > 0.01 && (
                        <p className="text-right font-medium text-emerald-700">You save {inr(pricing.savings)}</p>
                      )}
                    </div>

                    {couponBox}
                  </>
                )}
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Sales person <span className="font-normal text-slate-500">(optional)</span>
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <TextField label="Name" maxLength={120} value={salesPersonName} onChange={setSalesPersonName} placeholder="Sales person name" />
                  </div>
                  <TextField
                    label="Number"
                    inputMode="numeric"
                    maxLength={10}
                    value={salesPersonPhone}
                    onChange={(value) => setSalesPersonPhone(digitsOnly(value, 10))}
                    placeholder="10-digit number"
                  />
                  <TextField label="Employee ID" maxLength={40} value={salesEmployeeId} onChange={setSalesEmployeeId} placeholder="Employee ID" />
                </div>
              </section>
            </div>

            <div className="space-y-4">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <h2 className="text-sm font-semibold text-slate-900">Customer &amp; business</h2>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ChoiceField
                    label="Bill using"
                    value={billUsing}
                    options={[['gstin', 'GSTIN'], ['address', 'Address']]}
                    onChange={setBillUsing}
                  />
                  {billUsing === 'gstin' ? (
                    <div>
                      <label htmlFor="nr-gstin" className={LABEL}>GSTIN</label>
                      <input
                        id="nr-gstin"
                        maxLength={15}
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value.toUpperCase())}
                        placeholder="15-character GSTIN"
                        className={`${INPUT} uppercase`}
                      />
                      {gstMsg && <p className="mt-1 text-[11px] text-emerald-700">{gstMsg}</p>}
                      {gstError && <p className="mt-1 text-[11px] text-rose-600">{gstError}</p>}
                    </div>
                  ) : (
                    <div className="hidden sm:block" />
                  )}

                  <TextField label="Owner / client name *" value={ownerName} onChange={setOwnerName} placeholder="Full name" />
                  <TextField label="Business name *" value={businessName} onChange={setBusinessName} placeholder="Registered business name" />
                  <TextField label="Email address *" type="email" value={email} onChange={setEmail} placeholder="name@company.com" />
                  <TextField
                    label="Mobile number *"
                    inputMode="numeric"
                    maxLength={10}
                    value={phoneNumber}
                    onChange={(value) => setPhoneNumber(digitsOnly(value, 10))}
                    placeholder="10-digit mobile number"
                  />
                  <div className="sm:col-span-2">
                    <label htmlFor="nr-address" className={LABEL}>Complete address</label>
                    <textarea
                      id="nr-address"
                      rows={2}
                      value={completeAddress}
                      onChange={(e) => setCompleteAddress(e.target.value)}
                      placeholder="Building, street, area"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <TextField label="City *" value={city} onChange={setCity} placeholder="City" />
                  <StateField value={state} onChange={setState} />
                  <TextField
                    label="PIN code"
                    inputMode="numeric"
                    maxLength={6}
                    value={zipCode}
                    onChange={(value) => setZipCode(digitsOnly(value, 6))}
                    placeholder="482001"
                  />
                  <ChoiceField
                    label="Onboarding city"
                    value={onboardingCity}
                    options={[['Jabalpur', 'Jabalpur'], ['Delhi', 'Delhi']]}
                    onChange={setOnboardingCity}
                  />
                  <ChoiceField
                    label="Website included"
                    value={websiteRequired}
                    options={[['yes', 'Yes'], ['no', 'No']]}
                    onChange={setWebsiteRequired}
                  />
                  <ChoiceField
                    label="Webinar client"
                    value={isWebinarClient}
                    options={[['YES', 'Yes'], ['NO', 'No']]}
                    onChange={setIsWebinarClient}
                  />
                  <div className="sm:col-span-2">
                    <label htmlFor="nr-remark" className={LABEL}>Remark (optional)</label>
                    <textarea
                      id="nr-remark"
                      rows={2}
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="Any additional information"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </section>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                {formError && <p role="alert" className="text-xs font-medium text-rose-600">{formError}</p>}
                <button
                  type="button"
                  onClick={handleContinueToPurchase}
                  className="rounded-lg bg-slate-900 px-6 py-2.5 text-xs font-semibold text-white hover:bg-black cursor-pointer"
                >
                  Continue to purchase →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && selectedPlan && (
          <>
            <div className="mb-4">
              <h1 className="text-xl font-bold text-slate-900">Review &amp; secure checkout</h1>
              <p className="text-xs text-slate-500">
                Check the details and complete payment via Razorpay. Customer is registered only after payment succeeds.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>Customer</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div><span className="text-slate-500">Client:</span> <strong>{ownerName}</strong></div>
                    <div><span className="text-slate-500">Business:</span> <strong>{businessName}</strong></div>
                    <div><span className="text-slate-500">Email:</span> {email}</div>
                    <div><span className="text-slate-500">Phone:</span> {phoneNumber}</div>
                    <div><span className="text-slate-500">Address:</span> {fullAddress(completeAddress, city, state, zipCode)}</div>
                    <div><span className="text-slate-500">Onboarding:</span> {onboardingCity}</div>
                    {(salesPersonName || salesPersonPhone || salesEmployeeId) && (
                      <div>
                        <span className="text-slate-500">Sales person:</span>{' '}
                        {[salesPersonName, salesPersonPhone, salesEmployeeId].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>Package</span>
                  </div>
                  <div className="text-xs space-y-1">
                    <div><span className="text-slate-500">Plan:</span> <strong>{selectedPlan.planName}</strong> ({monthsText(durationMonths)} · Runs until {expiryText})</div>
                  </div>
                </div>
              </div>

              <aside className="lg:sticky lg:top-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Payment summary</div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Base price</span>
                    <span>{inr(pricing.base)}</span>
                  </div>
                  {pricing.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Coupon ({appliedCoupon?.code})</span>
                      <span>−{inr(pricing.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Taxable base</span>
                    <span>{inr(pricing.taxable)}</span>
                  </div>
                  {isInterState ? (
                    <div className="flex justify-between">
                      <span className="text-slate-500">IGST (18%)</span>
                      <span>{inr(pricing.igst)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500">CGST (9%)</span>
                        <span>{inr(pricing.cgst)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">SGST (9%)</span>
                        <span>{inr(pricing.sgst)}</span>
                      </div>
                    </>
                  )}
                  {pricing.savings > 0.01 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>You save</span>
                      <span>{inr(pricing.savings)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span>Total payable</span>
                    <span>{inr(pricing.total)}</span>
                  </div>
                </div>

                {couponBox}

                <button
                  type="button"
                  disabled={paying}
                  onClick={handlePayNow}
                  className="w-full rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-black disabled:opacity-50 cursor-pointer"
                >
                  {paying ? 'Processing payment...' : `Pay ${inr(pricing.total)}`}
                </button>
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => setStep(1)}
                  className="w-full rounded-lg bg-slate-100 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  ← Edit details
                </button>
                {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
              </aside>
            </div>
          </>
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
