import { getSession, setSession, clearSession } from '../app/auth/session'
import { ACTIVE_API_BASE_URL } from '../config/api.config'
import { queryClient } from '../app/queryClient'

const API_BASE_URL = (
  import.meta.env.DEV
    ? ''
    : import.meta.env.VITE_API_BASE_URL || ACTIVE_API_BASE_URL
).replace(/\/$/, '')

function tokenExpiryMs(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
      .padEnd(Math.ceil(payload.length / 4) * 4, '=')
    const claims = JSON.parse(atob(base64)) as { exp?: unknown }
    return typeof claims.exp === 'number' ? claims.exp * 1000 : null
  } catch {
    return null
  }
}

export function isAccessTokenExpiringSoon(
  token: string,
  thresholdMs = 24 * 60 * 60 * 1000,
): boolean {
  const expiry = tokenExpiryMs(token)
  return expiry !== null && expiry - Date.now() <= thresholdMs
}

let refreshInFlight: Promise<string | null> | null = null

function latestSessionTokenIfRotated(previousRefreshToken: string): string | null {
  const latest = getSession()
  return latest?.refreshToken && latest.refreshToken !== previousRefreshToken
    ? latest.token
    : null
}

const REFRESH_LOCK_NAME = 'smsf.auth.refresh'

function extractBearerToken(options: RequestInit): string | undefined {
  try {
    const auth = new Headers(options.headers).get('Authorization')
    if (!auth) return undefined
    const match = auth.match(/^Bearer\s+(.+)$/i)
    return match?.[1]?.trim() || undefined
  } catch {
    return undefined
  }
}

async function performLockedRefresh(failedToken?: string): Promise<string | null> {
  // Always re-read the session inside the lock: another tab may have just rotated it
  // or signed out while we waited.
  const session = getSession()
  if (!session?.refreshToken) return null

  if (
    failedToken &&
    session.token &&
    session.token !== failedToken &&
    !isAccessTokenExpiringSoon(session.token, 0)
  ) {
    return session.token
  }

  const refreshToken = session.refreshToken
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (!response.ok) return latestSessionTokenIfRotated(refreshToken)
    const payload = await response.json() as {
      data?: { accessToken?: unknown; refreshToken?: unknown }
    }
    const accessToken = payload?.data?.accessToken
    if (typeof accessToken !== 'string' || !accessToken) {
      return latestSessionTokenIfRotated(refreshToken)
    }
    const nextRefreshToken = typeof payload.data?.refreshToken === 'string'
      ? payload.data.refreshToken
      : refreshToken
    const current = getSession()
    if (!current) return null
    if (current.refreshToken !== refreshToken) return current.token
    // setSession writes back to the same storage the session came from
    // (sessionStorage only when smsf.auth.ephemeral === '1', localStorage otherwise).
    setSession({
      ...current,
      token: accessToken,
      refreshToken: nextRefreshToken,
      issuedAt: new Date().toISOString(),
    })
    return accessToken
  } catch {
    return latestSessionTokenIfRotated(refreshToken)
  }
}

