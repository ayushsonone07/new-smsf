import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Check,
  CircleDot,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  Layers,
  MapPin,
  Megaphone,
  PenTool,
  Receipt,
  UserCheck,
  X,
  Zap,
} from 'lucide-react'
import { getCustomerSession } from '../../features/customers/hooks/useCustomerSession'
import { LoadingState } from '../ui/LoadingState'
import { RefreshButton } from '../ui/RefreshButton'
import { fetchCustomerDashboardData } from './api/customer-dashboard.api'
import type {
  CustomerDashboardData,
  CustomerServiceItem,
} from './types/customer-dashboard.types'

interface DetailRow {
  key: string
  label: string
  value?: string
  emptyText: string
  isLink?: boolean
  isSecret?: boolean
  routeTo?: string
}

const SERVICE_ORDER = [
  ['website'],
  ['google'],
  ['automation'],
  ['ads', 'advert', 'marketing'],
  ['creative', 'smo'],
  ['billing', 'invoice', 'payment'],
  ['onboarding'],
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
    return 'inline-flex shrink-0 items-center rounded-full bg-[#ecfdf3] px-2.5 py-1 text-[12px] font-semibold leading-none text-green-700'
  }
  if (status === 'In progress') {
    return 'inline-flex shrink-0 items-center rounded-full bg-[#eef4ff] px-2.5 py-1 text-[12px] font-semibold leading-none text-blue-700'
  }
  return 'inline-flex shrink-0 items-center rounded-full bg-[#fff3d6] px-2.5 py-1 text-[12px] font-semibold leading-none text-[#7a4b00]'
}

function renderServiceIcon(name: string) {
  const s = name.toLowerCase()
  if (s.includes('website') || s.includes('web')) {
    return <Globe size={18} strokeWidth={2} />
  }
  if (s.includes('google') || s.includes('gmb')) {
    return <MapPin size={18} strokeWidth={2} />
  }
  if (s.includes('automation') || s.includes('autowebsion')) {
    return <Zap size={18} strokeWidth={2} />
  }
  if (s.includes('ads') || s.includes('advert') || s.includes('marketing')) {
    return <Megaphone size={18} strokeWidth={2} />
  }
  if (s.includes('creative') || s.includes('smo')) {
    return <PenTool size={18} strokeWidth={2} />
  }
  if (s.includes('billing') || s.includes('invoice') || s.includes('payment')) {
    return <Receipt size={18} strokeWidth={2} />
  }
  if (s.includes('onboarding')) {
    return <UserCheck size={18} strokeWidth={2} />
  }
  if (s.includes('support') || s.includes('help')) {
    return <Headphones size={18} strokeWidth={2} />
  }
  return <Layers size={18} strokeWidth={2} />
}

function normalizeUrl(raw?: string, forceHttps = false): string {
  const trimmed = raw?.trim() || ''
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (forceHttps && /\./.test(trimmed)) return `https://${trimmed}`
  return ''
}

