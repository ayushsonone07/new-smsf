import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { fetchSendProblems, saveSendProblemEmails, type SendProblem } from '../../../api/send-problems.api'
import { SendProblemsTab } from './SendProblemsTab'

vi.mock('../../../api/send-problems.api', () => ({ fetchSendProblems: vi.fn(), saveSendProblemEmails: vi.fn() }))

const problem: SendProblem = {
  id: 1, channel: 'WHATSAPP', recipient: '9000000001', subject: 'Template sales_payment_link', reason: '502', times: 3, firstAt: '2026-12-27T10:00:00', lastAt: '2026-12-27T10:05:00',
}

it('lists what did not go out and saves who hears about it', async () => {
  vi.mocked(fetchSendProblems).mockResolvedValue({ emails: ['a@example.com'], problems: [problem, { ...problem, id: 2, channel: 'MAIL', solvedAt: '2026-12-27T10:06:00' }] })
  vi.mocked(saveSendProblemEmails).mockResolvedValue({ emails: ['a@example.com', 'b@example.com'], problems: [] })
  const notify = vi.fn()
  render(<QueryClientProvider client={new QueryClient()}><SendProblemsTab onNotify={notify} /></QueryClientProvider>)
  expect(await screen.findByText('Not sent')).toBeInTheDocument()
  expect(screen.getByText('Sent later')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Send a mail about them to'), { target: { value: 'a@example.com, b@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(saveSendProblemEmails).toHaveBeenCalledWith(['a@example.com', 'b@example.com']))
  expect(await screen.findByText('Every message of the last 7 days went out.')).toBeInTheDocument()
})
