import React, { useEffect, useState } from 'react'
import {
  fetchCustomerBillingDetails,
  saveCustomerBillingDetails,
  uploadBillingScreenshot,
  type CustomerBillingDetails,
} from './api/customer-features.api'
import { useCustomerSession } from '../../features/customers/hooks/useCustomerSession'
import { readBillingLink } from './billingLink'
import {
  FileText,
  Download,
  Eye,
  CheckCircle,
  AlertCircle,
  Save,
  Upload,
  X,
  Loader2,
  RefreshCw,
  ExternalLink,
  Receipt,
} from 'lucide-react'

function formatMoney(amount?: number | string | null): string {
  if (amount === undefined || amount === null || amount === '') return '₹0'
  const num = typeof amount === 'number' ? amount : parseFloat(String(amount).replace(/[^0-9.-]+/g, ''))
  if (isNaN(num)) return '₹0'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num)
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return 'N/A'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return dateStr
  }
}

function getInvoiceStatusBadge(status?: string) {
  const s = (status || '').toUpperCase()
  if (s === 'PAID') {
    return { bg: '#e6f4f7', text: '#0e7490', border: '#a5d8e3', label: 'Paid' }
  }
  if (s === 'OVERDUE') {
    return { bg: '#eef0fd', text: '#4338ca', border: '#c7cbf6', label: 'Overdue' }
  }
  return { bg: '#eef4ff', text: '#3b82f6', border: '#c7dbfd', label: 'Due' }
}

function getDownloadableBillUrl(value: unknown): string {
  if (typeof value !== 'string') return ''

  const candidate = value.trim()
  if (!candidate || ['null', 'undefined', 'n/a'].includes(candidate.toLowerCase())) return ''

  try {
    const url = new URL(candidate)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : ''
  } catch {
    return ''
  }
}