function getServiceDetailRows(
  service: CustomerServiceItem,
  ticketsCount: number,
  billUrl?: string,
  deliveryLinks?: CustomerDashboardData['deliveryLinks'],
): DetailRow[] {
  const s = service.categoryName.toLowerCase()
  const creds = service.credentials

  if (s.includes('website') || s.includes('web')) {
    const rows: DetailRow[] = [
      {
        key: `${service.id}-link`,
        label: 'Link',
        value: creds?.url?.trim() || undefined,
        emptyText: 'Not assigned yet',
        isLink: true,
      },
    ]
    if (creds?.blogLink?.trim()) {
      rows.push({
        key: `${service.id}-blog`,
        label: 'Blog link',
        value: creds.blogLink.trim(),
        emptyText: 'Not assigned yet',
        isLink: true,
      })
    }
    return rows
  }

  if (s.includes('google') || s.includes('gmb')) {
    const rows: DetailRow[] = [
      {
        key: `${service.id}-gmb`,
        label: 'GMB link',
        value: creds?.gmbLink?.trim() || undefined,
        emptyText: 'Not assigned yet',
        isLink: true,
      },
      {
        key: `${service.id}-qr`,
        label: 'QR code',
        value: creds?.qrLink?.trim() || undefined,
        emptyText: 'Not assigned yet',
        isLink: true,
      },
    ]
    if (creds?.reviewUsUsername?.trim()) {
      rows.push({
        key: `${service.id}-review-user`,
        label: 'Review Us ID',
        value: creds.reviewUsUsername.trim(),
        emptyText: 'Not assigned yet',
      })
    }
    return rows
  }

  if (s.includes('automation') || s.includes('autowebsion')) {
    return [
      {
        key: `${service.id}-api`,
        label: 'API link',
        value: creds?.url?.trim() || undefined,
        emptyText: 'Not assigned yet',
        isLink: true,
      },
      {
        key: `${service.id}-email`,
        label: 'Email',
        value: creds?.loginId?.trim() || undefined,
        emptyText: 'Not assigned yet',
      },
      {
        key: `${service.id}-password`,
        label: 'Password',
        value: creds?.password?.trim() || undefined,
        emptyText: 'Not assigned yet',
        isSecret: true,
      },
    ]
  }

  if (s.includes('creative') || s.includes('smo')) {
    const rows: DetailRow[] = [
      {
        key: `${service.id}-bundle`,
        label: 'Bundle',
        value: creds?.creativeBundle?.trim() || undefined,
        emptyText: 'Not assigned yet',
        isLink: true,
      },
    ]
    if (creds?.aiVideo?.trim()) {
      rows.push({
        key: `${service.id}-aivideo`,
        label: 'AI Video',
        value: creds.aiVideo.trim(),
        emptyText: 'Not assigned yet',
        isLink: true,
      })
    }
    return rows
  }

  if (s.includes('billing') || s.includes('invoice') || s.includes('payment')) {
    const invoiceUrl = creds?.invoice?.url?.trim() || billUrl?.trim() || ''
    return [
      {
        key: `${service.id}-invoice`,
        label: 'Invoice',
        value: invoiceUrl || creds?.invoice?.invoiceNo?.trim() || undefined,
        emptyText: 'Not uploaded',
        isLink: Boolean(invoiceUrl),
      },
    ]
  }

  if (s.includes('onboarding')) {
    return [
      {
        key: `${service.id}-details`,
        label: 'Details',
        value: 'See My details',
        emptyText: 'See My details',
        routeTo: '/customers/details',
      },
    ]
  }

  if (s.includes('support') || s.includes('help')) {
    const supportRows: DetailRow[] = [
      {
        key: `${service.id}-tickets`,
        label: 'Tickets',
        value: ticketsCount > 0 ? `${ticketsCount} created` : undefined,
        emptyText: 'None created',
        routeTo: '/customers/help-support',
      },
    ]

    const deliveryFields: { key: string; label: string; value?: string | null; isLink?: boolean }[] = [
      { key: 'website', label: 'Website', value: deliveryLinks?.website, isLink: true },
      { key: 'gmb', label: 'GMB link', value: deliveryLinks?.googleBusinessProfileLink, isLink: true },
      { key: 'perf', label: 'Ads dashboard', value: deliveryLinks?.googlePerformanceDashboard, isLink: true },
      { key: 'creative', label: 'Creative bundle', value: deliveryLinks?.creativeBundle, isLink: true },
      { key: 'aivideo', label: 'AI Video', value: deliveryLinks?.aiVideo, isLink: true },
      { key: 'autodash', label: 'Automation', value: deliveryLinks?.automationDashboard, isLink: true },
      { key: 'autoid', label: 'Automation ID', value: deliveryLinks?.automationLoginId },
      { key: 'blog', label: 'Blog link', value: deliveryLinks?.monthlyBlogPromotion, isLink: true },
      { key: 'qr', label: 'Review QR', value: deliveryLinks?.positiveReviewQr, isLink: true },
      { key: 'reviewuser', label: 'Review Us ID', value: deliveryLinks?.reviewUsUsername },
      { key: 'invoice', label: 'Invoice', value: deliveryLinks?.invoice, isLink: true },
    ]

    const filledDelivery = deliveryFields.filter((f) => Boolean(f.value && f.value.trim()))
    if (filledDelivery.length === 0) {
      supportRows.push({
        key: `${service.id}-delivery-empty`,
        label: 'Service delivery',
        value: undefined,
        emptyText: 'Not shared yet',
      })
    } else {
      for (const field of filledDelivery) {
        supportRows.push({
          key: `${service.id}-delivery-${field.key}`,
          label: field.label,
          value: field.value!.trim(),
          emptyText: 'Not shared yet',
          isLink: field.isLink,
        })
      }
    }

    return supportRows
  }

  const adsRows: DetailRow[] = []
  if (creds?.performanceDashboard?.trim()) {
    adsRows.push({
      key: `${service.id}-perf`,
      label: 'Dashboard',
      value: creds.performanceDashboard.trim(),
      emptyText: 'Not assigned yet',
      isLink: true,
    })
  }
  adsRows.push(
    {
      key: `${service.id}-login`,
      label: 'Login ID',
      value: creds?.loginId?.trim() || undefined,
      emptyText: 'Not assigned yet',
    },
    {
      key: `${service.id}-password`,
      label: 'Password',
      value: creds?.password?.trim() || undefined,
      emptyText: 'Not assigned yet',
      isSecret: true,
    },
  )
  return adsRows
}

