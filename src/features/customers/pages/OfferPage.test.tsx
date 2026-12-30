import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../../../api/client'
import { checkOfferPaid, fetchOffer, startOfferPayment, type OfferPage as Offer } from '../../../api/lead-offer.api'
import { fetchGstinDetails } from '../../../api/register-business.api'
import { OfferPage } from './OfferPage'

vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ token: 't1' }) }))
vi.mock('../../../api/lead-offer.api', () => ({ fetchOffer: vi.fn(), startOfferPayment: vi.fn(), checkOfferPaid: vi.fn() }))
vi.mock('../../../api/register-business.api', () => ({ fetchGstinDetails: vi.fn() }))

const customer = { ownerName: 'Ravi', businessName: 'Ravi Sweets', email: 'ravi@example.com', phone: '9000000001', gstin: '', address: '', city: 'Surat', state: '', pinCode: '' }
const offer: Offer = {
  status: 'OPEN', plan: 'Gold', months: 15, included: ['Website', 'Google profile'], price: 11800, discount: 1180, amount: 10620,
  taxable: 9000, gst: 1620, endsAt: Date.parse('2026-12-26T10:00:00Z'), sellerName: 'Asha', sellerPhone: '9000000002', homeState: 'Madhya Pradesh', customer,
}
const paid: Offer = { ...offer, status: 'PAID', customer: null, paymentId: 'pay_1', paidAt: Date.parse('2026-12-25T10:00:00Z') }
type Options = { order_id: string; amount: number; handler: () => void; modal: { ondismiss: () => void } }
let opened: Options | undefined

const show = () => render(<QueryClientProvider client={new QueryClient()}><OfferPage /></QueryClientProvider>)
const payButton = () => screen.getAllByRole('button', { name: /Pay ₹10,620/ })[0]

beforeEach(() => {
  vi.resetAllMocks()
  opened = undefined
  window.Razorpay = class {
    constructor(options: Record<string, unknown>) { opened = options as unknown as Options }
    open() {}
  }
  Element.prototype.scrollIntoView = vi.fn()
  vi.mocked(fetchOffer).mockResolvedValue(offer)
  vi.mocked(startOfferPayment).mockResolvedValue({ key: 'k', orderId: 'order_1', amountPaise: 1062000 })
})

it('shows the plan and the known details, and asks for what is missing', async () => {
  show()
  expect(await screen.findByLabelText(/Your name/)).toHaveValue('Ravi')
  expect(screen.getByLabelText('State *')).toHaveTextContent('Gujarat')
  expect(screen.getAllByText('Google profile').length).toBeGreaterThan(0)
  expect(screen.getByRole('link', { name: 'Call Asha' })).toHaveAttribute('href', 'tel:+919000000002')
  fireEvent.click(screen.getByRole('radio', { name: 'No' }))
  fireEvent.submit(document.getElementById('of-form')!)
  expect(await screen.findByText('Enter the complete address.')).toBeInTheDocument()
  expect(startOfferPayment).not.toHaveBeenCalled()
})

it('saves the details, opens the payment, and shows it only once the server knows of it', async () => {
  vi.mocked(checkOfferPaid).mockResolvedValue(paid)
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'No' }))
  fireEvent.change(screen.getByLabelText(/Complete address/), { target: { value: '12 Ring Road' } })
  fireEvent.click(payButton())
  await waitFor(() => expect(opened).toMatchObject({ order_id: 'order_1', amount: 1062000 }))
  expect(startOfferPayment).toHaveBeenCalledWith('t1', { ...customer, address: '12 Ring Road', state: 'Gujarat' })
  expect(checkOfferPaid).not.toHaveBeenCalled()
  act(() => {
    opened!.handler()
  })
  expect(await screen.findByText('Payment received')).toBeInTheDocument()
  expect(screen.getByText('pay_1')).toBeInTheDocument()
})

it('lets the customer pay again after closing the payment window', async () => {
  vi.mocked(checkOfferPaid).mockResolvedValue(offer)
  vi.mocked(fetchOffer).mockResolvedValue({ ...offer, customer: { ...customer, address: '12 Ring Road' } })
  show()
  await screen.findByLabelText(/Your name/)
  fireEvent.click(payButton())
  await waitFor(() => expect(opened).toBeDefined())
  act(() => {
    opened!.modal.ondismiss()
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('Your details are saved')
  expect(payButton()).toBeEnabled()
})

it('fills the address from the GST number and keeps the name of the customer', async () => {
  vi.mocked(fetchGstinDetails).mockResolvedValue({ legal_name: 'RAVI FOODS LLP', address: '5 Mall Road', city: 'Pune', pincode: '411001', address_details: { state: 'Maharashtra', city: 'Pune' } } as never)
  show()
  fireEvent.change(await screen.findByLabelText(/GST number \(GSTIN\)/), { target: { value: '27abcde1234f1z5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Fill address' }))
  await waitFor(() => expect(screen.getByLabelText(/Complete address/)).toHaveValue('5 Mall Road'))
  expect(screen.getByLabelText(/Your name/)).toHaveValue('Ravi')
  expect(screen.getByLabelText('State *')).toHaveTextContent('Maharashtra')
})

it('tells what to do when the offer ended or the link is wrong', async () => {
  vi.mocked(fetchOffer).mockResolvedValue({ ...offer, status: 'ENDED', customer: null })
  const { unmount } = show()
  expect(await screen.findByText('This offer has ended')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Pay/ })).toBeNull()
  unmount()
  vi.mocked(fetchOffer).mockRejectedValue(new ApiError('This offer does not exist.', 404))
  show()
  expect(await screen.findByText('This link does not work')).toBeInTheDocument()
})
