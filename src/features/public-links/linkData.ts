import { decryptUrlParam } from '../../utils/urlEncryption'

/*
 * The passphrases are part of the public site, so `data` only hides the values from a quick look:
 * anybody can write such a link. Treat everything that comes out of it as untrusted.
 */
const PAYMENT_PASSPHRASE = 'mbg2025'
const FACE_PASSPHRASE = 'MBGFACEENROLL'

/** Only these gateways (and their subdomains) may receive a customer from a payment link. */
const GATEWAYS = [
  { id: 'RAZORPAY', name: 'Razorpay', hosts: ['razorpay.com', 'rzp.io'] },
  { id: 'PAYU', name: 'PayU', hosts: ['payu.in'] },
  { id: 'EASEBUZZ', name: 'Easebuzz', hosts: ['easebuzz.in'] },
  { id: 'CASHFREE', name: 'Cashfree', hosts: ['cashfree.com'] },
]

const PAYU_ADDRESS = 'https://secure.payu.in/_payment'

/** Links made by the old site also hold other values (once even a staff login): only these go to PayU. */
const PAYU_FIELDS = [
  'key', 'txnid', 'amount', 'productinfo', 'firstname', 'lastname', 'email', 'phone', 'surl', 'furl', 'curl', 'hash',
  'udf1', 'udf2', 'udf3', 'udf4', 'udf5',
]

export interface PaymentLink {
  gatewayId: string
  gatewayName: string
  amount: number
  customerName: string
  email: string
  phone: string
  purpose: string
  leadId: string
  reference: string
  /** Milliseconds; null when the link names no usable end time. */
  expiresAt: number | null
  /** Checked address of a known gateway. */
  payUrl: string
  payuForm: { action: string; fields: Record<string, string> } | null
  /** The link points to a website that is not one of our gateways. */
  refused: boolean
}

type Values = Record<string, unknown>

function readData(search: string, passphrase: string): Values | null {
  // A "+" that was not URL-encoded arrives as a space.
  const data = (new URLSearchParams(search).get('data') ?? '').replace(/ /g, '+')
  if (!data) return null
  try {
    const values: unknown = JSON.parse(decryptUrlParam(data, passphrase))
    return values && typeof values === 'object' && !Array.isArray(values) ? (values as Values) : null
  } catch {
    return null
  }
}

/** The first of these fields that holds a real value; the old site wrote "Not Found" for a missing one. */
function text(values: Values, ...names: string[]): string {
  for (const name of names) {
    const value = values[name]
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const trimmed = String(value).trim()
    if (trimmed && trimmed.toLowerCase() !== 'not found') return trimmed
  }
  return ''
}

const toAmount = (value: string) => {
  const amount = Number(value.replace(/,/g, ''))
  return Number.isFinite(amount) && amount > 0 ? amount : 0
}

/** The gateway an address belongs to; null for any other website, http, or an address with a login or port. */
export function gatewayOfAddress(address: string) {
  try {
    const url = new URL(address)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const gateway = GATEWAYS.find(({ hosts }) =>
      hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)),
    )
    return gateway ? { ...gateway, url } : null
  } catch {
    return null
  }
}

/** SMSB sends Indian time without a zone; the old site also wrote full UTC times. */
export function readExpiry(value: string): number | null {
  const parts = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(value)
  if (!parts) return null
  const time = Date.parse(`${parts[1]}T${parts[2]}${parts[4] ?? '+05:30'}`)
  return Number.isNaN(time) ? null : time
}

function readPayuFields(source: Values): Record<string, string> | null {
  const fields: Record<string, string> = {}
  for (const name of PAYU_FIELDS) {
    const value = source[name]
    if (typeof value === 'string' || typeof value === 'number') fields[name] = String(value)
  }
  return fields.key && fields.txnid && fields.hash && toAmount(fields.amount ?? '') ? fields : null
}

/** Reads a payment link of the old site; null when it is missing, broken or names no amount. */
export function readPaymentLink(search: string, defaultGateway: string): PaymentLink | null {
  const values = readData(search, PAYMENT_PASSPHRASE)
  if (!values) return null

  const address = text(values, 'paymentUrl', 'redirectUrl', 'redirect_url', 'paymentLink')
  const known = address ? gatewayOfAddress(address) : null
  const gatewayId = known?.id ?? (text(values, 'payment_gateway').toUpperCase() || defaultGateway)

  let payuForm: PaymentLink['payuForm'] = null
  if (gatewayId === 'PAYU' && (known || !address)) {
    const params = values.payuParams
    const fields = params && typeof params === 'object'
      ? readPayuFields(params as Values)
      : known && readPayuFields(Object.fromEntries(known.url.searchParams))
    if (fields) payuForm = { action: known ? known.url.origin + known.url.pathname : PAYU_ADDRESS, fields }
  }

  // Show what PayU will really charge.
  const amount = toAmount(payuForm?.fields.amount ?? text(values, 'amount'))
  if (!amount) return null

  return {
    gatewayId,
    gatewayName: GATEWAYS.find(({ id }) => id === gatewayId)?.name ?? '',
    amount,
    customerName: text(values, 'customerName', 'customer_name'),
    email: text(values, 'email'),
    phone: text(values, 'phone'),
    purpose: text(values, 'productInfo', 'product_info'),
    leadId: text(values, 'leadId'),
    reference: text(values, 'reference_id', 'txnId', 'linkId', 'orderId'),
    expiresAt: readExpiry(text(values, 'expire_by', 'expireBy')),
    payUrl: known && !payuForm ? known.url.href : '',
    payuForm,
    refused: Boolean(address && !known),
  }
}

export interface FaceEnrollLink {
  token: string
  email: string
}

export function readFaceEnrollLink(search: string): FaceEnrollLink | null {
  const values = readData(search, FACE_PASSPHRASE)
  const token = values ? text(values, 'token') : ''
  const email = values ? text(values, 'email') : ''
  return token && email ? { token, email } : null
}

export interface DeliveryLink {
  customerId: string
  departmentType: string
  token: string
}

export function readDeliveryLink(pathname: string, search: string): DeliveryLink | null {
  const customerId = /^\/customer\/delivery\/(\d+)\/?$/.exec(pathname)?.[1] ?? ''
  const params = new URLSearchParams(search)
  const token = params.get('token')?.trim() ?? ''
  const departmentType = params.get('departmentType')?.trim() ?? ''
  return customerId && token && departmentType ? { customerId, departmentType, token } : null
}
