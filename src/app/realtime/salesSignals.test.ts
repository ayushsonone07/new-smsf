import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readSalesSignal, salesRefresher } from './salesSignals'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const watch = (client: QueryClient, queryKey: unknown[]) => {
  const queryFn = vi.fn(async () => 1)
  new QueryObserver(client, { queryKey, queryFn, staleTime: Infinity }).subscribe(() => undefined)
  return queryFn
}

it('reads only what the signal is about, and gathers many into one', async () => {
  const client = new QueryClient()
  const mine = watch(client, ['my-leads', 'meetings', 'L1'])
  const other = watch(client, ['my-leads', 'meetings', 'L2'])
  const audit = watch(client, ['sales-audit', 'detail', 8])
  const list = watch(client, ['my-leads', 'list', 'TODAY'])
  await vi.advanceTimersByTimeAsync(10)
  const refresher = salesRefresher(client)
  for (let i = 0; i < 20; i++) refresher.onSignal({ action: 'MEETING', entityId: 'L1', scope: 'OWN' })
  await vi.advanceTimersByTimeAsync(4_000)
  expect([mine, other, audit, list].map((ask) => ask.mock.calls.length)).toEqual([2, 1, 1, 2])

  refresher.onSignal({ action: 'AUDIT', entityId: 'L2', scope: 'TEAM' })
  await vi.advanceTimersByTimeAsync(4_000)
  expect([other, audit, list].map((ask) => ask.mock.calls.length)).toEqual([2, 2, 2])
  await vi.advanceTimersByTimeAsync(60_000)
  expect(list).toHaveBeenCalledTimes(3)
  refresher.stop()
})

it('a hidden tab waits until it is looked at', async () => {
  const client = new QueryClient()
  const list = watch(client, ['my-leads', 'list', 'TODAY'])
  await vi.advanceTimersByTimeAsync(10)
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  const refresher = salesRefresher(client)
  refresher.onSignal({ action: 'LEAD', scope: 'OWN' })
  await vi.advanceTimersByTimeAsync(10_000)
  expect(list).toHaveBeenCalledTimes(1)
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(10)
  expect(list).toHaveBeenCalledTimes(2)
  hidden.mockRestore()
})

it('ignores what it does not know', () => {
  expect(readSalesSignal('x')).toBeNull()
  expect(readSalesSignal({ action: 'OTHER' })).toBeNull()
  expect(readSalesSignal({ action: 'CALL', scope: 'OWN' })?.action).toBe('CALL')
})
