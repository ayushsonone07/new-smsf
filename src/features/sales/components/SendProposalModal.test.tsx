import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchSalesPackages } from '../../../api/leads.api'
import { fetchLeadPayment, previewProposal, sendProposal } from '../../../api/lead-proposal.api'
import { fetchPlanAmounts } from '../../../api/register-business.api'
import { discountOf, packageChoices, planChoices, whatsAppLink } from '../utils/proposal'
import { LeadPaymentCard } from './LeadPaymentCard'
import { SendProposalModal } from './SendProposalModal'

vi.mock('../../../api/leads.api', () => ({ fetchSalesPackages: vi.fn() }))
vi.mock('../../../api/register-business.api', () => ({ fetchPlanAmounts: vi.fn() }))
vi.mock('../../../api/lead-proposal.api', () => ({
  fetchLeadPayment: vi.fn(), previewProposal: vi.fn(), sendProposal: vi.fn(), sendProposalAgain: vi.fn(),
}))

const link = 'https://rzp.io/i/abc'
const show = (node: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchSalesPackages).mockResolvedValue([{ key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' }] as never)
  vi.mocked(fetchPlanAmounts).mockResolvedValue([{ planTypeId: 'P', planName: 'Gold', amount: 1000, enabled: true }] as never)
  vi.mocked(previewProposal).mockResolvedValue({ html: '<p>Mail</p>', price: 6900, discount: 690, amount: 6210 })
})

it('sends the plan and the discount, then offers the link for WhatsApp', async () => {
  vi.mocked(sendProposal).mockResolvedValue({ payment: { status: 'OPEN', amount: 6210, link, mailedTo: 'asha@example.com', plan: 'Monthly Plan (₹6,210)' } })
  const onSent = vi.fn()
  show(<SendProposalModal lead={{ leadId: 'L1', ownerName: 'Asha', contact: '9000000001', email: 'asha@example.com' }} onClose={vi.fn()} onSent={onSent} />)
  await screen.findByRole('option', { name: /Monthly Plan/ })
  const send = screen.getByRole('button', { name: 'Send proposal mail' })
  expect(send).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Plan'), { target: { value: 'package:MONTHLY' } })
  fireEvent.change(screen.getByLabelText('Discount'), { target: { value: 'PERCENT' } })
  fireEvent.change(screen.getByLabelText('How many percent'), { target: { value: '10' } })
  fireEvent.change(screen.getByLabelText('After payment, register with'), { target: { value: 'P' } })
  fireEvent.change(screen.getByLabelText('Onboarding city'), { target: { value: 'Delhi' } })
  expect(screen.getByText('₹6,210')).toBeInTheDocument()
  await waitFor(() => expect(send).toBeEnabled(), { timeout: 2000 })
  fireEvent.click(send)
  expect(await screen.findByText('Proposal sent')).toBeInTheDocument()
  expect(sendProposal).toHaveBeenCalledWith('L1', expect.objectContaining({
    registerPlanId: 'P', onboardingCity: 'Delhi',
    customerEmail: 'asha@example.com', customerPhone: '9000000001',
    offer: expect.objectContaining({ packageKey: 'MONTHLY', discountType: 'PERCENT', discountValue: 10 }),
  }))
  const chat = screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')!
  expect(chat).toContain('https://wa.me/919000000001?text=')
  expect(decodeURIComponent(chat)).toContain(link)
  expect(onSent).toHaveBeenCalled()
})

it('does not send, or show a price, for a discount the server refuses', async () => {
  vi.mocked(previewProposal).mockRejectedValue(new Error('The highest discount is 20%.'))
  show(<SendProposalModal lead={{ leadId: 'L1', ownerName: 'Asha', contact: '9000000001', email: 'asha@example.com' }} onClose={vi.fn()} onSent={vi.fn()} />)
  await screen.findByRole('option', { name: /Monthly Plan/ })
  fireEvent.change(screen.getByLabelText('Plan'), { target: { value: 'package:MONTHLY' } })
  fireEvent.change(screen.getByLabelText('Discount'), { target: { value: 'PERCENT' } })
  fireEvent.change(screen.getByLabelText('How many percent'), { target: { value: '21' } })
  expect(await screen.findByText('The highest discount is 20%.', {}, { timeout: 2000 })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send proposal mail' })).toBeDisabled()
  expect(screen.queryByText(/Customer pays/)).not.toBeInTheDocument()
})

it('keeps the link when the mail did not go out', async () => {
  vi.mocked(sendProposal).mockResolvedValue({ payment: { status: 'OPEN', amount: 6900, link }, mailProblem: 'The mail server did not answer.' })
  show(<SendProposalModal lead={{ leadId: 'L1', ownerName: 'Asha', contact: '9000000001', email: 'asha@example.com' }} onClose={vi.fn()} onSent={vi.fn()} />)
  await screen.findByRole('option', { name: /Monthly Plan/ })
  fireEvent.change(screen.getByLabelText('Plan'), { target: { value: 'package:MONTHLY' } })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send proposal mail' })).toBeEnabled(), { timeout: 2000 })
  fireEvent.click(screen.getByRole('button', { name: 'Send proposal mail' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('The mail server did not answer.')
  expect(screen.getByRole('link', { name: link })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Try the mail again' })).toBeInTheDocument()
})

it('shows a payment that is done, without the link', async () => {
  vi.mocked(fetchLeadPayment).mockResolvedValue({ status: 'PAID', amount: 6210, price: 6900, discount: 690, link, plan: 'Monthly', paidAt: Date.parse('2026-12-23T10:00:00Z'), paymentId: 'pay_1' })
  show(<LeadPaymentCard leadId="L1" contact="9000000001" onProposal={vi.fn()} />)
  expect(await screen.findByText('Payment done')).toBeInTheDocument()
  expect(screen.getByText(/pay_1/)).toBeInTheDocument()
  expect(screen.queryByRole('link')).toBeNull()
})

it('shows what the customer did on the page', async () => {
  const customer = { ownerName: 'Asha Rao', businessName: 'Asha Salon', email: 'a@x.in', phone: '9000000001', gstin: '', address: '12 Ring Road', city: 'Surat', state: 'Gujarat', pinCode: '395002' }
  vi.mocked(fetchLeadPayment).mockResolvedValue({ status: 'OPEN', amount: 6210, link, progress: { openedAt: Date.parse('2026-12-23T10:00:00Z'), customer } })
  const { unmount } = show(<LeadPaymentCard leadId="L1" contact="9000000001" />)
  expect(await screen.findByText(/Customer opened the page on 23 Dec/)).toHaveTextContent('Details filled in')
  expect(screen.getByText('12 Ring Road, Surat, Gujarat, 395002')).toBeInTheDocument()
  unmount()
  vi.mocked(fetchLeadPayment).mockResolvedValue({ status: 'PAID', amount: 6210, progress: { customer, registration: 'BY_HAND' } })
  show(<LeadPaymentCard leadId="L1" contact="9000000001" />)
  expect(await screen.findByRole('alert')).toHaveTextContent('enter the sale')
})

it('reads prices and works out a discount', () => {
  expect(packageChoices([{ key: 'GMB', label: 'GMB Plan (from ₹5,000)' }] as never)[0]).toMatchObject({ name: 'GMB Plan', price: 5000, priceIsMinimum: true })
  expect(planChoices([{ planTypeId: 'P', planName: 'Gold', amount: 1000, enabled: true }, { planTypeId: 'Q', planName: 'Off', amount: 1, enabled: false }] as never))
    .toEqual([expect.objectContaining({ price: 1180, dynamicPlanId: 'P' })])
  expect(discountOf(6900, 'PERCENT', 10)).toBe(690)
  expect(discountOf(6900, 'AMOUNT', 9000)).toBe(0)
  expect(whatsAppLink('12345', 'A', { status: 'OPEN', link })).toBeNull()
})
