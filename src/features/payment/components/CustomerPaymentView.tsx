import { useState, useEffect, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { RotateCw, Copy, Check, Eye, ExternalLink } from 'lucide-react'
import {
  fetchPaymentAgents,
  fetchPayments,
  type PaymentInfoItem,
  type PaymentFetchResponse,
} from '../../../api/payment.api'
import {
  DashCard,
  Kpi,
  KpiRow,
  SplitBar,
  Segmented,
  Chip,
  type DashTone,
  type SplitPart,
} from '../../../components/dash/Dash'
import { getSession } from '../../../app/auth/session'
import { fmt, pct } from '../../../components/dash/format'
import { Modal } from '../../../components/ui/Modal'
import { IconButton } from '../../../components/ui/IconButton'
import { Button } from '../../../components/ui/Button'
import { SearchInput } from '../../../components/ui/SearchInput'
import { TablePagination } from '../../../components/ui/TablePagination'
import { useReportSetup } from '../../sales/pipeline/useReportSetup'
import './CustomerPaymentView.css'

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})

function formatRupees(amount: number | string | undefined | null): string {
  const num = typeof amount === 'number' ? amount : Number(amount) || 0
  return rupees.format(num)
}

/**
 * The payments API sends LocalDateTime values. In production Jackson writes them as arrays
 * ([2026, 12, 19, 13, 35, 59]); React printed those as "20261219133559". ISO text
 * ("2026-12-19T13:35:59") and a 14-digit "yyyyMMddHHmmss" string are read as well.
 */
function toDate(value: unknown): Date | null {
  let parts: number[] | null = null
  if (Array.isArray(value)) {
    parts = value.map(Number)
  } else if (typeof value === 'string') {
    const text = value.trim()
    const compact = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(text)
    if (compact) {
      parts = compact.slice(1).map(Number)
    } else if (/^\[?\s*\d{4}\s*,\s*\d{1,2}\s*,\s*\d{1,2}(\s*,\s*\d+){0,4}\s*\]?$/.test(text)) {
      parts = text.replace(/^\[|\]$/g, '').split(',').map((part) => Number(part.trim()))
    } else {
      // ISO text. With a zone (Z / +05:30) the browser converts it; without one it is local time.
      const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(text)
      if (iso?.[7]) {
        const date = new Date(text)
        return Number.isNaN(date.getTime()) ? null : date
      }
      if (iso) parts = iso.slice(1, 7).filter((part) => part !== undefined).map(Number)
    }
  }
  if (!parts || parts.length < 3 || parts.some((part) => !Number.isFinite(part))) return null
  const [year, month, day, hour = 0, minute = 0, second = 0] = parts
  const date = new Date(year, month - 1, day, hour, minute, second)
  return Number.isNaN(date.getTime()) ? null : date
}

/** "19 Dec, 1:35 pm" (the year is added when it is not this year). Falls back to the raw value. */
function formatWhen(value: unknown): string {
  if (value == null || value === '') return '—'
  const date = toDate(value)
  if (!date) return Array.isArray(value) ? value.join(', ') : String(value)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  const day = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
  return `${day}, ${time}`
}

const STATUS: Record<string, { label: string; tone: DashTone }> = {
  PAID: { label: 'Paid', tone: 'done' },
  PENDING: { label: 'Pending', tone: 'waiting' },
  CREATED: { label: 'Created', tone: 'active' },
  EXPIRED: { label: 'Expired', tone: 'late' },
  CANCELLED: { label: 'Cancelled', tone: 'muted' },
}

function statusOf(status?: string): { label: string; tone: DashTone } {
  const key = (status || '').toUpperCase()
  return STATUS[key] ?? { label: key ? key.charAt(0) + key.slice(1).toLowerCase() : 'Unknown', tone: 'muted' }
}

type StatusTab = 'all' | 'paid' | 'pending' | 'created' | 'expired'

