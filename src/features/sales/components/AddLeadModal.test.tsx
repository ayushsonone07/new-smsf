import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { createLead } from '../../../api/leads.api'
import { AddLeadModal } from './AddLeadModal'

vi.mock('../../../api/leads.api', () => ({ createLead: vi.fn() }))
vi.mock('../../../api/org.api', () => ({ fetchLeadHolder: vi.fn().mockResolvedValue(null) }))

const open = (mayKeep: boolean) => render(
  <QueryClientProvider client={new QueryClient()}>
    <AddLeadModal
      isOpen onClose={vi.fn()} onSuccess={vi.fn()} mayKeep={mayKeep} funnels={[{ funnelName: 'Webinar' }]} leadStatusOptions={['PENDING']}
      platformOptions={['Google']} groupOptions={[]} categoryOptions={[]}
      assignableUsers={[{ username: 'Asha', email: 'asha@x.com', place: 'Team leader, Delhi' }]}
    />
  </QueryClientProvider>,
)
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const basics = () => {
  type(/^Lead Type/, 'Google'); type(/^Funnel Type/, 'Webinar'); type(/^Owner Name/, 'Ravi'); type(/^Business Name/, 'Ravi Shop')
  type(/^Contact/, '9000000001'); type(/^City/, 'Delhi')
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Add Lead' }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(createLead).mockResolvedValue({ success: true } as never)
})

it('needs the lead type, funnel, date, person and basic details', async () => {
  open(false)
  type(/^Upload date and time/, '')
  save()
  for (const text of ['Select a lead type', 'Select a funnel type', 'Choose the date and time', 'Choose who gets the lead', 'Owner name is required', 'City is required']) {
    expect(screen.getByText(text)).toBeInTheDocument()
  }
  basics()
  type(/^Upload date and time/, '2026-01-05T10:30')
  type(/^Assign to/, 'asha@x.com')
  save()
  await waitFor(() => expect(createLead).toHaveBeenCalledWith(expect.objectContaining({
    platform: 'Google', funnelType: 'Webinar', timeStamp: '05/01/2026 10:30:00', assignedUser: 'asha@x.com', city: 'Delhi',
  })))
})

it('lets a sales person keep the lead, but not with a time that has not come', async () => {
  open(true)
  basics()
  type(/^Upload date and time/, '2099-01-05T10:30')
  save()
  expect(screen.getByText('This time has not come yet')).toBeInTheDocument()
  expect(createLead).not.toHaveBeenCalled()
  type(/^Upload date and time/, '2026-01-05T10:30')
  save()
  await waitFor(() => expect(createLead).toHaveBeenCalled())
})
