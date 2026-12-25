import { useState, useEffect } from 'react'
import { getCustomerSession } from '../../features/customers/hooks/useCustomerSession'
import { CustomerWelcomeBanner } from './CustomerWelcomeBanner'
import { CustomerServicesSection } from './CustomerServicesSection'
import { LatestUpdatesCard } from './LatestUpdatesCard'
import { CustomerHelpCenterCard } from './CustomerHelpCenterCard'
import { Icon } from '../head/shared/Icon'
import { LoadingState } from '../ui/LoadingState'
import { RefreshButton } from '../ui/RefreshButton'
import {
  fetchCustomerDashboardData,
  submitCustomerTicket,
} from './api/customer-dashboard.api'
import type {
  CreateTicketInput,
  CustomerDashboardData,
} from './types/customer-dashboard.types'

function formatStatus(value?: string) {
  const normalized = (value || 'PENDING').replace(/_/g, ' ').toLowerCase()
  return normalized.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

const statusTagClass =
  'inline-flex items-center rounded-full bg-[#fff3d6] px-3 py-1 text-[13px] font-semibold leading-none text-[#7a4b00]'

export function CustomerDashboardView() {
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

  async function handleTicketSubmit(input: CreateTicketInput) {
    const newTicket = await submitCustomerTicket(input)
    setData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        tickets: [newTicket, ...prev.tickets],
      }
    })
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

  return (
    <div
      className={`cdb-view mx-auto w-full max-w-[1600px] bg-[#f6f8fb] text-[#111c33] transition-opacity ${
        isRefreshing ? 'pointer-events-none opacity-60' : ''
      }`}
      aria-busy={isRefreshing}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] [font-weight:700] leading-tight text-[#111c33]">
            Welcome, {firstName}
          </h1>
          <p className="mt-1 text-[14px] text-[#56627a]">{data.profile.companyName}</p>
        </div>
        <RefreshButton
          onRefresh={refreshDashboard}
          isRefreshing={isRefreshing}
          label="dashboard"
          className="shrink-0"
        />
      </div>

      <div className="mt-4 flex flex-col gap-4 min-[701px]:mt-6 min-[701px]:gap-6">
        <CustomerWelcomeBanner profile={data.profile} />

        <div className="grid grid-cols-1 gap-4 min-[701px]:grid-cols-[3fr_2fr] min-[701px]:gap-6">
          <div className="min-w-0">
            <CustomerServicesSection services={data.services} tickets={data.tickets} />
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <section className="rounded-xl border border-[#e3e8f0] bg-white px-6 py-5" aria-labelledby="customer-invoice-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="customer-invoice-title" className="text-[18px] [font-weight:700] text-[#111c33]">
                  Invoice
                </h2>
                {data.billUrl ? (
                  <span className={statusTagClass}>{formatStatus(data.bill?.status)}</span>
                ) : null}
              </div>

              {!data.billUrl ? (
                <p className="mt-3 text-[13px] leading-relaxed text-[#56627a]">
                  Your bill isn’t uploaded yet. View and download will appear here once it is.
                </p>
              ) : (
                <div className="mt-4 flex flex-col gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#111c33]">
                      {data.bill?.invoiceNo || 'Your invoice'}
                    </p>
                    {data.bill?.date ? (
                      <p className="mt-0.5 text-[13px] text-[#56627a]">{data.bill.date}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={data.billUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#e3e8f0] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#111c33] transition hover:bg-[#f6f8fb]"
                    >
                      <Icon name="eye" size={17} />
                      View
                    </a>
                    <button
                      type="button"
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1d4ed8] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1e40af] disabled:opacity-60"
                      disabled={isDownloadingBill}
                      onClick={handleDownloadBill}
                    >
                      <Icon name="download" size={17} />
                      {isDownloadingBill ? 'Downloading...' : 'Download'}
                    </button>
                  </div>
                </div>
              )}
            </section>

            <CustomerHelpCenterCard
              tickets={data.tickets}
              onSubmitTicket={handleTicketSubmit}
            />

            <LatestUpdatesCard updates={data.updates} />
          </div>
        </div>
      </div>
    </div>
  )
}
