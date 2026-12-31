import { useSyncExternalStore } from 'react'
import { isLive, onLiveState } from './liveSocket'

/** While the server tells us about changes, asking is only a safety net. */
const SAFETY_MS = 5 * 60_000

/** True while the live connection is open. */
export const useLive = () => useSyncExternalStore(onLiveState, isLive, () => false)

/** For `refetchInterval`: `ms` without the live connection, and rarely while the server sends signals for this data. */
export function usePoll(ms: number, whileLive = SAFETY_MS) {
  return useLive() ? Math.max(ms, whileLive) : ms
}
