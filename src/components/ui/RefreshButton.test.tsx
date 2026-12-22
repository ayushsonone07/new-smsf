import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { RefreshButton } from './RefreshButton'

it('renders refresh control and triggers refresh', () => {
  const onRefresh = vi.fn()
  render(<RefreshButton onRefresh={onRefresh} label="data" />)

  const btn = screen.getByRole('button', { name: 'Refresh data' })
  btn.click()
  expect(onRefresh).toHaveBeenCalledOnce()
})
