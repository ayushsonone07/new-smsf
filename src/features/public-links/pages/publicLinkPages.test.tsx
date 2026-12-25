import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeLink } from '../testLinks'
import { DeliveryConfirmationPage } from './DeliveryConfirmationPage'
import { FaceEnrollPage } from './FaceEnrollPage'
import { PaymentLinkPage } from './PaymentLinkPage'

const fetchMock = vi.fn()
const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const requests = () => fetchMock.mock.calls.map(([url, options]) => ({
  url: String(url), method: options?.method ?? 'GET', headers: options?.headers, body: options?.body,
}))

const open = (address: string, page: ReactElement) => {
  window.history.pushState({}, '', address)
  return render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>)
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  delete window.Razorpay
})

describe('payment link', () => {
  const openLink = (values: object, path = '/payment-link') => open(path + makeLink(values), <PaymentLinkPage />)

  it('shows the details as plain text and goes to the gateway', () => {
    openLink({ amount: 1180, paymentUrl: 'https://rzp.io/i/a', customerName: '<b>Asha</b>', productInfo: 'Gold plan' })
    expect(screen.getByText('<b>Asha</b>')).toBeInTheDocument()
    expect(screen.getByText('Gold plan')).toBeInTheDocument()
    expect(screen.queryByText('Email')).toBeNull()
    expect(screen.getByRole('link', { name: 'Pay ₹1,180' })).toHaveAttribute('href', 'https://rzp.io/i/a')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['easebuzz', 'cashfree'])('opens the payment page of a /payment/%s link', (gateway) => {
    const address = gateway === 'easebuzz' ? 'https://pay.easebuzz.in/pay/a' : 'https://payments.cashfree.com/links/a'
    openLink({ amount: 10, redirectUrl: address }, `/payment/${gateway}`)
    expect(screen.getByRole('link', { name: 'Pay ₹10' })).toHaveAttribute('href', address)
  })

  it('posts a PayU link to PayU without the login token old links held', () => {
    const { container } = openLink(
      { amount: '10', payuParams: { key: 'k', txnid: 'T1', amount: '10', hash: 'h', token: 'staff-login' } }, '/payment/payu',
    )
    const form = container.querySelector('form')
    expect(form).toHaveAttribute('action', 'https://secure.payu.in/_payment')
    expect(form).toHaveAttribute('method', 'post')
    expect(form).toHaveFormValues({ key: 'k', txnid: 'T1', amount: '10', hash: 'h' })
    expect(container.innerHTML).not.toContain('staff-login')
  })

  it('refuses another website', () => {
    vi.stubEnv('VITE_RAZORPAY_KEY_ID', 'test-key')
    const { container } = openLink({ amount: 10, paymentUrl: 'https://razorpay.com.evil.test/a' })
    expect(screen.getByRole('alert')).toHaveTextContent('not one of our payment partners')
    expect(screen.queryByText(/^Pay /)).toBeNull()
    expect(container.innerHTML).not.toContain('evil.test')
  })

  it('counts down and stops the payment when the time is over', () => {
    vi.useFakeTimers({ now: Date.parse('2026-01-01T00:00:00Z') })
    openLink({ amount: 10, paymentUrl: 'https://rzp.io/i/a', expire_by: '2026-01-01 05:30:02' })
    expect(screen.getByText('00:00:02')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(2000) })
    expect(screen.getByRole('alert')).toHaveTextContent('has expired')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it.each(['/payment-link', '/payment-link?data=abc'])('explains a broken link: %s', (address) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    open(address, <PaymentLinkPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('not complete or is damaged')
  })

  it('makes a Razorpay order only for a link without an address', async () => {
    vi.stubEnv('VITE_RAZORPAY_KEY_ID', 'test-key')
    const show = vi.fn()
    let options: Record<string, unknown> = {}
    window.Razorpay = class {
      constructor(given: Record<string, unknown>) { options = given }
      open = show
    }
    fetchMock.mockResolvedValueOnce(answer({ success: true, data: { orderId: 'order_1' } }))
    openLink({ leadId: 'L1', amount: '99.50' }, '/payment/razorpay')
    await userEvent.click(screen.getByRole('button', { name: 'Pay ₹99.5' }))
    await waitFor(() => expect(show).toHaveBeenCalled())
    expect(requests()[0]).toMatchObject({ method: 'POST', url: expect.stringContaining('/api/razorpay/createOrder?amount=9950') })
    expect(options).toMatchObject({ key: 'test-key', amount: 9950, order_id: 'order_1' })

    // Paid, but the check fails: the customer must not pay twice.
    fetchMock.mockResolvedValueOnce(answer({ message: 'wrong' }, 400))
    await act(() => (options.handler as (r: object) => Promise<void>)({
      razorpay_payment_id: 'pay_1', razorpay_order_id: 'order_1', razorpay_signature: 's',
    }))
    expect(JSON.parse(String(requests()[1].body))).toEqual({ orderId: 'order_1', paymentId: 'pay_1', signature: 's' })
    expect(screen.getByRole('alert')).toHaveTextContent('do not pay again')
    expect(screen.getByText('pay_1')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('asks for a new link when nothing can be paid', () => {
    openLink({ amount: 10 }, '/payment/payu')
    expect(screen.getByRole('alert')).toHaveTextContent('can no longer be used')
  })
})

describe('delivery confirmation', () => {
  const services = (...statuses: string[]) => answer({
    success: true,
    data: {
      customerId: 7, customerName: 'Asha',
      departments: [{ department: 'GMB_DEPARTMENT', subServices: statuses.map((status, i) => ({ name: `Service ${i + 1}`, status })) }],
    },
  })
  const openDelivery = () => open('/customer/delivery/7?token=link-login&departmentType=GMB_DEPARTMENT', <DeliveryConfirmationPage />)
  const confirmButton = () => screen.findByRole('button', { name: 'Confirm all as delivered' })

  it('confirms every open service with the token of the link', async () => {
    fetchMock
      .mockResolvedValueOnce(services('IN_PROGRESS', 'IN_PROGRESS'))
      .mockResolvedValueOnce(answer({ success: true }))
      .mockResolvedValueOnce(answer({ success: true }))
      .mockResolvedValueOnce(services('COMPLETED', 'COMPLETED'))
    openDelivery()
    await userEvent.click(await confirmButton())
    expect(await screen.findByRole('status')).toHaveTextContent('confirmed as delivered')

    const calls = requests()
    expect(calls.map(({ method }) => method)).toEqual(['GET', 'PUT', 'PUT', 'GET'])
    expect(calls[0].url).toMatch(/\/api\/auth\/7\/sub-services$/)
    expect(calls[1].url).toMatch(/\/api\/auth\/7\/GMB_DEPARTMENT\/sub-service\/update$/)
    expect(JSON.parse(String(calls[1].body))).toEqual({ subServiceName: 'Service 1', newStatus: 'COMPLETED' })
    calls.forEach(({ url, headers }) => {
      expect(headers).toMatchObject({ Authorization: 'Bearer link-login' })
      expect(headers).not.toHaveProperty('username')
      expect(url).not.toContain('link-login')
    })
    // Not left in the address bar or in browser storage.
    expect(window.location.search).toBe('')
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('link-login')
  })

  it('says so when the confirmation is refused, and keeps the page', async () => {
    fetchMock
      .mockResolvedValueOnce(services('IN_PROGRESS'))
      .mockResolvedValueOnce(answer({ message: 'Insufficient Access', error: 'Unauthorized' }, 401))
    openDelivery()
    await userEvent.click(await confirmButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved')
    expect(window.location.pathname).toBe('/customer/delivery/7')
  })

  it('confirms a service that waits for the reply', async () => {
    fetchMock.mockResolvedValueOnce(services('PENDING_CUSTOMER_ACK', 'IN_PROGRESS'))
    openDelivery()
    expect(await confirmButton()).toBeEnabled()
  })

  it('rejects one service and confirms only the others', async () => {
    fetchMock
      .mockResolvedValueOnce(services('PENDING_CUSTOMER_ACK', 'IN_PROGRESS', 'COMPLETED'))
      .mockResolvedValueOnce(answer({ success: true }))
      .mockResolvedValueOnce(answer({ success: true }))
      .mockResolvedValueOnce(services('IN_PROGRESS', 'COMPLETED', 'COMPLETED'))
    openDelivery()
    expect(await screen.findAllByRole('button', { name: /^Reject/ })).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Reject Service 1' }))
    expect(await screen.findByText('Rejected')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm the others as delivered' }))
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull())
    expect(requests().slice(1, 3).map(({ body }) => JSON.parse(String(body)))).toEqual([
      { subServiceName: 'Service 1', newStatus: 'IN_PROGRESS' },
      { subServiceName: 'Service 2', newStatus: 'COMPLETED' },
    ])
    expect(screen.getByRole('status')).toHaveTextContent('Your answer is saved')
  })

  it('keeps the service open when the rejection is refused', async () => {
    fetchMock
      .mockResolvedValueOnce(services('IN_PROGRESS'))
      .mockResolvedValueOnce(answer({ message: 'Only a started service', success: false }, 400))
    openDelivery()
    await userEvent.click(await screen.findByRole('button', { name: 'Reject Service 1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved')
    expect(screen.queryByText('Rejected')).toBeNull()
  })

  it('waits until all services have started', async () => {
    fetchMock.mockResolvedValueOnce(services('IN_PROGRESS', 'PENDING'))
    openDelivery()
    expect(await confirmButton()).toBeDisabled()
  })

  it('explains an expired and an incomplete link', async () => {
    fetchMock.mockResolvedValueOnce(answer({ message: 'Unauthorized: Invalid or expired JWT token', error: 'JWT Authentication Failed' }, 401))
    const { unmount } = openDelivery()
    expect(await screen.findByRole('alert')).toHaveTextContent('has expired')
    unmount()
    open('/customer/delivery/7', <DeliveryConfirmationPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('not complete')
  })
})

describe('face enrolment', () => {
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream
  const getUserMedia = vi.fn()
  const openFace = () => open('/face/enroll' + makeLink({ token: 'link-login', email: 'asha@mbg.test' }, 'MBGFACEENROLL'), <FaceEnrollPage />)

  beforeEach(() => {
    getUserMedia.mockReset().mockResolvedValue(stream)
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: { getUserMedia } }))
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(480)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['jpg'], { type: 'image/jpeg' })))
  })

  it('takes a photo, saves it and switches the camera off', async () => {
    fetchMock.mockResolvedValueOnce(answer({ success: true, data: { faceId: 'f1' } }, 201))
    openFace()
    expect(window.location.search).toBe('')
    await userEvent.click(screen.getByRole('button', { name: 'Open camera' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Take and save photo' }))
    expect(await screen.findByRole('status')).toHaveTextContent('photo is saved')

    const [{ url, method, headers, body }] = requests()
    expect(url).toMatch(/\/api\/recognition\/enroll$/)
    expect(method).toBe('POST')
    expect(headers).toMatchObject({ Authorization: 'Bearer link-login' })
    expect((body as FormData).get('userEmail')).toBe('asha@mbg.test')
    expect((body as FormData).get('photo')).toBeInstanceOf(Blob)
    expect(stop).toHaveBeenCalled()
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('link-login')
  })

  it('says so when the server has no face service', async () => {
    fetchMock.mockResolvedValueOnce(answer({ message: 'No static resource' }, 404))
    openFace()
    await userEvent.click(screen.getByRole('button', { name: 'Open camera' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Take and save photo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('not available right now')
  })

  it('explains a blocked camera and a broken link', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'))
    const { unmount } = openFace()
    await userEvent.click(screen.getByRole('button', { name: 'Open camera' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('camera is blocked')
    unmount()
    open('/face/enroll', <FaceEnrollPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('not complete')
  })
})
