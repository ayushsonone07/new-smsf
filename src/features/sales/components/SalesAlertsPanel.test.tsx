import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlerts, previewAlerts, saveAlerts, type AlertConfig } from '../../../api/sales-reports.api'
import { SalesAlertsPanel } from './SalesAlertsPanel'

vi.mock('../../../api/sales-reports.api', () => ({
  fetchAlerts: vi.fn(), previewAlerts: vi.fn(), saveAlerts: vi.fn(), sendTestAlert: vi.fn(),
}))

const config: AlertConfig = {
  enabled: false, hour: 9, sentToday: 0, failedToday: 0,
  rules: [{ enabled: true, name: 'New leads', status: 'PENDING', basis: 'LEAD_AGE', days: 3, toAgent: true, toManager: true, toCityHead: false }],
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchAlerts).mockResolvedValue(config)
  vi.mocked(saveAlerts).mockImplementation(async (sent) => ({ ...config, ...sent }))
  vi.mocked(previewAlerts).mockResolvedValue({ rules: [{ rule: 'New leads', leads: 4 }], people: [{ name: 'Amit', email: 'amit@x', leads: 4 }] })
  render(<QueryClientProvider client={new QueryClient()}><SalesAlertsPanel /></QueryClientProvider>)
})

it('saves the rules and only then allows a test email', async () => {
  const save = await screen.findByRole('button', { name: 'Save' })
  expect(save).toBeDisabled()
  fireEvent.click(screen.getByLabelText('Send alert emails every day'))
  fireEvent.change(screen.getByLabelText('Rule 1: days'), { target: { value: '5' } })
  expect(screen.getByRole('button', { name: 'Send me a test' })).toBeDisabled()
  fireEvent.click(save)
  expect(await screen.findByText('Saved.')).toBeInTheDocument()
  expect(saveAlerts).toHaveBeenCalledWith({ enabled: true, hour: 9, rules: [{ ...config.rules[0], days: 5 }] })
  expect(screen.getByRole('button', { name: 'Send me a test' })).toBeEnabled()
})

it('drops a status that has no planned call', async () => {
  fireEvent.change(await screen.findByLabelText('Rule 1: counted'), { target: { value: 'CALL_LATE' } })
  expect(screen.getByLabelText('Rule 1: status')).toHaveValue('')
})

it('shows who would get the email', async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Who would get it now' }))
  expect(await screen.findByText('New leads: 4 leads')).toBeInTheDocument()
  expect(screen.getByText('amit@x')).toBeInTheDocument()
})
