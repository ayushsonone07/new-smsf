import React, { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Mail,
  Package,
  ShoppingBag,
  User,
  X,
} from 'lucide-react'
import {
  buyLeadPlan,
  fetchSalesPackages,
  type BuyLeadPlanResult,
  type FunnelItem,
  type LeadInfo,
  type SalesPackageOption,
} from '../../../api/leads.api'
import { getCurrentPhoneNumber, getSession } from '../../../app/auth/session'

interface BuyPlanModalProps {
  isOpen: boolean
  onClose: () => void
  lead: LeadInfo | null
  funnels?: FunnelItem[]
  leadTypeOptions?: string[]
  onSuccess: (result: BuyLeadPlanResult, updatedLead: Partial<LeadInfo>) => void
}

const NEW_GMB_PLAN_KEYS = new Set([
  'FULL_MBG_COMBO',
  'GMB_AUTO_POSTING',
  'WEBSITE_LOCAL_SEO_LANDING_PAGES',
  'PLATINUM_WEBSITE_FULL_GMB',
  'REVIEW_MANAGEMENT',
])

const MIN_LINK_AMOUNT = 100
const MAX_LINK_AMOUNT = 500_000

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
const isTenDigitPhone = (v: string) => /^[6-9]\d{9}$/.test(v.trim())

/** Extracts the default rupee price from labels like "Monthly Plan (₹6,900)" if present. */
function parseSuggestedAmountFromLabel(label: string): string {
  const match = label.match(/₹\s*([\d,]+)/)
  if (!match) return ''
  const digits = match[1].replace(/,/g, '')
  const num = Number(digits)
  return Number.isFinite(num) && num >= MIN_LINK_AMOUNT && num <= MAX_LINK_AMOUNT
    ? String(num)
    : ''
}

function normalizeTenDigitPhone(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '')
  if (digits.length >= 10) {
    return digits.slice(-10)
  }
  return digits
}

interface BuyPlanModalContentProps {
  onClose: () => void
  lead: LeadInfo
  funnels: FunnelItem[]
  leadTypeOptions: string[]
  onSuccess: (result: BuyLeadPlanResult, updatedLead: Partial<LeadInfo>) => void
}

