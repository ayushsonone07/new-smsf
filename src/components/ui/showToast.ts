import { notify } from './Toaster'

/** The message shape older pages kept in their own `toast` state. */
export interface PageToast {
  type: 'success' | 'error'
  title?: string
  message: string
}

/**
 * Drop-in for a page's old `setToast(...)`: shows the message in the app-wide toaster
 * (top-right, above modals, visible wherever the page is scrolled). `null` does nothing.
 */
export function showToast(pageToast: PageToast | null) {
  if (!pageToast) return
  const show = pageToast.type === 'success' ? notify.success : notify.error
  if (pageToast.title) show(pageToast.title, { description: pageToast.message })
  else show(pageToast.message)
}
