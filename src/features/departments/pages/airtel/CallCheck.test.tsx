// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCallAnalysis, requestCallAnalysis, type AirtelCallSummary } from '../../../../api/airtel.api'
import { CallCheck, CallScore } from './CallCheck'

vi.mock('../../../../api/airtel.api', () => ({ getCallAnalysis: vi.fn(), requestCallAnalysis: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const show = (hasRecording = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CallCheck callId="c1" hasRecording={hasRecording} />
    </QueryClientProvider>,
  )

describe('call check', () => {
  it('shows the score, and only the outcome when there is no score', () => {
    const call = { id: 1, analysisStatus: 'DONE', analysisScore: 67, analysisOutcome: 'FOLLOW_UP' } as AirtelCallSummary
    const { rerender } = render(<CallScore call={call} />)
    expect(screen.getByText('67/100')).toBeTruthy()
    rerender(<CallScore call={{ ...call, analysisScore: null, analysisOutcome: 'WRONG_NUMBER' }} />)
    expect(screen.queryByText(/\/100/)).toBeNull()
    expect(screen.getByText('Wrong number')).toBeTruthy()
  })

  it('tells what to improve and what to say instead', async () => {
    vi.mocked(getCallAnalysis).mockResolvedValue({
      callId: 'c1', status: 'DONE', score: 67, outcome: 'RESOLVED', summary: 'Sent a link\nNo pitch',
      notDone: ['No benefits explained'], focusNext: ['Fix a time'],
      improvements: [{ point: 'Give a time', sayInstead: 'Main aaj hi karwata hoon' }],
    })
    show()
    expect(await screen.findByText('Give a time')).toBeTruthy()
    expect(screen.getByText('Fix: Main aaj hi karwata hoon')).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(expect.arrayContaining(['Sent a link', 'No pitch']))
    expect(screen.getByText('No benefits explained')).toBeTruthy()
    expect(screen.getByText('Fix a time')).toBeTruthy()
  })

  it('says why a call has no score', async () => {
    vi.mocked(getCallAnalysis).mockResolvedValue({ callId: 'c1', status: 'NOT_CHECKED', message: 'The call check is off: no Groq key is saved.' })
    show()
    expect(await screen.findByText(/no Groq key is saved/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Check this call' })).toBeTruthy()
  })

  it('starts a check for a call that was never checked', async () => {
    vi.mocked(getCallAnalysis).mockResolvedValue(null)
    vi.mocked(requestCallAnalysis).mockResolvedValue({ callId: 'c1', status: 'PENDING' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Check this call' }))
    expect(await screen.findByText(/is being checked/)).toBeTruthy()
  })

  it('offers no check without a recording', async () => {
    vi.mocked(getCallAnalysis).mockResolvedValue(null)
    show(false)
    expect(await screen.findByText(/You don't currently have any call audit/i)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('allows re-auditing a completed call with a recording', async () => {
    vi.mocked(getCallAnalysis).mockResolvedValue({
      callId: 'c1', status: 'DONE', score: 70, outcome: 'FOLLOW_UP',
    })
    vi.mocked(requestCallAnalysis).mockResolvedValue({ callId: 'c1', status: 'PENDING' })
    show(true)
    fireEvent.click(await screen.findByRole('button', { name: 'Re-audit call' }))
    expect(await screen.findByText(/is being checked/)).toBeTruthy()
  })
})
