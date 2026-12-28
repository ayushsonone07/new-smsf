import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { fetchPipelineLeads, type LeadView } from '../../../api/sales-reports.api'
import { NO_FILTER, add } from '../utils/pipeline'
import { PersonView } from './PersonView'

vi.mock('../../../api/sales-reports.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/sales-reports.api')>(),
  fetchPipelineLeads: vi.fn(),
}))

it('shows conversion and scores of one person, and the leads behind a number', async () => {
  const views: Record<LeadView, number> = { ALL: 8, OPEN: 5, TODO: 0, NEW: 2, LATE: 1, TODAY: 0, FOLLOW_UP: 3, MEETING: 0, TALKING: 0, WON: 2, LOST: 1, DUE_TODAY: 0, FROM_BEFORE: 0, LATER: 0 }
  vi.mocked(fetchPipelineLeads).mockResolvedValue({
    leads: [{ leadId: 'L1', business: 'Asha Salon', type: 'Meta', funnel: 'Dec', agentEmail: 'a@x', agent: 'Asha', status: 'DONE', days: 1, late: false, group: '999', received: 5000, callScore: 78 }],
    total: 8, page: 0, size: 10, numbers: { views, received: 5000, due: 0 },
  })
  const onBack = vi.fn()
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonView
        row={{ email: 'a@x', name: 'Asha', active: true, ...add([]) }} cells={[]} dates={{ from: '2026-12-01', to: '2026-12-23' }} ready
        points={{ agentEmail: 'a@x', calls: 1, meetings: 0, score: 78, callScore: 78, mistakes: 0, warnings: 0, good: [], bad: [] }}
        filter={{ ...NO_FILTER, agent: 'a@x', group: '999' }} onBack={onBack}
      />
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Asha Salon')).toBeInTheDocument()
  const tile = (label: string) => within(within(container.querySelector<HTMLElement>('.sp-kpis')!).getByText(label).closest<HTMLElement>('.sp-kpi')!)
  expect(tile('Conversion').getByText('25%')).toBeInTheDocument()
  expect(tile('Call score').getByText('78')).toBeInTheDocument()
  expect(tile('Meeting score').getByText('No meeting checked yet')).toBeInTheDocument()

  fireEvent.click(tile('Late').getByText('1'))
  await waitFor(() => expect(fetchPipelineLeads).toHaveBeenLastCalledWith(
    expect.objectContaining({ view: 'LATE', agent: 'a@x', group: '999', from: '2026-12-01', numbers: true }),
  ))
  fireEvent.click(screen.getByRole('button', { name: 'All people' }))
  expect(onBack).toHaveBeenCalled()
})
