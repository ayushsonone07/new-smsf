import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchDailyReport, fetchDailyReportPreview, saveDailyReport, sendDailyReportToMe, type DailyReportConfig } from '../../../api/daily-report.api'
import { DailyReportTab } from './DailyReportTab'

vi.mock('../../../api/daily-report.api', () => ({
  fetchDailyReport: vi.fn(), saveDailyReport: vi.fn(), fetchDailyReportPreview: vi.fn(), sendDailyReportToMe: vi.fn(),
}))

const config: DailyReportConfig = {
  enabled: false, at: '09:00', toHeads: true, founderEmails: [], founderPhones: [], whatsAppOn: false, sent: 0, failed: 0,
  levels: [{ code: 'CITY_HEAD', name: 'City head', gets: true }, { code: 'TEAM_LEADER', name: 'Team leader', gets: false }],
  departments: [{ code: 'GOOGLE_DEPARTMENT', counts: true }, { code: 'SUPPORT_DEPARTMENT', counts: false }],
}
const report = { readers: [{ email: 'city@example.com', name: 'Asha', team: 'Sales, Jabalpur' }], subject: 'Daily report', html: '<p>Hello</p>', line: 'New leads 12.' }
const show = (notify = vi.fn()) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DailyReportTab onNotify={notify} /></QueryClientProvider>)
  return notify
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchDailyReport).mockResolvedValue(config)
  vi.mocked(fetchDailyReportPreview).mockResolvedValue(report)
})

it('saves who gets the report and when', async () => {
  vi.mocked(saveDailyReport).mockImplementation(async (wanted) => wanted)
  const notify = show()
  fireEvent.click(await screen.findByLabelText('Send the report every day'))
  fireEvent.click(screen.getByLabelText('Team leader'))
  fireEvent.click(screen.getByLabelText('Support'))
  fireEvent.change(screen.getByLabelText(/mail to/), { target: { value: 'a@example.com, b@example.com' } })
  fireEvent.change(screen.getByLabelText(/WhatsApp to/), { target: { value: '90000 00001, 9000000002' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith('Saved. The report goes out every day at 09:00.'))
  expect(vi.mocked(saveDailyReport).mock.calls[0][0]).toMatchObject({
    enabled: true, founderEmails: ['a@example.com', 'b@example.com'], founderPhones: ['90000 00001', '9000000002'],
    levels: [{ gets: true }, { gets: true }], departments: [{ counts: true }, { counts: true }],
  })
})

it('shows the report of a leader without letting it run anything, and sends it to me', async () => {
  vi.mocked(sendDailyReportToMe).mockResolvedValue('me@example.com')
  const notify = show()
  await screen.findByRole('option', { name: 'Asha: Sales, Jabalpur' })
  fireEvent.change(screen.getByLabelText('Report'), { target: { value: 'city@example.com' } })
  await waitFor(() => expect(fetchDailyReportPreview).toHaveBeenLastCalledWith(expect.any(String), 'city@example.com'))
  expect(screen.getByTitle('Daily report')).toHaveAttribute('sandbox', '')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send it to me' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Send it to me' }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith('Report sent to me@example.com'))
})

it('says what to do when no leader is set up, and when it could not be loaded', async () => {
  vi.mocked(fetchDailyReportPreview).mockResolvedValue({ ...report, readers: [] })
  show()
  expect(await screen.findByText(/No leader gets a report yet/)).toBeInTheDocument()
  vi.mocked(fetchDailyReport).mockRejectedValue(new Error('down'))
  show()
  expect(await screen.findByText('The daily report could not be loaded')).toBeInTheDocument()
})

it('renders the WhatsApp summary as bold key-value pairs and falls back for plain text', async () => {
  vi.mocked(fetchDailyReportPreview).mockResolvedValue({
    ...report,
    line: 'New leads 1, worked 0, calls today 0, late calls 4,671, sales 0, received Rs 0. This month: sales 13, received Rs 36,917, accounts delivered 2, pending 11. All departments: New 0, finished 0, this month 15, pending 38,832 (not started 30,601, working 7,908, waiting for customer 323).',
  })
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DailyReportTab onNotify={vi.fn()} />
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Late calls:')).toBeInTheDocument()
  expect(screen.getByText('4,671')).toBeInTheDocument()
  expect(screen.getByText('This month')).toBeInTheDocument()
  expect(screen.getByText('Rs 36,917')).toBeInTheDocument()
  expect(screen.getByText('All departments')).toBeInTheDocument()
  expect(screen.getByText('38,832')).toBeInTheDocument()
  expect(screen.getByText('Not started:')).toBeInTheDocument()
  expect(screen.getByText('30,601')).toBeInTheDocument()
  expect(screen.getByText('Waiting for customer:')).toBeInTheDocument()
  expect(screen.getByText('323')).toBeInTheDocument()
  unmount()

  vi.mocked(fetchDailyReportPreview).mockResolvedValue({ ...report, line: 'Nothing yet.' })
  show()
  expect(await screen.findByText('Nothing yet.')).toBeInTheDocument()
})