export function CustomerPaymentView() {
  const [data, setData] = useState<PaymentFetchResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters & Pagination
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusTab>('all')
  const [agent, setAgent] = useState('')
  const role = getSession()?.user.role
  const { data: setup } = useReportSetup(role === 'USER')
  // A leader chooses in their own team. A sales agent sees only their own payments, so there is nobody to choose.
  const seesAll = role === 'ADMIN' || role === 'HEAD' || setup?.scope === 'TEAM'
  const { data: agents = [] } = useQuery({ queryKey: ['payment-agents'], queryFn: fetchPaymentAgents, enabled: seesAll, retry: false })
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  // Details modal & clipboard
  const [selectedPayment, setSelectedPayment] = useState<PaymentInfoItem | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(0)
    }, 350)
    return () => clearTimeout(timer)
  }, [search])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchPayments({
        search: debouncedSearch.trim(),
        status: statusFilter,
        agent,
        page,
        pageSize,
      })
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch payment records')
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, statusFilter, agent, page, pageSize])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleCopyLink = (link?: string, id?: string) => {
    if (!link) return
    navigator.clipboard.writeText(link).catch(() => {})
    setCopiedId(id || link)
    setTimeout(() => setCopiedId(null), 2500)
  }

  const changeStatus = (next: StatusTab) => {
    setStatusFilter(next)
    setPage(0)
  }

  const payments = data?.payments ?? []
  const totalElements = data?.totalElements ?? 0
  const firstLoad = loading && !data

  const total = data?.totalPayments ?? 0
  const paid = data?.totalPaid ?? 0
  const pending = data?.totalPending ?? 0
  const created = data?.totalCreated ?? 0
  const expired = data?.totalExpired ?? 0

  const statusParts: SplitPart[] = [
    { key: 'paid', label: 'Paid', value: paid, tone: 'done' },
    { key: 'pending', label: 'Pending', value: pending, tone: 'waiting' },
    { key: 'created', label: 'Created', value: created, tone: 'active' },
    { key: 'expired', label: 'Expired', value: expired, tone: 'late' },
  ]

  const tabCount = (label: string, count: number) => (
    <>
      {label}
      <span className="pay-view__count">{fmt(count)}</span>
    </>
  )
  const statusTabs: { value: StatusTab; label: ReactNode }[] = [
    { value: 'all', label: tabCount('All', total) },
    { value: 'paid', label: tabCount('Paid', paid) },
    { value: 'pending', label: tabCount('Pending', pending) },
    { value: 'created', label: tabCount('Created', created) },
    { value: 'expired', label: tabCount('Expired', expired) },
  ]

  const openDetails = (payment: PaymentInfoItem) => {
    setSelectedPayment(payment)
    setDetailsOpen(true)
  }

  const detail = selectedPayment
  const detailStatus = statusOf(detail?.paymentStatus)
  const detailCopied = Boolean(detail?.paymentLink && copiedId === detail.paymentLink)

  return (
    <div className="dash-page pay-view">
      {/* The title is in the top bar. */}
      <div className="pay-view__bar">
        {agents.length > 0 && (
          <select aria-label="Sales person" value={agent} className={agent ? 'is-set' : undefined} onChange={(event) => { setAgent(event.target.value); setPage(0) }}>
            <option value="">All people</option>
            {agents.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
        <span>{firstLoad ? 'Loading…' : `${fmt(total)} payment links`}</span>
        <button
          type="button"
          className="dash-icon-btn"
          onClick={() => loadData()}
          disabled={loading}
          title="Refresh"
          aria-label="Refresh payments"
        >
          <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <KpiRow>
        <Kpi label="Total" value={fmt(total)} note="links" loading={firstLoad} onClick={() => changeStatus('all')} />
        <Kpi
          label="Paid"
          value={`${pct(paid, total)}%`}
          percent={pct(paid, total)}
          tone="done"
          note={<><b>{fmt(paid)}</b> paid</>}
          loading={firstLoad}
          onClick={() => changeStatus('paid')}
        />
        <Kpi
          label="Pending"
          value={`${pct(pending, total)}%`}
          percent={pct(pending, total)}
          tone="waiting"
          note={<><b>{fmt(pending)}</b> pending</>}
          loading={firstLoad}
          onClick={() => changeStatus('pending')}
        />
        <Kpi
          label="Expired"
          value={`${pct(expired, total)}%`}
          percent={pct(expired, total)}
          tone="late"
          note={<><b>{fmt(expired)}</b> expired</>}
          loading={firstLoad}
          onClick={() => changeStatus('expired')}
        />
      </KpiRow>

      <DashCard title="Status" aside={<span>{fmt(total)} links</span>}>
        <SplitBar parts={statusParts} size="lg" />
      </DashCard>

      {error && (
        <div className="pay-view__error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => loadData()}>
            Retry
          </button>
        </div>
      )}

      <DashCard className="pay-view__list">
        <div className="pay-view__toolbar">
          <Segmented<StatusTab>
            label="Payment status"
            value={statusFilter}
            onChange={changeStatus}
            options={statusTabs}
          />
          <div className="pay-view__search">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Name, email or phone"
              ariaLabel="Search payments"
            />
          </div>
        </div>

        <div className="pay-view__table-wrap">
          <table className="pay-view__table">
            <thead>
              <tr>
                <th scope="col" className="is-num">#</th>
                <th scope="col">Customer</th>
                <th scope="col">Contact</th>
                {seesAll && <th scope="col">Sales person</th>}
                <th scope="col" className="is-num">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col">Expires</th>
                <th scope="col" className="pay-view__actions-col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td className="is-num"><span className="dash-skel pay-view__skel--xs" /></td>
                    <td><span className="dash-skel pay-view__skel--lg" /></td>
                    {seesAll && <td><span className="dash-skel pay-view__skel--md" /></td>}
                    <td><span className="dash-skel pay-view__skel--md" /></td>
                    <td className="is-num"><span className="dash-skel pay-view__skel--sm" /></td>
                    <td><span className="dash-skel pay-view__skel--sm" /></td>
                    <td><span className="dash-skel pay-view__skel--md" /></td>
                    <td><span className="dash-skel pay-view__skel--md" /></td>
                    <td><span className="dash-skel pay-view__skel--md" /></td>
                  </tr>
                ))
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={seesAll ? 9 : 8} className="pay-view__empty">
                    <b>No payments</b>
                    <span>
                      {debouncedSearch ? `Nothing matches "${debouncedSearch}"` : 'Nothing in this status'}
                    </span>
                  </td>
                </tr>
              ) : (
                payments.map((p, idx) => {
                  const status = statusOf(p.paymentStatus)
                  const rowNum = page * pageSize + idx + 1
                  const isCopied = copiedId === (p.paymentsInfoId || p.paymentLink)

                  return (
                    <tr key={p.paymentsInfoId || p.referenceId || idx}>
                      <td className="is-num pay-view__rownum">{rowNum}</td>

                      <td>
                        <div className="pay-view__primary">{p.customerName || 'Unnamed'}</div>
                        {p.description && (
                          <div className="pay-view__secondary pay-view__clip" title={p.description}>
                            {p.description}
                          </div>
                        )}
                      </td>

                      <td>
                        <div className="pay-view__phone">{p.customerPhone || '—'}</div>
                        <div className="pay-view__secondary pay-view__clip" title={p.customerEmail || undefined}>
                          {p.customerEmail || '—'}
                        </div>
                      </td>

                      {seesAll && <td><div className="pay-view__clip pay-view__agent" title={p.agentName ?? undefined}>{p.agentName || '—'}</div></td>}

                      <td className="is-num pay-view__amount">{formatRupees(p.amount)}</td>

                      <td>
                        <Chip tone={status.tone}>{status.label}</Chip>
                      </td>

                      <td className="pay-view__when">{formatWhen(p.createdAt)}</td>

                      <td className="pay-view__when">{formatWhen(p.linkExpireAt)}</td>

                      <td>
                        <div className="pay-view__actions">
                          {p.paymentLink ? (
                            <>
                              <IconButton
                                label={isCopied ? 'Copied' : 'Copy payment link'}
                                icon={isCopied ? <Check size={16} /> : <Copy size={16} />}
                                className={isCopied ? 'pay-view__copied' : undefined}
                                onClick={() => handleCopyLink(p.paymentLink, p.paymentsInfoId)}
                              />
                              <a
                                href={p.paymentLink}
                                target="_blank"
                                rel="noreferrer"
                                className="ui-icon-btn ui-icon-btn--default ui-icon-btn--md"
                                aria-label="Open payment link"
                                title={p.paymentLink}
                              >
                                <ExternalLink size={16} aria-hidden="true" />
                              </a>
                            </>
                          ) : null}
                          <IconButton
                            label="View details"
                            icon={<Eye size={16} />}
                            onClick={() => openDetails(p)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          className="pay-view__pager"
          page={page}
          pageSize={pageSize}
          totalResults={totalElements}
          disabled={loading}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setPage(0)
          }}
        />
      </DashCard>

      <Modal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="Payment details"
        description={detail ? `Ref ${detail.referenceId || detail.paymentsInfoId || '—'}` : undefined}
        size="md"
      >
        {detail ? (
          <div className="pay-view__detail">
            <dl className="pay-view__facts">
              <div>
                <dt>Customer</dt>
                <dd>{detail.customerName || '—'}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd className="is-strong">{formatRupees(detail.amount)}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{detail.customerPhone || '—'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd className="pay-view__clip" title={detail.customerEmail || undefined}>
                  {detail.customerEmail || '—'}
                </dd>
              </div>
              {detail.agentName && (
                <div>
                  <dt>Sales person</dt>
                  <dd className="pay-view__clip" title={detail.agentName}>{detail.agentName}</dd>
                </div>
              )}
              <div>
                <dt>Status</dt>
                <dd>
                  <Chip tone={detailStatus.tone}>{detailStatus.label}</Chip>
                </dd>
              </div>
              <div>
                <dt>Payment ID</dt>
                <dd className="pay-view__mono pay-view__clip" title={detail.paymentId || undefined}>
                  {detail.paymentId || '—'}
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatWhen(detail.createdAt)}</dd>
              </div>
              <div>
                <dt>Paid</dt>
                <dd>{formatWhen(detail.paidAt)}</dd>
              </div>
            </dl>

            {detail.paymentLink && (
              <div className="pay-view__link">
                <label htmlFor="pay-view-link">Payment link</label>
                <div className="pay-view__link-row">
                  <input id="pay-view-link" type="text" readOnly value={detail.paymentLink} />
                  <Button
                    variant="secondary"
                    leftIcon={detailCopied ? <Check size={14} /> : <Copy size={14} />}
                    onClick={() => handleCopyLink(detail.paymentLink)}
                  >
                    {detailCopied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            )}

            <div className="pay-view__detail-foot">
              <Button variant="secondary" onClick={() => setDetailsOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
