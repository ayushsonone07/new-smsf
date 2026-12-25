import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, Check, CheckCircle2, ChevronDown, Clock, Copy, ExternalLink, Eye, EyeOff, FileText, Globe, KeyRound, LifeBuoy, Link2, Mail, MapPin, QrCode, User } from 'lucide-react'
import type { CustomerServiceItem, SupportTicket } from './types/customer-dashboard.types'

interface CustomerServicesSectionProps {
  services: CustomerServiceItem[]
  tickets?: SupportTicket[]
}

const SERVICE_ORDER = [
  ['onboarding'],
  ['website'],
  ['creative'],
  ['automation'],
  ['ads', 'advert', 'marketing'],
  ['billing', 'invoice', 'payment'],
  ['support', 'help'],
]

function getServiceOrder(name: string) {
  const normalized = name.toLowerCase()
  const rank = SERVICE_ORDER.findIndex((keywords) =>
    keywords.some((keyword) => normalized.includes(keyword)),
  )
  return rank === -1 ? Number.MAX_SAFE_INTEGER : rank
}

function getStatusBadgeClass(status: CustomerServiceItem['status']) {
  if (status === 'Completed') {
    return 'inline-flex shrink-0 items-center rounded-full bg-[#ecfdf3] px-3 py-1 text-[13px] font-semibold leading-none text-[#15803d]'
  }
  if (status === 'In progress') {
    return 'inline-flex shrink-0 items-center rounded-full bg-[#eef4ff] px-3 py-1 text-[13px] font-semibold leading-none text-[#1d4ed8]'
  }
  return 'inline-flex shrink-0 items-center rounded-full bg-[#fff3d6] px-3 py-1 text-[13px] font-semibold leading-none text-[#7a4b00]'
}

