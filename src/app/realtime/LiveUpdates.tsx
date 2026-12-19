import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { closeLiveSocket, syncLiveSocket } from './liveSocket'
import { useLiveTopic } from './useLiveTopic'

/** How often to check for a login, logout or new token (the session has no change event). */
const SESSION_CHECK_MS = 5_000

/**
 * Keeps the shared live connection in step with the login and turns server signals into
 * refetches: permission changes reload menus and routes, new notifications reload the bell.
 * Renders nothing.
 */
export function LiveUpdates() {
  const queryClient = useQueryClient()

  useEffect(() => {
    syncLiveSocket()
    const timer = window.setInterval(syncLiveSocket, SESSION_CHECK_MS)
    const onStorage = () => syncLiveSocket()
    window.addEventListener('storage', onStorage)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('storage', onStorage)
      closeLiveSocket()
    }
  }, [])

  useLiveTopic('/topic/permissions', () => {
    void queryClient.invalidateQueries({ queryKey: ['dynamic-permissions'] })
  }, 500)

  useLiveTopic('/topic/notifications', () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  })

  return null
}
