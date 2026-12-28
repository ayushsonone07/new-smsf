import { afterEach, describe, expect, it, vi } from 'vitest'
import { buyLeadPlan, fetchSalesPackages } from './leads.api'
import { clearSession, setSession } from '../app/auth/session'

function stubFetch(body: unknown, status = 200) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('leads Buy Plan API', () => {
  afterEach(() => {
    clearSession()
    vi.unstubAllGlobals()
  })

  it('fetches /sales packages from /api/sales/packages', async () => {
    stubFetch({
      success: true,
      data: [{ key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' }],
    })

    await expect(fetchSalesPackages()).resolves.toEqual([
      { key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' },
    ])
  })

  it('gives an error, not a built-in price list, when the server does not answer', async () => {
    stubFetch({ success: false, message: 'down' }, 500)
    await expect(fetchSalesPackages()).rejects.toThrow()
  })

  it('sends amount in INR rupees (not paise) to /api/leads/buy-plan', async () => {
    setSession({
      token: 'header.payload.signature',
      issuedAt: new Date().toISOString(),
      user: {
        id: '1',
        name: 'Ankit',
        email: 'ankit@mbgcard.com',
        username: 'ankit@mbgcard.com',
        role: 'USER',
        departmentType: 'SALES_DEPARTMENT',
      },
    })

    const fetchMock = stubFetch({
      success: true,
      data: {
        paymentLink: 'https://rzp.io/l/buy-plan-1',
        leadId: 'lead-1',
        packageKey: 'MONTHLY',
        packageLabel: 'Monthly Plan (₹6,900)',
        amount: 6900,
        emailSent: false,
      },
    })

    const result = await buyLeadPlan({
      leadId: 'lead-1',
      packageKey: 'MONTHLY',
      ownerName: 'Rohan',
      businessName: 'Rohan Store',
      customerEmail: 'rohan@example.com',
      customerPhone: '9876543210',
      funnelType: 'Meta Ads',
      leadType: 'Inbound',
      salesName: 'Ankit',
      salesEmail: 'ankit@mbgcard.com',
      salesPhone: '9988776655',
      ccEmail: 'ankit@mbgcard.com',
      ccType: 'cc',
      amount: 6900,
    })

    expect(result.paymentLink).toBe('https://rzp.io/l/buy-plan-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0]
    const sentBody = JSON.parse(String(init?.body))
    expect(sentBody.amount).toBe(6900)
    expect(sentBody.packageKey).toBe('MONTHLY')
    expect(sentBody.leadId).toBe('lead-1')
  })
})
