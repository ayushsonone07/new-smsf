import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { fetchWorkTime, saveWorkTime, type WorkTimeConfig } from '../../../api/team-work.api'
import { WorkTimeTab } from './WorkTimeTab'

vi.mock('../../../api/team-work.api', () => ({ fetchWorkTime: vi.fn(), saveWorkTime: vi.fn() }))

const config: WorkTimeConfig = {
  enabled: false, byEmail: false, departments: [{ code: 'GOOGLE_DEPARTMENT', mode: 'SAME' }, { code: 'SEO_DEPARTMENT', mode: 'SAME' }],
  limits: [{ department: '', rule: 'TASK_START', level: 'AGENT', amount: 240, unit: 'MINUTES' }],
  levels: [{ code: 'AGENT', name: 'Team member' }, { code: 'MANAGER', name: 'Manager' }],
}

it('lets a department have its own limits or none', async () => {
  vi.mocked(fetchWorkTime).mockResolvedValue(config)
  vi.mocked(saveWorkTime).mockImplementation(async (sent) => sent)
  render(<QueryClientProvider client={new QueryClient()}><WorkTimeTab onNotify={vi.fn()} /></QueryClientProvider>)
  expect(await screen.findByLabelText('Service not started, Who has the work: how long')).toHaveValue(4)
  // Only work that nobody has started can go back.
  expect(screen.getByLabelText('Service not started, Work goes back: when')).toHaveDisplayValue('Never')
  expect(screen.queryByLabelText('Service not finished, Work goes back: when')).toBeNull()

  fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'GOOGLE_DEPARTMENT' } })
  expect(screen.queryByRole('table')).toBeNull()
  fireEvent.change(screen.getByLabelText('Limits of this department'), { target: { value: 'OWN' } })
  fireEvent.change(screen.getByLabelText('Service not started, Who has the work: how long'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'SEO_DEPARTMENT' } })
  fireEvent.change(screen.getByLabelText('Limits of this department'), { target: { value: 'OFF' } })
  fireEvent.click(screen.getByLabelText('Time limits are on'))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(saveWorkTime).toHaveBeenCalled())
  expect(vi.mocked(saveWorkTime).mock.calls[0][0]).toEqual({
    ...config, enabled: true, departments: [{ code: 'GOOGLE_DEPARTMENT', mode: 'OWN' }, { code: 'SEO_DEPARTMENT', mode: 'OFF' }],
    limits: [config.limits[0], { ...config.limits[0], department: 'GOOGLE_DEPARTMENT', amount: 120 }],
  })
})
