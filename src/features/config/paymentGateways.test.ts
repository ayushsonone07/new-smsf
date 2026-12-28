import { describe, expect, it } from 'vitest'
import type { GatewayField } from '../../api/payment-gateways.api'
import { paymentLinkRequest } from '../../api/leads.api'
import { callbackAddress, changedValues, keyGroup, returnsToServer } from './paymentGateways'

const field = (name: string, kind: GatewayField['kind'], value?: string): GatewayField =>
  ({ name, label: name, kind, required: true, set: true, savedHere: false, value })

describe('payment gateway settings', () => {
  it('sends only what was changed, and keeps a secret whose box is empty', () => {
    const fields = [field('key', 'PLAIN', 'abc'), field('salt', 'SECRET'), field('mode', 'MODE', 'LIVE')]
    expect(changedValues(fields, { key: 'abc', salt: '  ', mode: 'TEST' })).toEqual({ mode: 'TEST' })
    expect(changedValues(fields, { key: ' xyz ', salt: 's1' })).toEqual({ key: 'xyz', salt: 's1' })
  })

  it('keeps every key on its own tab', () => {
    expect(keyGroup('RAZORPAY')).toBe('payments')
    expect(keyGroup('GROQ')).toBe('calls')
    expect(keyGroup('OPENAI')).toBe('calls')
    expect(keyGroup('ZOHO_MEETING')).toBe('meetings')
  })

  it('knows an address that never reaches the server', () => {
    expect(returnsToServer('https://crm.example.com/payu/success')).toBe(false)
    expect(callbackAddress('https://api.example.com/', 'PAYU', 'successUrl')).toBe('https://api.example.com/api/payu/success')
    expect(callbackAddress('https://api.example.com', 'CASHFREE', 'failureUrl')).toBe('https://api.example.com/api/cashfree/failure')
  })
})

describe('paymentLinkRequest', () => {
  const payload = {
    leadId: 'lead-123456', amount: 1180.5, customerName: 'Asha', customerEmail: 'asha@example.com',
    customerPhone: '+91 98765 43210', plan: 'Gold', expireInHours: 1.5,
  }

  it('calls the chosen gateway with its own names, amount and time', () => {
    expect(paymentLinkRequest('PAYU', payload, 'me@x.com')).toMatchObject({
      path: '/api/payu/create', body: { amount: '1180.50', phone: '9876543210', linkExpiryMinutes: 90 },
    })
    expect(paymentLinkRequest('EASEBUZZ', payload, 'me@x.com')).toMatchObject({
      path: '/api/easebuzz/initiatePayment', body: { amount: '1180.50', customerMobile: '9876543210', linkExpireAt: '1.5' },
    })
    expect(paymentLinkRequest('CASHFREE', payload, 'me@x.com')).toMatchObject({
      path: '/api/cashfree/createLink', body: { amount: 1180.5, customerPhone: '9876543210', linkExpiryMinutes: '90' },
    })
  })

  it('gives Razorpay paise and the person who made the link', () => {
    expect(paymentLinkRequest('RAZORPAY', payload, 'me@x.com', 7)).toMatchObject({
      path: '/api/payment/generatePaymentLink',
      body: { amount: 118050, customer_phone: '+919876543210', payment_reference: 'me@x.com', reference_id: 'LEAD_lead-123_7' },
    })
  })
})
