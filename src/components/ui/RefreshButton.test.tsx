import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { RefreshButton } from './RefreshButton'

it('does not render refresh controls', () => {
  render(<RefreshButton onRefresh={vi.fn()} />)

  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
