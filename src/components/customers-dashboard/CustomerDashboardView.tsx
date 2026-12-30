import { useState, useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Building2,
  Globe,
  Headphones,
  Layers,
  MapPin,
  Megaphone,
  PenTool,
  Receipt,
  UserCheck,
  Zap,
} from 'lucide-react'
import { getCustomerSession } from '../../features/customers/hooks/useCustomerSession'
import { LatestUpdatesCard } from './LatestUpdatesCard'
import { Icon } from '../head/shared/Icon'
import { LoadingState } from '../ui/LoadingState'
import { RefreshButton } from '../ui/RefreshButton'
import { fetchCustomerDashboardData } from './api/customer-dashboard.api'
import type {
  CustomerDashboardData,
  CustomerServiceItem,
} from './types/customer-dashboard.types'

function formatStatus(value?: string) {
  const normalized = (value || 'PENDING').replace(/_/g, ' ').toLowerCase()
  return normalized.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

const SERVICE_ORDER = [
  ['onboarding'],
  ['website'],
  ['automation'],
  ['google'],
  ['ads', 'advert', 'marketing'],
  ['support', 'help'],
  ['creative', 'smo'],
  ['billing', 'invoice', 'payment'],
]

function getServiceOrder(name: string) {
  const normalized = name.toLowerCase()
  const rank = SERVICE_ORDER.findIndex((keywords) =>
    keywords.some((keyword) => normalized.includes(keyword)),
  )
  return rank === -1 ? Number.MAX_SAFE_INTEGER : rank
}

function renderServiceIcon(name: string) {
  const s = name.toLowerCase()
  if (s.includes('onboarding')) return <UserCheck size={17} strokeWidth={2} />
  if (s.includes('website') || s.includes('web')) return <Globe size={17} strokeWidth={2} />
  if (s.includes('automation') || s.includes('autowebsion')) return <Zap size={17} strokeWidth={2} />
  if (s.includes('google') || s.includes('gmb')) return <MapPin size={17} strokeWidth={2} />
  if (s.includes('ads') || s.includes('advert') || s.includes('marketing')) return <Megaphone size={17} strokeWidth={2} />
  if (s.includes('support') || s.includes('help')) return <Headphones size={17} strokeWidth={2} />
  if (s.includes('creative') || s.includes('smo')) return <PenTool size={17} strokeWidth={2} />
  if (s.includes('billing') || s.includes('invoice') || s.includes('payment')) return <Receipt size={17} strokeWidth={2} />
  return <Layers size={17} strokeWidth={2} />
}

function getServiceTileStyle(status: CustomerServiceItem['status']) {
  if (status === 'Completed') {
    return {
      iconBox: 'bg-[#ecfdf3] text-green-700',
      statusText: 'text-green-700',
    }
  }
  if (status === 'In progress') {
    return {
      iconBox: 'bg-[#eef4ff] text-blue-700',
      statusText: 'text-blue-700',
    }
  }
  return {
    iconBox: 'bg-[#fff3d6] text-[#7a4b00]',
    statusText: 'text-[#9a5b00]',
  }
}

const statusTagClass =
  'inline-flex items-center rounded-full bg-[#fff3d6] px-3 py-1 text-[13px] font-semibold leading-none text-[#7a4b00]'

export function CustomerDashboardView() {
  const navigate = useNavigate()
  const [data, setData] = useState<CustomerDashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isDownloadingBill, setIsDownloadingBill] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    let isMounted = true
    async function loadData() {
      try {
        const res = await fetchCustomerDashboardData()
        if (isMounted) {
          setData(res)
          setLoadError('')
        }
      } catch (err) {
        console.error('Failed to load customer dashboard data:', err)
        if (isMounted) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load dashboard data.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    }
    loadData()
    return () => {
      isMounted = false
    }
  }, [reloadKey])

  function refreshDashboard() {
    setIsRefreshing(true)
    setReloadKey((key) => key + 1)
  }

  async function handleDownloadBill() {
    if (!data?.billUrl || isDownloadingBill) return
    setIsDownloadingBill(true)
    try {
      const response = await fetch(data.billUrl)
      if (!response.ok) throw new Error('Unable to download bill')
      const blobUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = getBillFileName(data.billUrl)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(blobUrl)
    } catch {
      window.open(data.billUrl, '_blank', 'noopener,noreferrer')
    } finally {
      setIsDownloadingBill(false)
    }
  }

  function getBillFileName(url: string) {
    try {
      return decodeURIComponent(new URL(url).pathname.split('/').pop() || 'MBG-Card-Bill.pdf')
    } catch {
      return 'MBG-Card-Bill.pdf'
    }
  }

  if (isLoading) {
    return (
      <div className="cdb-body">
        <LoadingState message="Loading dashboard..." />
      </div>
    )
  }

  if (!getCustomerSession()) {
    return (
      <div className="cdb-body" role="alert" style={{ padding: '40px 0', textAlign: 'center' }}>
        <p style={{ marginBottom: '12px' }}>Please sign in to see your dashboard.</p>
        <a href="/login" className="cdb-btn-primary" style={{ display: 'inline-block', textDecoration: 'none' }}>
          Sign in
        </a>
      </div>
    )
  }

  if (loadError || !data) {
    return (
      <div className="cdb-body" role="alert" style={{ padding: '40px 0', textAlign: 'center' }}>
        {loadError || 'Dashboard data is unavailable.'}
        <RefreshButton onRefresh={refreshDashboard} isRefreshing={isRefreshing} label="dashboard" className="ml-2 align-middle" />
      </div>
    )
  }

  const trimmedClientName = data.profile.clientName.trim()
  const firstName = trimmedClientName ? trimmedClientName.split(/\s+/)[0] : data.profile.companyName

  const sortedServices = [...data.services].sort(
    (a, b) => getServiceOrder(a.categoryName) - getServiceOrder(b.categoryName),
  )
  const totalServices = sortedServices.length
  const completedCount = sortedServices.filter((s) => s.status === 'Completed').length
  const inProgressCount = sortedServices.filter((s) => s.status === 'In progress').length
  const pendingCount = sortedServices.filter((s) => s.status === 'Pending').length
  const completedPercent = totalServices > 0 ? Math.round((completedCount / totalServices) * 100) : 0

  const radius = 38
  const circumference = 2 * Math.PI * radius
  const progressArc = totalServices > 0 ? (completedCount / totalServices) * circumference : 0

  return (
    <div
      className={`cdb-view mx-auto w-full max-w-[1600px] bg-[#f6f8fb] text-[#111c33] transition-opacity ${
        isRefreshing ? 'pointer-events-none opacity-60' : ''
      }`}
      aria-busy={isRefreshing}
    >
      <div className="flex flex-col gap-4 min-[701px]:gap-5">
        {/* Top Hero Banner */}
        <section className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-gradient-to-r from-[#1d4ed8] to-[#1e40af] px-6 py-6 text-white shadow-sm">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-blue-700 shadow-sm">
                <Building2 size={16} strokeWidth={2} />
              </span>
              <span className="inline-flex items-center rounded-lg bg-white px-3 py-1 text-[12px] font-semibold text-[#111c33] shadow-sm">
                {data.profile.companyName}
              </span>
            </div>

            <h1 className="mt-4 text-[28px] [font-weight:700] leading-tight text-white">
              Welcome, {firstName}
            </h1>
            <p className="mt-1 text-[13px] text-blue-100">
              {[data.profile.packageName, data.profile.packageDuration].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="10"
              />
              {progressArc > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${progressArc} ${circumference}`}
                />
              )}
            </svg>
            <div className="absolute flex flex-col items-center text-center">
              <span className="text-[20px] [font-weight:700] leading-none text-white">
                {completedPercent}%
              </span>
              <span className="mt-1 text-[11px] font-medium text-blue-100">completed</span>
            </div>
          </div>
        </section>

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-[#dbe4ff] bg-[#eef2ff] px-5 py-4">
            <p className="text-[24px] [font-weight:700] leading-none text-[#1e3a8a]">
              {totalServices}
            </p>
            <p className="mt-2 text-[13px] font-medium text-[#475569]">Total services</p>
          </div>
          <div className="rounded-xl border border-[#bbf7d0] bg-[#ecfdf3] px-5 py-4">
            <p className="text-[24px] [font-weight:700] leading-none text-green-700">
              {completedCount}
            </p>
            <p className="mt-2 text-[13px] font-medium text-green-800">Completed</p>
          </div>
          <div className="rounded-xl border border-[#bfdbfe] bg-[#eef4ff] px-5 py-4">
            <p className="text-[24px] [font-weight:700] leading-none text-blue-700">
              {inProgressCount}
            </p>
            <p className="mt-2 text-[13px] font-medium text-blue-800">In progress</p>
          </div>
          <div className="rounded-xl border border-[#fed7aa] bg-[#fff3d6] px-5 py-4">
            <p className="text-[24px] [font-weight:700] leading-none text-[#9a3412]">
              {pendingCount}
            </p>
            <p className="mt-2 text-[13px] font-medium text-[#7a4b00]">Pending</p>
          </div>
        </div>

        {/* Middle Split: Your services (left) & Latest updates (right) */}
        <div className="grid grid-cols-1 gap-4 min-[701px]:grid-cols-[3fr_2fr] min-[701px]:gap-5">
          <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] [font-weight:700] text-[#111c33]">Your services</h2>
              <button
                type="button"
                onClick={() => void navigate({ to: '/customers/services' })}
                className="text-[12px] font-semibold text-blue-700 hover:underline"
              >
                View details
              </button>
            </div>

            {sortedServices.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#56627a]">No services yet.</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {sortedServices.map((service) => {
                  const style = getServiceTileStyle(service.status)
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => void navigate({ to: '/customers/services' })}
                      className="flex items-center gap-3 rounded-xl border border-[#e3e8f0] bg-white px-4 py-3 text-left transition hover:border-[#cbd5e1] hover:bg-[#f8fafc]"
                    >
                      <span
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.iconBox}`}
                      >
                        {renderServiceIcon(service.categoryName)}
                      </span>
                      <div className="min-w-0">
                        <p
                          className="truncate text-[14px] font-semibold text-[#111c33]"
                          title={service.categoryName}
                        >
                          {service.categoryName}
                        </p>
                        <p className={`mt-0.5 text-[12px] font-medium ${style.statusText}`}>
                          {service.status}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <LatestUpdatesCard updates={data.updates} />
        </div>

        {/* Bottom Full-Width Invoice Card */}
        <section
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e3e8f0] bg-white px-6 py-4"
          aria-labelledby="customer-invoice-title"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff3d6] text-[#7a4b00]">
              <Receipt size={18} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="customer-invoice-title" className="text-[16px] [font-weight:700] text-[#111c33]">
                  Invoice
                </h2>
                {data.billUrl ? (
                  <span className={statusTagClass}>{formatStatus(data.bill?.status)}</span>
                ) : null}
              </div>
              {!data.billUrl ? (
                <p className="mt-0.5 text-[13px] text-[#56627a]">
                  Not uploaded yet. It will appear here.
                </p>
              ) : (
                <p className="mt-0.5 truncate text-[13px] text-[#56627a]">
                  {[data.bill?.invoiceNo || 'Your invoice', data.bill?.date].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          {data.billUrl ? (
            <div className="flex flex-wrap gap-2">
              <a
                href={data.billUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#e3e8f0] bg-white px-4 py-2 text-[13px] font-semibold text-[#111c33] transition hover:bg-[#f6f8fb]"
              >
                <Icon name="eye" size={16} />
                View
              </a>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
                disabled={isDownloadingBill}
                onClick={handleDownloadBill}
              >
                <Icon name="download" size={16} />
                {isDownloadingBill ? 'Downloading...' : 'Download'}
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}