const BuyPlanModalContent: React.FC<BuyPlanModalContentProps> = ({
  onClose,
  lead,
  funnels,
  leadTypeOptions,
  onSuccess,
}) => {
  const initialSession = useMemo(() => {
    const session = getSession()
    const user = session?.user
    const sessionEmail = (user?.email || '').trim()
    const sessionName = (user?.name || user?.username || '').trim()
    const sessionPhone = normalizeTenDigitPhone(getCurrentPhoneNumber())
    const assigned = (lead.assginedUser || '').trim()
    const resolvedSalesEmail = sessionEmail || (assigned.includes('@') ? assigned : '')
    return {
      salesName: sessionName || (resolvedSalesEmail ? resolvedSalesEmail.split('@')[0] : ''),
      salesEmail: resolvedSalesEmail,
      salesPhone: sessionPhone,
    }
  }, [lead.assginedUser])

  const [packages, setPackages] = useState<SalesPackageOption[]>([])
  const [packagesLoading, setPackagesLoading] = useState(true)
  const [showNewOnly, setShowNewOnly] = useState(false)

  const [packageKey, setPackageKey] = useState('FIFTEEN_MONTH54')
  const [ownerName, setOwnerName] = useState(() => (lead.ownerName || lead.businessName || '').trim())
  const [businessName, setBusinessName] = useState(() => (lead.businessName || '').trim())
  const [customerEmail, setCustomerEmail] = useState(() =>
    lead.businessEmail && lead.businessEmail.includes('@') ? lead.businessEmail.trim() : '',
  )
  const [customerPhone, setCustomerPhone] = useState(() => normalizeTenDigitPhone(lead.contact))
  const [funnelType, setFunnelType] = useState(() => (lead.funnelType || '').trim())
  const [leadType, setLeadType] = useState(() => (lead.leadType || '').trim())
  const [salesName, setSalesName] = useState(initialSession.salesName)
  const [salesEmail, setSalesEmail] = useState(initialSession.salesEmail)
  const [salesPhone, setSalesPhone] = useState(initialSession.salesPhone)
  const [ccEmail, setCcEmail] = useState(initialSession.salesEmail)
  const [ccType, setCcType] = useState<'cc' | 'bcc'>('cc')
  const [amount, setAmount] = useState('')
  const [amountEditedManually, setAmountEditedManually] = useState(false)
  const [sendProposalEmail, setSendProposalEmail] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BuyLeadPlanResult | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    fetchSalesPackages()
      .then((list) => {
        if (!active) return
        setPackages(list)
        const defaultPkg = list.find((p) => p.key === 'FIFTEEN_MONTH54') || list[0]
        if (defaultPkg) {
          const suggested = parseSuggestedAmountFromLabel(defaultPkg.label)
          if (suggested) setAmount((prev) => prev || suggested)
        }
      })
      .finally(() => {
        if (active) setPackagesLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const visiblePackages = useMemo(
    () =>
      showNewOnly
        ? packages.filter((p) => NEW_GMB_PLAN_KEYS.has(p.key))
        : packages.filter((p) => !NEW_GMB_PLAN_KEYS.has(p.key)),
    [packages, showNewOnly],
  )

  const effectivePackageKey = visiblePackages.some((p) => p.key === packageKey)
    ? packageKey
    : (visiblePackages[0]?.key ?? packageKey)

  const handlePackageChange = (nextKey: string) => {
    setPackageKey(nextKey)
    if (!amountEditedManually) {
      const selected = packages.find((p) => p.key === nextKey)
      if (selected) {
        const suggested = parseSuggestedAmountFromLabel(selected.label)
        if (suggested) setAmount(suggested)
      }
    }
  }

  const handlePlanFilterChange = (newOnly: boolean) => {
    setShowNewOnly(newOnly)
    const nextList = newOnly
      ? packages.filter((p) => NEW_GMB_PLAN_KEYS.has(p.key))
      : packages.filter((p) => !NEW_GMB_PLAN_KEYS.has(p.key))
    if (nextList.length > 0 && !nextList.some((p) => p.key === packageKey)) {
      const first = nextList[0]
      setPackageKey(first.key)
      if (!amountEditedManually) {
        const suggested = parseSuggestedAmountFromLabel(first.label)
        if (suggested) setAmount(suggested)
      }
    }
  }

  const funnelOptions = useMemo(() => {
    const names = funnels
      .map((f) => (f.funnelName || f.funnelType || '').trim())
      .filter(Boolean)
    if (funnelType && !names.includes(funnelType)) names.unshift(funnelType)
    return Array.from(new Set(names))
  }, [funnels, funnelType])

  const mergedLeadTypeOptions = useMemo(() => {
    const list = [...leadTypeOptions]
    if (leadType && !list.includes(leadType)) list.unshift(leadType)
    return Array.from(new Set(list))
  }, [leadTypeOptions, leadType])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!effectivePackageKey) {
      setError('Please select a package.')
      return
    }
    if (!ownerName.trim()) {
      setError('Customer name is required.')
      return
    }
    if (!isEmail(customerEmail)) {
      setError('A valid customer email is required.')
      return
    }
    const cleanCustomerPhone = normalizeTenDigitPhone(customerPhone)
    if (!isTenDigitPhone(cleanCustomerPhone)) {
      setError('A valid 10-digit customer contact number is required.')
      return
    }
    if (!salesName.trim()) {
      setError('Sales person name is required.')
      return
    }
    if (salesEmail.trim() && !isEmail(salesEmail)) {
      setError('Sales person email is invalid.')
      return
    }
    if (ccEmail.trim() && !isEmail(ccEmail)) {
      setError('CC email is invalid.')
      return
    }
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim())) {
      setError('Enter a valid amount in rupees.')
      return
    }
    const numericAmount = Number(amount.trim())
    if (numericAmount < MIN_LINK_AMOUNT || numericAmount > MAX_LINK_AMOUNT) {
      setError(
        `Amount must be between ₹${MIN_LINK_AMOUNT} and ₹${MAX_LINK_AMOUNT.toLocaleString('en-IN')}.`,
      )
      return
    }

    setSubmitting(true)
    try {
      const res = await buyLeadPlan({
        leadId: lead.leadId,
        packageKey: effectivePackageKey,
        ownerName: ownerName.trim(),
        businessName: businessName.trim() || ownerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: cleanCustomerPhone,
        funnelType: funnelType.trim() || undefined,
        leadType: leadType.trim() || undefined,
        salesName: salesName.trim(),
        salesEmail: salesEmail.trim() || undefined,
        salesPhone: salesPhone.trim() || undefined,
        ccEmail: ccEmail.trim() || undefined,
        ccType,
        amount: numericAmount,
        sendProposalEmail,
      })

      setResult(res)
      try {
        await navigator.clipboard.writeText(res.paymentLink)
        setCopied(true)
      } catch {
        // clipboard may be blocked in non-HTTPS contexts
      }

      onSuccess(res, {
        ownerName: ownerName.trim(),
        businessName: businessName.trim() || lead.businessName,
        businessEmail: customerEmail.trim(),
        contact: cleanCustomerPhone,
        funnelType: funnelType.trim() || lead.funnelType,
        leadType: leadType.trim() || lead.leadType,
        packageDescription: res.packageLabel || lead.packageDescription,
        paymentLink: res.paymentLink,
      })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate Buy Plan payment link.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopy = async () => {
    if (!result?.paymentLink) return
    try {
      await navigator.clipboard.writeText(result.paymentLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  const inputClass =
    'w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
  const labelClass = 'block text-[11px] font-semibold text-slate-600 mb-1'

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">Buy Plan — Generate Payment Link</h2>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                Auto-filled from lead &amp; your sales login · Amount in INR (₹)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {result ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <Check className="w-4 h-4" />
                  <span>Payment Link Generated</span>
                </div>
                <p className="text-xs text-emerald-700">
                  Package: <strong>{result.packageLabel}</strong> · Amount:{' '}
                  <strong>₹{result.amount.toLocaleString('en-IN')}</strong>
                </p>
                {sendProposalEmail && (
                  <p className="text-xs text-emerald-700">
                    {result.emailSent
                      ? `Proposal email sent (${result.emailMessage || 'delivered'}).`
                      : `Link created, but proposal email was not sent (${result.emailMessage || 'check mail settings'}).`}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass}>Razorpay Payment Link</label>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={result.paymentLink}
                    className={`${inputClass} bg-slate-50 font-mono`}
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={result.paymentLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Edit &amp; Regenerate
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Package Selection */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Package className="w-4 h-4 text-emerald-600" />
                    <span>Select Package *</span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePlanFilterChange(false)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                        !showNewOnly
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      All Plans ({packages.filter((p) => !NEW_GMB_PLAN_KEYS.has(p.key)).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlanFilterChange(true)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                        showNewOnly
                          ? 'bg-blue-600 text-white'
                          : 'border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      New GMB Plans (5)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Package (/sales catalog) *</label>
                    <select
                      className={inputClass}
                      value={effectivePackageKey}
                      disabled={packagesLoading}
                      onChange={(e) => handlePackageChange(e.target.value)}
                    >
                      {visiblePackages.map((pkg) => (
                        <option key={pkg.key} value={pkg.key}>
                          {pkg.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Amount (₹ Rupees) *</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      className={inputClass}
                      value={amount}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v === '' || /^\d{0,6}(\.\d{0,2})?$/.test(v)) {
                          setAmount(v)
                          setAmountEditedManually(true)
                        }
                      }}
                      placeholder="e.g. 17700"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Customer & Lead Details */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <User className="w-4 h-4 text-blue-600" />
                  <span>Customer &amp; Lead Details (Auto-filled from Lead)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Customer Name *</label>
                    <input
                      type="text"
                      className={inputClass}
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Customer / Owner name"
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Business Name</label>
                    <input
                      type="text"
                      className={inputClass}
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Business name (defaults to customer name)"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Customer Email *</label>
                    <input
                      type="email"
                      className={inputClass}
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="customer@example.com"
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Customer Contact (10 digits) *</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      className={inputClass}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Funnel Type</label>
                    <input
                      type="text"
                      list="buy-plan-funnel-options"
                      className={inputClass}
                      value={funnelType}
                      onChange={(e) => setFunnelType(e.target.value)}
                      placeholder="e.g. Meta Ads"
                    />
                    <datalist id="buy-plan-funnel-options">
                      {funnelOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className={labelClass}>Lead Type</label>
                    <input
                      type="text"
                      list="buy-plan-lead-type-options"
                      className={inputClass}
                      value={leadType}
                      onChange={(e) => setLeadType(e.target.value)}
                      placeholder="e.g. Inbound"
                    />
                    <datalist id="buy-plan-lead-type-options">
                      {mergedLeadTypeOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              {/* Sales Person & CC Details */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                  <span>Sales Person Details (Auto-filled from Login)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Sales Person Name *</label>
                    <input
                      type="text"
                      className={inputClass}
                      value={salesName}
                      onChange={(e) => setSalesName(e.target.value)}
                      placeholder="Sales person name"
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Sales Person Email</label>
                    <input
                      type="email"
                      className={inputClass}
                      value={salesEmail}
                      onChange={(e) => setSalesEmail(e.target.value)}
                      placeholder="you@mbgcard.com"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Sales Person Contact</label>
                    <input
                      type="tel"
                      className={inputClass}
                      value={salesPhone}
                      onChange={(e) => setSalesPhone(e.target.value)}
                      placeholder="Your contact number"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className={labelClass}>CC Email</label>
                      <input
                        type="email"
                        className={inputClass}
                        value={ccEmail}
                        onChange={(e) => setCcEmail(e.target.value)}
                        placeholder="cc@mbgcard.com"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Type</label>
                      <select
                        className={inputClass}
                        value={ccType}
                        onChange={(e) => setCcType(e.target.value as 'cc' | 'bcc')}
                      >
                        <option value="cc">CC</option>
                        <option value="bcc">BCC</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendProposalEmail}
                  onChange={(e) => setSendProposalEmail(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Also email the package proposal with this payment link to the customer</span>
              </label>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{submitting ? 'Generating Link...' : 'Generate Payment Link'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export const BuyPlanModal: React.FC<BuyPlanModalProps> = ({
  isOpen,
  onClose,
  lead,
  funnels = [],
  leadTypeOptions = ['Webinar 999', 'Direct', 'Inbound', 'Referral', 'Campaign'],
  onSuccess,
}) => {
  if (!isOpen || !lead) return null
  return (
    <BuyPlanModalContent
      key={lead.leadId}
      onClose={onClose}
      lead={lead}
      funnels={funnels}
      leadTypeOptions={leadTypeOptions}
      onSuccess={onSuccess}
    />
  )
}
