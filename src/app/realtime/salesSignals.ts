import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { whenVisible } from './whenVisible'

/** What the server sends: never data, only what has changed. */
export interface SalesSignal {
  action: 'AUDIT' | 'CALL' | 'LEAD' | 'MEETING'
  /** The lead, when one is known. */
  entityId?: string
  /** OWN: a lead of the person who is logged in. */
  scope: 'OWN' | 'TEAM'
}

const OWN_WAIT_MS = 1_500
/** A whole team changes something all the time, so its lists are read again at most once a minute. */
const TEAM_WAIT_MS = 60_000

export function readSalesSignal(body: unknown): SalesSignal | null {
  const signal = body as Partial<SalesSignal> | null
  return signal && typeof signal === 'object' && ['AUDIT', 'CALL', 'LEAD', 'MEETING'].includes(String(signal.action)) ? (signal as SalesSignal) : null
}

/** The lists that show who has to be called, and how a lead stands. */
export const isLeadList = (key: QueryKey) =>
  (key[0] === 'my-leads' && key[1] === 'list')
  || (key[0] === 'sales-reports' && ['leads', 'follow-ups', 'pending'].includes(String(key[1])))
  || (key[0] === 'lead-time' && key[1] === 'late')

/** What is open about this one lead, or about an AI check. */
export function isAbout(signal: SalesSignal, key: QueryKey) {
  if (signal.action === 'AUDIT' && key[0] === 'sales-audit') return ['detail', 'english', 'latest', 'calls'].includes(String(key[1]))
  if (signal.action === 'CALL' && signal.scope === 'OWN' && key[0] === 'call-analysis') return true
  if (key[0] !== 'my-leads' || key[1] === 'list') return false
  if (signal.entityId) return key.includes(signal.entityId)
  return signal.action === 'CALL' && signal.scope === 'OWN' && key[1] === 'calls'
}

/** Reads again what a signal is about. Many signals within the waiting time become one. */
export function salesRefresher(client: QueryClient) {
  const waiting = new Map<string, () => void>()
  const later = (name: string, wait: number, run: () => void) => {
    if (waiting.has(name)) return
    const timer = window.setTimeout(() => {
      waiting.set(name, whenVisible(() => {
        waiting.delete(name)
        run()
      }))
      if (!document.hidden) waiting.delete(name)
    }, wait + Math.floor(Math.random() * OWN_WAIT_MS))
    waiting.set(name, () => window.clearTimeout(timer))
  }
  const lists = () => void client.invalidateQueries({ predicate: ({ queryKey }) => isLeadList(queryKey) })
  return {
    onSignal(signal: SalesSignal) {
      later(`${signal.action}:${signal.entityId ?? ''}:${signal.scope}`, OWN_WAIT_MS, () =>
        void client.invalidateQueries({ predicate: ({ queryKey }) => isAbout(signal, queryKey) }))
      if (signal.scope === 'OWN') later('own lists', OWN_WAIT_MS, lists)
      else later('team lists', TEAM_WAIT_MS, lists)
    },
    /** After a break in the connection, when signals may have been missed. */
    everything() {
      later('own lists', OWN_WAIT_MS, lists)
      later('audits', OWN_WAIT_MS, () => void client.invalidateQueries({ queryKey: ['sales-audit'] }))
      later('open leads', OWN_WAIT_MS, () => void client.invalidateQueries({ queryKey: ['my-leads'], predicate: ({ queryKey }) => queryKey[1] !== 'list' }))
    },
    stop() {
      waiting.forEach((cancel) => cancel())
      waiting.clear()
    },
  }
}