export async function refreshAuthSession(failedToken?: string): Promise<string | null> {
  const session = getSession()
  if (!session?.refreshToken) return null
  if (refreshInFlight) return refreshInFlight

  const run = async (): Promise<string | null> => {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
    if (locks?.request) {
      return locks.request(REFRESH_LOCK_NAME, () => performLockedRefresh(failedToken))
    }
    return performLockedRefresh(failedToken)
  }

  refreshInFlight = run().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

function hasAuthorizationHeader(options: RequestInit): boolean {
  try {
    return new Headers(options.headers).has('Authorization')
  } catch {
    return false
  }
}

function withRefreshedAuth(options: RequestInit, token: string): RequestInit {
  const headers = new Headers(options.headers)
  if (headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  const identity = getSession()?.user.email || getSession()?.user.username || ''
  if (headers.has('username')) headers.set('username', identity)
  if (headers.has('adminUsername')) headers.set('adminUsername', identity)
  const plainHeaders: Record<string, string> = {}
  headers.forEach((value, key) => {
    plainHeaders[key] = value
  })
  return { ...options, headers: plainHeaders }
}

type ApiActivityListener = (activeRequests: number) => void
let activeApiRequests = 0
const apiActivityListeners = new Set<ApiActivityListener>()

function publishApiActivity(delta: number) {
  activeApiRequests = Math.max(0, activeApiRequests + delta)
  apiActivityListeners.forEach((listener) => listener(activeApiRequests))
}

export function subscribeToApiActivity(listener: ApiActivityListener) {
  apiActivityListeners.add(listener)
  listener(activeApiRequests)
  return () => {
    apiActivityListeners.delete(listener)
  }
}

type ServiceDownListener = (isDown: boolean) => void
let isServiceDown = false
const serviceDownListeners = new Set<ServiceDownListener>()
let healthProbePromise: Promise<void> | null = null

export function publishServiceDown(down: boolean) {
  if (isServiceDown === down) return
  isServiceDown = down
  serviceDownListeners.forEach((listener) => listener(isServiceDown))
}

export function subscribeServiceDown(listener: ServiceDownListener) {
  serviceDownListeners.add(listener)
  listener(isServiceDown)
  return () => {
    serviceDownListeners.delete(listener)
  }
}

export function getHealthCheckUrl(): string {
  return `${API_BASE_URL}/api/health`
}

/**
 * True when SMSB itself answered. /api/health needs a login and answers 401, which still proves
 * the server is up; only a network error or a 5xx (proxy: server gone) means it is down.
 * Before, the 401 was read as "down", so one failing call (e.g. help-center returning 502
 * through SMSB) put the whole app behind the service-down screen.
 */
export function isServerAnswer(status: number): boolean {
  return status > 0 && status < 500
}

/** One health check: resolves true when SMSB can be reached. Never throws. */
export async function isServiceReachable(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(getHealthCheckUrl(), { cache: 'no-store', signal })
    return isServerAnswer(response.status)
  } catch {
    return false
  }
}

function probeServiceHealth() {
  if (isServiceDown || healthProbePromise || typeof window === 'undefined') return
  healthProbePromise = fetch(getHealthCheckUrl(), { cache: 'no-store' })
    .then((res) => {
      if (!isServerAnswer(res.status)) publishServiceDown(true)
    })
    .catch(() => {
      publishServiceDown(true)
    })
    .finally(() => {
      healthProbePromise = null
    })
}

let latestPermissionVersion = 0

/** SMSB raises this number on every permission change; refetch permissions only when it does. */
function trackPermissionVersion(response: Response) {
  const version = Number(response.headers?.get('X-Permission-Version'))
  if (!Number.isFinite(version) || version <= latestPermissionVersion) return

  const changed = latestPermissionVersion > 0
  latestPermissionVersion = version
  if (changed) {
    void queryClient.invalidateQueries({ queryKey: ['dynamic-permissions'] })
  }
}

interface ApiErrorResponse {
  message?: string
  error?: string
  details?: string | Record<string, string>
  [key: string]: unknown
}

function isAuthenticationFailure(errorData: ApiErrorResponse): boolean {
  const error =
    typeof errorData.error === 'string'
      ? errorData.error.toLowerCase()
      : ''
  const message =
    typeof errorData.message === 'string'
      ? errorData.message.toLowerCase()
      : ''
  const legacyMessage =
    typeof errorData.Message === 'string'
      ? errorData.Message.toLowerCase()
      : ''

  return (
    error === 'jwt authentication failed' ||
    message.includes('authorization header is missing') ||
    message.includes('invalid or expired jwt token') ||
    (error === 'unauthorized' &&
      (message.includes('jwt') || message.includes('authorization header'))) ||
    legacyMessage.includes('check your credential')
  )
}

function getApiErrorMessage(
  errorData: ApiErrorResponse & Record<string, unknown>,
  fallback: string,
): string {
  if (errorData.message) return errorData.message
  if (errorData.error && typeof errorData.error === 'string') {
    // Backend validation failures (MethodArgumentNotValidException) return a
    // field->message map like { username: "...", password: "...", status: 400 }
    // with NO `message` key. Surface the field messages instead of generic
    // "Bad Request".
    const ignored = new Set([
      'error',
      'status',
      'cause',
      'timestamp',
      'timeStamp',
    ])
    const fieldMessages = Object.entries(errorData)
      .filter(
        ([key, value]) =>
          !ignored.has(key) && typeof value === 'string' && value.trim(),
      )
      .map(([, value]) => value as string)
    if (fieldMessages.length > 0) return fieldMessages.join(' ')
    return errorData.error
  }
  if (typeof errorData.details === 'string') return errorData.details

  if (errorData.details && typeof errorData.details === 'object') {
    const detail = Object.values(errorData.details).find(Boolean)
    if (detail) return detail
  }

  return fallback
}

/**
 * Public pages that visitors can use without an account. A 401 from an
 * optional background lookup here (for example payment info on the register
 * form) must not bounce them to the login page.
 */
const PUBLIC_AUTH_REDIRECT_EXEMPT_PATHS = [
  '/',
  '/register-business',
  '/new-register',
  '/sales-proposal',
  '/payment-success',
]

function isPublicAuthExemptPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  return PUBLIC_AUTH_REDIRECT_EXEMPT_PATHS.some((path) =>
    path === '/'
      ? normalized === '/'
      : normalized === path || normalized.startsWith(`${path}/`),
  )
}

export class ApiError extends Error {
  status: number
  responseData?: unknown

