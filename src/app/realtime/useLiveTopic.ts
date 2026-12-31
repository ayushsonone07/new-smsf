import { useEffect, useRef } from 'react'
import { onLiveReconnect, onLiveTopic } from './liveSocket'
import { whenVisible } from './whenVisible'

/**
 * Runs `onSignal` when the server signals on `destination`, and after a reconnect. Calls are
 * grouped: many signals within `waitMs` become one call, sent after a small random delay so a
 * whole team does not reload at the same moment. A hidden tab waits until it is looked at again.
 * Pass null to listen to nothing.
 */
export function useLiveTopic(destination: string | null, onSignal: () => void, waitMs = 1_500) {
  const latest = useRef(onSignal)
  useEffect(() => {
    latest.current = onSignal
  })

  useEffect(() => {
    if (!destination) return undefined
    let cancel: (() => void) | undefined
    const schedule = () => {
      if (cancel) return
      const timer = window.setTimeout(() => {
        cancel = whenVisible(() => {
          cancel = undefined
          latest.current()
        })
        if (!document.hidden) cancel = undefined
      }, waitMs + Math.floor(Math.random() * waitMs))
      cancel = () => window.clearTimeout(timer)
    }
    const stopTopic = onLiveTopic(destination, schedule)
    const stopReconnect = onLiveReconnect(schedule)
    return () => {
      stopTopic()
      stopReconnect()
      cancel?.()
    }
  }, [destination, waitMs])
}
