import { describe, expect, it, vi } from 'vitest'
import { gatewayOfAddress, readDeliveryLink, readExpiry, readFaceEnrollLink, readPaymentLink } from './linkData'
import { makeLink } from './testLinks'

const read = (values: object, gateway = 'RAZORPAY') => readPaymentLink(makeLink(values), gateway)

describe('payment link data', () => {
  it('reads a link of the old site', () => {
    expect(read({
      leadId: 'L1', amount: 1180, paymentUrl: 'https://rzp.io/rzp/abc', expire_by: '2026-12-24 10:00:00',
      reference_id: 'ref-1', payment_gateway: 'RAZORPAY', customerName: 'José', email: '', phone: '9000000001', productInfo: 'Gold plan',
    })).toEqual({
      gatewayId: 'RAZORPAY', gatewayName: 'Razorpay', amount: 1180, customerName: 'José', email: '', phone: '9000000001',
      purpose: 'Gold plan', leadId: 'L1', reference: 'ref-1', expiresAt: Date.parse('2026-12-24T04:30:00Z'),
      payUrl: 'https://rzp.io/rzp/abc', payuForm: null, refused: false,
    })
  })

  it('reads data whose plus signs were not encoded', () => {
    const plain = ['SYLNK', 'KSYLN', 'NKSYL', 'LNKSY', 'YLNKS']
      .map((customerName) => decodeURIComponent(makeLink({ amount: 5, customerName: customerName.repeat(5) })))
      .filter((link) => link.includes('+'))
    expect(plain.length).toBeGreaterThan(0)
    plain.forEach((link) => expect(readPaymentLink(link, 'RAZORPAY')?.amount).toBe(5))
  })

  it.each(['', '?data=', '?data=%%%', '?data=bm90LWpzb24=', makeLink([1]), makeLink({ leadId: 'L1' }), makeLink({ amount: -5 })])(
    'refuses missing or broken data: %s', (search) => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      try {
        expect(readPaymentLink(search, 'RAZORPAY')).toBeNull()
      } finally {
        errorSpy.mockRestore()
      }
    })

  it('ignores the "Not Found" the old site wrote for missing values', () => {
    expect(read({ amount: 5, expire_by: 'Not Found', reference_id: 'Not FOund' })).toMatchObject({ expiresAt: null, reference: '' })
  })

  it('sends only PayU fields to PayU, never another value of the link', () => {
    const params = { key: 'k', txnid: 'T1', amount: '100', hash: 'h', surl: 'https://x.test/ok', token: 'staff-login', leadId: '7' }
    expect(read({ amount: 1, payment_gateway: 'PAYU', payuParams: params })).toMatchObject({
      amount: 100,
      payUrl: '',
      payuForm: {
        action: 'https://secure.payu.in/_payment',
        fields: { key: 'k', txnid: 'T1', amount: '100', hash: 'h', surl: 'https://x.test/ok' },
      },
    })
  })

  it('posts the parameters of a PayU address', () => {
    expect(read({ amount: 100, paymentUrl: 'https://test.payu.in/_payment?key=k&txnid=T1&amount=100&hash=h&productinfo=Gold+plan' })?.payuForm).toEqual({
      action: 'https://test.payu.in/_payment', fields: { key: 'k', txnid: 'T1', amount: '100', hash: 'h', productinfo: 'Gold plan' },
    })
  })
})

describe('gateway addresses', () => {
  it.each([
    ['https://rzp.io/i/a', 'RAZORPAY'], ['https://api.razorpay.com/v1/a', 'RAZORPAY'], ['https://secure.payu.in/_payment', 'PAYU'],
    ['https://pay.easebuzz.in/pay/a', 'EASEBUZZ'], ['https://payments.cashfree.com/links/a', 'CASHFREE'],
  ])('knows %s', (address, id) => {
    expect(gatewayOfAddress(address)?.id).toBe(id)
  })

  it.each([
    'https://evil.test/razorpay.com', 'https://razorpay.com.evil.test/', 'https://notrazorpay.com/', 'http://rzp.io/i/a',
    'https://rzp.io@evil.test/', 'https://user:x@rzp.io/', 'https://rzp.io:8443/', 'https://evil.test\\@rzp.io/', 'javascript:alert(1)//rzp.io', '//rzp.io/a', '',
  ])('refuses %s', (address) => {
    expect(gatewayOfAddress(address)).toBeNull()
  })
})

it('reads Indian and UTC end times', () => {
  const time = Date.parse('2026-01-01T00:00:00Z')
  expect(readExpiry('2026-01-01 05:30:00')).toBe(time)
  expect(readExpiry('2026-01-01T05:30:00.123456789')).toBe(time)
  expect(readExpiry('2026-01-01T00:00:00.000Z')).toBe(time)
  expect(readExpiry('soon')).toBeNull()
})

it('reads face and delivery links, and refuses incomplete ones', () => {
  expect(readFaceEnrollLink(makeLink({ token: 't', email: 'a@b.test' }, 'MBGFACEENROLL'))).toEqual({ token: 't', email: 'a@b.test' })
  expect(readFaceEnrollLink(makeLink({ email: 'a@b.test' }, 'MBGFACEENROLL'))).toBeNull()
  expect(readDeliveryLink('/customer/delivery/7', '?token=t&departmentType=GMB_DEPARTMENT')).toEqual({ customerId: '7', token: 't', departmentType: 'GMB_DEPARTMENT' })
  expect(readDeliveryLink('/customer/delivery/7%2F..', '?token=t&departmentType=X')).toBeNull()
  expect(readDeliveryLink('/customer/delivery/7', '')).toBeNull()
})
