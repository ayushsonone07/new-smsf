import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchLeadTime, saveLeadTime, type LeadTimeConfig } from '../../../api/lead-time.api'
import { LeadTimeTab } from './LeadTimeTab'

vi.mock('../../../api/lead-time.api', () => ({ LEAD_BACK: '#BACK', fetchLeadTime: vi.fn(), saveLeadTime: vi.fn() }))

const config: LeadTimeConfig = {
  enabled: false, byEmail: false, dayStart: '10:00', dayEnd: '19:00', evening: '18:00', workDays: [1, 2, 3, 4, 5, 6], holidays: [],
  limits: [
    { rule: 'NEW_LEAD', level: 'AGENT', amount: 30, unit: 'MINUTES' },
    { rule: 'NEW_LEAD', level: 'MANAGER', amount: 120, unit: 'MINUTES' },
  ],
  levels: [{ code: 'AGENT', name: 'Team member' }, { code: 'MANAGER', name: 'Manager' }],
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(fetchLeadTime).mockResolvedValue(config)
  vi.mocked(saveLeadTime).mockImplementation(async (sent) => sent)
})

it('lets the admin change every limit, the office time and the holidays', async () => {
  const notify = vi.fn()
  render(<QueryClientProvider client={new QueryClient()}><LeadTimeTab onNotify={notify} /></QueryClientProvider>)
  const manager = await screen.findByLabelText('New lead not called, Manager: how long')
  expect(manager).toHaveValue(2)
  expect(screen.getByLabelText('New lead not called, Manager: when')).toHaveValue('HOURS')

  fireEvent.change(manager, { target: { value: '1.5' } })
  fireEvent.change(screen.getByLabelText('New lead not called, Who has the lead: when'), { target: { value: 'OFF' } })
  fireEvent.change(screen.getByLabelText('Follow-up not done, Manager: when'), { target: { value: 'EVENING' } })
  const back = screen.getByLabelText('New lead not called, Lead goes back: when')
  expect(back).toHaveDisplayValue('Never')
  fireEvent.change(back, { target: { value: 'HOURS' } })
  fireEvent.click(screen.getByLabelText('Sat'))
  fireEvent.change(screen.getByLabelText('Opens'), { target: { value: '09:30' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add holiday' }))
  fireEvent.change(screen.getByLabelText('Holiday 1: day'), { target: { value: '2027-01-26' } })
  fireEvent.change(screen.getByLabelText('Holiday 1: name'), { target: { value: 'Republic Day' } })
  fireEvent.click(screen.getByLabelText('Time limits are on'))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => expect(notify).toHaveBeenCalledWith('Time limits saved.'))
  expect(vi.mocked(saveLeadTime).mock.calls[0][0]).toMatchObject({
    enabled: true, dayStart: '09:30', workDays: [1, 2, 3, 4, 5], holidays: [{ day: '2027-01-26', name: 'Republic Day' }],
    limits: [{ rule: 'NEW_LEAD', level: 'MANAGER', amount: 90, unit: 'MINUTES' }, { rule: 'FOLLOW_UP', level: 'MANAGER', amount: 0, unit: 'EVENING' },
      { rule: 'NEW_LEAD', level: '#BACK', amount: 60, unit: 'MINUTES' }],
  })
})

it('lets the sales head change the limits, but not the office time of all departments', async () => {
  render(<QueryClientProvider client={new QueryClient()}><LeadTimeTab officeLocked onNotify={vi.fn()} /></QueryClientProvider>)
  expect(await screen.findByLabelText('New lead not called, Manager: how long')).toBeEnabled()
  expect(screen.getByLabelText('Opens')).toBeDisabled()
  expect(screen.getByLabelText('Sat')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Add holiday' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
})