export function CustomerServicesSection({ services, tickets = [] }: CustomerServicesSectionProps) {
  const navigate = useNavigate()
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set())
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const resolvedTicketCount = tickets.filter((ticket) => ticket.status === 'Completed').length
  const unresolvedTicketCount = tickets.length - resolvedTicketCount

  const sortedServices = [...services].sort(
    (a, b) => getServiceOrder(a.categoryName) - getServiceOrder(b.categoryName),
  )
  const allPending = services.length > 0 && services.every((service) => service.status === 'Pending')

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleRevealed(id: string) {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current))
      }, 1600)
    } catch {
      // Clipboard unavailable; ignore silently.
    }
  }

  return (
    <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[18px] [font-weight:700] text-[#111c33]">Your services</h2>
        {allPending ? (
          <p className="text-[13px] text-[#56627a]">All {services.length} are waiting to start.</p>
        ) : (
          <p className="text-[12px] font-medium text-[#64748b]">Click a service to view login details</p>
        )}
      </div>

      {sortedServices.length === 0 ? (
        <p className="mt-3 text-[13px] text-[#56627a]">No services yet.</p>
      ) : (
        <div className="mt-3 divide-y divide-[#e3e8f0]">
          {sortedServices.map((service) => {
            const isOpen = expandedIds.has(service.id)
            const isRevealed = revealedIds.has(service.id)
            const isOnboarding = service.categoryName.toLowerCase().includes('onboarding')
            const isSupport =
              service.categoryName.toLowerCase().includes('support') ||
              service.categoryName.toLowerCase().includes('help')
            const isAutomation = service.categoryName.toLowerCase().includes('automation')
            const isWebsite = service.categoryName.toLowerCase().includes('website')
            const isGoogle = service.categoryName.toLowerCase().includes('google')
            const isCreative =
              service.categoryName.toLowerCase().includes('creative') ||
              service.categoryName.toLowerCase().includes('smo')
            const creativeBundle = service.credentials?.creativeBundle?.trim() || ''
            const creativeCopyKey = `${service.id}-creative`
            const hasSafeCreativeLink = /^https?:\/\//i.test(creativeBundle)
            const isCreativePdf = /\.pdf(\?|#|$)/i.test(creativeBundle)
            const isBilling =
              service.categoryName.toLowerCase().includes('billing') ||
              service.categoryName.toLowerCase().includes('invoice')
            const apiLink = service.credentials?.url?.trim() || ''
            const gmbLink = service.credentials?.gmbLink?.trim() || ''
            const qrLink = service.credentials?.qrLink?.trim() || ''
            const invoice = service.credentials?.invoice
            const invoiceUrl = invoice?.url?.trim() || ''
            const hasSafeInvoiceUrl = /^https?:\/\//i.test(invoiceUrl)
            const loginId = service.credentials?.loginId?.trim() || ''
            const password = service.credentials?.password?.trim() || ''
            const apiCopyKey = `${service.id}-api`
            const gmbCopyKey = `${service.id}-gmb`
            const qrCopyKey = `${service.id}-qr`
            const invoiceCopyKey = `${service.id}-invoice`
            const loginCopyKey = `${service.id}-login`
            const passwordCopyKey = `${service.id}-password`
            const normalizedLink =
              apiLink && !/^https?:\/\//i.test(apiLink) && isWebsite && /\./.test(apiLink)
                ? `https://${apiLink}`
                : apiLink
            const hasSafeApiLink = /^https?:\/\//i.test(normalizedLink)
            const hasSafeGmbLink = /^https?:\/\//i.test(gmbLink)
            const hasSafeQrLink = /^https?:\/\//i.test(qrLink)
            const qrImageTarget = hasSafeQrLink ? qrLink : hasSafeGmbLink ? gmbLink : ''
            const showCredentials =
              (!isOnboarding && !isSupport && !isWebsite && !isGoogle && !isBilling && !isCreative) ||
              Boolean(!isOnboarding && !isSupport && (loginId || password))

            return (
              <div key={service.id}>
                <button
                  type="button"
                  onClick={() => toggleExpanded(service.id)}
                  aria-expanded={isOpen}
                  className="flex min-h-[54px] w-full items-center justify-between gap-3 py-2 text-left transition hover:bg-[#f8fafc] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2459e0]/30"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={`shrink-0 text-[#64748b] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#2459e0]' : ''
                      }`}
                    />
                    <span
                      className="min-w-0 truncate text-[14px] font-semibold text-[#111c33]"
                      title={service.categoryName}
                    >
                      {service.categoryName}
                    </span>
                  </span>
                  <span className={getStatusBadgeClass(service.status)}>
                    {service.status}
                  </span>
                </button>

                {isOpen ? (
                  <div className="mb-3 ml-6 rounded-xl border border-[#e3e8f0] bg-[#f8faff] p-4">
                    {isOnboarding ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e3e8f0] bg-white px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {service.status === 'Completed' ? (
                            <CheckCircle2 size={18} className="shrink-0 text-[#15803d]" aria-hidden="true" />
                          ) : (
                            <Clock size={18} className="shrink-0 text-[#d97706]" aria-hidden="true" />
                          )}
                          <span className="text-[13px] font-semibold text-[#0f1b2d]">
                            {service.status === 'Completed'
                              ? 'Onboarding is completed.'
                              : 'Onboarding is incomplete.'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void navigate({ to: '/customers/details' })}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3.5 py-2 text-[12px] font-semibold text-white transition hover:bg-[#1e40af]"
                        >
                          Go to My Details
                          <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ) : isSupport ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e3e8f0] bg-white px-4 py-3">
                        {tickets.length === 0 ? (
                          <div className="flex items-center gap-2.5">
                            <LifeBuoy size={18} className="shrink-0 text-[#64748b]" aria-hidden="true" />
                            <span className="text-[13px] font-semibold text-[#475569]">
                              You have no tickets created.
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf3] px-3 py-1 text-[12px] font-semibold text-[#15803d]">
                              <CheckCircle2 size={13} aria-hidden="true" />
                              Resolved: {resolvedTicketCount}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff3d6] px-3 py-1 text-[12px] font-semibold text-[#92400e]">
                              <Clock size={13} aria-hidden="true" />
                              Unresolved: {unresolvedTicketCount}
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => void navigate({ to: '/customers/help-support' })}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3.5 py-2 text-[12px] font-semibold text-white transition hover:bg-[#1e40af]"
                        >
                          Go to Help &amp; Support
                          <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                    <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {isCreative ? (
                        <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-3 sm:col-span-2">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                            <FileText size={13} aria-hidden="true" />
                            Creative Bundle (PDF / Link)
                          </div>
                          {creativeBundle ? (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                              {hasSafeCreativeLink ? (
                                <a
                                  href={creativeBundle}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[#1d4ed8] hover:underline"
                                  title={creativeBundle}
                                >
                                  <span className="truncate">{creativeBundle}</span>
                                  <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="min-w-0 truncate text-[13px] font-semibold text-[#0f1b2d]">
                                  {creativeBundle}
                                </span>
                              )}
                              <div className="flex shrink-0 items-center gap-2">
                                {hasSafeCreativeLink ? (
                                  <a
                                    href={creativeBundle}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#1e40af]"
                                  >
                                    <ExternalLink size={12} aria-hidden="true" />
                                    {isCreativePdf ? 'Open PDF' : 'Open Link'}
                                  </a>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => void copyValue(creativeCopyKey, creativeBundle)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                  title={copiedKey === creativeCopyKey ? 'Copied' : 'Copy creative bundle link'}
                                  aria-label="Copy creative bundle link"
                                >
                                  {copiedKey === creativeCopyKey ? <Check size={13} /> : <Copy size={13} />}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-1 text-[13px] font-semibold text-[#94a3b8]">
                              Not assigned yet
                            </div>
                          )}
                        </div>
                      ) : null}

                      {isBilling ? (
                        <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-3 sm:col-span-2">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                            <FileText size={13} aria-hidden="true" />
                            Invoice
                          </div>
                          {invoiceUrl ? (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-semibold text-[#0f1b2d]">
                                  {invoice?.invoiceNo || 'Your invoice'}
                                </div>
                                {invoice?.date ? (
                                  <div className="mt-0.5 text-[12px] text-[#64748b]">{invoice.date}</div>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {hasSafeInvoiceUrl ? (
                                  <a
                                    href={invoiceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#1e40af]"
                                  >
                                    <ExternalLink size={12} aria-hidden="true" />
                                    View Invoice
                                  </a>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => void copyValue(invoiceCopyKey, invoiceUrl)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                  title={copiedKey === invoiceCopyKey ? 'Copied' : 'Copy invoice link'}
                                  aria-label="Copy invoice link"
                                >
                                  {copiedKey === invoiceCopyKey ? <Check size={13} /> : <Copy size={13} />}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-1 text-[13px] font-semibold text-[#94a3b8]">
                              Your invoice isn’t uploaded yet.
                            </div>
                          )}
                        </div>
                      ) : null}

                      {isGoogle ? (
                        <>
                          <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-2.5 sm:col-span-2">
                            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                              <MapPin size={13} aria-hidden="true" />
                              GMB Link
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              {hasSafeGmbLink ? (
                                <a
                                  href={gmbLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[#1d4ed8] hover:underline"
                                  title={gmbLink}
                                >
                                  <span className="truncate">{gmbLink}</span>
                                  <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                                </a>
                              ) : (
                                <span className={`min-w-0 truncate text-[13px] font-semibold ${gmbLink ? 'text-[#0f1b2d]' : 'text-[#94a3b8]'}`}>
                                  {gmbLink || 'Not assigned yet'}
                                </span>
                              )}
                              {gmbLink ? (
                                <button
                                  type="button"
                                  onClick={() => void copyValue(gmbCopyKey, gmbLink)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                  title={copiedKey === gmbCopyKey ? 'Copied' : 'Copy GMB link'}
                                  aria-label="Copy GMB link"
                                >
                                  {copiedKey === gmbCopyKey ? <Check size={13} /> : <Copy size={13} />}
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-2.5 sm:col-span-2">
                            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                              <QrCode size={13} aria-hidden="true" />
                              QR Code
                            </div>
                            {qrImageTarget ? (
                              <div className="mt-2 flex flex-wrap items-center gap-4">
                                <img
                                  src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrImageTarget)}`}
                                  alt="Google QR code"
                                  width={108}
                                  height={108}
                                  className="h-[108px] w-[108px] rounded-lg border border-[#e3e8f0] bg-white p-1.5"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12px] font-semibold text-[#64748b]">
                                    {hasSafeQrLink ? 'Review Link' : 'GMB Profile Link'}
                                  </div>
                                  <div className="mt-1 flex items-center gap-2">
                                    <a
                                      href={qrImageTarget}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[#1d4ed8] hover:underline"
                                      title={qrImageTarget}
                                    >
                                      <span className="truncate">{qrImageTarget}</span>
                                      <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => void copyValue(qrCopyKey, qrImageTarget)}
                                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                      title={copiedKey === qrCopyKey ? 'Copied' : 'Copy QR link'}
                                      aria-label="Copy QR link"
                                    >
                                      {copiedKey === qrCopyKey ? <Check size={13} /> : <Copy size={13} />}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-1 text-[13px] font-semibold text-[#94a3b8]">
                                Not assigned yet
                              </div>
                            )}
                          </div>
                        </>
                      ) : null}

                      {isAutomation || isWebsite || apiLink ? (
                        <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-2.5 sm:col-span-2">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                            {isWebsite ? <Globe size={13} aria-hidden="true" /> : <Link2 size={13} aria-hidden="true" />}
                            {isWebsite ? 'Website Link' : 'API Link'}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            {hasSafeApiLink ? (
                              <a
                                href={normalizedLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[#1d4ed8] hover:underline"
                                title={normalizedLink}
                              >
                                <span className="truncate">{apiLink}</span>
                                <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <span className={`min-w-0 truncate text-[13px] font-semibold ${apiLink ? 'text-[#0f1b2d]' : 'text-[#94a3b8]'}`}>
                                {apiLink || 'Not assigned yet'}
                              </span>
                            )}
                            {apiLink ? (
                              <button
                                type="button"
                                onClick={() => void copyValue(apiCopyKey, normalizedLink)}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                title={copiedKey === apiCopyKey ? 'Copied' : isWebsite ? 'Copy website link' : 'Copy API link'}
                                aria-label={isWebsite ? 'Copy website link' : 'Copy API link'}
                              >
                                {copiedKey === apiCopyKey ? <Check size={13} /> : <Copy size={13} />}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      {showCredentials ? (
                      <>
                      <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                          {isAutomation ? <Mail size={13} aria-hidden="true" /> : <User size={13} aria-hidden="true" />}
                          {isAutomation ? 'Email' : 'Login ID'}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className={`min-w-0 truncate text-[13px] font-semibold ${loginId ? 'text-[#0f1b2d]' : 'text-[#94a3b8]'}`}>
                            {loginId || 'Not assigned yet'}
                          </span>
                          {loginId ? (
                            <button
                              type="button"
                              onClick={() => void copyValue(loginCopyKey, loginId)}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                              title={copiedKey === loginCopyKey ? 'Copied' : isAutomation ? 'Copy email' : 'Copy login ID'}
                              aria-label={isAutomation ? 'Copy email' : 'Copy login ID'}
                            >
                              {copiedKey === loginCopyKey ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#e3e8f0] bg-white px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b]">
                          <KeyRound size={13} aria-hidden="true" />
                          Password
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className={`min-w-0 truncate text-[13px] font-semibold ${password ? 'text-[#0f1b2d]' : 'text-[#94a3b8]'}`}>
                            {password ? (isRevealed ? password : '••••••••••') : 'Not assigned yet'}
                          </span>
                          {password ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleRevealed(service.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                title={isRevealed ? 'Hide password' : 'Show password'}
                                aria-label={isRevealed ? 'Hide password' : 'Show password'}
                              >
                                {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyValue(passwordCopyKey, password)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#dbe2ef] bg-[#f8fafc] text-[#475569] transition hover:bg-[#eef4ff] hover:text-[#1d4ed8]"
                                title={copiedKey === passwordCopyKey ? 'Copied' : 'Copy password'}
                                aria-label="Copy password"
                              >
                                {copiedKey === passwordCopyKey ? <Check size={13} /> : <Copy size={13} />}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                      </>
                      ) : null}
                    </div>

                    <p className="mt-2.5 text-[12px] font-medium text-[#64748b]">
                      {isWebsite
                        ? 'Your live website link and any shared details will appear here once updated by your team.'
                        : isGoogle
                          ? 'Your Google Business Profile link and QR code appear here once updated by your team.'
                          : isCreative
                            ? 'Your 365 creative bundle PDF and link will appear here once shared by the creative team.'
                            : isBilling
                              ? 'Your generated invoice will appear here once uploaded by the billing team.'
                              : 'Software login credentials and additional service details will appear here once shared by your team.'}
                    </p>
                    </>
                    )}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
