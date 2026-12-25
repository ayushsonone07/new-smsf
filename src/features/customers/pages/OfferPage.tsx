import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { Check, Clock, Loader2, MessageCircle, Phone, ShieldCheck } from 'lucide-react'
import {
  checkOfferPaid, fetchOffer, startOfferPayment, type OfferCustomer, type OfferPage as Offer,
} from '../../../api/lead-offer.api'
import { ApiError } from '../../../api/client'
import { fetchGstinDetails } from '../../../api/register-business.api'
import { getSession } from '../../../app/auth/session'
import { INDIAN_STATE_CITIES } from '../../../constants/indianStateCities'
import { ChoiceField, Field, TextField } from '../components/OrderFields'
import { StateSelect } from '../components/StateSelect'
import { fullAddress, gstAutofillFrom, isValidGstin, stateFromGstin } from '../gstAutofill'
import { findFormErrors } from '../newRegisterForm'
import { STATES, controlId, controlProps, digitsOnly, inr, loadRazorpayCheckoutScript } from '../orderForm'
import '@fontsource-variable/hanken-grotesk'
import './NewRegisterPage.css'
import './OfferPage.css'

const when = (at: number) =>
  new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

/** The state of a city that only one state has. */
function stateOf(city: string): string {
  const found = Object.keys(INDIAN_STATE_CITIES).filter((state) =>
    INDIAN_STATE_CITIES[state].some((name) => name.toLowerCase() === city.trim().toLowerCase()))
  return found.length === 1 ? found[0] : ''
}

/** The price of the plan without GST, then the discount, so that the lines add up to what is paid. */
function linesOf(offer: Offer) {
  const base = Math.max(offer.taxable, Math.round(((offer.price ?? offer.amount) / 1.18) * 100) / 100)
  return { base, discount: Math.round((base - offer.taxable) * 100) / 100 }
}