function getTeamSharedCounts(
  services: CustomerServiceItem[],
  billUrl?: string,
) {
  const trackable = services.filter((service) => {
    const s = service.categoryName.toLowerCase()
    return !s.includes('onboarding') && !s.includes('support') && !s.includes('help')
  })

  const perService = trackable.map((service) => {
    const rows = getServiceDetailRows(service, 0, billUrl)
    const filled = rows.filter((row) => Boolean(row.value && row.value.trim())).length
    return {
      id: service.id,
      name: service.categoryName,
      filled,
      total: rows.length,
    }
  })

  const totalFilled = perService.reduce((sum, item) => sum + item.filled, 0)
  const totalCount = perService.reduce((sum, item) => sum + item.total, 0)

  return {
    totalFilled,
    totalCount,
    perService: perService.slice(0, 4),
  }
}

export function CustomerServicesView() {
  const navigate = useNavigate()
  const session = getCustomerSession()
  const [data, setData] = useState<CustomerDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(() => new Set())
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    async function load() {
      try {
        const res = await fetchCustomerDashboardData()
        if (isMounted) {
          setData(res)
          setLoadError('')
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load services.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    }
    load()
    return () => {
      isMounted = false
    }
  }, [reloadKey])

  function handleRefresh() {
    setIsRefreshing(true)
    setReloadKey((k) => k + 1)
  }

  function toggleReveal(key: string) {
    setRevealedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current))
      }, 1500)
    } catch {
      // Ignore clipboard errors silently
    }
  }

  if (isLoading) {
    return (
      <div className="cdb-body">
        <LoadingState message="Loading services..." />
      </div>
    )
  }

  if (!session) {
    return (
      <div className="cdb-body py-10 text-center" role="alert">
        <p className="mb-3 text-[14px] text-[#56627a]">Please sign in to see your services.</p>
        <a href="/login" className="cdb-btn-primary inline-block no-underline">
          Sign in
        </a>
      </div>
    )
  }

  if (loadError || !data) {
    return (
      <div className="cdb-body py-10 text-center" role="alert">
        <span className="text-[14px] text-[#56627a]">{loadError || 'Services data is unavailable.'}</span>
        <RefreshButton
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
          label="services"
          className="ml-2 align-middle"
        />
      </div>
    )
  }

  const sortedServices = [...data.services].sort(
    (a, b) => getServiceOrder(a.categoryName) - getServiceOrder(b.categoryName),
  )

  const totalServices = sortedServices.length
  const completedCount = sortedServices.filter((s) => s.status === 'Completed').length
  const inProgressCount = sortedServices.filter((s) => s.status === 'In progress').length
  const pendingCount = sortedServices.filter((s) => s.status === 'Pending').length
  const completedPercent = totalServices > 0 ? Math.round((completedCount / totalServices) * 100) : 0

  // Donut chart math (r = 38, circumference = 2 * pi * 38 ≈ 238.76)
  const radius = 38
  const circumference = 2 * Math.PI * radius
  const completedArc = totalServices > 0 ? (completedCount / totalServices) * circumference : 0
  const inProgressArc = totalServices > 0 ? (inProgressCount / totalServices) * circumference : 0
  const pendingArc = totalServices > 0 ? (pendingCount / totalServices) * circumference : 0

  const sharedStats = getTeamSharedCounts(sortedServices, data.billUrl)
  const allDetailsPercent =
    sharedStats.totalCount > 0
      ? Math.round((sharedStats.totalFilled / sharedStats.totalCount) * 100)
      : 0

  return (
    <div
      className={`cdb-view mx-auto w-full max-w-[1600px] bg-[#f6f8fb] text-[#111c33] transition-opacity ${
        isRefreshing ? 'pointer-events-none opacity-60' : ''
      }`}
      aria-busy={isRefreshing}
    >
      {/* Top Analytics Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        {/* Service Status Donut Card */}
        <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
          <h2 className="text-[16px] [font-weight:700] text-[#111c33]">Service status</h2>

          <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative flex h-[112px] w-[112px] shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#e3e8f0"
                  strokeWidth="12"
                />
                {completedArc > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="#15803d"
                    strokeWidth="12"
                    strokeDasharray={`${completedArc} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {inProgressArc > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="#1d4ed8"
                    strokeWidth="12"
                    strokeDasharray={`${inProgressArc} ${circumference}`}
                    strokeDashoffset={-completedArc}
                  />
                )}
                {pendingArc > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="12"
                    strokeDasharray={`${pendingArc} ${circumference}`}
                    strokeDashoffset={-(completedArc + inProgressArc)}
                  />
                )}
              </svg>
              <span className="absolute text-[18px] [font-weight:700] text-[#111c33]">
                {completedPercent}%
              </span>
            </div>

            <div className="w-full flex-1 divide-y divide-[#eef2f7]">
              <div className="flex items-center justify-between py-2.5 text-[13px]">
                <span className="flex items-center gap-2 text-[#56627a]">
                  <span className="h-2.5 w-2.5 rounded-full bg-green-700" />
                  Completed
                </span>
                <span className="font-bold text-[#111c33]">{completedCount}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-[13px]">
                <span className="flex items-center gap-2 text-[#56627a]">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-700" />
                  In progress
                </span>
                <span className="font-bold text-[#111c33]">{inProgressCount}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-[13px]">
                <span className="flex items-center gap-2 text-[#56627a]">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                  Pending
                </span>
                <span className="font-bold text-[#111c33]">{pendingCount}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Details Shared By Your Team Card */}
        <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
          <h2 className="text-[16px] [font-weight:700] text-[#111c33]">
            Details shared by your team
          </h2>

          <div className="mt-4 flex flex-col gap-3">
            <div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-[#56627a]">All details</span>
                <span className="font-bold text-[#111c33]">
                  {sharedStats.totalFilled} of {sharedStats.totalCount}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#e3e8f0]">
                <div
                  className="h-full rounded-full bg-blue-700 transition-all"
                  style={{ width: `${allDetailsPercent}%` }}
                />
              </div>
            </div>

            {sharedStats.perService.map((item) => {
              const pct = item.total > 0 ? Math.round((item.filled / item.total) * 100) : 0
              const barColor =
                pct === 100
                  ? 'bg-green-700'
                  : pct > 0
                    ? 'bg-blue-700'
                    : 'bg-[#cbd5e1]'

              return (
                <div key={item.id}>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="truncate text-[#56627a]">{item.name}</span>
                    <span className="shrink-0 font-bold text-[#111c33]">
                      {item.filled} of {item.total}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#e3e8f0]">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      {/* Services Grid */}
      {sortedServices.length === 0 ? (
        <div className="mt-6 rounded-xl border border-[#e3e8f0] bg-white px-6 py-10 text-center text-[14px] text-[#56627a]">
          No services assigned yet.
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {sortedServices.map((service) => {
            const rows = getServiceDetailRows(service, data.tickets.length, data.billUrl, data.deliveryLinks)
            const previewRows = rows.length > 4 ? rows.slice(0, 3) : rows
            const hiddenCount = rows.length - previewRows.length

            return (
              <section
                key={service.id}
                className="flex flex-col rounded-xl border border-[#e3e8f0] bg-white p-5 transition hover:border-[#cbd5e1] hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef4ff] text-blue-700">
                    {renderServiceIcon(service.categoryName)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className={getStatusBadgeClass(service.status)}>
                      {service.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedServiceId(service.id)}
                      title={`View ${service.categoryName} details`}
                      aria-label={`View ${service.categoryName} details`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e3e8f0] bg-[#f8fafc] text-[#475569] transition hover:border-[#cbd5e1] hover:bg-[#eef4ff] hover:text-blue-700"
                    >
                      <Eye size={14} />
                    </button>
                  </div>
                </div>

                <h3
                  className="mt-4 truncate text-[16px] [font-weight:700] text-[#111c33]"
                  title={service.categoryName}
                >
                  {service.categoryName}
                </h3>

                <div className="mt-3 flex flex-col gap-2.5">
                  {previewRows.map((row) => {
                    const isRevealed = revealedKeys.has(row.key)
                    const href = row.isLink
                      ? normalizeUrl(row.value, service.categoryName.toLowerCase().includes('website'))
                      : ''
                    const displayValue = row.value?.trim()

                    return (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-3 text-[13px]"
                      >
                        <span className="shrink-0 text-[#56627a]">{row.label}</span>

                        {row.routeTo ? (
                          <button
                            type="button"
                            onClick={() => void navigate({ to: row.routeTo as '/customers/details' | '/customers/help-support' })}
                            className="truncate text-right font-semibold text-blue-700 hover:underline"
                          >
                            {displayValue || row.emptyText}
                          </button>
                        ) : !displayValue ? (
                          <span className="truncate text-right font-medium text-[#64748b]">
                            {row.emptyText}
                          </span>
                        ) : href ? (
                          <div className="flex min-w-0 items-center gap-1.5">
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-w-0 items-center gap-1 truncate font-semibold text-blue-700 hover:underline"
                              title={displayValue}
                            >
                              <span className="truncate">{displayValue}</span>
                              <ExternalLink size={12} className="shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyValue(row.key, displayValue)}
                              className="shrink-0 text-[#64748b] hover:text-[#111c33]"
                              title={`Copy ${row.label}`}
                            >
                              {copiedKey === row.key ? <Check size={13} className="text-green-700" /> : <Copy size={13} />}
                            </button>
                          </div>
                        ) : row.isSecret ? (
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-semibold text-[#111c33]">
                              {isRevealed ? displayValue : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleReveal(row.key)}
                              className="shrink-0 text-[#64748b] hover:text-[#111c33]"
                              title={isRevealed ? 'Hide password' : 'Show password'}
                            >
                              {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyValue(row.key, displayValue)}
                              className="shrink-0 text-[#64748b] hover:text-[#111c33]"
                              title={`Copy ${row.label}`}
                            >
                              {copiedKey === row.key ? <Check size={13} className="text-green-700" /> : <Copy size={13} />}
                            </button>
                          </div>
                        ) : (
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-semibold text-[#111c33]" title={displayValue}>
                              {displayValue}
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyValue(row.key, displayValue)}
                              className="shrink-0 text-[#64748b] hover:text-[#111c33]"
                              title={`Copy ${row.label}`}
                            >
                              {copiedKey === row.key ? <Check size={13} className="text-green-700" /> : <Copy size={13} />}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedServiceId(service.id)}
                      className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e3e8f0] bg-[#f8fafc] px-3 py-1.5 text-[12px] font-semibold text-blue-700 transition hover:bg-[#eef4ff]"
                    >
                      <Eye size={13} />
                      View all {rows.length} details
                    </button>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* Single Service Details Side Drawer */}
      {selectedServiceId && (() => {
        const selectedService = sortedServices.find((s) => s.id === selectedServiceId)
        if (!selectedService) return null
        const detailRows = getServiceDetailRows(
          selectedService,
          data.tickets.length,
          data.billUrl,
          data.deliveryLinks,
        )

        return (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/45"
            style={{ animation: 'csvBackdropFade 180ms ease-out both' }}
            onClick={() => setSelectedServiceId(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-[540px] flex-col bg-white shadow-2xl"
              style={{ animation: 'csvDrawerSlideIn 240ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            >
              <style>{`
                @keyframes csvBackdropFade {
                  from { opacity: 0; }
                  to { opacity: 1; }
                }
                @keyframes csvDrawerSlideIn {
                  from { transform: translateX(32px); opacity: 0.6; }
                  to { transform: translateX(0); opacity: 1; }
                }
                @keyframes csvFadeUp {
                  from { transform: translateY(8px); opacity: 0; }
                  to { transform: translateY(0); opacity: 1; }
                }
                @keyframes csvStepPop {
                  0% { transform: scale(0.5); opacity: 0; }
                  70% { transform: scale(1.12); opacity: 1; }
                  100% { transform: scale(1); opacity: 1; }
                }
                @keyframes csvLineFill {
                  from { transform: scaleX(0); }
                  to { transform: scaleX(1); }
                }
                @keyframes csvPulseRing {
                  0%, 100% { box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.18); }
                  50% { box-shadow: 0 0 0 6px rgba(29, 78, 216, 0.06); }
                }
              `}</style>

              <div className="border-b border-[#e3e8f0] px-6 py-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-blue-700">
                      {renderServiceIcon(selectedService.categoryName)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[18px] [font-weight:700] text-[#111c33]">
                          {selectedService.categoryName}
                        </h3>
                        <span className={getStatusBadgeClass(selectedService.status)}>
                          {selectedService.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[#56627a]">
                        Service status, links and shared details
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedServiceId(null)}
                    aria-label="Close service details"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e3e8f0] bg-[#f8fafc] text-[#56627a] transition hover:bg-[#eef2f7]"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* 3-Step Service Status Progress Bar */}
                {(() => {
                  const steps: { key: CustomerServiceItem['status']; label: string }[] = [
                    { key: 'Pending', label: 'Pending' },
                    { key: 'In progress', label: 'In Progress' },
                    { key: 'Completed', label: 'Completed' },
                  ]
                  const currentIdx = steps.findIndex((s) => s.key === selectedService.status)

                  return (
                    <div className="mt-4 rounded-xl border border-[#e3e8f0] bg-[#f8fafc] px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {steps.map((step, idx) => {
                          const isCompleted = currentIdx >= 0 && idx < currentIdx
                          const isCurrent = idx === currentIdx
                          const isFinalCompleted = isCurrent && step.key === 'Completed'

                          const dotBg = isCurrent
                            ? isFinalCompleted
                              ? '#15803d'
                              : step.key === 'Pending'
                                ? '#d97706'
                                : '#1d4ed8'
                            : isCompleted
                              ? '#dcfce7'
                              : '#e2e8f0'
                          const dotColor = isCurrent
                            ? '#ffffff'
                            : isCompleted
                              ? '#15803d'
                              : '#64748b'
                          const lineColor = isCompleted ? '#15803d' : '#e2e8f0'

                          return (
                            <Fragment key={step.key}>
                              <div
                                className="flex flex-col items-center"
                                style={{
                                  animation: `csvFadeUp 260ms ease-out ${idx * 75}ms both`,
                                }}
                              >
                                <div
                                  className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
                                  style={{
                                    background: dotBg,
                                    color: dotColor,
                                    animation: isCurrent
                                      ? `csvStepPop 320ms cubic-bezier(0.34, 1.56, 0.64, 1) ${idx * 75}ms both, csvPulseRing 2.2s ease-in-out ${idx * 75 + 320}ms infinite`
                                      : `csvStepPop 300ms cubic-bezier(0.34, 1.56, 0.64, 1) ${idx * 75}ms both`,
                                  }}
                                >
                                  {isCompleted || isFinalCompleted ? (
                                    <Check size={12} strokeWidth={3} />
                                  ) : isCurrent ? (
                                    step.key === 'Pending' ? <Clock size={12} /> : <CircleDot size={12} />
                                  ) : (
                                    idx + 1
                                  )}
                                </div>
                                <span
                                  className="mt-1 whitespace-nowrap text-[11px]"
                                  style={{
                                    fontWeight: isCurrent ? 700 : 500,
                                    color: isCurrent ? '#111c33' : isCompleted ? '#15803d' : '#64748b',
                                  }}
                                >
                                  {step.label}
                                </span>
                              </div>
                              {idx < steps.length - 1 && (
                                <div className="mb-4 h-0.5 flex-1 overflow-hidden rounded-full bg-[#e2e8f0]">
                                  {isCompleted && (
                                    <div
                                      className="h-full w-full"
                                      style={{
                                        background: lineColor,
                                        transformOrigin: 'left center',
                                        animation: `csvLineFill 260ms ease-out ${idx * 75 + 60}ms both`,
                                      }}
                                    />
                                  )}
                                </div>
                              )}
                            </Fragment>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}
              </div>

              <div className="flex-1 overflow-y-auto bg-[#f6f8fb] p-6">
                <div className="flex flex-col gap-3">
                  {detailRows.map((row, idx) => {
                    const isRevealed = revealedKeys.has(row.key)
                    const href = row.isLink
                      ? normalizeUrl(
                          row.value,
                          selectedService.categoryName.toLowerCase().includes('website') ||
                            row.label.toLowerCase().includes('website') ||
                            row.label.toLowerCase().includes('dashboard') ||
                            row.label.toLowerCase().includes('link'),
                        )
                      : ''
                    const displayValue = row.value?.trim()

                    return (
                      <div
                        key={row.key}
                        className="rounded-xl border border-[#e3e8f0] bg-white px-4 py-3.5 transition hover:border-[#cbd5e1] hover:shadow-sm"
                        style={{
                          animation: 'csvFadeUp 240ms ease-out both',
                          animationDelay: `${Math.min(idx * 45, 360)}ms`,
                        }}
                      >
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                          {row.label}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-3">
                          {row.routeTo ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedServiceId(null)
                                void navigate({ to: row.routeTo as '/customers/details' | '/customers/help-support' })
                              }}
                              className="text-left text-[14px] font-semibold text-blue-700 hover:underline"
                            >
                              {displayValue || row.emptyText}
                            </button>
                          ) : !displayValue ? (
                            <span className="text-[13px] font-medium text-[#94a3b8]">
                              {row.emptyText}
                            </span>
                          ) : href ? (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-w-0 items-center gap-1.5 break-all text-[14px] font-semibold text-blue-700 hover:underline"
                            >
                              <span>{displayValue}</span>
                              <ExternalLink size={14} className="shrink-0" />
                            </a>
                          ) : row.isSecret ? (
                            <span className="break-all text-[14px] font-semibold text-[#111c33]">
                              {isRevealed ? displayValue : '••••••••'}
                            </span>
                          ) : (
                            <span className="break-all text-[14px] font-semibold text-[#111c33]">
                              {displayValue}
                            </span>
                          )}

                          {displayValue && !row.routeTo && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              {row.isSecret && (
                                <button
                                  type="button"
                                  onClick={() => toggleReveal(row.key)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e3e8f0] bg-[#f8fafc] text-[#64748b] hover:text-[#111c33]"
                                  title={isRevealed ? 'Hide password' : 'Show password'}
                                >
                                  {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void copyValue(row.key, displayValue)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e3e8f0] bg-[#f8fafc] text-[#64748b] hover:text-[#111c33]"
                                title={`Copy ${row.label}`}
                              >
                                {copiedKey === row.key ? <Check size={14} className="text-green-700" /> : <Copy size={14} />}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex justify-end border-t border-[#e3e8f0] bg-white px-6 py-4">
                <button
                  type="button"
                  onClick={() => setSelectedServiceId(null)}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-blue-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
