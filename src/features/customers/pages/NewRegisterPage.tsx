import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Printer,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react'
import { fetchGstinDetails, fetchPlanAmounts } from '../../../api/register-business.api'
import type { GstAddressDetails, PlanAmount } from '../types/register-business.types'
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

const STEPS = ['Package & details', 'Purchase', 'Confirmation'] as const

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
  const [exploreOpen, setExploreOpen] = useState(false)

  // Billing / GST
  const [billUsing, setBillUsing] = useState<'gstin' | 'address'>('gstin')
  const [gstin, setGstin] = useState('')
  const [gstMsg, setGstMsg] = useState('')
  const [gstError, setGstError] = useState('')
  const [gstState, setGstState] = useState('')
  const [gstAddress, setGstAddress] = useState<GstAddressDetails | null>(null)
  const [completeAddress, setCompleteAddress] = useState('')

  // Customer & business
  const [ownerName, setOwnerName] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [email, setEmail] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [city, setCity] = useState('')
  const [zipCode, setZipCode] = useState('')
  const [onboardingCity, setOnboardingCity] = useState<'Jabalpur' | 'Delhi'>('Jabalpur')
  const [websiteRequired, setWebsiteRequired] = useState<'yes' | 'no'>('yes')
  const [isWebinarClient, setIsWebinarClient] = useState<'YES' | 'NO'>('NO')
  const [serviceMonth, setServiceMonth] = useState('12')
  const [remark, setRemark] = useState('')

  // Sales & lead
  const [salesPersonName, setSalesPersonName] = useState('')
  const [leadType, setLeadType] = useState('')
  const [source, setSource] = useState('')
  const [groupLink, setGroupLink] = useState('')

  // Step 2 coupon & payment
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<NewRegisterCouponResult | null>(null)
  const [couponMsg, setCouponMsg] = useState('')
  const [couponError, setCouponError] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [paying, setPaying] = useState(false)

  // Step 3 confirmation
  const [verifiedResult, setVerifiedResult] = useState<NewRegisterVerifyResponse | null>(null)
  const [docTab, setDocTab] = useState<'proposal' | 'invoice'>('proposal')
  const [invoiceGenerated, setInvoiceGenerated] = useState(false)

  useEffect(() => {
    if (!selectedPlanId && availablePlans.length > 0) {
      setSelectedPlanId(availablePlans[0].planTypeId)
      if (availablePlans[0].durationMonths) {
        setServiceMonth(String(availablePlans[0].durationMonths))
      }
    }
  }, [availablePlans, selectedPlanId])

  const selectedPlan = useMemo(
    () => availablePlans.find((p) => p.planTypeId === selectedPlanId) ?? availablePlans[0],
    [availablePlans, selectedPlanId],
  )

  const handlePlanChange = (id: string) => {
    setSelectedPlanId(id)
    const found = availablePlans.find((p) => p.planTypeId === id)
    if (found?.durationMonths) setServiceMonth(String(found.durationMonths))
  }

  // GSTIN lookup via SMSB GET /api/gstin/{gstin}
  useEffect(() => {
    const clean = gstin.trim().toUpperCase()
    if (billUsing !== 'gstin' || clean.length !== 15) {
      setGstMsg('')
      setGstError('')
      setGstAddress(null)
      return
    }
    let active = true
    setGstMsg('Fetching GST details...')
    setGstError('')
    fetchGstinDetails(clean)
      .then((res) => {
        if (!active) return
        if (res.legal_name) setOwnerName((prev) => prev || res.legal_name || '')
        if (res.trade_name) setBusinessName((prev) => prev || res.trade_name || '')
        if (res.address_details?.city) setCity((prev) => prev || res.address_details?.city || '')
        const pin = res.pincode || res.address_details?.pincode
        if (pin) setZipCode((prev) => prev || pin || '')
        if (res.address_details?.state) setGstState(res.address_details.state)
        if (res.address) setCompleteAddress(res.address)
        if (res.address_details) {
          setGstAddress({
            buildingNumber: res.address_details.building_number || '',
            buildingName: res.address_details.building_name || '',
            floor: res.address_details.floor || '',
            street: res.address_details.street || '',
            locality: res.address_details.locality || '',
            district: res.address_details.district || '',
            city: res.address_details.city || '',
            state: res.address_details.state || '',
            pincode: pin || '',
            landmark: res.address_details.landmark || '',
          })
        }
        setGstMsg('✓ Filled from GST portal — name, business, address and PIN')
      })
      .catch((err) => {
        if (!active) return
        setGstMsg('')
        setGstAddress(null)
        setGstError(err instanceof Error ? err.message : 'Unable to fetch GSTIN details')
      })
    return () => {
      active = false
    }
  }, [gstin, billUsing])

  const isInterState = useMemo(() => {
    const s = gstState.trim().toLowerCase()
    if (!s) return false
    const home = onboardingCity === 'Delhi' ? 'delhi' : 'madhya pradesh'
    return s !== home
  }, [gstState, onboardingCity])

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
    d.setMonth(d.getMonth() + (Number(serviceMonth) || selectedPlan?.durationMonths || 12))
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  }, [serviceMonth, selectedPlan])

  const handleContinueToPurchase = () => {
    setFormError('')
    if (!selectedPlan) return setFormError('Please select a package.')
    if (!ownerName.trim() || !businessName.trim() || !city.trim()) {
      return setFormError('Please fill Owner Name, Business Name, and City.')
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      return setFormError('Please enter a valid email address.')
    }
    const digits = phoneNumber.replace(/\D/g, '')
    if (digits.length !== 10) {
      return setFormError('Please enter a valid 10-digit mobile number.')
    }
    setStep(2)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase()
    setCouponError('')
    setCouponMsg('')
    if (!code) {
      setAppliedCoupon(null)
      return
    }
    setCouponLoading(true)
    try {
      const coupon = await validateNewRegisterCoupon(code)
      setAppliedCoupon(coupon)
      setCouponMsg(`✓ ${coupon.code} applied — ${coupon.discountPercent}% off on base price`)
    } catch (err) {
      setAppliedCoupon(null)
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.')
    } finally {
      setCouponLoading(false)
    }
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
        completeAddress: completeAddress.trim(),
        onboardingCity,
        websiteRequired,
        isWebinarClient,
        serviceMonth,
        salesPersonName: salesPersonName.trim(),
        leadType,
        source,
        groupLink: groupLink.trim(),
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

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-900">
      {/* Top sticky bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img src="/mbg-card-logo.svg" alt="MBG Card" className="h-8 w-8 rounded-lg" />
            <div>
              <div className="text-sm font-bold text-slate-900">Client Onboarding</div>
              <div className="text-[11px] text-slate-500">New customer registration</div>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            {STEPS.map((label, idx) => {
              const num = idx + 1
              const active = step === num
              const done = step > num
              return (
                <div key={label} className="flex items-center gap-2 text-xs">
                  {idx > 0 && <span className="h-px w-5 bg-slate-200" />}
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                      done
                        ? 'bg-emerald-600 text-white'
                        : active
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-300 bg-white text-slate-500'
                    }`}
                  >
                    {done ? '✓' : num}
                  </span>
                  <span className={active ? 'font-semibold text-slate-900' : 'text-slate-500'}>
                    {label}
                  </span>
                </div>
              )
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* STEP 1 */}
        {step === 1 && (
          <>
            <div className="mb-4">
              <h1 className="text-xl font-bold text-slate-900">Customer onboarding</h1>
              <p className="text-xs text-slate-500">
                Select a package, capture customer and billing details, then proceed to secure checkout.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
              <div className="space-y-4">
                {/* 1. Package */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-800">
                      1
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Package</h2>
                      <p className="text-xs text-slate-500">Select the plan configured by SuperAdmin</p>
                    </div>
                  </div>

                  <select
                    value={selectedPlan?.planTypeId ?? ''}
                    disabled={plansQuery.isLoading}
                    onChange={(e) => handlePlanChange(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
                  >
                    {availablePlans.map((p) => {
                      const b = resolvePlanBaseAmount(p)
                      const g = Math.round(b * 1.18)
                      return (
                        <option key={p.planTypeId} value={p.planTypeId}>
                          {p.planName} — ₹{g.toLocaleString('en-IN')} · {p.durationMonths || 12} mo
                        </option>
                      )
                    })}
                  </select>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Prices shown are base + 18% GST</span>
                    <button
                      type="button"
                      onClick={() => setExploreOpen((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-200 cursor-pointer"
                    >
                      <span>{exploreOpen ? 'Hide' : 'View'}</span>
                      {exploreOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  {exploreOpen && selectedPlan && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                      <div className="grid grid-cols-[120px_1fr] gap-2">
                        <span className="text-slate-500">Package name</span>
                        <span className="font-semibold text-slate-900">{selectedPlan.planName}</span>
                        <span className="text-slate-500">Price</span>
                        <span className="font-semibold">{inr(resolvePlanBaseAmount(selectedPlan))} + 18% GST</span>
                        <span className="text-slate-500">Duration</span>
                        <span>{selectedPlan.durationMonths || 12} months (Expires {expiryText})</span>
                        <span className="text-slate-500">Features</span>
                        <div className="flex flex-wrap gap-1">
                          {selectedPlan.featureList && selectedPlan.featureList.length > 0 ? (
                            selectedPlan.featureList.map((f) => (
                              <span key={f} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                {f}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">Standard package features</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* 2. Customer & business */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-800">
                      2
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Customer &amp; business</h2>
                      <p className="text-xs text-slate-500">Enter GSTIN to autofill details from the GST portal</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Bill using</label>
                      <div className="flex gap-2">
                        {(['gstin', 'address'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setBillUsing(mode)}
                            className={`flex-1 rounded-full border py-1.5 text-xs font-semibold cursor-pointer ${
                              billUsing === mode
                                ? 'border-blue-600 bg-blue-50 text-blue-700'
                                : 'border-slate-300 bg-white text-slate-600'
                            }`}
                          >
                            {mode === 'gstin' ? 'GSTIN' : 'Address'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {billUsing === 'gstin' ? (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">GSTIN</label>
                        <input
                          maxLength={15}
                          value={gstin}
                          onChange={(e) => setGstin(e.target.value.toUpperCase())}
                          placeholder="15-character GSTIN"
                          className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs uppercase"
                        />
                        {gstMsg && <p className="mt-1 text-[11px] text-emerald-700">{gstMsg}</p>}
                        {gstError && <p className="mt-1 text-[11px] text-rose-600">{gstError}</p>}
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Complete address</label>
                        <input
                          value={completeAddress}
                          onChange={(e) => setCompleteAddress(e.target.value)}
                          placeholder="Full billing address"
                          className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Owner / client name *</label>
                      <input
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Full name"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Business name *</label>
                      <input
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Registered business name"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Email address *</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Mobile number *</label>
                      <input
                        maxLength={10}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit mobile number"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">City *</label>
                      <input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">PIN / ZIP code</label>
                      <input
                        maxLength={6}
                        value={zipCode}
                        onChange={(e) => setZipCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="482001"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Onboarding city</label>
                      <div className="flex gap-2">
                        {(['Jabalpur', 'Delhi'] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setOnboardingCity(c)}
                            className={`flex-1 rounded-full border py-1.5 text-xs font-semibold cursor-pointer ${
                              onboardingCity === c
                                ? 'border-blue-600 bg-blue-50 text-blue-700'
                                : 'border-slate-300 bg-white text-slate-600'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Website included</label>
                      <div className="flex gap-2">
                        {(['yes', 'no'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setWebsiteRequired(w)}
                            className={`flex-1 rounded-full border py-1.5 text-xs font-semibold cursor-pointer ${
                              websiteRequired === w
                                ? 'border-blue-600 bg-blue-50 text-blue-700'
                                : 'border-slate-300 bg-white text-slate-600'
                            }`}
                          >
                            {w === 'yes' ? 'Yes' : 'No'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Webinar client</label>
                      <div className="flex gap-2">
                        {(['YES', 'NO'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setIsWebinarClient(w)}
                            className={`flex-1 rounded-full border py-1.5 text-xs font-semibold cursor-pointer ${
                              isWebinarClient === w
                                ? 'border-blue-600 bg-blue-50 text-blue-700'
                                : 'border-slate-300 bg-white text-slate-600'
                            }`}
                          >
                            {w === 'YES' ? 'Yes' : 'No'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Service duration (months)</label>
                      <input
                        type="number"
                        min={1}
                        value={serviceMonth}
                        onChange={(e) => setServiceMonth(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    {billUsing === 'gstin' && gstAddress && (
                      <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="text-[11px] font-semibold text-slate-600">GST address (auto-fetched)</div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {(Object.keys(gstAddress) as (keyof GstAddressDetails)[]).map((field) => (
                            <div key={field}>
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5 capitalize">
                                {field}
                              </label>
                              <input
                                value={gstAddress[field]}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setGstAddress((prev) => (prev ? { ...prev, [field]: val } : prev))
                                  if (field === 'state') setGstState(val)
                                }}
                                className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">Remark (optional)</label>
                      <textarea
                        rows={2}
                        value={remark}
                        onChange={(e) => setRemark(e.target.value)}
                        placeholder="Any additional information"
                        className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                      />
                    </div>
                  </div>
                </section>

                {/* 3. Sales & lead */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-800">
                      3
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Sales &amp; lead</h2>
                      <p className="text-xs text-slate-500">Internal tracking</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Sales person</label>
                      <input
                        value={salesPersonName}
                        onChange={(e) => setSalesPersonName(e.target.value)}
                        placeholder="Name"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Lead type</label>
                      <input
                        type="text"
                        value={leadType}
                        onChange={(e) => setLeadType(e.target.value)}
                        placeholder="e.g. Hot, Warm, Cold, Inbound"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Source</label>
                      <input
                        type="text"
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                        placeholder="e.g. Website, Referral, Webinar"
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">WhatsApp group invite link</label>
                      <input
                        value={groupLink}
                        onChange={(e) => setGroupLink(e.target.value)}
                        placeholder="https://chat.whatsapp.com/..."
                        className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                    </div>
                  </div>
                </section>
              </div>

              {/* Sticky Step 1 summary */}
              <aside className="sticky top-20 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Selected plan</div>
                <div className="text-sm font-bold text-slate-900">
                  {selectedPlan?.planName || 'Loading plans...'}
                </div>
                <div className="space-y-1.5 text-xs border-t border-slate-100 pt-3">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Duration</span>
                    <span className="font-medium">{serviceMonth || 12} months</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Expires</span>
                    <span className="font-medium">{expiryText}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Base price</span>
                    <span className="font-medium">{inr(pricing.base)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">GST (18%)</span>
                    <span className="font-medium">{inr(pricing.base * 0.18)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span>Total</span>
                    <span>{inr(pricing.base * 1.18)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleContinueToPurchase}
                  className="w-full rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-black cursor-pointer"
                >
                  Continue to purchase →
                </button>
                {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}
              </aside>
            </div>
          </>
        )}

        {/* STEP 2 */}
        {step === 2 && selectedPlan && (
          <>
            <div className="mb-4">
              <h1 className="text-xl font-bold text-slate-900">Review &amp; secure checkout</h1>
              <p className="text-xs text-slate-500">
                Verify the order summary, apply a coupon and complete payment via Razorpay. Customer is registered only after payment succeeds.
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
                    <div><span className="text-slate-500">City / PIN:</span> {city} {zipCode ? `· ${zipCode}` : ''}</div>
                    <div><span className="text-slate-500">Onboarding:</span> {onboardingCity}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>Package</span>
                  </div>
                  <div className="text-xs space-y-1">
                    <div><span className="text-slate-500">Plan:</span> <strong>{selectedPlan.planName}</strong> ({serviceMonth} months · Expires {expiryText})</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Tag className="h-4 w-4 text-blue-600" />
                    <span>Coupon code</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter coupon code (from SuperAdmin Coupons)"
                      className="flex-1 h-9 rounded-lg border border-slate-300 px-3 text-xs uppercase"
                    />
                    <button
                      type="button"
                      disabled={couponLoading}
                      onClick={handleApplyCoupon}
                      className="rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-black cursor-pointer"
                    >
                      {couponLoading ? 'Checking...' : 'Apply'}
                    </button>
                  </div>
                  {couponMsg && <p className="text-xs font-medium text-emerald-700">{couponMsg}</p>}
                  {couponError && <p className="text-xs font-medium text-rose-600">{couponError}</p>}
                </div>
              </div>

              <aside className="sticky top-20 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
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
                <div className="text-xs font-bold text-slate-900">{verifiedResult.expirationDate || expiryText}</div>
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
                      <div><span className="text-slate-500">Payment Ref:</span> {verifiedResult.paymentId}</div>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3 space-y-1">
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
