import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../../../components/ui/Button'
import { LoadingState } from '../../../components/ui/LoadingState'
import { Pill, type PillTone } from '../../../components/ui/Pill'
import { fetchDeliveryServices, isLinkExpired, replyToDelivery } from '../../../api/public-links.api'
import { readDeliveryLink, type DeliveryLink } from '../linkData'
import { LinkDetails, LinkNotice, PublicLinkPage } from '../PublicLinkPage'

const STATUS: Record<string, { label: string; tone: PillTone }> = {
  COMPLETED: { label: 'Completed', tone: 'success' },
  IN_PROGRESS: { label: 'In progress', tone: 'info' },
  PENDING: { label: 'Pending', tone: 'warning' },
  PENDING_CUSTOMER_ACK: { label: 'Waiting for your reply', tone: 'warning' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
}

/** The work has started, so the customer can answer. The server has the same rule. */
const canAnswer = (status: string) => status === 'IN_PROGRESS' || status === 'PENDING_CUSTOMER_ACK'

const EXPIRED = 'This link has expired. Please ask your MBG Card contact to send a new one.'

/** Public: /customer/delivery/{id}?token=...&departmentType=... from the "Confirmation Delivery Of Services" email. */
export function DeliveryConfirmationPage() {
  // Kept in memory only: the token in the link is a login of the customer.
  const [link] = useState(() => readDeliveryLink(window.location.pathname, window.location.search))

  useEffect(() => {
    if (window.location.search) window.history.replaceState({}, document.title, window.location.pathname)
  }, [])

  return (
    <PublicLinkPage title="Confirm your services">
      {link ? <DeliveryServicesCard link={link} /> : (
        <LinkNotice tone="error">
          This link is not complete. Please open it again from the email you received.
        </LinkNotice>
      )}
    </PublicLinkPage>
  )
}

function DeliveryServicesCard({ link }: { link: DeliveryLink }) {
  const { customerId, departmentType, token } = link
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['public-delivery', customerId, departmentType],
    queryFn: () => fetchDeliveryServices(customerId, token),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  // For the server a rejected service is simply in progress again, so this visit remembers the answer.
  const [rejected, setRejected] = useState<string[]>([])
  const [rejecting, setRejecting] = useState('')

  if (isPending) return <LoadingState message="Loading your services..." />
  if (error && !data) {
    return isLinkExpired(error) ? <LinkNotice tone="error">{EXPIRED}</LinkNotice> : (
      <>
        <LinkNotice tone="error">Your services could not be loaded. Please try again.</LinkNotice>
        <Button fullWidth className="justify-center" loading={isFetching} onClick={() => void refetch()}>Try again</Button>
      </>
    )
  }

  const services = (data.departments?.find(({ department }) => department === departmentType)?.subServices ?? [])
    .map(({ name, status }) => ({ name, status: (status ?? '').toUpperCase() }))
  const open = services.filter(({ name, status }) => status !== 'COMPLETED' && status !== 'CANCELLED' && !rejected.includes(name))
  const ready = open.every(({ status }) => canAnswer(status))
  const delivered = open.length === 0 && services.some(({ status }) => status === 'COMPLETED')

  const reject = async (name: string) => {
    setRejecting(name)
    setSaveError('')
    try {
      await replyToDelivery(customerId, departmentType, name, 'IN_PROGRESS', token)
      setRejected((names) => [...names, name])
    } catch (reason) {
      setSaveError(isLinkExpired(reason) ? EXPIRED : 'Your answer could not be saved. Please try again, or tell your MBG Card contact.')
    }
    setRejecting('')
  }

  const confirm = async () => {
    setSaving(true)
    setSaveError('')
    let saved = 0
    let failure: unknown
    for (const { name } of open) {
      try {
        await replyToDelivery(customerId, departmentType, name, 'COMPLETED', token)
        saved += 1
      } catch (reason) {
        failure = reason
        if (isLinkExpired(reason)) break
      }
    }
    if (failure) {
      setSaveError(
        isLinkExpired(failure) ? EXPIRED
          : saved > 0 ? `${saved} of ${open.length} services were confirmed. Please try the others again.`
            : 'Your confirmation could not be saved. Please try again, or tell your MBG Card contact.',
      )
    }
    if (saved > 0) await refetch()
    setSaving(false)
  }

  return (
    <>
      <LinkDetails
        rows={[
          { label: 'Name', value: data.customerName ?? '' },
          { label: 'Customer ID', value: String(data.customerId ?? customerId) },
          { label: 'Department', value: departmentType.replace(/_DEPARTMENT$/i, '').replace(/_/g, ' ') },
        ]}
      />
      {services.length === 0 ? (
        <LinkNotice tone="warning">No services were found for this department.</LinkNotice>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          {services.map(({ name, status }, index) => (
            <li key={`${name}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 break-words text-slate-900">{name}</span>
              {rejected.includes(name) ? <Pill size="sm" tone="danger">Rejected</Pill> : (
                <span className="flex shrink-0 items-center gap-2">
                  <Pill size="sm" tone={STATUS[status]?.tone}>{STATUS[status]?.label ?? (status || 'Unknown')}</Pill>
                  {canAnswer(status) && (
                    <Button size="sm" variant="secondary" aria-label={`Reject ${name}`} loading={rejecting === name} disabled={saving || Boolean(rejecting)} onClick={() => void reject(name)}>
                      Reject
                    </Button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {saveError && <LinkNotice tone="error">{saveError}</LinkNotice>}
      {rejected.length > 0 && (
        <LinkNotice tone="success">Your answer is saved. The MBG Card team can see which services you rejected.</LinkNotice>
      )}
      {delivered && rejected.length === 0 ? (
        <LinkNotice tone="success">Thank you. All services are confirmed as delivered. You can close this page.</LinkNotice>
      ) : open.length > 0 && (
        <>
          <Button size="lg" fullWidth className="justify-center" disabled={!ready || Boolean(rejecting)} loading={saving} onClick={() => void confirm()}>
            {rejected.length > 0 ? 'Confirm the others as delivered' : 'Confirm all as delivered'}
          </Button>
          {!ready && (
            <p className="text-xs text-slate-500 text-center">
              Some services have not started yet. You can confirm when all of them have started.
            </p>
          )}
        </>
      )}
    </>
  )
}