export function CustomerBillingView() {
  const { session } = useCustomerSession()
  // Opened from the billing email: the link names the business, and the customer may not be logged in.
  const [billingLink] = useState(() =>
    typeof window === 'undefined' ? null : readBillingLink(window.location.search),
  )
  const [details, setDetails] = useState<CustomerBillingDetails | null>(null)
  const [loading, setLoading] = useState(true)
  // The email asks for GST details, so open that tab straight away.
  const [activeTab, setActiveTab] = useState<'invoices' | 'details'>(billingLink ? 'details' : 'invoices')

  // Form State
  const [billingAddress, setBillingAddress] = useState('')
  const [hasGst, setHasGst] = useState<'yes' | 'no'>('no')
  const [gstNumber, setGstNumber] = useState('')
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingSS, setIsUploadingSS] = useState(false)

  // Preview Bill Modal
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewBillUrl, setPreviewBillUrl] = useState('')
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 3500)
  }

  const loadData = async () => {
    if (!billingLink && !session?.email && !session?.customerId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = billingLink
        ? await fetchCustomerBillingDetails(billingLink.contact || '', billingLink.customerId, billingLink.linkToken)
        : await fetchCustomerBillingDetails(session?.email || session?.username || '', Number(session?.customerId) || undefined)
      setDetails(res)
      setBillingAddress(res.billingAddress || '')
      const gst = res.gstNumber && res.gstNumber !== 'null' ? res.gstNumber : ''
      setGstNumber(gst)
      setHasGst(gst ? 'yes' : 'no')
      setPaymentScreenshotUrl(res.paymentLinkSS || '')
    } catch {
      setDetails(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [session?.email, session?.customerId])

  // Save Billing Information
  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    try {
      const payload = {
        ...details,
        // Save onto the business the link names; the backend finds it by id before phone.
        customerId: billingLink?.customerId || Number(session?.customerId) || undefined,
        billingAddress,
        gstNumber: hasGst === 'yes' ? gstNumber.trim().toUpperCase() : '',
        paymentLinkSS: paymentScreenshotUrl,
        // From a link, keep that business's own email: the logged-in email belongs to the main business.
        email: billingLink ? details?.email : session?.email || details?.email,
        phone: details?.phone || billingLink?.contact || '',
      }
      await saveCustomerBillingDetails(payload, billingLink?.linkToken)
      showToast('Billing details saved successfully!')
      await loadData()
    } catch (err: any) {
      showToast(err.message || 'Failed to save billing details', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  // Upload Payment Screenshot
  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingSS(true)
    try {
      const res = await uploadBillingScreenshot(file)
      if (res.url) {
        setPaymentScreenshotUrl(res.url)
        showToast('Payment screenshot uploaded!')
      }
    } catch {
      showToast('Failed to upload screenshot', 'error')
    } finally {
      setIsUploadingSS(false)
    }
  }

  // Parse invoices
  let billUrl = ''
  if (details?.generatedBillInfo) {
    if (typeof details.generatedBillInfo === 'string') {
      try {
        const parsed = JSON.parse(details.generatedBillInfo)
        billUrl = getDownloadableBillUrl(
          parsed.generatedBillInfo || parsed.billingLink || parsed.billUrl,
        )
      } catch {
        billUrl = getDownloadableBillUrl(details.generatedBillInfo)
      }
    } else if (typeof details.generatedBillInfo === 'object') {
      billUrl = getDownloadableBillUrl(
        details.generatedBillInfo.generatedBillInfo ||
        details.generatedBillInfo.billingLink ||
        details.generatedBillInfo.billUrl ||
        '',
      )
    }
  }

  const parseAmountNumber = (val?: number | string | null): number => {
    if (val === undefined || val === null || val === '') return 0
    if (typeof val === 'number') return isNaN(val) ? 0 : val
    const parsed = parseFloat(String(val).replace(/[^0-9.-]+/g, ''))
    return isNaN(parsed) ? 0 : parsed
  }

  const totalPaid = details?.totalPaid ?? parseAmountNumber(details?.amountPaid)
  const outstanding = details?.outstandingAmount ?? parseAmountNumber(details?.amountPending)
  const activeSubs = details?.activeSubscriptions ?? (details?.serviceExpiration ? 1 : 0)
  const paymentDue = details?.paymentDue ?? parseAmountNumber(details?.amountPending)

  const invoices = Array.isArray(details?.invoices) && details?.invoices.length > 0
    ? details.invoices
    : billUrl
    ? [
        {
          id: 'INV-' + (session?.customerId || '101'),
          date: new Date().toISOString(),
          description: 'Package Subscription & Services',
          amount: typeof totalPaid === 'number' ? totalPaid : 0,
          status: 'Paid',
          billUrl,
          billingLink: billUrl,
        },
      ]
    : []

  return (
    <div className="cdb-view" style={{ minHeight: 'calc(100dvh - 64px)', background: 'var(--color-slate-50)' }}>
      {/* Toast */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '8px',
            background: toastMessage.type === 'success' ? '#0e7490' : '#4338ca',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            fontWeight: 500,
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {toastMessage.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          {toastMessage.text}
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: '#e6f4f7',
                color: '#0e7490',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Receipt size={18} />
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--color-slate-900)', margin: 0 }}>
              Billing & Invoices
            </h1>
            {(details?.packageName || details?.plan) && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 600,
                  background: '#e0e7ff',
                  color: '#4338ca',
                  marginLeft: '8px',
                }}
              >
                Package: {details.packageName || details.plan}
              </span>
            )}
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-slate-500)' }}>
            Manage your billing profile, download invoices and monitor payments
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid var(--color-slate-300)',
            background: '#ffffff',
            fontSize: '13px',
            fontWeight: 600,
            color: 'var(--color-slate-700)',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Overview Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
          gap: '16px',
          marginBottom: '28px',
        }}
      >
        {/* Total Paid */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid var(--color-slate-200)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-500)', marginBottom: '6px' }}>Total Paid</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0e7490' }}>{formatMoney(totalPaid)}</div>
          <div style={{ fontSize: '11px', color: 'var(--color-slate-400)', marginTop: '4px' }}>Settled payments</div>
        </div>

        {/* Outstanding Balance */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid var(--color-slate-200)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-500)', marginBottom: '6px' }}>
            Outstanding Balance
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: outstanding > 0 ? '#4338ca' : 'var(--color-slate-900)' }}>
            {formatMoney(outstanding)}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-slate-400)', marginTop: '4px' }}>
            {details?.outstandingNote || 'Current balance'}
          </div>
        </div>

        {/* Active Subscriptions */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid var(--color-slate-200)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-500)', marginBottom: '6px' }}>
            Active Subscriptions
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--color-blue-600)' }}>{activeSubs} Active</div>
          <div style={{ fontSize: '11px', color: 'var(--color-slate-400)', marginTop: '4px' }}>
            Exp: {formatDate(details?.serviceExpiration)}
          </div>
        </div>

        {/* Payment Due */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid var(--color-slate-200)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-500)', marginBottom: '6px' }}>Payment Due</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: paymentDue > 0 ? 'var(--color-blue-500)' : 'var(--color-slate-900)' }}>
            {formatMoney(paymentDue)}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-slate-400)', marginTop: '4px' }}>
            {details?.paymentDueNote || 'Latest invoice'}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '1px solid var(--color-slate-200)', paddingBottom: '12px' }}>
        <button
          onClick={() => setActiveTab('invoices')}
          style={{
            padding: '6px 14px',
            borderRadius: '6px',
            border: 'none',
            background: activeTab === 'invoices' ? 'var(--color-slate-900)' : 'transparent',
            color: activeTab === 'invoices' ? '#ffffff' : 'var(--color-slate-500)',
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          Invoices & Receipts ({invoices.length})
        </button>

        <button
          onClick={() => setActiveTab('details')}
          style={{
            padding: '6px 14px',
            borderRadius: '6px',
            border: 'none',
            background: activeTab === 'details' ? 'var(--color-slate-900)' : 'transparent',
            color: activeTab === 'details' ? '#ffffff' : 'var(--color-slate-500)',
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          Billing Address & GST
        </button>
      </div>

      {/* Tab 1: Invoices */}
      {activeTab === 'invoices' && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid var(--color-slate-200)',
            overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          }}
        >
          {loading ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-slate-500)' }}>
              <Loader2 size={28} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block', color: '#4f46e5' }} />
              <span>Loading invoice history...</span>
            </div>
          ) : invoices.length === 0 ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-slate-400)' }}>
              <FileText size={36} style={{ margin: '0 auto 10px', display: 'block' }} />
              <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', color: 'var(--color-slate-800)' }}>No invoices generated yet</h4>
              <p style={{ margin: 0, fontSize: '13px' }}>Your bills and payment receipts will appear here automatically.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--color-slate-50)', borderBottom: '1px solid var(--color-slate-200)', color: 'var(--color-slate-500)', fontWeight: 600 }}>
                    <th style={{ padding: '12px 18px' }}>Invoice ID</th>
                    <th style={{ padding: '12px 18px' }}>Date</th>
                    <th style={{ padding: '12px 18px' }}>Description</th>
                    <th style={{ padding: '12px 18px' }}>Amount</th>
                    <th style={{ padding: '12px 18px' }}>Status</th>
                    <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv, idx) => {
                    const badge = getInvoiceStatusBadge(inv.status)
                    const targetBillUrl = getDownloadableBillUrl(
                      inv.billUrl || inv.billingLink || billUrl,
                    )
                    const billAvailable = Boolean(targetBillUrl)

                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--color-slate-100)' }}>
                        <td style={{ padding: '14px 18px', fontWeight: 600, color: 'var(--color-slate-900)' }}>{inv.id}</td>
                        <td style={{ padding: '14px 18px', color: 'var(--color-slate-500)' }}>{formatDate(inv.date)}</td>
                        <td style={{ padding: '14px 18px', color: 'var(--color-slate-700)' }}>{inv.description}</td>
                        <td style={{ padding: '14px 18px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
                          {formatMoney(inv.amount)}
                        </td>
                        <td style={{ padding: '14px 18px' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 700,
                              background: badge.bg,
                              color: badge.text,
                              border: `1px solid ${badge.border}`,
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '8px' }}>
                            <>
                              <button
                                type="button"
                                disabled={!billAvailable}
                                title={billAvailable ? 'Preview bill' : 'Bill not available'}
                                onClick={() => {
                                  if (billAvailable) {
                                    setPreviewBillUrl(targetBillUrl)
                                    setPreviewOpen(true)
                                  }
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  border: `1px solid ${billAvailable ? 'var(--color-slate-300)' : 'var(--color-slate-300)'}`,
                                  background: billAvailable ? '#ffffff' : 'var(--color-slate-200)',
                                  color: billAvailable ? 'var(--color-slate-700)' : 'var(--color-slate-400)',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  cursor: billAvailable ? 'pointer' : 'not-allowed',
                                  opacity: billAvailable ? 1 : 0.75,
                                }}
                              >
                                <Eye size={12} /> Preview
                              </button>
                              {billAvailable ? (
                                <a
                                  href={targetBillUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  download
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: 'var(--color-slate-900)',
                                    color: '#ffffff',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    textDecoration: 'none',
                                  }}
                                >
                                  <Download size={12} /> Download
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  title="Bill not available"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid var(--color-slate-300)',
                                    background: 'var(--color-slate-300)',
                                    color: 'var(--color-slate-400)',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'not-allowed',
                                    opacity: 0.75,
                                  }}
                                >
                                  <Download size={12} /> Download
                                </button>
                              )}
                            </>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Billing & GST Form */}
      {activeTab === 'details' && (
        <form
          onSubmit={handleSaveDetails}
          style={{
            background: '#ffffff',
            borderRadius: '12px',
            border: '1px solid var(--color-slate-200)',
            padding: '24px',
            maxWidth: '680px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          }}
        >
          <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 700, color: 'var(--color-slate-900)' }}>
            Billing Address & Tax Details
          </h3>

          {/* Billing Address */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
              Registered Billing Address
            </label>
            <textarea
              rows={3}
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder="Enter complete company legal billing address..."
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--color-slate-300)',
                fontSize: '13px',
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Has GST Toggle */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
              Are you registered for GST?
            </label>
            <div style={{ display: 'flex', gap: '16px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="hasGst"
                  checked={hasGst === 'yes'}
                  onChange={() => setHasGst('yes')}
                />
                Yes, I have GSTIN
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="hasGst"
                  checked={hasGst === 'no'}
                  onChange={() => {
                    setHasGst('no')
                    setGstNumber('')
                  }}
                />
                No (Unregistered)
              </label>
            </div>
          </div>

          {/* GSTIN Input */}
          {hasGst === 'yes' && (
            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
                GSTIN Number (15 Digits)
              </label>
              <input
                type="text"
                value={gstNumber}
                maxLength={15}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder="22AAAAA0000A1Z5"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--color-slate-300)',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  textTransform: 'uppercase',
                }}
              />
            </div>
          )}

          {/* Payment Link Screenshot */}
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-slate-700)', marginBottom: '6px' }}>
              Payment Screenshot / Proof (Optional)
            </label>

            {paymentScreenshotUrl ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--color-slate-50)',
                  border: '1px solid var(--color-slate-200)',
                }}
              >
                <img
                  src={paymentScreenshotUrl}
                  alt="Proof"
                  style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '6px' }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-900)' }}>Screenshot attached</div>
                  <a
                    href={paymentScreenshotUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: '11px', color: 'var(--color-blue-600)', textDecoration: 'none' }}
                  >
                    View Full Image
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentScreenshotUrl('')}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#4338ca' }}
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '24px',
                  border: '1px dashed var(--color-slate-300)',
                  borderRadius: '8px',
                  background: 'var(--color-slate-50)',
                  cursor: 'pointer',
                }}
              >
                {isUploadingSS ? (
                  <Loader2 size={20} className="animate-spin" color="#4f46e5" />
                ) : (
                  <>
                    <Upload size={20} color="#8a99ae" style={{ marginBottom: '6px' }} />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-slate-700)' }}>
                      Click to upload payment screenshot
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--color-slate-400)' }}>PNG, JPG or JPEG up to 5MB</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleScreenshotUpload}
                />
              </label>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSaving}
            style={{
              padding: '10px 20px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--color-slate-900)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save Billing Changes
          </button>
        </form>
      )}

      {/* ────────────────────────────────────────────────────────────── */}
      {/* BILL PREVIEW MODAL */}
      {/* ────────────────────────────────────────────────────────────── */}
      {previewOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.6)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '850px',
              width: '100%',
              height: '85vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid var(--color-slate-200)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--color-slate-900)' }}>Invoice Document Preview</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <a
                  href={previewBillUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '12px',
                    color: 'var(--color-blue-600)',
                    textDecoration: 'none',
                    fontWeight: 600,
                  }}
                >
                  Open in New Tab <ExternalLink size={13} />
                </a>
                <button
                  onClick={() => setPreviewOpen(false)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--color-slate-400)' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, background: 'var(--color-slate-100)' }}>
              <iframe
                src={previewBillUrl}
                title="Bill Preview"
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
