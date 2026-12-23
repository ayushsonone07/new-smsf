import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchLeadAudits, submitTranscript, writeDownVoice, type SalesAuditRow } from '../../../api/sales-audit.api'
import { cleanTranscript } from '../utils/salesAudit'
import { LeadCallAudits } from './LeadCallAudits'

vi.mock('../../../api/sales-audit.api', () => ({
  fetchAuditSetup: vi.fn().mockResolvedValue({ ai: true, phoneCalls: true, voice: true }),
  fetchLeadAudits: vi.fn(),
  submitTranscript: vi.fn(),
  writeDownVoice: vi.fn(),
}))
vi.mock('./SalesAuditResult', () => ({ SalesAuditResult: () => <p>Result</p>, AuditStatusBadge: () => null }))

const audit = (change: Partial<SalesAuditRow>) => ({ id: 1, leadId: 'L1', status: 'DONE', createdAt: '2026-12-22T10:00:00', ...change }) as SalesAuditRow
const open = (audits: SalesAuditRow[]) => {
  vi.mocked(fetchLeadAudits).mockResolvedValue(audits)
  render(<QueryClientProvider client={new QueryClient()}><LeadCallAudits leadId="L1" /></QueryClientProvider>)
}

afterEach(cleanup)

it('turns a voice file into text and adds it as a meeting', async () => {
  const text = 'Agent: Namaste. '.repeat(10).trim()
  vi.mocked(writeDownVoice).mockResolvedValue(text)
  vi.mocked(submitTranscript).mockResolvedValue(audit({ meeting: true }))
  open([])
  fireEvent.click(await screen.findByRole('button', { name: 'Meeting' }))
  const file = new File(['x'], 'meeting.mp3')
  fireEvent.change(screen.getByLabelText('Voice or text file'), { target: { files: [file] } })
  await waitFor(() => expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(text))
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  await waitFor(() => expect(submitTranscript).toHaveBeenCalledWith('L1', text, true))
})

it('offers only the part that is still missing', async () => {
  open([audit({ meeting: true })])
  expect(await screen.findByRole('button', { name: 'Add the call transcript' })).toBeTruthy()
  cleanup()
  open([audit({ meeting: true }), audit({ id: 2 })])
  await screen.findByText('Result')
  expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull()
})

it('keeps only what was said from a meeting file', () => {
  expect(cleanTranscript('WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\nAgent: Namaste\n')).toBe('Agent: Namaste')
})
