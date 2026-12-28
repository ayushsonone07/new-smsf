import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { archiveLeads, bringBackLeads, fetchLeadArchives, previewLeadArchive, type LeadArchive } from '../../../api/lead-archives.api'
import { OldLeadsTab } from './OldLeadsTab'

vi.mock('../../../api/lead-archives.api', () => ({ fetchLeadArchives: vi.fn(), previewLeadArchive: vi.fn(), archiveLeads: vi.fn(), bringBackLeads: vi.fn() }))

const archive: LeadArchive = { id: 3, addedBefore: '2026-12-28', keepWon: true, leads: 1200, movedBy: 'admin@example.com', movedAt: '2026-12-28T09:00:00' }

it('moves old leads only after the number is typed, and brings them back', async () => {
  let saved: LeadArchive[] = []
  vi.mocked(fetchLeadArchives).mockImplementation(async () => saved)
  vi.mocked(previewLeadArchive).mockResolvedValue({ leads: 1200, byStatus: { PENDING: 1000, FOLLOW_UP: 200 }, kept: 30 })
  vi.mocked(archiveLeads).mockImplementation(async () => (saved = [archive]))
  vi.mocked(bringBackLeads).mockImplementation(async () => (saved = [{ ...archive, backAt: '2026-12-28T10:00:00' }]))
  render(<QueryClientProvider client={new QueryClient()}><OldLeadsTab onNotify={vi.fn()} /></QueryClientProvider>)
  fireEvent.change(screen.getByLabelText('Leads added before'), { target: { value: '2026-12-20' } })
  const move = await screen.findByRole('button', { name: 'Move to archive' })
  expect(move).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Type 1200 to confirm'), { target: { value: '1200' } })
  fireEvent.click(move)
  await waitFor(() => expect(archiveLeads).toHaveBeenCalledWith('2026-12-20', true, 1200))
  fireEvent.click(await screen.findByRole('button', { name: 'Bring back' }))
  expect(await screen.findByText(/Brought back/)).toBeInTheDocument()
  expect(vi.mocked(bringBackLeads).mock.calls[0][0]).toBe(3)
})
