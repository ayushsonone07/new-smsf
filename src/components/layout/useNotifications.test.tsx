import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { authedApiRequest } from '../../api/client'
import { getSession } from '../../app/auth/session'
import { useNotifications } from './useNotifications'

vi.mock('../../api/client', () => ({ authedApiRequest: vi.fn() }))
vi.mock('../../app/auth/session', () => ({ getSession: vi.fn() }))

const signIn = (role: string, departmentType: string) =>
  vi.mocked(getSession).mockReturnValue({ user: { role, departmentType } } as ReturnType<typeof getSession>)
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

beforeEach(() => vi.clearAllMocks())

it('gives team members of Sales a bell with only their own messages', async () => {
  signIn('USER', 'SALES_DEPARTMENT')
  window.history.replaceState(null, '', '/sales-user/dashboard')
  vi.mocked(authedApiRequest).mockImplementation(async (path) => (path.includes('unreadOnly') ? { totalElements: 2 }
    : { data: [{ id: 'n1', kind: 'lead-time', title: 'New lead not called', message: 'Asha Salon', createdAt: '2026-12-27T10:00:00Z' }] }))
  const { result } = renderHook(() => useNotifications(), { wrapper })
  await waitFor(() => expect(result.current.unreadCount).toBe(2))
  await result.current.loadLatest()
  await waitFor(() => expect(result.current.items[0]?.link).toBe('/sales-user/follow-ups?show=late'))
  expect(vi.mocked(authedApiRequest).mock.calls.every(([path]) => path.includes('audience=USER'))).toBe(true)
})

it('opens the work of the team in the other departments', async () => {
  signIn('USER', 'SUPPORT_DEPARTMENT')
  window.history.replaceState(null, '', '/support-user/dashboard')
  vi.mocked(authedApiRequest).mockResolvedValue({ data: [{ id: 'n1', kind: 'work-time', message: 'Shop', createdAt: '2026-12-27T10:00:00Z' }] })
  const { result } = renderHook(() => useNotifications(), { wrapper })
  await result.current.loadLatest()
  await waitFor(() => expect(result.current.items[0]?.link).toBe('/support-user/team-work?show=late'))
  expect(vi.mocked(authedApiRequest).mock.calls.every(([path]) => path.includes('audience=USER'))).toBe(true)
})

it('leaves the bell of the heads as it was', async () => {
  signIn('DEPARTMENT', 'SALES_DEPARTMENT')
  vi.mocked(authedApiRequest).mockResolvedValue({ data: 5 })
  const { result } = renderHook(() => useNotifications(), { wrapper })
  await waitFor(() => expect(result.current.unreadCount).toBe(5))
  expect(authedApiRequest).toHaveBeenCalledWith('/api/notifications/unread-count')
})
