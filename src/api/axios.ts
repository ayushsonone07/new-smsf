import { authedApiRequest, ApiError } from './client'
import { getSession } from '../app/auth/session'
import { ACTIVE_API_BASE_URL } from '../config/api.config'

const API_BASE_URL = (
  import.meta.env.DEV
    ? ''
    : import.meta.env.VITE_API_BASE_URL || ACTIVE_API_BASE_URL
).replace(/\/$/, '')

export interface UploadProgressEvent {
  loaded: number
  total?: number
}

/**
 * Minimal axios-compatible wrapper over `authedApiRequest`.
 *
 * Exists so modules written against an `apiClient`
 * (`get`/`post`/`put` returning `{ data }`) work with
 * this repo's fetch-based authed client. Auth headers
 * (Bearer token + `username`) come from the session —
 * pass per-request `headers`/`params` as with axios.
 * When `onUploadProgress` is passed, XMLHttpRequest is used
 * so real byte-level upload progress events are emitted.
 */
interface ApiClientConfig {
  headers?: Record<string, string>
  params?: Record<string, string | number | boolean | undefined>
  signal?: AbortSignal
  onUploadProgress?: (event: UploadProgressEvent) => void
}

function withParams(
  url: string,
  params?: ApiClientConfig['params'],
): string {
  if (!params) return url

  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      qs.append(key, String(value))
    }
  }

  const serialized = qs.toString()
  if (!serialized) return url

  return `${url}${url.includes('?') ? '&' : '?'}${serialized}`
}

function xhrUploadRequest<T>(
  method: string,
  endpoint: string,
  body: unknown,
  config: ApiClientConfig,
): Promise<{ data: T }> {
  const session = getSession()
  if (!session) {
    return Promise.reject(new ApiError('Not signed in', 401))
  }

  const normalized = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${normalized}`

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url, true)
    xhr.setRequestHeader('Authorization', `Bearer ${session.token}`)
    xhr.setRequestHeader('username', session.user.email || session.user.username || '')
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.setRequestHeader('Content-Type', 'application/json')

    if (config.headers) {
      for (const [key, value] of Object.entries(config.headers)) {
        xhr.setRequestHeader(key, value)
      }
    }

    if (config.onUploadProgress) {
      const cb = config.onUploadProgress
      xhr.upload.onprogress = (ev) => {
        cb({
          loaded: ev.loaded,
          total: ev.lengthComputable ? ev.total : undefined,
        })
      }
    }

    const abortHandler = () => xhr.abort()
    config.signal?.addEventListener('abort', abortHandler, { once: true })

    const cleanup = () => {
      config.signal?.removeEventListener('abort', abortHandler)
    }

    xhr.onload = () => {
      cleanup()
      let parsed: unknown = undefined
      const raw = xhr.responseText
      if (raw) {
        try {
          parsed = JSON.parse(raw)
        } catch {
          parsed = raw
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ data: parsed as T })
        return
      }
      const message =
        (parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message?: unknown }).message === 'string'
          ? (parsed as { message: string }).message
          : undefined) ||
        `Request failed with status ${xhr.status}`
      reject(new ApiError(message, xhr.status, parsed))
    }

    xhr.onerror = () => {
      cleanup()
      reject(new ApiError('Network error during upload', 0))
    }

    xhr.onabort = () => {
      cleanup()
      reject(new ApiError('Upload cancelled', 0))
    }

    xhr.send(body === undefined || body === null ? undefined : JSON.stringify(body))
  })
}

async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  config?: ApiClientConfig,
): Promise<{ data: T }> {
  const fullUrl = withParams(url, config?.params)

  if (config?.onUploadProgress) {
    return xhrUploadRequest<T>(method, fullUrl, body, config)
  }

  const data = await authedApiRequest<T>(
    fullUrl,
    {
      method,
      headers: { ...(config?.headers ?? {}) },
      signal: config?.signal,
      body:
        body === undefined || body === null
          ? undefined
          : JSON.stringify(body),
    },
  )

  return { data }
}

export const apiClient = {
  get: <T>(url: string, config?: ApiClientConfig) =>
    request<T>('GET', url, undefined, config),
  post: <T>(url: string, body?: unknown, config?: ApiClientConfig) =>
    request<T>('POST', url, body, config),
  put: <T>(url: string, body?: unknown, config?: ApiClientConfig) =>
    request<T>('PUT', url, body, config),
  patch: <T>(url: string, body?: unknown, config?: ApiClientConfig) =>
    request<T>('PATCH', url, body, config),
  delete: <T>(url: string, config?: ApiClientConfig) =>
    request<T>('DELETE', url, undefined, config),
}
