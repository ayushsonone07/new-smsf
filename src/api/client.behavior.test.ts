import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  apiRequest,
  authedApiRequest,
  authedFileRequest,
  refreshAuthSession,
  sameOriginApiRequest,
  subscribeToApiActivity,
} from './client'
import { clearSession, getSession, setSession } from '../app/auth/session'

const jsonResponse = (body: unknown, init: ResponseInit = {}) => {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  return new Response(JSON.stringify(body), {
    status: 200,
    ...init,
    headers,
  })
}

function jsonArgs(fetchMock: ReturnType<typeof vi.fn>): {
  url: string
  init: RequestInit
} {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return { url, init }
}

beforeEach(() => {
  clearSession()
})

afterEach(() => {
  clearSession()
  vi.unstubAllGlobals()
})

describe('apiRequest request setup', () => {
  it('uses no-store for GET requests and sends JSON headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiRequest('/api/things')).resolves.toEqual({ ok: true })

    const { url, init } = jsonArgs(fetchMock)
    expect(url).toBe('/api/things')
    expect(init.cache).toBe('no-store')
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    })
  })

  it('does not cache-bust mutations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/things', { method: 'POST', body: '{}' })

    expect(jsonArgs(fetchMock).init.cache).toBeUndefined()
  })

  it('lets the browser set the multipart boundary for FormData bodies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/upload', {
      method: 'POST',
      body: new FormData(),
    })

    const headers = jsonArgs(fetchMock).init.headers as Record<string, string>
    expect(headers['Content-Type']).toBeUndefined()
    expect(headers.Accept).toBe('application/json')
  })

  it('normalizes endpoints without a leading slash', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('api/things')

    expect(jsonArgs(fetchMock).url).toBe('/api/things')
  })

  it('returns undefined for 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
    await expect(apiRequest('/api/empty')).resolves.toBeUndefined()
  })

  it('parses JSON even when the server labels it as plain text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{"value":42}', {
          status: 200,
          headers: { 'Content-Type': 'text/plain' },
        }),
      ),
    )
    await expect(apiRequest('/api/text')).resolves.toEqual({ value: 42 })
  })

  it('returns raw text when it is not valid JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('plain body', {
          status: 200,
          headers: { 'Content-Type': 'text/plain' },
        }),
      ),
    )
    await expect(apiRequest('/api/text')).resolves.toBe('plain body')
  })

  it('returns undefined for an empty JSON body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    await expect(apiRequest('/api/empty-json')).resolves.toBeUndefined()
  })
})

