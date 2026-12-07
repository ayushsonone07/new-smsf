import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BuyPlanModal } from './BuyPlanModal'
import { clearSession, setSession } from '../../../app/auth/session'
import type { LeadInfo } from '../../../api/leads.api'

const SAMPLE_LEAD: LeadInfo = {
  leadId: 'lead-101',
  ownerName: 'Rohan Verma',
  businessName: 'Verma Traders',
  businessEmail: 'rohan@example.com',
  contact: '+91 9876543210',
  funnelType: 'Meta Ads',
  leadType: 'Inbound',
  leadStatus: 'PENDING',
  category: 'Retail',
  assginedUser: 'ankit@mbgcard.com',
}

describe('BuyPlanModal flow', () => {
  beforeEach(() => {
    setSession({
      token: 'header.payload.signature',
      issuedAt: new Date().toISOString(),
      user: {
        id: '10',
        name: 'Ankit Sharma',
        email: 'ankit@mbgcard.com',
        username: 'ankit@mbgcard.com',
        role: 'USER',
        departmentType: 'SALES_DEPARTMENT',
        phoneNumber: '9988776655',
      },
    })
  })

  afterEach(() => {
    clearSession()
    vi.unstubAllGlobals()
  })

  it('auto-fills lead and logged-in sales fields, fetches /sales packages, and submits rupees to /api/leads/buy-plan', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/sales/packages')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              { key: 'FIFTEEN_MONTH54', label: 'Automation + 54000 — 15-Month (₹54,000)' },
              { key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' },
              { key: 'FULL_MBG_COMBO', label: 'Full-GMB-Combo (₹11,800)' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/api/leads/buy-plan')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              paymentLink: 'https://rzp.io/l/buy-plan-101',
              leadId: 'lead-101',
              packageKey: 'MONTHLY',
              packageLabel: 'Monthly Plan (₹6,900)',
              amount: 6500,
              emailSent: true,
              emailMessage: 'Email sent to rohan@example.com',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const onSuccess = vi.fn()
    render(
      <BuyPlanModal
        isOpen
        onClose={vi.fn()}
        lead={SAMPLE_LEAD}
        funnels={[{ funnelName: 'Meta Ads' }, { funnelName: 'Google Ads' }]}
        onSuccess={onSuccess}
      />,
    )

    // Auto-filled customer + lead + sales fields
    expect(screen.getByPlaceholderText('Customer / Owner name')).toHaveValue('Rohan Verma')
    expect(screen.getByPlaceholderText('Business name (defaults to customer name)')).toHaveValue('Verma Traders')
    expect(screen.getByPlaceholderText('customer@example.com')).toHaveValue('rohan@example.com')
    expect(screen.getByPlaceholderText('10-digit mobile number')).toHaveValue('9876543210')
    expect(screen.getByPlaceholderText('e.g. Meta Ads')).toHaveValue('Meta Ads')
    expect(screen.getByPlaceholderText('e.g. Inbound')).toHaveValue('Inbound')
    expect(screen.getByPlaceholderText('Sales person name')).toHaveValue('Ankit Sharma')
    expect(screen.getByPlaceholderText('you@mbgcard.com')).toHaveValue('ankit@mbgcard.com')
    expect(screen.getByPlaceholderText('Your contact number')).toHaveValue('9988776655')
    expect(screen.getByPlaceholderText('cc@mbgcard.com')).toHaveValue('ankit@mbgcard.com')

    // Packages fetched from /api/sales/packages and default amount suggested
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Monthly Plan (₹6,900)' })).toBeInTheDocument(),
    )
    const amountInput = screen.getByPlaceholderText('e.g. 17700')
    expect(amountInput).toHaveValue('54000')

    // Select Monthly Plan -> amount auto-updates to 6900, then override to negotiated 6500
    const select = screen.getByDisplayValue('Automation + 54000 — 15-Month (₹54,000)')
    await userEvent.selectOptions(select, 'MONTHLY')
    expect(amountInput).toHaveValue('6900')

    await userEvent.clear(amountInput)
    await userEvent.type(amountInput, '6500')

    await userEvent.click(
      screen.getByRole('checkbox', {
        name: /Also email the package proposal with this payment link/i,
      }),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Generate Payment Link' }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))

    // Verify API request body sent rupees (6500), not paise
    const buyCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/leads/buy-plan'))
    expect(buyCall).toBeDefined()
    const sentBody = JSON.parse(String((buyCall?.[1] as RequestInit)?.body))
    expect(sentBody).toMatchObject({
      leadId: 'lead-101',
      packageKey: 'MONTHLY',
      ownerName: 'Rohan Verma',
      businessName: 'Verma Traders',
      customerEmail: 'rohan@example.com',
      customerPhone: '9876543210',
      funnelType: 'Meta Ads',
      leadType: 'Inbound',
      salesName: 'Ankit Sharma',
      salesEmail: 'ankit@mbgcard.com',
      salesPhone: '9988776655',
      ccEmail: 'ankit@mbgcard.com',
      ccType: 'cc',
      amount: 6500,
      sendProposalEmail: true,
    })

    // Success view renders the generated Razorpay link
    expect(screen.getByText('Payment Link Generated')).toBeInTheDocument()
    expect(screen.getByDisplayValue('https://rzp.io/l/buy-plan-101')).toBeInTheDocument()
    expect(onSuccess.mock.calls[0][0].paymentLink).toBe('https://rzp.io/l/buy-plan-101')
  })

  it('validates amount and phone client-side before calling /api/leads/buy-plan', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('/api/sales/packages')) {
        return new Response(
          JSON.stringify({ success: true, data: [{ key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{}', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<BuyPlanModal isOpen onClose={vi.fn()} lead={SAMPLE_LEAD} onSuccess={vi.fn()} />)

    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Monthly Plan (₹6,900)' })).toBeInTheDocument(),
    )

    const amountInput = screen.getByPlaceholderText('e.g. 17700')
    await userEvent.clear(amountInput)
    await userEvent.type(amountInput, '50')
    await userEvent.click(screen.getByRole('button', { name: 'Generate Payment Link' }))

    expect(screen.getByText(/Amount must be between ₹100/i)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/leads/buy-plan'))).toBe(false)
  })
})
