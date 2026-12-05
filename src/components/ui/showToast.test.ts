import { beforeEach, describe, expect, it, vi } from 'vitest'

const success = vi.fn()
const error = vi.fn()
vi.mock('./Toaster', () => ({ notify: { success, error } }))

const { showToast } = await import('./showToast')

describe('showToast', () => {
  beforeEach(() => {
    success.mockClear()
    error.mockClear()
  })

  it('shows success and error messages in the app-wide toaster', () => {
    showToast({ type: 'success', message: 'Saved' })
    showToast({ type: 'error', title: 'Call failed', message: 'No answer' })
    expect(success).toHaveBeenCalledWith('Saved')
    expect(error).toHaveBeenCalledWith('Call failed', { description: 'No answer' })
  })

  it('ignores null, so old setToast(null) calls stay harmless', () => {
    showToast(null)
    expect(success).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })
})
