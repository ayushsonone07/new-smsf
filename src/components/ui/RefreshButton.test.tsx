import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { RefreshButton } from './RefreshButton'

afterEach(() => {
  vi.useRealTimers()
})

it('renders refresh control and triggers refresh', async () => {
  vi.useFakeTimers()
  const onRefresh = vi.fn()
  render(<RefreshButton onRefresh={onRefresh} label="data" />)

  const btn = screen.getByRole('button', { name: 'Refresh data' })
  fireEvent.click(btn)
  expect(onRefresh).toHaveBeenCalledOnce()

  await act(async () => {
    await vi.advanceTimersByTimeAsync(600)
  })
  expect(btn).toBeEnabled()
})
