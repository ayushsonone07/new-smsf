import { useEffect, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { createRazorpayOrder, verifyRazorpayPayment } from '../../../api/public-links.api'
import { formatRupees } from '../../../utils/paymentUtils'
import { readPaymentLink, type PaymentLink } from '../linkData'
import { LinkDetails, LinkNotice, PublicLinkPage } from '../PublicLinkPage'

const PAY_CLASS = 'primary-button ui-btn--lg ui-btn--full justify-center'

/**
 * Public: /payment-link and /payment/{payu|razorpay|easebuzz|cashfree}, all with ?data=...
 * The gateway sends the customer to SMSB or straight to /payment/success after the payment.
 */
export function PaymentLinkPage() {
  const [link] = useState(() => {
    const gateway = /^\/payment\/(\w+)/.exec(window.location.pathname)?.[1]
    return readPaymentLink(window.location.search, (gateway ?? 'razorpay').toUpperCase())
  })

  return (
    <PublicLinkPage title="Payment">
      {link ? <PaymentDetails link={link} /> : (
        <LinkNotice tone="error">
          This payment link is not complete or is damaged. Please open it again from the message you received, or ask
          your MBG Card contact for a new link.
        </LinkNotice>
      )}
    </PublicLinkPage>
  )
}

function PaymentDetails({ link }: { link: PaymentLink }) {
  const secondsLeft = useSecondsLeft(link.expiresAt)
  const expired = secondsLeft === 0

  return (
    <>
      <LinkDetails
        rows={[
          { label: 'Name', value: link.customerName },
          { label: 'Email', value: link.email },
          { label: 'Phone', value: link.phone },
          { label: 'For', value: link.purpose },
          { label: 'Reference', value: link.reference || link.leadId },
          { label: 'Amount', value: formatRupees(link.amount) },
          { label: 'Time left', value: secondsLeft === null || expired ? '' : clock(secondsLeft) },
        ]}
      />
      {expired ? (
        <LinkNotice tone="error">
          This payment link has expired. Please ask your MBG Card contact for a new link.
        </LinkNotice>
      ) : link.refused ? (
        <LinkNotice tone="error">
          This link leads to a website that is not one of our payment partners, so it was blocked. Please do not pay,
          and tell your MBG Card contact.
        </LinkNotice>
      ) : (
        <PayAction link={link} />
      )}
    </>
  )
}

function PayAction({ link }: { link: PaymentLink }) {
  const label = `Pay ${formatRupees(link.amount)}`
  const razorpayKey = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined

  if (link.payuForm) {
    return (
      <form method="post" action={link.payuForm.action} className="space-y-2">
        {Object.entries(link.payuForm.fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <button type="submit" className={PAY_CLASS}>{label}</button>
        <PayNote gateway={link.gatewayName} />
      </form>
    )
  }
  if (link.payUrl) {
    return (
      <div className="space-y-2">
        <a className={PAY_CLASS} href={link.payUrl} target="_blank" rel="noopener noreferrer">{label}</a>
        <PayNote gateway={link.gatewayName} />
      </div>
    )
  }
  if (link.gatewayId === 'RAZORPAY' && razorpayKey) {
    return <RazorpayOrderPay link={link} label={label} razorpayKey={razorpayKey} />
  }
  return (
    <LinkNotice tone="warning">
      This link can no longer be used to pay. Please ask your MBG Card contact for a new link.
    </LinkNotice>
  )
}

const PayNote = ({ gateway }: { gateway: string }) => (
  <p className="text-xs text-slate-500 text-center">You will pay on the secure page of {gateway}.</p>
)

/** Old links without a payment address: SMSB makes a Razorpay order, and the customer pays in Razorpay's window. */
function RazorpayOrderPay({ link, label, razorpayKey }: { link: PaymentLink; label: string; razorpayKey: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unverifiedPayment, setUnverifiedPayment] = useState('')

  const verify = async (response: Record<string, string>) => {
    const { razorpay_payment_id: paymentId, razorpay_order_id: orderId, razorpay_signature: signature } = response
    try {
      await verifyRazorpayPayment({ orderId, paymentId, signature })
    } catch {
      setUnverifiedPayment(paymentId)
      return
    }
    const result = new URLSearchParams({
      razorpay_payment_id: paymentId,
      razorpay_order_id: orderId,
      razorpay_signature: signature,
      lead_id: link.leadId,
      reference_id: link.reference,
    })
    window.location.assign(`/payment/success?${result}`)
  }

  const pay = async () => {
    setBusy(true)
    setError('')
    try {
      await loadRazorpay()
      const paise = Math.round(link.amount * 100)
      const orderId = await createRazorpayOrder(paise)
      if (!window.Razorpay) throw new Error('Razorpay did not load')
      new window.Razorpay({
        key: razorpayKey,
        amount: paise,
        currency: 'INR',
        name: 'MBG Card',
        description: link.purpose,
        order_id: orderId,
        prefill: { name: link.customerName, email: link.email, contact: link.phone },
        handler: verify,
      }).open()
    } catch {
      setError('The payment could not be started. Please check your internet connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (unverifiedPayment) {
    return (
      <LinkNotice tone="warning">
        Your payment was made, but we could not check it yet. Please do not pay again. Share this payment ID with your
        MBG Card contact: <strong className="break-all">{unverifiedPayment}</strong>
      </LinkNotice>
    )
  }
  return (
    <div className="space-y-2">
      {error && <LinkNotice tone="error">{error}</LinkNotice>}
      <Button size="lg" fullWidth className="justify-center" loading={busy} onClick={() => void pay()}>{label}</Button>
      <PayNote gateway={link.gatewayName} />
    </div>
  )
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Razorpay did not load'))
    document.body.appendChild(script)
  })
}

/** Counts down to 0; null when there is no end time. */
function useSecondsLeft(expiresAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (expiresAt === null) return
    const timer = window.setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= expiresAt) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])
  return expiresAt === null ? null : Math.max(0, Math.ceil((expiresAt - now) / 1000))
}

const clock = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
