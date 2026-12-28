import { beforeEach, expect, it, vi } from 'vitest'
import { getSession } from '../app/auth/session'
import { authedApiRequest } from './client'

vi.mock('../app/auth/session', () => ({ getSession: vi.fn() }))
vi.mock('./client', () => ({ authedApiRequest: vi.fn() }))

const signIn = (token: string, departmentType = 'SALES_DEPARTMENT') =>
  vi.mocked(getSession).mockReturnValue({ token, user: { departmentType } } as ReturnType<typeof getSession>)
const load = async () => (await import('./sales-start.api')).atSalesStart

beforeEach(() => { vi.resetModules(); vi.clearAllMocks() })

it('reads all parts with one request, and each part alone after that', async () => {
  signIn('a')
  vi.mocked(authedApiRequest).mockResolvedValue({ data: { routes: [], statuses: [{ status: 'PENDING' }], followUps: null } })
  const atSalesStart = await load(), alone = vi.fn().mockResolvedValue('alone')
  const both = await Promise.all([atSalesStart('routes', alone), atSalesStart('statuses', alone)])
  expect(both).toEqual([[], [{ status: 'PENDING' }]])
  expect(alone).not.toHaveBeenCalled()
  expect(authedApiRequest).toHaveBeenCalledTimes(1)
  expect(await atSalesStart('followUps', alone)).toBe('alone')
  expect(await atSalesStart('routes', alone)).toBe('alone')

  signIn('b')
  await atSalesStart('routes', alone)
  expect(authedApiRequest).toHaveBeenCalledTimes(2)
})

it('leaves other departments and a failed request to the single requests', async () => {
  const atSalesStart = await load(), alone = vi.fn().mockResolvedValue('alone')
  signIn('c', 'GOOGLE_DEPARTMENT')
  expect(await atSalesStart('routes', alone)).toBe('alone')
  expect(authedApiRequest).not.toHaveBeenCalled()
  signIn('c')
  vi.mocked(authedApiRequest).mockRejectedValue(new Error('404'))
  expect(await atSalesStart('routes', alone)).toBe('alone')
})
