import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getSession } from '../../../app/auth/session'
import { fetchPaymentAgents, fetchPayments } from '../../../api/payment.api'
import { CustomerPaymentView } from './CustomerPaymentView'

vi.mock('../../../api/payment.api', () => ({ fetchPayments: vi.fn(), fetchPaymentAgents: vi.fn() }))
vi.mock('../../../app/auth/session', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../app/auth/session')>(),
  getSession: vi.fn(),
}))

const login = (role: string) => vi.mocked(getSession).mockReturnValue({ user: { role } } as ReturnType<typeof getSession>)
const show = () => render(<QueryClientProvider client={new QueryClient()}><CustomerPaymentView /></QueryClientProvider>)

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchPaymentAgents).mockResolvedValue([{ id: 'asha@x', name: 'Asha' }])
  vi.mocked(fetchPayments).mockResolvedValue({
    totalPayments: 1, totalCreated: 0, totalPaid: 1, totalPending: 0, totalExpired: 0, pageNumber: 0, pageSize: 10, totalElements: 1, totalPages: 1,
    payments: [{ paymentsInfoId: '1', leadId: 'L1', referenceId: 'R1', amount: 100, customerName: 'Ravi', customerEmail: 'r@x', customerPhone: '1', paymentStatus: 'PAID', agentName: 'Asha' }],
  })
})

it('lets the sales head see the payments of one sales person', async () => {
  login('HEAD')
  show()
  fireEvent.change(await screen.findByLabelText('Sales person'), { target: { value: 'asha@x' } })
  await waitFor(() => expect(fetchPayments).toHaveBeenLastCalledWith(expect.objectContaining({ agent: 'asha@x', page: 0 })))
  expect(await screen.findByRole('columnheader', { name: 'Sales person' })).toBeInTheDocument()
})

it('gives an agent no choice of people', async () => {
  login('USER')
  show()
  expect(await screen.findByText('Ravi')).toBeInTheDocument()
  expect(screen.queryByLabelText('Sales person')).toBeNull()
  expect(fetchPaymentAgents).not.toHaveBeenCalled()
})