  constructor(message: string, status: number, responseData?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.responseData = responseData
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  /** Optional lookups pass true so a 401 just fails the call instead of signing the user out. */
  skipAuthRedirect = false,
): Promise<T> {
  return apiRequestInternal(endpoint, options, skipAuthRedirect, false)
}

async function apiRequestInternal<T>(
  endpoint: string,
  options: RequestInit,
  skipAuthRedirect: boolean,
  didRefresh: boolean,
): Promise<T> {
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  // Route /help-center or /api/help-center through Vite's local dev proxy directly
  const isHelpCenter = normalizedEndpoint.startsWith('/help-center') || normalizedEndpoint.startsWith('/api/help-center')
  const url = endpoint.startsWith('http')
    ? endpoint
    : isHelpCenter
      ? normalizedEndpoint
      : `${API_BASE_URL}${normalizedEndpoint}`
  // Let the browser set the multipart boundary for FormData bodies;
  // forcing application/json breaks file uploads.
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData
  publishApiActivity(1)
  let response: Response
  try {
    response = await fetch(url, {
      ...options,
      cache: options.cache ?? (options.method == null || options.method === 'GET' ? 'no-store' : undefined),
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        Accept: 'application/json',
        ...options.headers,
      },
    })
  } catch (err) {
    if ((err as { name?: string })?.name !== 'AbortError') {
      probeServiceHealth()
    }
    throw err
  } finally {
    publishApiActivity(-1)
  }

  trackPermissionVersion(response)

  if (!response.ok) {
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      probeServiceHealth()
    }
    let message = `Request failed with status ${response.status}`
    let errorData: ApiErrorResponse = {}

    try {
      errorData = (await response.json()) as ApiErrorResponse
      message = getApiErrorMessage(errorData, message)
    } catch {
      // Response wasn't JSON.
    }

    if (
      !skipAuthRedirect &&
      response.status === 401 &&
      isAuthenticationFailure(errorData) &&
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/login') &&
      !isPublicAuthExemptPath(window.location.pathname)
    ) {
      if (!didRefresh && hasAuthorizationHeader(options)) {
        const refreshedToken = await refreshAuthSession(extractBearerToken(options))
        if (refreshedToken) {
          return apiRequestInternal(
            endpoint,
            withRefreshedAuth(options, refreshedToken),
            skipAuthRedirect,
            true,
          )
        }
      }
      clearSession()
      window.location.href = '/login?expired=true'
    }

    throw new ApiError(message, response.status, errorData)
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type')
  if (contentType && !contentType.includes('application/json')) {
    const text = await response.text()
    try {
      return JSON.parse(text) as T
    } catch {
      return text as unknown as T
    }
  }

  try {
    return (await response.json()) as T
  } catch {
    return undefined as unknown as T
  }
}

/**
 * Sends an API request through the frontend origin. This is a fallback for
 * deployments where direct browser access to the configured backend is
 * blocked by CORS or a temporary gateway/DNS issue, but `/api` is proxied by
 * the frontend server.
 */
export function sameOriginApiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  if (typeof window === 'undefined') {
    return apiRequest<T>(endpoint, options)
  }

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  return apiRequest<T>(
    `${window.location.origin}${normalizedEndpoint}`,
    options,
  )
}

/**
 * Session-bound variant of `apiRequest`.
 *
 * The backend's department APIs expect the login JWT plus a
 * `username` header that must equal the token's `sub` claim.
 * The backend username can differ from the account email, so preserve and
 * prefer the exact identity returned by login.
 */
export async function authedApiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const session = getSession()

  if (!session) {
    throw new ApiError('Not signed in', 401)
  }

  return apiRequest<T>(endpoint, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.token}`,
      username: session.user.email || session.user.username || '',
      ...options.headers,
    },
  })
}

export async function authedFileRequest(
  endpoint: string,
): Promise<{ blob: Blob; fileName?: string }> {
  const session = getSession()
  if (!session) throw new ApiError('Not signed in', 401)

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL}${normalizedEndpoint}`
  publishApiActivity(1)
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      headers: {
        Accept: 'application/pdf, application/json, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        Authorization: `Bearer ${session.token}`,
        username: session.user.email || session.user.username || '',
      },
    })
    if (!response.ok) {
      let message = `Export failed with status ${response.status}`
      try {
        const errorData = (await response.json()) as ApiErrorResponse & Record<string, unknown>
        message = getApiErrorMessage(errorData, message)
      } catch {
        // Non-JSON error response.
      }
      throw new ApiError(message, response.status)
    }
    const disposition = response.headers.get('content-disposition') || ''
    const fileName = disposition.match(/filename="?([^";]+)"?/i)?.[1]
    return { blob: await response.blob(), fileName }
  } finally {
    publishApiActivity(-1)
  }
}
