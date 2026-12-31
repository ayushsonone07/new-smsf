import { Client, ReconnectionTimeMode, type IMessage, type StompSubscription } from '@stomp/stompjs'
import { getSession } from '../auth/session'
import { ACTIVE_API_BASE_URL } from '../../config/api.config'
import { isAccessTokenExpiringSoon } from '../../api/client'

/**
 * One shared live connection to SMSB (/ws-live) for staff logins (admin, head, user).
 *
 * The server only sends small "something changed, fetch again" signals; the data still comes
 * from the normal APIs. If the socket is down, pages keep working on their normal polling, so
 * nothing here may ever block or break a page.
 */

export type LiveHandler = (body: unknown) => void

const STAFF_ROLES = new Set(['ADMIN', 'HEAD', 'USER'])

const handlers = new Map<string, Set<LiveHandler>>()
const subscriptions = new Map<string, StompSubscription>()
const reconnectListeners = new Set<() => void>()
const stateListeners = new Set<() => void>()

let client: Client | null = null
let connectedToken: string | null = null
let connectedOnce = false
let live = false
/** After the server refuses us, wait for a new token or this time before trying again. */
let retryAt = 0
const RETRY_AFTER_REFUSAL_MS = 60_000

function socketUrl(): string {
  if (import.meta.env.DEV) {
    // Through the Vite proxy (/ws-live → SMSB), like the REST calls.
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}/ws-live`
  }
  // The socket lives at the server root (/ws-live), not under /api; some builds set the base URL
  // with a trailing /api, so drop it.
  const base = (import.meta.env.VITE_API_BASE_URL || ACTIVE_API_BASE_URL)
    .replace(/\/+$/, '')
    .replace(/\/api$/, '')
  return `${base.replace(/^http/, 'ws')}/ws-live`
}

/** The token to connect with, or null when nobody (or a customer) is signed in. */
function staffToken(): string | null {
  const session = getSession()
  if (!session?.token || !STAFF_ROLES.has(String(session.user?.role ?? '').toUpperCase())) return null
  // An expired token would only be refused; wait until the app refreshes it.
  if (isAccessTokenExpiringSoon(session.token, 0)) return null
  return session.token
}

function parse(message: IMessage): unknown {
  try {
    return JSON.parse(message.body)
  } catch {
    return message.body
  }
}

function subscribeOnServer(destination: string) {
  if (!client?.connected || subscriptions.has(destination)) return
  subscriptions.set(destination, client.subscribe(destination, (message) => {
    const body = parse(message)
    handlers.get(destination)?.forEach((handler) => {
      try {
        handler(body)
      } catch {
        // One bad handler must not stop the others.
      }
    })
  }))
}

function setLive(next: boolean) {
  if (live === next) return
  live = next
  stateListeners.forEach((listener) => listener())
}

function stop() {
  const old = client
  client = null
  connectedToken = null
  subscriptions.clear()
  setLive(false)
  if (old) void old.deactivate()
}

function start(token: string) {
  connectedToken = token
  const next = new Client({
    brokerURL: socketUrl(),
    connectHeaders: { Authorization: `Bearer ${token}` },
    // 5 s, 10 s, 20 s ... up to 1 min while the server is away.
    reconnectDelay: 5_000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    maxReconnectDelay: 60_000,
    heartbeatIncoming: 25_000,
    heartbeatOutgoing: 25_000,
  })
  next.onConnect = () => {
    subscriptions.clear()
    handlers.forEach((_set, destination) => subscribeOnServer(destination))
    if (client === next) setLive(true)
    // Anything sent while we were away is missed: let pages catch up.
    if (connectedOnce) reconnectListeners.forEach((listener) => listener())
    connectedOnce = true
  }
  next.onWebSocketClose = () => {
    if (client !== next) return
    subscriptions.clear()
    setLive(false)
  }
  // A refused CONNECT (expired or ended login) arrives as an ERROR frame. The client retries on
  // its own; syncLiveSocket() picks up a new token as soon as the app gets one.
  next.onStompError = () => {
    subscriptions.clear()
    if (client !== next) return
    // Stop retrying with a token the server refused; syncLiveSocket() starts again with a new
    // token, or with this one after a pause.
    client = null
    setLive(false)
    retryAt = Date.now() + RETRY_AFTER_REFUSAL_MS
    void next.deactivate()
  }
  client = next
  next.activate()
}

/** Opens, keeps or closes the connection to match the current login. Safe to call often. */
export function syncLiveSocket() {
  const token = staffToken()
  if (token === connectedToken) {
    if (client || !token || Date.now() < retryAt) return
  }
  stop()
  if (token) start(token)
}

export function closeLiveSocket() {
  stop()
}

/** Listen on a channel. Returns the function that stops listening. */
export function onLiveTopic(destination: string, handler: LiveHandler): () => void {
  let set = handlers.get(destination)
  if (!set) {
    set = new Set()
    handlers.set(destination, set)
  }
  set.add(handler)
  subscribeOnServer(destination)

  return () => {
    const current = handlers.get(destination)
    if (!current) return
    current.delete(handler)
    if (current.size > 0) return
    handlers.delete(destination)
    const subscription = subscriptions.get(destination)
    subscriptions.delete(destination)
    if (subscription && client?.connected) subscription.unsubscribe()
  }
}

/** Whether the server can reach this page right now. */
export const isLive = () => live

export function onLiveState(listener: () => void): () => void {
  stateListeners.add(listener)
  return () => {
    stateListeners.delete(listener)
  }
}

/** Called after the connection comes back, so a page can reload what it may have missed. */
export function onLiveReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener)
  return () => {
    reconnectListeners.delete(listener)
  }
}
