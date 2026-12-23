import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { importOldSheet, type LeadAgent, type OldSheetResult } from '../../../api/lead-import.api'
import { OldSheetModal } from './OldSheetModal'

vi.mock('../../../api/lead-import.api', () => ({ importOldSheet: vi.fn() }))

const checked: OldSheetResult = {
  saved: false, totalRows: 3, added: 2, updated: 0, same: 0, changedHere: 0, alreadyThere: 0, rejected: 1, sales: 1, revenue: 17700,
  agents: [
    { name: 'Rahul', email: null, leads: 1, open: 1, sales: 0 },
    { name: 'Amit', email: 'amit@x', matchedName: 'Amit', leads: 1, open: 0, sales: 1 },
  ],
  issues: [{ row: 4, name: 'Asha', phone: '9000000001', kind: 'ERROR', reason: 'Assigned_Date is missing' }],
}

it('checks the file, asks who takes unknown agents\' leads, then imports', async () => {
  vi.mocked(importOldSheet).mockResolvedValueOnce(checked).mockResolvedValueOnce({ ...checked, saved: true })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OldSheetModal agents={[{ email: 'mina@x', name: 'Mina' } as LeadAgent]} onClose={vi.fn()} />
    </QueryClientProvider>,
  )
  const file = new File(['x'], 'leads.csv')
  fireEvent.change(screen.getByLabelText('File'), { target: { files: [file] } })
  fireEvent.click(screen.getByRole('button', { name: 'Check file' }))

  expect(await screen.findByText('₹17,700')).toBeInTheDocument()
  expect(screen.getByText('Assigned_Date is missing')).toBeInTheDocument()
  expect(screen.queryByLabelText('Who takes the leads of Amit')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Who takes the leads of Rahul'), { target: { value: 'mina@x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Import 2 leads' }))

  expect(await screen.findByText('2 leads added, 0 updated.')).toBeInTheDocument()
  expect(importOldSheet).toHaveBeenLastCalledWith(file, { funnelType: 'Google Sheet', agents: { Rahul: 'mina@x' } }, false)
})
