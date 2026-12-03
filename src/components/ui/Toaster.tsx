import { Toaster, toast } from 'sonner'

/**
 * One app-wide toast system (UI STANDARD, new).
 *
 * Why: at least 8 screens built their own toast (Config top-right, Plans bottom-right,
 * Attendance and ServiceFlow inline at z-index 50 / 9999, CustomerBilling, CustomerDetails…),
 * so messages appeared in different places and some rendered BEHIND open modals. `sonner` was
 * already installed but never mounted. It is now mounted once in App.tsx above every modal.
 *
 * Usage in new code:
 *   import { notify } from '@/components/ui/Toaster'   // or a relative path
 *   notify.success('Saved')
 *   notify.error('Could not save', { description: err.message })
 *
 * Existing per-page toasts keep working; move them to `notify` when that page is next touched.
 */
export const notify = toast

export function AppToaster() {
  return (
    <Toaster
      position="top-right"
      richColors
      closeButton
      toastOptions={{ style: { fontFamily: 'var(--app-font-family)' } }}
      style={{ zIndex: 'var(--z-toast)' as unknown as number }}
    />
  )
}
