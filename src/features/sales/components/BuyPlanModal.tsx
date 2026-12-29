import React, { useEffect, useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Package,
  ShoppingBag,
  Tag,
  User,
  X,
} from 'lucide-react'
import { validateCoupon, type CouponCode } from '../../../api/coupons.api'
import { fetchPlanAmounts } from '../../../api/register-business.api'
import type { PlanAmount } from '../../customers/types/register-business.types'
import {
  buyLeadPlan,
  fetchSalesPackages,
  sendBuyLeadProposal,
  type BuyLeadPlanResult,
  type FunnelItem,
  type LeadInfo,
  type SalesPackageOption,
} from '../../../api/leads.api'
import {
  generateSalesPaymentLink,
  previewSalesProposal,
  sendSalesProposal,
  sendSalesWhatsAppProposal,
  verifySalesKey,
} from '../../../api/sales-proposal.api'
import { getCurrentPhoneNumber, getSession } from '../../../app/auth/session'
import {
  PAYMENT_LINK_TTL_MS,
  formatLinkRemainingTime,
  getActiveCachedPaymentLink,
  resolveLeadPaymentLinkState,
  saveActiveCachedPaymentLink,
} from '../utils/paymentLinkCache'

function fitTemplatePreview(html: string): string {
  const responsiveStyles = `<style>
    html, body { width: 100% !important; max-width: 100% !important; min-width: 0 !important; overflow-x: hidden !important; }
    *, *::before, *::after { box-sizing: border-box !important; }
    img, video, iframe, svg { max-width: 100% !important; }
    table, pre, blockquote { max-width: 100% !important; }
    [width] { max-width: 100% !important; }
    body { overflow-wrap: anywhere !important; }
    .rise, .pop, .reveal { opacity: 1 !important; transform: none !important; animation: none !important; }
    .sticky { display: none !important; }
    :root { color-scheme: light !important; }
    body { --bg:#e9ecf7 !important; --card:#fff !important; --text:#1b1e3a !important; --muted:#5b607f !important; --line:#e0e3f1 !important; --soft:#f4f5fc !important; --tint:#eceefb !important; --hero1:#14174a !important; --hero2:#2c3294 !important; --icon:#2c3294 !important; --focus:#2c3294 !important; --ok:#17915f !important; --okbg:#e3f6ee !important; color-scheme:light !important; }
  </style>`
  return /<\/head>/i.test(html)
    ? html.replace(/<\/head>/i, `${responsiveStyles}</head>`)
    : `${responsiveStyles}${html}`
}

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
  const match = label.match(/₹\s*([\d,]+(?:\.\d{1,2})?)(?=\s|\)|$)/)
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
  const [packagesFailed, setPackagesFailed] = useState(false)
  const [showNewOnly, setShowNewOnly] = useState(false)
  const [templateMode, setTemplateMode] = useState<'existing' | 'dynamic'>('existing')
  const [dynamicPlans, setDynamicPlans] = useState<PlanAmount[]>([])
  const [dynamicPlansLoading, setDynamicPlansLoading] = useState(false)
  const [dynamicPlanId, setDynamicPlanId] = useState('')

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
  const [sendProposalEmail, setSendProposalEmail] = useState(true)
  const [sendProposalWhatsApp, setSendProposalWhatsApp] = useState(false)
  const [whatsappStatusMsg, setWhatsappStatusMsg] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(true)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<CouponCode | null>(null)
  const [couponLoading, setCouponLoading] = useState(false)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [salesDetailsOpen, setSalesDetailsOpen] = useState(false)
  const [secretKey, setSecretKey] = useState('')
  const [showSecretKey, setShowSecretKey] = useState(false)

  useEffect(() => {
    try {
      window.sessionStorage.removeItem('sales-mailer-verified-secret')
    } catch {
      // Browser storage can be unavailable.
    }
  }, [])

  const existingCached = useMemo(() => getActiveCachedPaymentLink(lead.leadId), [lead.leadId])
  const existingResolved = useMemo(() => resolveLeadPaymentLinkState(lead), [lead])

  const [showReusePrompt, setShowReusePrompt] = useState(() =>
    Boolean(!existingResolved.isPaid && existingResolved.paymentLink && !existingResolved.isExpired),
  )
  const [submitting, setSubmitting] = useState(false)
  const [sendingProposalEmail, setSendingProposalEmail] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BuyLeadPlanResult | null>(null)
  const [linkExpiresAt, setLinkExpiresAt] = useState<number | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [copied, setCopied] = useState(false)

  const hasReusableLink = Boolean(
    !existingResolved.isPaid &&
      existingResolved.paymentLink &&
      !existingResolved.isExpired &&
      (existingResolved.expiresAt === null || existingResolved.expiresAt > nowMs),
  )

  useEffect(() => {
    const activeExpiry = result ? linkExpiresAt : showReusePrompt ? existingResolved.expiresAt : null
    if (existingResolved.isPaid || !activeExpiry) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [result, linkExpiresAt, showReusePrompt, existingResolved.expiresAt, existingResolved.isPaid])

  useEffect(() => {
    let active = true
    fetchSalesPackages()
      .then((list) => {
        if (!active) return
        setPackages(list)
      })
      .catch(() => { if (active) setPackagesFailed(true) })
      .finally(() => {
        if (active) setPackagesLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (templateMode !== 'dynamic' || dynamicPlans.length > 0) return
    let active = true
    setDynamicPlansLoading(true)
    fetchPlanAmounts()
      .then((plans) => {
        if (!active) return
        const available = plans.filter((plan) => plan.enabled && ((Number(plan.amount) || 0) + (Number(plan.additionalAmount) || 0) > 0))
        setDynamicPlans(available)
        setDynamicPlanId((current) => current || available[0]?.planTypeId || '')
      })
      .catch(() => { if (active) setDynamicPlans([]) })
      .finally(() => { if (active) setDynamicPlansLoading(false) })
    return () => { active = false }
  }, [templateMode, dynamicPlans.length])

  const visiblePackages = useMemo(
    () =>
      showNewOnly
        ? packages.filter((p) => NEW_GMB_PLAN_KEYS.has(p.key))
        : packages.filter((p) => !NEW_GMB_PLAN_KEYS.has(p.key)),
    [packages, showNewOnly],
  )

  const selectedPackage = visiblePackages.find((p) => p.key === packageKey) ?? visiblePackages[0]
  const selectedDynamicPlan = dynamicPlans.find((plan) => plan.planTypeId === dynamicPlanId)
  const dynamicPlanBase = selectedDynamicPlan
    ? (Number(selectedDynamicPlan.amount) || 0) + (Number(selectedDynamicPlan.additionalAmount) || 0)
    : 0
  const dynamicPlanPrice = dynamicPlanBase > 0 ? Math.round(dynamicPlanBase * 1.18) : 0
  const selectedPrice = templateMode === 'dynamic'
    ? dynamicPlanPrice > 0 ? String(dynamicPlanPrice) : null
    : parseSuggestedAmountFromLabel(selectedPackage?.label ?? '')
  const baseAmount = selectedPrice ? Number(selectedPrice) : 0
  const selectedPackageLabel = templateMode === 'dynamic'
    ? selectedDynamicPlan?.planName ?? ''
    : selectedPackage?.label ?? ''
  const hasSelectedPackage = templateMode === 'dynamic' ? Boolean(selectedDynamicPlan) : Boolean(selectedPackage)
  const discountAmount =
    appliedCoupon && baseAmount > 0
      ? Math.round((baseAmount * appliedCoupon.discountPercent) / 100)
      : 0
  const finalAmount = Math.max(0, baseAmount - discountAmount)

  const handleApplyCoupon = async () => {
    const trimmed = couponInput.trim().toUpperCase()
    if (!trimmed) {
      setCouponError('Enter a coupon code.')
      return
    }
    setCouponLoading(true)
    setCouponError(null)
    try {
      const coupon = await validateCoupon(trimmed)
      setAppliedCoupon(coupon)
      setCouponInput(coupon.code)
    } catch (err: unknown) {
      setAppliedCoupon(null)
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.')
    } finally {
      setCouponLoading(false)
    }
  }

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null)
    setCouponInput('')
    setCouponError(null)
  }

  const handlePreviewTemplate = async () => {
    if (!hasSelectedPackage) return
    setPreviewOpen(true)
    setPreviewLoading(true)
    setPreviewError(null)
    setPreviewHtml(null)
    try {
      const html = await previewSalesProposal({
        packageKey: templateMode === 'dynamic' ? 'DYNAMIC' : selectedPackage?.key ?? '',
        dynamicPlanId: templateMode === 'dynamic' ? selectedDynamicPlan?.planTypeId : undefined,
        couponCode: templateMode === 'dynamic' ? appliedCoupon?.code : undefined,
        ownerName: ownerName.trim(),
        businessName: businessName.trim() || ownerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: normalizeTenDigitPhone(customerPhone),
        salesName: salesName.trim(),
        salesEmail: ccEmail.trim() || salesEmail.trim() || undefined,
        salesPhone: salesPhone.trim(),
        ccType,
        amount: baseAmount > 0 ? baseAmount : null,
        paymentLink: templateMode === 'dynamic' ? undefined : existingResolved.paymentLink || undefined,
      })
      setPreviewHtml(html)
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : 'Failed to load template preview')
    } finally {
      setPreviewLoading(false)
    }
  }

  useEffect(() => {
    if (packagesLoading || !hasSelectedPackage) return
    void handlePreviewTemplate()
    // Refresh when packages load or the selected plan changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packagesLoading, hasSelectedPackage, templateMode, selectedPackage?.key, selectedDynamicPlan?.planTypeId, templateMode === 'dynamic' ? appliedCoupon?.code : undefined])

  const handlePlanFilterChange = (newOnly: boolean) => {
    setShowNewOnly(newOnly)
    const nextList = newOnly
      ? packages.filter((p) => NEW_GMB_PLAN_KEYS.has(p.key))
      : packages.filter((p) => !NEW_GMB_PLAN_KEYS.has(p.key))
    if (nextList.length > 0 && !nextList.some((p) => p.key === packageKey)) {
      const first = nextList[0]
      setPackageKey(first.key)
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

    if (!hasSelectedPackage) {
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
    if (!selectedPrice || baseAmount <= 0) {
      setError('The selected package has no valid price. Select another package.')
      return
    }
    if (finalAmount < MIN_LINK_AMOUNT || finalAmount > MAX_LINK_AMOUNT) {
      setError(`Final amount after discount must be between ₹${MIN_LINK_AMOUNT} and ₹${MAX_LINK_AMOUNT.toLocaleString('en-IN')}.`)
      return
    }
    const numericAmount = finalAmount
    const trimmedSecretKey = secretKey.trim()
    if (!trimmedSecretKey) {
      setError('Sales secret key is required.')
      return
    }

    setSecretKey('')
    setShowSecretKey(false)
    setSubmitting(true)
    try {
      const proposalPayload = {
        packageKey: templateMode === 'dynamic' ? 'DYNAMIC' : selectedPackage?.key ?? '',
        dynamicPlanId: templateMode === 'dynamic' ? selectedDynamicPlan?.planTypeId : undefined,
        couponCode: templateMode === 'dynamic' ? appliedCoupon?.code : undefined,
        ownerName: ownerName.trim(),
        businessName: businessName.trim() || ownerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: cleanCustomerPhone,
        salesName: salesName.trim(),
        salesEmail: ccEmail.trim() || salesEmail.trim() || undefined,
        salesPhone: salesPhone.trim(),
        ccType,
        amount: numericAmount,
        secretKey: trimmedSecretKey,
      }

      let res: BuyLeadPlanResult
      if (templateMode === 'dynamic') {
        res = await buyLeadPlan({
          ...proposalPayload,
          leadId: lead.leadId,
          funnelType: funnelType.trim(),
          leadType: leadType.trim(),
          salesEmail: salesEmail.trim() || undefined,
          ccEmail: ccEmail.trim() || undefined,
          sendProposalEmail: false,
        })
      } else {
        await verifySalesKey(trimmedSecretKey)
        const paymentLink = await generateSalesPaymentLink(proposalPayload)
        res = {
          paymentLink,
          leadId: lead.leadId,
          packageKey: proposalPayload.packageKey,
          packageLabel: selectedPackageLabel,
          amount: numericAmount,
          emailSent: false,
        }
        if (sendProposalEmail) {
          try {
            res.emailMessage = await sendSalesProposal({ ...proposalPayload, paymentLink })
            res.emailSent = true
          } catch (emailErr: unknown) {
            res.emailMessage = emailErr instanceof Error ? emailErr.message : 'Failed to send proposal email'
          }
        }
      }

      const expiresAt = Date.now() + PAYMENT_LINK_TTL_MS
      saveActiveCachedPaymentLink(lead.leadId, {
        paymentLink: res.paymentLink,
        expiresAt,
        amount: res.amount,
        packageKey: res.packageKey,
        packageLabel: res.packageLabel,
      })
      setLinkExpiresAt(expiresAt)
      setNowMs(Date.now())
      setResult(res)
      setWhatsappStatusMsg(null)
      if (res.packageKey === 'DYNAMIC' && sendProposalEmail) {
        void handleSendDynamicProposal(res)
      }
      if (sendProposalWhatsApp && res.paymentLink) {
        try {
          const waMsg = await sendSalesWhatsAppProposal({
            ownerName: ownerName.trim(),
            customerPhone: cleanCustomerPhone,
            packageKey: res.packageLabel || res.packageKey || 'MBG Card Plan',
            amount: res.amount ?? numericAmount,
            paymentLink: res.paymentLink,
            secretKey: trimmedSecretKey,
          })
          setWhatsappStatusMsg(waMsg)
        } catch (waErr: unknown) {
          setWhatsappStatusMsg(waErr instanceof Error ? waErr.message : 'Failed to queue WhatsApp payment link')
        }
      }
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
        paymentLinkExpire: new Date(expiresAt).toISOString(),
      })
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate Buy Plan payment link.'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleSendDynamicProposal = async (linkResult: BuyLeadPlanResult) => {
    setSendingProposalEmail(true)
    let emailSent = false
    let emailMessage: string
    try {
      emailMessage = await sendBuyLeadProposal(linkResult.leadId, {
        paymentLink: linkResult.paymentLink,
        salesName: salesName.trim(),
        salesEmail: ccEmail.trim() || salesEmail.trim() || undefined,
        salesPhone: salesPhone.trim(),
        ccType,
      })
      emailSent = true
    } catch (err: unknown) {
      emailMessage = err instanceof Error ? err.message : 'Failed to send the package template.'
    } finally {
      setSendingProposalEmail(false)
    }
    setResult((current) => current?.paymentLink === linkResult.paymentLink
      ? { ...current, emailSent, emailMessage }
      : current)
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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[96vw] 2xl:max-w-[1700px] overflow-hidden border border-slate-100 flex h-[92vh] max-h-[92vh] flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">Buy Plan — Generate Payment Link</h2>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                {businessName || ownerName || 'Lead'} · Payable in INR (₹)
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

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          <div className={`min-h-0 min-w-0 flex-1 overflow-y-auto p-6 space-y-5 ${previewOpen ? 'w-full lg:w-1/2 lg:flex-none' : 'w-full'}`}>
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
                {result.packageKey !== 'DYNAMIC' && sendProposalEmail && result.emailSent && (
                  <p className="text-xs text-emerald-700">
                    Proposal email sent ({result.emailMessage || 'delivered'}).
                  </p>
                )}
                {whatsappStatusMsg && (
                  <p className="text-xs text-emerald-700">
                    WhatsApp: {whatsappStatusMsg}
                  </p>
                )}
              </div>

              {result.packageKey !== 'DYNAMIC' && sendProposalEmail && !result.emailSent && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                  Payment link created, but the HTML proposal email was <strong>not</strong> sent:{' '}
                  {result.emailMessage || 'check mail settings or server logs'}.
                </div>
              )}

              {result.packageKey === 'DYNAMIC' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Mail className="w-4 h-4" />
                    <span>Package template email</span>
                  </div>
                  <p role="status" className={result.emailSent ? 'text-xs text-emerald-700' : 'text-xs text-slate-700'}>
                    {sendingProposalEmail ? 'Sending the package template...' : result.emailMessage}
                  </p>
                  {!result.emailSent && (
                    <button
                      type="button"
                      onClick={() => void handleSendDynamicProposal(result)}
                      disabled={sendingProposalEmail}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {sendingProposalEmail ? 'Sending...' : result.emailMessage ? 'Retry Package Email' : 'Send Package Template'}
                    </button>
                  )}
                </div>
              )}

              {!existingResolved.isPaid && linkExpiresAt && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Link expires in:{' '}
                      <span className="font-mono">
                        {formatLinkRemainingTime(linkExpiresAt - nowMs)}
                      </span>
                    </span>
                  </div>
                  <span className="text-[11px] text-amber-700">
                    Valid until {new Date(linkExpiresAt).toLocaleString('en-IN')}
                  </span>
                </div>
              )}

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
                  disabled={sendingProposalEmail}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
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
              {showReusePrompt && hasReusableLink && existingResolved.paymentLink && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Active Payment Link Already Exists</span>
                    </div>
                    {existingResolved.expiresAt && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[11px] font-semibold">
                        Expires in {formatLinkRemainingTime(existingResolved.expiresAt - nowMs)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-amber-800 break-all">
                    Previous link:{' '}
                    <a
                      href={existingResolved.paymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono underline"
                    >
                      {existingResolved.paymentLink}
                    </a>
                    {existingCached?.amount ? ` · ₹${existingCached.amount.toLocaleString('en-IN')}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const prevLink = existingResolved.paymentLink!
                        const prevExpiresAt = existingResolved.expiresAt ?? Date.now() + PAYMENT_LINK_TTL_MS
                        const reusedRes: BuyLeadPlanResult = {
                          paymentLink: prevLink,
                          leadId: lead.leadId,
                          packageKey: existingCached?.packageKey || (templateMode === 'dynamic' ? 'DYNAMIC' : selectedPackage?.key) || '',
                          packageLabel:
                            existingCached?.packageLabel ||
                            lead.packageDescription ||
                            selectedPackageLabel || '',
                          amount:
                            existingCached?.amount ||
                            Number(parseSuggestedAmountFromLabel(lead.packageDescription || '') || 0),
                          emailSent: false,
                        }
                        setLinkExpiresAt(prevExpiresAt)
                        setResult(reusedRes)
                        try {
                          await navigator.clipboard.writeText(prevLink)
                          setCopied(true)
                        } catch {
                          // ignore clipboard errors
                        }
                        onSuccess(reusedRes, {
                          paymentLink: prevLink,
                          paymentLinkExpire: new Date(prevExpiresAt).toISOString(),
                        })
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white cursor-pointer"
                    >
                      Reuse Previous Link
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReusePrompt(false)}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/50 text-xs font-semibold text-amber-900 cursor-pointer"
                    >
                      Generate New Link
                    </button>
                  </div>
                </div>
              )}

              {/* Package Selection */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Package className="w-4 h-4 text-emerald-600" />
                    <span>Select Package *</span>
                  </div>
                  <div className={templateMode === 'existing' ? 'flex gap-1.5' : 'hidden'}>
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
                      New GMB Plans ({packages.filter((p) => NEW_GMB_PLAN_KEYS.has(p.key)).length})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => { setTemplateMode('existing'); setPreviewOpen(true) }} className={`rounded-lg px-3 py-2 text-xs font-semibold ${templateMode === 'existing' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>
                    Existing templates
                  </button>
                  <button type="button" onClick={() => { setTemplateMode('dynamic'); setShowReusePrompt(false); setPreviewOpen(true) }} className={`rounded-lg px-3 py-2 text-xs font-semibold ${templateMode === 'dynamic' ? 'bg-blue-600 text-white' : 'border border-blue-200 bg-blue-50 text-blue-700'}`}>
                    Dynamic package template
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  {templateMode === 'existing' ? (
                    <div>
                      <label className={labelClass} htmlFor="buy-plan-package">Package (/sales catalog) *</label>
                      <select id="buy-plan-package" className={inputClass} value={selectedPackage?.key ?? ''} disabled={packagesLoading} onChange={(e) => setPackageKey(e.target.value)}>
                        {visiblePackages.length === 0 && <option value="">{packagesLoading ? 'Loading plans...' : 'No plans to choose'}</option>}
                        {visiblePackages.map((pkg) => <option key={pkg.key} value={pkg.key}>{pkg.label}</option>)}
                      </select>
                      {packagesFailed && <p role="alert" className="mt-1 text-[11px] text-rose-600">The plans could not be loaded. Close this window and open it again.</p>}
                    </div>
                  ) : (
                    <div>
                      <label className={labelClass} htmlFor="buy-plan-dynamic-package">Admin package (features &amp; duration) *</label>
                      <select id="buy-plan-dynamic-package" className={inputClass} value={dynamicPlanId} disabled={dynamicPlansLoading || dynamicPlans.length === 0} onChange={(e) => setDynamicPlanId(e.target.value)}>
                        {dynamicPlansLoading && <option value="">Loading packages...</option>}
                        {!dynamicPlansLoading && dynamicPlans.length === 0 && <option value="">No priced packages available</option>}
                        {dynamicPlans.map((plan) => <option key={plan.planTypeId} value={plan.planTypeId}>{plan.planName}</option>)}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className={labelClass} htmlFor="buy-plan-coupon">
                      Apply Coupon (optional)
                    </label>
                    <div className="flex gap-1.5">
                      <div className="relative flex-1">
                        <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="buy-plan-coupon"
                          type="text"
                          className={`${inputClass} pl-8 uppercase`}
                          value={couponInput}
                          disabled={Boolean(appliedCoupon) || couponLoading || submitting}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase())
                            if (couponError) setCouponError(null)
                          }}
                          placeholder="Enter coupon code"
                        />
                      </div>
                      {appliedCoupon ? (
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          disabled={submitting}
                          className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer shrink-0"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          disabled={couponLoading || submitting || !couponInput.trim()}
                          className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {couponLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Apply</span>
                        </button>
                      )}
                    </div>
                    {couponError && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">{couponError}</p>
                    )}
                    {appliedCoupon && (
                      <p className="mt-1 text-[11px] font-medium text-emerald-700">
                        Applied <strong>{appliedCoupon.code}</strong> ({appliedCoupon.name}) — {appliedCoupon.discountPercent}% off
                      </p>
                    )}
                  </div>
                </div>

                {baseAmount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-600">
                      <span>
                        Package Price{templateMode === 'dynamic' ? ' (GST included)' : ''}: <strong className="text-slate-900">₹{baseAmount.toLocaleString('en-IN')}</strong>
                      </span>
                      {appliedCoupon && (
                        <span className="text-emerald-700">
                          Discount ({appliedCoupon.discountPercent}%): <strong>-₹{discountAmount.toLocaleString('en-IN')}</strong>
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-slate-900">
                      Payable: <span className="text-emerald-700">₹{finalAmount.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Customer & Lead Details */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <User className="w-4 h-4 text-blue-600" />
                    <span>Customer &amp; Lead Details (Auto-filled from Lead)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handlePreviewTemplate}
                    disabled={!hasSelectedPackage || previewLoading}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {previewLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>Refresh Preview</span>
                  </button>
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

              {/* Sales Person & CC Details (Collapsible to keep UI clean) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSalesDetailsOpen((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CreditCard className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">Sales &amp; CC Details</span>
                    <span className="text-[11px] text-slate-500 truncate">
                      ({salesName || 'Sales'}{ccEmail ? ` · ${ccType.toUpperCase()}: ${ccEmail}` : ''})
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      salesDetailsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {salesDetailsOpen && (
                  <div className="p-4 pt-2 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white">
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
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                  <span>Sales Secret Key *</span>
                </div>
                <div className="relative">
                  <input
                    type={showSecretKey ? 'text' : 'password'}
                    className={`${inputClass} pr-9`}
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    placeholder="Enter /sales secret key"
                    autoComplete="off"
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showSecretKey ? 'Hide secret key' : 'Show secret key'}
                  >
                    {showSecretKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Enter the sales secret key each time you generate a payment link.
                </p>
              </div>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendProposalEmail}
                  onChange={(e) => setSendProposalEmail(e.target.checked)}
                  disabled={submitting}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Also email the package proposal with this payment link to the customer</span>
              </label>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendProposalWhatsApp}
                  onChange={(e) => setSendProposalWhatsApp(e.target.checked)}
                  disabled={submitting}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Also send proposal &amp; payment link on WhatsApp to the customer</span>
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

        {previewOpen && (
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-slate-200 bg-white lg:w-1/2 lg:flex-none lg:border-l lg:border-t-0"
        >
          <div
            className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-white"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-slate-800 to-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
<div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    Template Preview{selectedPackageLabel ? ` — ${selectedPackageLabel}` : ''}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    Email preview for {ownerName || 'Customer'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {previewLoading && (
                <div className="flex h-full min-h-[380px] items-center justify-center gap-2 text-xs font-medium text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Loading template preview...</span>
                </div>
              )}
              {!previewLoading && previewError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {previewError}
                </div>
              )}
              {!previewLoading && !previewError && !previewHtml && (
                <div className="flex h-80 items-center justify-center text-xs text-slate-500">
                  Select a package to load its template preview.
                </div>
              )}
              {!previewLoading && previewHtml && (
                <iframe
                  title="Sales Proposal Template Preview"
                  srcDoc={fitTemplatePreview(previewHtml)}
                  sandbox="allow-same-origin"
                  className="w-full h-full min-h-[460px] rounded-xl border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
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
