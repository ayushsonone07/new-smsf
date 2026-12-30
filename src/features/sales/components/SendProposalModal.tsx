import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Mail, MessageSquare } from 'lucide-react'
import { fetchSalesPackages } from '../../../api/leads.api'
import {
  previewProposal, sendProposal, type DiscountType, type ProposalPayload, type SentProposal,
} from '../../../api/lead-proposal.api'
import { fetchPlanAmounts } from '../../../api/register-business.api'
import { Badge } from '../pipeline/parts'
import { known } from '../utils/leadRow'
import { discountOf, packageChoices, planChoices } from '../utils/proposal'
import { AuditDialog } from './AuditDialog'
import { MailAgainButton, PaymentLinkRow, leadPaymentKey } from './LeadPaymentCard'
import './Proposal.css'

export interface ProposalLead {
  leadId: string
  ownerName?: string | null
  businessName?: string | null
  email?: string | null
  contact?: string | null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^[6-9]\d{9}$/
const TYPES: Array<[DiscountType, string]> = [
  ['NONE', 'No discount'], ['PERCENT', 'Percent (%)'], ['AMOUNT', 'Rupees (₹)'], ['COUPON', 'Coupon code'],
]
const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`

/** The value, half a second after the last change. */
function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), 500)
    return () => window.clearTimeout(timer)
  }, [value])
  return settled
}

function Sent({ lead, result, name, contact, onClose }: { lead: ProposalLead; result: SentProposal; name: string; contact: string; onClose: () => void }) {
  const { payment, mailProblem } = result
  return (
    <div className="sp pay" style={{ padding: 0 }}>
      <div className="sp-row">
        {mailProblem ? <Badge tone="amber">Link made, mail not sent</Badge> : <Badge tone="green">Proposal sent</Badge>}
        <b>{money(payment.amount ?? 0)}</b>
      </div>
      <p className={`pay-note${mailProblem ? ' is-bad' : ''}`} role={mailProblem ? 'alert' : undefined}>
        {mailProblem || `The mail with the link went to ${payment.mailedTo}. The lead shows when the customer opens the page and pays.`}
      </p>
      <PaymentLinkRow payment={payment} contact={contact} name={name} />
      <div className="sp-row">
        {mailProblem && <MailAgainButton leadId={lead.leadId} label="Try the mail again" />}
        <button type="button" className="sp-btn is-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}

/** Plan, discount, send: the server makes the payment link for the price after discount and puts it in the mail. */
export function SendProposalModal({ lead, onClose, onSent }: {
  lead: ProposalLead
  onClose: () => void
  onSent: (result: SentProposal, customer: Pick<ProposalPayload, 'ownerName' | 'businessName' | 'customerEmail'>) => void
}) {
  const queryClient = useQueryClient()
  const { data: packages = [], isLoading, isError: noPackages } = useQuery({ queryKey: ['proposal', 'packages'], queryFn: fetchSalesPackages, select: packageChoices, staleTime: 300_000 })
  const { data: plans = [] } = useQuery({ queryKey: ['proposal', 'plans'], queryFn: fetchPlanAmounts, select: planChoices, staleTime: 300_000 })
  const [chosen, setChosen] = useState('')
  const [askedPrice, setAskedPrice] = useState('')
  const [type, setType] = useState<DiscountType>('NONE')
  const [value, setValue] = useState('')
  const [ownerName, setOwnerName] = useState(known(lead.ownerName) || known(lead.businessName))
  const [businessName, setBusinessName] = useState(known(lead.businessName))
  const [email, setEmail] = useState(EMAIL.test(known(lead.email)) ? known(lead.email) : '')
  const [phone, setPhone] = useState((lead.contact ?? '').replace(/\D/g, '').slice(-10))

  const [registerPlan, setRegisterPlan] = useState('')
  const [city, setCity] = useState<ProposalPayload['onboardingCity']>('Jabalpur')
  const [sendEmail, setSendEmail] = useState(true)
  const [sendWhatsApp, setSendWhatsApp] = useState(true)

  const plan = [...packages, ...plans].find((item) => item.id === chosen)
  const price = plan?.priceIsMinimum && Number(askedPrice) > plan.price ? Number(askedPrice) : plan?.price ?? 0
  const offer: ProposalPayload['offer'] | null = plan ? {
    packageKey: plan.packageKey,
    dynamicPlanId: plan.dynamicPlanId,
    price: plan.priceIsMinimum && askedPrice ? Number(askedPrice) : undefined,
    discountType: type !== 'NONE' && !value.trim() ? 'NONE' : type,
    discountValue: type === 'PERCENT' || type === 'AMOUNT' ? Number(value) || undefined : undefined,
    couponCode: type === 'COUPON' ? value.trim() : undefined,
  } : null
  const payload: ProposalPayload | null = offer && {
    offer, ownerName: ownerName.trim(), businessName: businessName.trim(), customerEmail: email.trim(), customerPhone: phone,
    registerPlanId: (plan?.packageKey && registerPlan) || undefined, onboardingCity: city,
    sendEmail, sendWhatsApp,
  }
  const settled = useSettled(JSON.stringify(payload))
  const preview = useQuery({
    queryKey: ['proposal', 'preview', lead.leadId, settled],
    queryFn: () => previewProposal(lead.leadId, JSON.parse(settled) as ProposalPayload),
    enabled: settled !== 'null',
    retry: false,
    placeholderData: (previous) => previous,
  })
  const checked = settled === JSON.stringify(payload) && !preview.isPlaceholderData ? preview.data : undefined
  const discount = checked?.discount ?? (type === 'COUPON' ? 0 : discountOf(price, type, Number(value)))
  const total = checked?.amount ?? price - discount

  const send = useMutation({
    mutationFn: () => sendProposal(lead.leadId, payload!),
    onSuccess: (result) => {
      queryClient.setQueryData(leadPaymentKey(lead.leadId), result.payment)
      onSent(result, { ownerName: ownerName.trim(), businessName: businessName.trim(), customerEmail: email.trim() })
    },
  })
  const missing = !plan ? 'Choose a plan.'
    : type !== 'NONE' && !value.trim() ? (type === 'COUPON' ? 'Enter the coupon code.' : 'Enter the discount.')
      : !ownerName.trim() ? 'Enter the customer’s name.'
        : sendEmail && !EMAIL.test(email.trim()) ? 'Enter the customer’s email.'
          : !PHONE.test(phone) ? 'Enter a 10-digit mobile number.'
            : !sendEmail && !sendWhatsApp ? 'Select Email or WhatsApp to send.' : ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!missing && checked && !send.isPending) send.mutate()
  }

  if (send.data) {
    return (
      <AuditDialog title="Send proposal mail" subtitle={ownerName} onClose={onClose}>
        <Sent lead={lead} result={send.data} name={ownerName} contact={phone} onClose={onClose} />
      </AuditDialog>
    )
  }
  return (
    <AuditDialog title="Send proposal mail" subtitle={[known(lead.ownerName), known(lead.businessName)].filter(Boolean).join(', ')} wide onClose={onClose}>
      <div className="sp prop" style={{ padding: 0 }}>
        <form onSubmit={submit}>
          <label>
            Plan
            <select value={chosen} onChange={(event) => { setChosen(event.target.value); setAskedPrice('') }}>
              <option value="">{isLoading ? 'Loading...' : 'Choose a plan'}</option>
              {[['Proposal plans', packages], ['Company plans', plans]].map(([title, list]) => (list as typeof packages).length > 0 && (
                <optgroup key={title as string} label={title as string}>
                  {(list as typeof packages).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.priceIsMinimum && 'from '}{money(item.price)}</option>)}
                </optgroup>
              ))}
            </select>
            {noPackages && <small role="alert" className="is-late">The proposal plans could not be loaded. Close this window and open it again.</small>}
          </label>
          {plan?.priceIsMinimum && (
            <label>
              Price of the chosen size (₹)
              <input type="number" min={plan.price} step={1} value={askedPrice} placeholder={String(plan.price)} onChange={(event) => setAskedPrice(event.target.value)} />
            </label>
          )}
          <div className="prop-two">
            <label>
              Discount
              <select value={type} onChange={(event) => { setType(event.target.value as DiscountType); setValue('') }}>
                {TYPES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {type !== 'NONE' && (
              <label>
                {type === 'COUPON' ? 'Coupon code' : type === 'PERCENT' ? 'How many percent' : 'How many rupees'}
                {type === 'COUPON'
                  ? <input type="text" value={value} maxLength={50} autoCapitalize="characters" onChange={(event) => setValue(event.target.value.toUpperCase())} />
                  : <input type="number" min={1} max={type === 'PERCENT' ? 99 : undefined} step="any" value={value} onChange={(event) => setValue(event.target.value)} />}
              </label>
            )}
          </div>
          {plan && !preview.error && (
            <dl className="prop-sum">
              <div><dt>Price</dt><dd>{money(checked?.price ?? price)}</dd></div>
              {discount > 0 && <div><dt>Discount</dt><dd>−{money(discount)}</dd></div>}
              <div><dt>Customer pays (GST included)</dt><dd>{money(total)}</dd></div>
            </dl>
          )}
          <div className="prop-two">
            <label>Customer’s name<input type="text" value={ownerName} maxLength={100} onChange={(event) => setOwnerName(event.target.value)} /></label>
            <label>Business<input type="text" value={businessName} maxLength={100} onChange={(event) => setBusinessName(event.target.value)} /></label>
            <label>Email<input type="email" value={email} maxLength={100} onChange={(event) => setEmail(event.target.value)} /></label>
            <label>Mobile number<input type="tel" value={phone} maxLength={10} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} /></label>
          </div>
          <div className="prop-two">
            <label>
              Onboarding city
              <select value={city} onChange={(event) => setCity(event.target.value as typeof city)}>
                <option>Jabalpur</option>
                <option>Delhi</option>
              </select>
            </label>
            {plan?.packageKey && (
              <label>
                After payment, register with
                <select value={registerPlan} onChange={(event) => setRegisterPlan(event.target.value)}>
                  <option value="">I will enter the sale myself</option>
                  {plans.map((item) => <option key={item.id} value={item.dynamicPlanId}>{item.name}</option>)}
                </select>
              </label>
            )}
          </div>
          {(send.error || preview.error) && <p role="alert" className="pay-note is-bad">{(send.error ?? preview.error)!.message}</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 10 }}>
            <label style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} style={{ width: 'auto' }} />
              <Mail size={14} /> Send proposal on Email
            </label>
            <label style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <input type="checkbox" checked={sendWhatsApp} onChange={(e) => setSendWhatsApp(e.target.checked)} style={{ width: 'auto' }} />
              <MessageSquare size={14} /> Send proposal on WhatsApp
            </label>
          </div>
          <div className="sp-row">
            <button type="submit" className="sp-btn is-primary" disabled={Boolean(missing) || !checked || send.isPending}>
              {send.isPending ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
              {send.isPending ? 'Sending...' : 'Send proposal'}
            </button>
            <span className="pay-note">{missing || 'The customer gets a page with the plan, their details and the payment. It works for 24 hours.'}</span>
          </div>
        </form>
        <div className="prop-mail">
          {preview.data
            ? <iframe title="The mail" sandbox="" srcDoc={preview.data.html} />
            : <p className="pay-note">{plan && !preview.error ? 'Loading the mail...' : 'Choose a plan to see the mail.'}</p>}
        </div>
      </div>
    </AuditDialog>
  )
}
