import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Loader2, Mail, MessageCircle } from 'lucide-react'
import { fetchLeadPayment, sendProposalAgain, type LeadPayment, type OfferProgress } from '../../../api/lead-proposal.api'
import { fullAddress } from '../../customers/gstAutofill'
import { Badge } from '../pipeline/parts'
import { STATUS_LABEL } from '../utils/myLeads'
import { whatsAppLink } from '../utils/proposal'
import { usePoll } from '../../../app/realtime/usePoll'

export const leadPaymentKey = (leadId: string) => ['my-leads', 'payment', leadId]

const money = (amount?: number | null) => `₹${(amount ?? 0).toLocaleString('en-IN')}`
const when = (at: number) =>
  new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

/** The link, ready to copy or to send on WhatsApp. */
export function PaymentLinkRow({ payment, contact, name }: { payment: LeadPayment; contact?: string | null; name?: string | null }) {
  const [copied, setCopied] = useState(false)
  const link = payment.link ?? ''
  const chat = whatsAppLink(contact, name, payment)
  return (
    <div className="pay-link">
      <a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
      <div className="sp-row">
        <button
          type="button" className="sp-btn"
          onClick={() => void navigator.clipboard.writeText(link).then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2000)
          })}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy link'}
        </button>
        {chat && <a className="sp-btn" href={chat} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> Send on WhatsApp</a>}
      </div>
    </div>
  )
}

/** Mails the same proposal once more. */
export function MailAgainButton({ leadId, label = 'Send mail again' }: { leadId: string; label?: string }) {
  const queryClient = useQueryClient()
  const again = useMutation({
    mutationFn: async () => {
      const sent = await sendProposalAgain(leadId)
      queryClient.setQueryData(leadPaymentKey(leadId), sent.payment)
      if (sent.mailProblem) throw new Error(sent.mailProblem)
    },
  })
  return (
    <>
      <button type="button" className="sp-btn" disabled={again.isPending} onClick={() => again.mutate()}>
        {again.isPending ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />} {label}
      </button>
      {again.isSuccess && <span role="status" className="pay-note is-good">Mail sent.</span>}
      {again.error && <span role="alert" className="pay-note is-bad">{again.error.message}</span>}
    </>
  )
}

/** Whether the customer opened the page, what they filled in, and what is left to do after the payment. */
function Progress({ status, progress }: { status: LeadPayment['status']; progress: OfferProgress }) {
  const { openedAt, customer, customerId, registration } = progress
  return (
    <>
      {registration === 'DONE' && <p className="pay-note is-good">Customer registered{customerId ? ` (ID ${customerId})` : ''}.</p>}
      {registration === 'RUNNING' && <p className="pay-note">The customer is being registered. This takes a minute or two.</p>}
      {registration === 'BY_HAND' && (
        <p role="alert" className="pay-note is-bad">
          The customer is not registered yet. Change the status to “{STATUS_LABEL.DONE}” and enter the sale.
        </p>
      )}
      {status !== 'PAID' && (
        <p className="pay-note">
          {openedAt ? `Customer opened the page on ${when(openedAt)}` : 'Customer has not opened the page yet'}
          {customer && ' · Details filled in'}
        </p>
      )}
      {customer && (
        <dl className="pay-details">
          {[
            ['Name', customer.ownerName], ['Business', customer.businessName], ['GST number', customer.gstin],
            ['Mobile', customer.phone], ['Email', customer.email],
            ['Address', fullAddress(customer.address, customer.city, customer.state, customer.pinCode)],
          ].filter(([, text]) => text).map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}
        </dl>
      )}
    </>
  )
}

/** What was offered to this lead and whether it is paid. Razorpay is asked again while the link is open. */
export function LeadPaymentCard({ leadId, contact, name, onProposal }: {
  leadId: string
  contact?: string | null
  name?: string | null
  onProposal?: () => void
}) {
  const pollMs = usePoll(20_000, 60_000)
  const { data: payment, error } = useQuery({
    queryKey: leadPaymentKey(leadId),
    queryFn: () => fetchLeadPayment(leadId),
    refetchInterval: ({ state: { data } }) => (data?.status === 'OPEN' || data?.progress?.registration === 'RUNNING' ? pollMs : false),
    retry: false,
  })
  if (error) return <p role="alert" className="pay-note is-bad">The payment could not be loaded.</p>
  if (!payment) return <p className="pay-note">Loading...</p>
  const { status, price, discount } = payment
  return (
    <div className="pay">
      {status === 'NONE' ? <p className="pay-note">No proposal has been sent yet.</p> : (
        <>
          <div className="sp-row">
            {status === 'PAID' && <Badge tone="green">Payment done</Badge>}
            {status === 'OPEN' && <Badge tone="amber">Waiting for payment</Badge>}
            {status === 'ENDED' && <Badge tone="grey">Link has ended</Badge>}
            <b>{money(payment.amount)}</b>
            {Boolean(discount) && <span className="pay-note"><s>{money(price)}</s> · {money(discount)} off</span>}
          </div>
          <p className="pay-note">
            {[
              payment.plan,
              status === 'PAID' && payment.paidAt && `Paid on ${when(payment.paidAt)}`,
              status === 'PAID' && payment.paymentId,
              status === 'OPEN' && payment.endsAt && `Link works until ${when(payment.endsAt)}`,
              payment.mailedTo && payment.mailedAt && `Mailed to ${payment.mailedTo} on ${when(payment.mailedAt)}`,
            ].filter(Boolean).join(' · ')}
          </p>
          {payment.progress && <Progress status={status} progress={payment.progress} />}
        </>
      )}
      {status === 'OPEN' && payment.link && <PaymentLinkRow payment={payment} contact={contact} name={name} />}
      <div className="sp-row">
        {status === 'OPEN' && payment.price != null && <MailAgainButton leadId={leadId} />}
        {onProposal && (
          <button type="button" className={`sp-btn${status === 'OPEN' || status === 'PAID' ? '' : ' is-primary'}`} onClick={onProposal}>
            <Mail size={16} /> {status === 'NONE' ? 'Send proposal mail' : 'Send new proposal'}
          </button>
        )}
      </div>
    </div>
  )
}
