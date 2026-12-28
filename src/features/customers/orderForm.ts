import { INDIAN_STATE_CITIES } from '../../constants/indianStateCities'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void }
  }
}

/* The shared list has no cities for the smaller union territories, but they can be billed too. */
export const STATES = [
  ...Object.keys(INDIAN_STATE_CITIES),
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Lakshadweep',
].sort()

export const digitsOnly = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max)

export const inr = (n: number) =>
  '₹' +
  n.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout.'))
    document.body.appendChild(script)
  })
}

/* The name is also the key in the form errors. */
export const controlId = (name: string) => `nr-${name}`

export const controlProps = (name: string, error?: string) => ({
  id: controlId(name),
  className: 'nr-control',
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${controlId(name)}-error` : undefined,
})
