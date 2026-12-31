import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getSession } from '../auth/session'
import { closeLiveSocket, onLiveReconnect, onLiveTopic, syncLiveSocket } from './liveSocket'
import { readSalesSignal, salesRefresher } from './salesSignals'
import { useLiveTopic } from './useLiveTopic'

/** How often to check for a login, logout or new token (the session has no change event). */
const SESSION_CHECK_MS = 5_000

/** The channel with the changes this login may see; null outside sales. */
function salesTopicOfLogin(): string | null {
  const user = getSession()?.user
  if (user?.role === 'ADMIN') return '/topic/sales/all'
  const email = user?.email?.trim().toLowerCase()
  if (!email || !/SALES/i.test(user?.departmentType ?? '') || (user?.role !== 'HEAD' && user?.role !== 'USER')) return null
  return `/topic/sales/person/${email}`
}

/**
 * Keeps the shared live connection in step with the login and turns server signals into
 * refetches: permission changes reload menus and routes, new notifications reload the bell, and
 * a changed lead, call, meeting or AI check reloads what the sales pages show of it.
 * Renders nothing.
 */
export function LiveUpdates() {
  const queryClient = useQueryClient()
  const [salesTopic, setSalesTopic] = useState(salesTopicOfLogin)

  useEffect(() => {
    const sync = () => {
      syncLiveSocket()
      setSalesTopic(salesTopicOfLogin())
    }
    sync()
    const timer = window.setInterval(sync, SESSION_CHECK_MS)
    const onStorage = () => sync()
    window.addEventListener('storage', onStorage)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('storage', onStorage)
      closeLiveSocket()
    }
  }, [])

  useEffect(() => {
    if (!salesTopic) return undefined
    const refresher = salesRefresher(queryClient)
    const stopTopic = onLiveTopic(salesTopic, (body) => {
      const signal = readSalesSignal(body)
      if (signal) refresher.onSignal(signal)
    })
    const stopReconnect = onLiveReconnect(refresher.everything)
    return () => {
      stopTopic()
      stopReconnect()
      refresher.stop()
    }
  }, [queryClient, salesTopic])

  useLiveTopic('/topic/announcements', () => {
    void queryClient.invalidateQueries({ queryKey: ['announcements', 'active'] })
  })

  useLiveTopic('/topic/permissions', () => {
    void queryClient.invalidateQueries({ queryKey: ['dynamic-permissions'] })
  }, 500)

  useLiveTopic('/topic/notifications', () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
    // One signal for every notification of the whole company, so a few seconds are gathered.
  }, 8_000)

  return null
}