function SellerContact({ offer, chat }: { offer: Offer; chat?: boolean }) {
  const phone = digitsOnly(offer.sellerPhone ?? '', 13).slice(-10)
  if (phone.length !== 10) return null
  return (
    <>
      <a className="of-call" href={`tel:+91${phone}`} aria-label={`Call ${offer.sellerName ?? 'us'}`}>
        <Phone aria-hidden="true" /> <span>Call<span className="of-call-name"> {offer.sellerName}</span></span>
      </a>
      {chat && (
        <a className="of-call" href={`https://wa.me/91${phone}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle aria-hidden="true" /> WhatsApp
        </a>
      )}
    </>
  )
}

function Shell({ title, note, offer, proforma, children }: { title: string; note?: string; offer?: Offer; proforma?: ReactNode; children: ReactNode }) {
  return (
    <div className="nr of">
      <header className="nr-topbar">
        <div className="nr-topbar__inner">
          <img src="/mbg-card-logo.svg" alt="MBG Card" className="nr-topbar__logo" />
          <span className="nr-topbar__divider" aria-hidden="true" />
          <div className="nr-topbar__title">
            <h1>{title}</h1>
            {note && <p>{note}</p>}
          </div>
          {offer && <SellerContact offer={offer} />}
        </div>
      </header>
      <main className="nr-page">{children}</main>
      {proforma}
    </div>
  )
}

function Proforma({ offer, customer }: { offer: Offer; customer: OfferCustomer }) {
  const { base, discount } = linesOf(offer)
  const sameState = customer.state === offer.homeState
  const half = Math.round(offer.gst * 50) / 100
  return (
    <section className="of-proforma" aria-hidden="true">
      <header>
        <div>
          <img src="/mbg-card-logo.svg" alt="" />
          <b>MBG Card India Pvt. Ltd.</b>
        </div>
        <div>
          <h1>Proforma invoice</h1>
          <p>{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      </header>
      <div className="of-to">
        For<br />
        <b>{customer.businessName || customer.ownerName}</b><br />
        {customer.businessName && <>{customer.ownerName}<br /></>}
        {fullAddress(customer.address, customer.city, customer.state, customer.pinCode)}<br />
        {customer.gstin && <>GSTIN: {customer.gstin}<br /></>}
        {[customer.phone, customer.email].filter(Boolean).join(' · ')}
      </div>
      <table>
        <thead><tr><th>Plan</th><th>Amount</th></tr></thead>
        <tbody>
          <tr>
            <td>
              <b>{offer.plan}</b>{offer.months ? `, ${offer.months} months` : ''}
              {offer.included.length > 0 && <ul>{offer.included.map((item) => <li key={item}>{item}</li>)}</ul>}
            </td>
            <td>{inr(base)}</td>
          </tr>
        </tbody>
        <tfoot>
          {discount > 0 && <tr><td>Discount{offer.coupon && ` (${offer.coupon})`}</td><td>−{inr(discount)}</td></tr>}
          {!customer.state ? <tr><td>GST (18%)</td><td>{inr(offer.gst)}</td></tr> : sameState ? (
            <>
              <tr><td>CGST (9%)</td><td>{inr(half)}</td></tr>
              <tr><td>SGST (9%)</td><td>{inr(offer.gst - half)}</td></tr>
            </>
          ) : <tr><td>IGST (18%)</td><td>{inr(offer.gst)}</td></tr>}
          <tr><td>Total</td><td>{inr(offer.amount)}</td></tr>
        </tfoot>
      </table>
      <footer>
        {offer.endsAt && <>This offer is valid until {when(offer.endsAt)}.<br /></>}
        {offer.sellerName && <>Your contact: {[offer.sellerName, offer.sellerPhone].filter(Boolean).join(', ')}<br /></>}
        This is not a tax invoice.
      </footer>
    </section>
  )
}

function Brochure({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState<number>()
  const measure = () => setHeight(frame.current?.contentDocument?.documentElement.scrollHeight)
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  // No scripts run in it; same-origin only lets this page read its height.
  return <iframe ref={frame} className="of-brochure" title="What you get" sandbox="allow-same-origin" srcDoc={html} style={{ height }} onLoad={measure} />
}

/** What the customer gets, what is missing, and the payment. */
function OpenOffer({ token, offer, onPaid }: { token: string; offer: Offer; onPaid: () => void }) {
  const [customer, setCustomer] = useState<OfferCustomer>(() => {
    const known = offer.customer!
    return { ...known, state: known.state || stateOf(known.city) }
  })
  const [hasGst, setHasGst] = useState<'yes' | 'no'>(customer.gstin || !customer.address ? 'yes' : 'no')
  const [submitted, setSubmitted] = useState(false)
  const [gstNote, setGstNote] = useState<{ text: string; failed: boolean } | null>(null)
  const [gstLoading, setGstLoading] = useState(false)
  const [paying, setPaying] = useState(false)
  const [problem, setProblem] = useState('')
  const set = (name: keyof OfferCustomer) => (value: string) => setCustomer((now) => ({ ...now, [name]: value }))
  const { base, discount } = linesOf(offer)
  const amount = inr(offer.amount)

  const problems = findFormErrors({
    billUsing: hasGst === 'yes' ? 'gstin' : 'address',
    gstin: customer.gstin, ownerName: customer.ownerName, businessName: customer.businessName, email: customer.email,
    phoneNumber: customer.phone, completeAddress: customer.address, city: customer.city, state: customer.state,
    zipCode: customer.pinCode, salesPersonPhone: '',
  })
  const errors = submitted ? problems : {}

  const fetchGst = async () => {
    const gstin = customer.gstin.trim()
    if (gstLoading) return
    if (!isValidGstin(gstin)) {
      setGstNote({ text: 'Enter a valid 15-character GSTIN.', failed: true })
      return
    }
    setGstLoading(true)
    setGstNote(null)
    try {
      const found = gstAutofillFrom(await fetchGstinDetails(gstin))
      // The names stay: the customer's own name is better than the legal name of a company.
      setCustomer((now) => ({
        ...now,
        ownerName: now.ownerName || found.ownerName,
        businessName: now.businessName || found.businessName,
        address: found.completeAddress || now.address,
        city: found.city || now.city,
        state: found.state || stateFromGstin(gstin) || now.state,
        pinCode: found.pincode || now.pinCode,
      }))
      setGstNote({ text: 'Address filled in. Please check it.', failed: false })
    } catch {
      setCustomer((now) => ({ ...now, state: stateFromGstin(gstin) || now.state }))
      setGstNote({ text: 'The details were not found. Please fill them in yourself.', failed: true })
    } finally {
      setGstLoading(false)
    }
  }

  const pay = async (event: FormEvent) => {
    event.preventDefault()
    if (paying) return
    setSubmitted(true)
    setProblem('')
    const [first] = Object.keys(problems)
    if (first) {
      const control = document.getElementById(controlId(first))
      control?.focus({ preventScroll: true })
      control?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    setPaying(true)
    try {
      const details = { ...customer, gstin: hasGst === 'yes' ? customer.gstin : '' }
      const [checkout] = await Promise.all([startOfferPayment(token, details), loadRazorpayCheckoutScript()])
      if (!window.Razorpay) throw new Error('The payment window could not be loaded. Check your internet and try again.')
      new window.Razorpay({
        key: checkout.key,
        order_id: checkout.orderId,
        amount: checkout.amountPaise,
        currency: 'INR',
        name: 'MBG Card India',
        description: offer.plan,
        prefill: { name: customer.ownerName, email: customer.email, contact: `+91${customer.phone}` },
        // The payment is matched to the customer by this number.
        readonly: { contact: true, email: true },
        theme: { color: '#0f1d45' },
        handler: onPaid,
        modal: {
          ondismiss: () => {
            setPaying(false)
            setProblem('The payment was not completed. Your details are saved, so you can pay now or later.')
            // A UPI payment can go through although its window was closed.
            void checkOfferPaid(token).then((now) => { if (now.status === 'PAID') onPaid() }, () => {})
          },
        },
      }).open()
    } catch (error) {
      setPaying(false)
      setProblem(error instanceof Error ? error.message : 'The payment could not be started. Try again.')
    }
  }

  const button = paying ? 'Please wait...' : `Pay ${amount}`
  return (
    <Shell
      title="Complete your order"
      note={offer.endsAt ? `Offer valid until ${when(offer.endsAt)}` : undefined}
      offer={offer}
      proforma={<Proforma offer={offer} customer={{ ...customer, gstin: hasGst === 'yes' ? customer.gstin : '' }} />}
    >
      <div className="nr-layout nr-layout--form">
        <div className="of-main">
          <form id="of-form" className="nr-card" noValidate onSubmit={pay}>
            <h2>Your details</h2>
            <p className="of-hint">Check what we have and fill in what is missing. The bill is made with these details.</p>
            <div className="nr-grid">
              <TextField
                name="ownerName" label="Your name" required autoComplete="name" maxLength={100} placeholder="Full name"
                value={customer.ownerName} onChange={set('ownerName')} error={errors.ownerName}
              />
              <TextField
                name="businessName" label="Business name" required autoComplete="organization" maxLength={100} placeholder="Name of your business"
                value={customer.businessName} onChange={set('businessName')} error={errors.businessName}
              />
              <TextField
                name="phoneNumber" label="Mobile number" prefix="+91" required type="tel" inputMode="numeric" autoComplete="tel-national"
                maxLength={10} placeholder="10-digit mobile number"
                value={customer.phone} onChange={(value) => set('phone')(digitsOnly(value, 10))} error={errors.phoneNumber}
              />
              <TextField
                name="email" label="Email address" required type="email" inputMode="email" autoComplete="email" maxLength={100} placeholder="name@company.com"
                value={customer.email} onChange={set('email')} error={errors.email}
              />
              <ChoiceField
                name="hasGst" label="Do you have a GST number?" value={hasGst} options={[['yes', 'Yes'], ['no', 'No']]} onChange={setHasGst}
              />
              {hasGst === 'yes' && (
                <Field name="gstin" label="GST number (GSTIN)" required error={errors.gstin}>
                  <div className="nr-with-action">
                    <input
                      {...controlProps('gstin', errors.gstin)} className="nr-control nr-control--upper" required readOnly={gstLoading}
                      maxLength={15} autoComplete="off" spellCheck={false} placeholder="15-character GSTIN" value={customer.gstin}
                      onChange={(event) => { set('gstin')(event.target.value.toUpperCase()); setGstNote(null) }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        void fetchGst()
                      }}
                    />
                    <button type="button" className="nr-inline" disabled={gstLoading} onClick={() => void fetchGst()}>
                      {gstLoading ? 'Fetching...' : 'Fill address'}
                    </button>
                  </div>
                  {gstNote && <small role="status" className={`nr-note ${gstNote.failed ? 'nr-note--failed' : ''}`}>{gstNote.text}</small>}
                </Field>
              )}
              <Field name="completeAddress" label="Complete address" required={hasGst === 'no'} optional={hasGst === 'yes'} error={errors.completeAddress} span="full">
                <textarea
                  {...controlProps('completeAddress', errors.completeAddress)} rows={1} maxLength={400} autoComplete="street-address"
                  placeholder="Building, street, area" value={customer.address} onChange={(event) => set('address')(event.target.value)}
                />
              </Field>
              <TextField
                name="city" label="City" required autoComplete="address-level2" maxLength={80} placeholder="City"
                value={customer.city} onChange={set('city')} error={errors.city}
              />
              <Field name="state" label="State" required error={errors.state}>
                <StateSelect {...controlProps('state', errors.state)} states={STATES} value={customer.state} onChange={set('state')} />
              </Field>
              <TextField
                name="zipCode" label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="482001"
                value={customer.pinCode} onChange={(value) => set('pinCode')(digitsOnly(value, 6))} error={errors.zipCode}
              />
            </div>
          </form>
          {offer.brochure && (
            <section className="nr-card" id="of-brochure">
              <h2>What you get</h2>
              <Brochure html={offer.brochure} />
            </section>
          )}
        </div>

        <aside className="nr-side">
          <section className="nr-package" aria-labelledby="of-plan">
            <h2>Your plan</h2>
            <div className="nr-plan">
              <div>
                <div className="nr-plan-name" id="of-plan">{offer.plan}</div>
                {offer.months ? <div className="nr-plan-term">{offer.months} months</div> : null}
              </div>
            </div>
            {offer.included.length > 0 ? (
              <>
                <h2 className="of-included-title">What you get</h2>
                <ul className="nr-included">
                  {offer.included.map((item) => <li key={item}><Check aria-hidden="true" /><span>{item}</span></li>)}
                </ul>
              </>
            ) : offer.brochure && <a className="nr-link" href="#of-brochure">See what you get</a>}
            <dl className="nr-price">
              <div><dt>Price</dt><dd>{inr(base)}</dd></div>
              {discount > 0 && <div className="nr-good"><dt>Discount{offer.coupon && ` (${offer.coupon})`}</dt><dd>−{inr(discount)}</dd></div>}
              <div><dt>GST (18%)</dt><dd>{inr(offer.gst)}</dd></div>
            </dl>
            <div className="nr-total">
              <div className="nr-total-label">Total <small>including GST</small></div>
              <div className="nr-total-value">{amount}</div>
            </div>
            <button type="submit" form="of-form" disabled={paying} className="nr-primary nr-primary--desktop">{button}</button>
            <button type="button" className="nr-ghost nr-ghost--wide" onClick={() => window.print()}>Download proforma invoice</button>
            <p className="of-safe"><ShieldCheck aria-hidden="true" /> Secure payment by Razorpay</p>
          </section>
          {problem && <p role="alert" className="nr-card nr-err" style={{ margin: 0, fontSize: 13 }}>{problem}</p>}
        </aside>
        <div className="nr-paybar">
          <div>
            <small>Total including GST</small>
            <strong>{amount}</strong>
          </div>
          <button type="submit" form="of-form" disabled={paying} className="nr-primary">{button}</button>
        </div>
      </div>
    </Shell>
  )
}

function Result({ title, offer, icon, waiting, children }: { title: string; offer?: Offer; icon: ReactNode; waiting?: boolean; children: ReactNode }) {
  return (
    <Shell title="Your order" offer={offer}>
      <div className="of-result">
        <section className="nr-card">
          <span className={`of-result-icon${waiting ? ' is-waiting' : ''}`} aria-hidden="true">{icon}</span>
          <h2 role="status">{title}</h2>
          {children}
        </section>
      </div>
    </Shell>
  )
}

/** /offer/:token: the customer comes here from the proposal mail or from WhatsApp. */
export function OfferPage() {
  const { token } = useParams({ strict: false }) as { token: string }
  const queryClient = useQueryClient()
  const key = ['offer', token]
  // Set when Razorpay's window says paid. Our server asks Razorpay itself, which can take a moment.
  const [confirming, setConfirming] = useState(false)
  const { data: offer, error, refetch, isFetching } = useQuery({
    queryKey: key,
    queryFn: () => fetchOffer(token, Boolean(getSession())),
    retry: (count, problem) => count < 2 && !(problem instanceof ApiError && problem.status === 404),
    // What the customer is typing must not change under them.
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
  const paid = offer?.status === 'PAID'
  useQuery({
    queryKey: ['offer', token, 'paid'],
    queryFn: async () => {
      const now = await checkOfferPaid(token)
      if (now.status === 'PAID') queryClient.setQueryData(key, now)
      return now.status
    },
    enabled: confirming && !paid,
    refetchInterval: 4_000,
    refetchIntervalInBackground: true,
    retry: false,
  })

  if (error && !offer) {
    const unknown = error instanceof ApiError && error.status === 404
    return (
      <Result title={unknown ? 'This link does not work' : 'The page could not be loaded'} icon={<Clock />} waiting>
        <p>{unknown ? 'Check that you opened the whole link, or ask your contact at MBG Card for a new one.' : 'Check your internet and try again.'}</p>
        {!unknown && <div className="of-actions"><button type="button" className="nr-primary" disabled={isFetching} onClick={() => void refetch()}>Try again</button></div>}
      </Result>
    )
  }
  if (!offer) return <Shell title="Your order"><p className="of-hint">Loading...</p></Shell>
  if (paid) {
    return (
      <Result title="Payment received" offer={offer} icon={<Check />}>
        <p>Thank you! Our team will contact you to start the work.</p>
        <dl className="nr-review">
          <div><dt>Plan</dt><dd>{offer.plan}</dd></div>
          <div><dt>Amount paid</dt><dd>{inr(offer.amount)}</dd></div>
          {offer.paymentId && <div><dt>Payment ID</dt><dd>{offer.paymentId}</dd></div>}
          {offer.paidAt && <div><dt>Paid on</dt><dd>{when(offer.paidAt)}</dd></div>}
        </dl>
        <div className="of-actions"><SellerContact offer={offer} chat /></div>
      </Result>
    )
  }
  if (confirming) {
    return (
      <Result title="Confirming your payment" offer={offer} icon={<Loader2 className="animate-spin" />} waiting>
        <p>This takes a few seconds. Please do not pay again. You can also close this page: we save the payment by ourselves.</p>
      </Result>
    )
  }
  if (offer.status === 'ENDED' || !offer.customer) {
    return (
      <Result title="This offer has ended" offer={offer} icon={<Clock />} waiting>
        <p>Ask {offer.sellerName || 'your contact at MBG Card'} for a new link for {offer.plan}.</p>
        <div className="of-actions"><SellerContact offer={offer} chat /></div>
      </Result>
    )
  }
  return <OpenOffer token={token} offer={offer} onPaid={() => setConfirming(true)} />
}
