import { useEffect, useRef } from 'react'
import { onLiveReconnect, onLiveTopic } from './liveSocket'

/**
 * Runs `onSignal` when the server signals on `destination`, and after a reconnect. Calls are
 * grouped: many signals within `waitMs` become one call, sent after a small random delay so a
 * whole team does not reload at the same moment. Pass null to listen to nothing.
 */
export function useLiveTopic(destination: string | null, onSignal: () => void, waitMs = 1_500) {
  const latest = useRef(onSignal)
  useEffect(() => {
    latest.current = onSignal
  })

  useEffect(() => {
    if (!destination) return undefined
    let timer: number | undefined
    const schedule = () => {
      if (timer !== undefined) return
      timer = window.setTimeout(() => {
        timer = undefined
        latest.current()
      }, waitMs + Math.floor(Math.random() * waitMs))
    }
    const stopTopic = onLiveTopic(destination, schedule)
    const stopReconnect = onLiveReconnect(schedule)
    return () => {
      stopTopic()
      stopReconnect()
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [destination, waitMs])
}
