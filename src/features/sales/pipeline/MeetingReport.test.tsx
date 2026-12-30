import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchMeetingReport, type PipelinePerson, type ReportMeeting } from '../../../api/sales-reports.api'
import { MeetingReport } from './MeetingReport'

vi.mock('../../../api/sales-reports.api', async (original) => ({ ...(await original<object>()), fetchMeetingReport: vi.fn() }))

const held: ReportMeeting = {
  id: 1, leadId: 'l1', customer: 'Asha Stores', contact: '9000000001', agentEmail: 'xena@x.com', agent: 'Xena', startsAt: '2026-12-31T10:00:00',
  endsAt: '2026-12-31T10:30:00', state: 'HELD', seconds: 1500, result: 'DONE', revenue: 12000, score: 82, coverage: 70,
}
const people = [{ email: 'xena@x.com', name: 'Xena', active: true }, { email: 'yash@x.com', name: 'Yash', active: true }] as PipelinePerson[]
const onOpen = vi.fn()
const show = (meetings: ReportMeeting[], team?: PipelinePerson[]) => {
  vi.mocked(fetchMeetingReport).mockResolvedValue({ complete: true, meetings })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MeetingReport dates={{ from: '2026-12-31', to: '2026-12-31' }} ready filter={{ office: '', leader: '', agent: '' }} people={team} search="" onOpen={onOpen} />
    </QueryClientProvider>,
  )
}

beforeEach(() => { vi.clearAllMocks() })

it('shows a leader each person, also the ones without a meeting', async () => {
  show([held, { ...held, id: 2, state: 'ALONE', result: null, revenue: null, score: null, coverage: null }], people)
  expect(await screen.findByText(/1 of 2 people had a Zoho meeting/)).toBeInTheDocument()
  expect(screen.getByText('Yash')).toBeInTheDocument()
  expect(screen.getAllByText('₹12,000').length).toBeGreaterThan(0)
  expect(screen.getByText('Only one person came')).toBeInTheDocument()
  expect(screen.getByText('Not written')).toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('button', { name: 'Recording and audit' })[0])
  expect(onOpen).toHaveBeenCalled()
})

it('tells an agent without meetings what to do and invents no numbers', async () => {
  show([])
  expect(await screen.findByText('No Zoho meeting in these dates')).toBeInTheDocument()
  expect(screen.getByText('Waiting for checked meetings')).toBeInTheDocument()
  expect(screen.queryByText('By person')).toBeNull()
})