describe('apiRequest error handling', () => {
  it('surfaces the backend message and keeps the status in ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ message: 'Validation failed' }, { status: 422 }),
      ),
    )

    const error = await apiRequest('/api/things').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toBe('Validation failed')
    expect((error as ApiError).status).toBe(422)
  })

  it('turns field-level validation errors into a readable message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { error: 'Bad Request', email: 'Email is invalid', phone: 'Phone is required' },
          { status: 400 },
        ),
      ),
    )

    await expect(apiRequest('/api/things')).rejects.toThrow(
      'Email is invalid Phone is required',
    )
  })

  it('falls back to the error field and then to the status message', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'Bad Request' }, { status: 400 }))
      .mockResolvedValueOnce(
        new Response('not json', { status: 500, headers: { 'Content-Type': 'text/plain' } }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiRequest('/api/a')).rejects.toThrow('Bad Request')
    await expect(apiRequest('/api/b')).rejects.toThrow('Request failed with status 500')
  })

  it('reads string and object details', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ details: 'Detail message' }, { status: 400 }))
      .mockResolvedValueOnce(
        jsonResponse({ details: { first: '', second: 'Object detail' } }, { status: 400 }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiRequest('/api/a')).rejects.toThrow('Detail message')
    await expect(apiRequest('/api/b')).rejects.toThrow('Object detail')
  })

  it('clears the session on a genuine JWT failure', async () => {
    setSession({
      token: 'expired',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: { id: '1', name: 'Test', email: 't@example.com', role: 'HEAD' },
    })
    const fakeWindow = { location: { pathname: '/dashboard', href: '' } }
    vi.stubGlobal('window', fakeWindow)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { status: 401, error: 'Unauthorized', message: 'Invalid or expired JWT token' },
          { status: 401 },
        ),
      ),
    )

    await expect(apiRequest('/api/secure')).rejects.toBeInstanceOf(ApiError)
    expect(getSession()).toBeNull()
    expect(fakeWindow.location.href).toBe('/login?expired=true')
  })

  it('refreshes the token on a JWT failure and retries the request once', async () => {
    setSession({
      token: 'expired',
      refreshToken: 'refresh-1',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: { id: '1', name: 'Test', email: 't@example.com', role: 'HEAD' },
    })
    const fakeWindow = { location: { pathname: '/dashboard', href: '' } }
    vi.stubGlobal('window', fakeWindow)
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse(
          { status: 401, error: 'Unauthorized', message: 'Invalid or expired JWT token' },
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ data: { accessToken: 'fresh', refreshToken: 'refresh-2' } }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      apiRequest('/api/secure', { headers: { Authorization: 'Bearer expired' } }),
    ).resolves.toEqual({ ok: true })

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      refreshToken: 'refresh-1',
    })
    expect(fetchMock.mock.calls[2][1]?.headers).toMatchObject({
      authorization: 'Bearer fresh',
    })
    expect(getSession()).toMatchObject({ token: 'fresh', refreshToken: 'refresh-2' })
    expect(fakeWindow.location.href).toBe('')
  })

  it('reuses a token rotated by another tab inside navigator.locks without calling refresh again', async () => {
    const expiredJwt = `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }))}.sig`
    const freshJwt = `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`
    setSession({
      token: expiredJwt,
      refreshToken: 'refresh-old',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: { id: '1', name: 'Test', email: 't@example.com', role: 'HEAD' },
    })

    const lockRequest = vi.fn(async (_name: string, callback: () => Promise<string | null>) => {
      // Simulate another tab finishing refresh just before this tab enters the lock.
      localStorage.setItem(
        'smsf.auth.session',
        JSON.stringify({
          token: freshJwt,
          refreshToken: 'refresh-new',
          issuedAt: '2026-01-01T00:01:00.000Z',
          user: { id: '1', name: 'Test', email: 't@example.com', role: 'HEAD' },
        }),
      )
      return callback()
    })
    vi.stubGlobal('navigator', { locks: { request: lockRequest } })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(refreshAuthSession(expiredJwt)).resolves.toBe(freshJwt)
    expect(lockRequest).toHaveBeenCalledWith('smsf.auth.refresh', expect.any(Function))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('saves refreshed tokens only to sessionStorage for an ephemeral login-as tab', async () => {
    localStorage.setItem(
      'smsf.auth.session',
      JSON.stringify({
        token: 'admin-token',
        refreshToken: 'admin-refresh',
        issuedAt: '2026-01-01T00:00:00.000Z',
        user: { id: '9', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' },
      }),
    )
    sessionStorage.setItem('smsf.auth.ephemeral', '1')
    setSession({
      token: 'dept-expired',
      refreshToken: 'dept-refresh-1',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: { id: '1', name: 'Dept', email: 'dept@example.com', role: 'HEAD' },
    })

    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({ data: { accessToken: 'dept-fresh', refreshToken: 'dept-refresh-2' } }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(refreshAuthSession('dept-expired')).resolves.toBe('dept-fresh')
    expect(JSON.parse(sessionStorage.getItem('smsf.auth.session') || '{}')).toMatchObject({
      token: 'dept-fresh',
      refreshToken: 'dept-refresh-2',
    })
    expect(JSON.parse(localStorage.getItem('smsf.auth.session') || '{}')).toMatchObject({
      token: 'admin-token',
      refreshToken: 'admin-refresh',
    })
  })
})

describe('authedApiRequest', () => {
  it('rejects when there is no signed in session', async () => {
    const error = await authedApiRequest('/api/secure').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(401)
  })

  it('adds the bearer token and username header', async () => {
    setSession({
      token: 'jwt-token',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: {
        id: '1',
        name: 'Test',
        email: 'user@example.com',
        username: 'user_login',
        role: 'HEAD',
      },
    })
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await authedApiRequest('/api/secure')

    const headers = jsonArgs(fetchMock).init.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer jwt-token')
    expect(headers.username).toBe('user@example.com')
  })
})

describe('sameOriginApiRequest', () => {
  it('routes the call through the current origin', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}))
    vi.stubGlobal('fetch', fetchMock)

    await sameOriginApiRequest('/api/proxy')

    expect(jsonArgs(fetchMock).url).toBe(`${window.location.origin}/api/proxy`)
  })
})

describe('authedFileRequest', () => {
  it('requires a session', async () => {
    await expect(authedFileRequest('/api/export')).rejects.toBeInstanceOf(ApiError)
  })

  it('returns the blob and reads the file name from content-disposition', async () => {
    setSession({
      token: 'jwt-token',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: { id: '1', name: 'Test', email: 'user@example.com', role: 'HEAD' },
    })
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('file-content', {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="report.pdf"',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await authedFileRequest('/api/export')

    expect(result.fileName).toBe('report.pdf')
    expect(await result.blob.text()).toBe('file-content')
    const headers = jsonArgs(fetchMock).init.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer jwt-token')
  })

  it('throws an ApiError for a failed export', async () => {
    setSession({
      token: 'jwt-token',
      issuedAt: '2026-01-01T00:00:00.000Z',
      user: { id: '1', name: 'Test', email: 'user@example.com', role: 'HEAD' },
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ message: 'Export failed hard' }, { status: 500 }),
      ),
    )

    await expect(authedFileRequest('/api/export')).rejects.toThrow('Export failed hard')
  })
})

describe('api activity listener', () => {
  it('reports in-flight requests and settles back to zero', async () => {
    let resolveFetch: (response: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => {
      resolveFetch = resolve
    })
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending))

    const counts: number[] = []
    const unsubscribe = subscribeToApiActivity((count) => counts.push(count))

    expect(counts).toEqual([0])
    const request = apiRequest('/api/slow')
    expect(counts[counts.length - 1]).toBe(1)

    resolveFetch(jsonResponse({ done: true }))
    await request
    expect(counts[counts.length - 1]).toBe(0)

    unsubscribe()
  })
})
