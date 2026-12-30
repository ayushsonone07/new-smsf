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
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('verifies a freshly entered key and generates the link using the selected package price', async () => {
    const storageKey = 'sales-mailer-verified-secret'
    window.sessionStorage.setItem(storageKey, 'stale-test-key')

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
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
      if (url.includes('/api/sales/verify-key')) {
        return Response.json({ success: true })
      }
      if (url.includes('/api/sales/payment-link')) {
        return Response.json({ success: true, data: 'https://rzp.io/l/buy-plan-101' })
      }
      if (url.includes('/api/sales/send-proposal')) {
        return Response.json({ success: true, message: 'Email sent to rohan@example.com' })
      }
      if (url.includes('/api/sales/send-whatsapp-proposal')) {
        return Response.json({ success: true, message: 'Payment link queued on WhatsApp' })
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

    await userEvent.click(screen.getByRole('button', { name: /Sales & CC Details/i }))

    expect(screen.getByPlaceholderText('Sales person name')).toHaveValue('Ankit Sharma')
    expect(screen.getByPlaceholderText('you@mbgcard.com')).toHaveValue('ankit@mbgcard.com')
    expect(screen.getByPlaceholderText('Your contact number')).toHaveValue('9988776655')
    expect(screen.getByPlaceholderText('cc@mbgcard.com')).toHaveValue('ankit@mbgcard.com')

    await screen.findByRole('option', { name: 'Monthly Plan (₹6,900)' })
    expect(screen.queryByText(/Amount \(₹ Rupees\)/i)).toBeNull()

    const select = screen.getByRole('combobox', { name: /Package/ })
    await userEvent.selectOptions(select, 'MONTHLY')
    const secretInput = screen.getByPlaceholderText('Enter /sales secret key')
    expect(secretInput).toHaveValue('')
    expect(window.sessionStorage.getItem(storageKey)).toBeNull()
    await userEvent.type(secretInput, 'verified-test-key')

    expect(
      screen.getByRole('checkbox', {
        name: /Also email the package proposal with this payment link/i,
      }),
    ).toBeChecked()

    await userEvent.click(screen.getByRole('checkbox', { name: /on WhatsApp to the customer/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Generate Payment Link' }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
    const whatsAppCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/sales/send-whatsapp-proposal'))
    expect(JSON.parse(String(whatsAppCall?.[1]?.body))).toMatchObject({
      customerPhone: '9876543210', paymentLink: 'https://rzp.io/l/buy-plan-101', secretKey: 'verified-test-key',
    })
    expect(window.sessionStorage.getItem(storageKey)).toBeNull()

    const verifyCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/sales/verify-key'))
    expect(JSON.parse(String(verifyCall?.[1]?.body))).toEqual({ secretKey: 'verified-test-key' })

    const buyCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/sales/payment-link'))
    expect(buyCall).toBeDefined()
    const sentBody = JSON.parse(String((buyCall?.[1] as RequestInit)?.body))
    expect(sentBody).toMatchObject({
      packageKey: 'MONTHLY',
      ownerName: 'Rohan Verma',
      businessName: 'Verma Traders',
      customerEmail: 'rohan@example.com',
      customerPhone: '9876543210',
      salesName: 'Ankit Sharma',
      salesEmail: 'ankit@mbgcard.com',
      salesPhone: '9988776655',
      ccType: 'cc',
      amount: 6900,
    })

    const emailCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/sales/send-proposal'))
    expect(JSON.parse(String(emailCall?.[1]?.body))).toMatchObject({
      amount: 6900,
      paymentLink: 'https://rzp.io/l/buy-plan-101',
    })

    // Success view renders the generated Razorpay link
    expect(screen.getByText('Payment Link Generated')).toBeInTheDocument()
    expect(screen.getByDisplayValue('https://rzp.io/l/buy-plan-101')).toBeInTheDocument()
    expect(onSuccess.mock.calls[0][0].paymentLink).toBe('https://rzp.io/l/buy-plan-101')
  })

  it('retries the dynamic package email separately without generating another payment link', async () => {
    const paymentLink = 'https://rzp.io/l/dynamic-buy-plan'
    const proposalPath = '/api/leads/' + SAMPLE_LEAD.leadId + '/buy-plan/proposal'
    let emailAttempts = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/sales/packages')) {
        return Response.json({ success: true, data: [{ key: 'MONTHLY', label: 'Monthly Plan (₹6,900)' }] })
      }
      if (url.endsWith('/api/plan/amounts')) {
        return Response.json({
          success: true,
          data: [{ planTypeId: 'dynamic-plan', planName: 'Local Growth', amount: 1000, enabled: true }],
        })
      }
      if (url.endsWith('/api/sales/preview')) {
        return Response.json({ success: true, data: '<p>Package proposal</p>' })
      }
      if (url.endsWith('/api/leads/buy-plan') && init?.method === 'POST') {
        return Response.json({
          success: true,
          data: {
            leadId: SAMPLE_LEAD.leadId,
            paymentLink,
            packageKey: 'DYNAMIC',
            packageLabel: 'Local Growth',
            amount: 1180,
            emailSent: false,
          },
        })
      }
      if (url.endsWith(proposalPath) && init?.method === 'POST') {
        emailAttempts++
        return emailAttempts === 1
          ? Response.json({ success: false, message: 'Mail provider unavailable' }, { status: 503 })
          : Response.json({ success: true, message: 'Email sent to rohan@example.com' })
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const onSuccess = vi.fn()
    render(<BuyPlanModal isOpen onClose={vi.fn()} lead={SAMPLE_LEAD} onSuccess={onSuccess} />)

    await userEvent.click(screen.getByRole('button', { name: 'Dynamic package template' }))
    await screen.findByRole('option', { name: 'Local Growth' })
    await userEvent.type(screen.getByPlaceholderText('Enter /sales secret key'), 'verified-test-key')
    await userEvent.click(screen.getByRole('button', { name: 'Generate Payment Link' }))

    expect(await screen.findByDisplayValue(paymentLink)).toBeInTheDocument()
    expect(await screen.findByText('Mail provider unavailable')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry Package Email' }))
    expect(await screen.findByText('Email sent to rohan@example.com')).toBeInTheDocument()
    expect(screen.getByDisplayValue(paymentLink)).toBeInTheDocument()
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ paymentLink, emailSent: false }),
      expect.objectContaining({ paymentLink }),
    ))
    const buyCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/api/leads/buy-plan'))
    expect(buyCalls).toHaveLength(1)
    expect(JSON.parse(String(buyCalls[0][1]?.body))).toMatchObject({
      leadId: SAMPLE_LEAD.leadId,
      packageKey: 'DYNAMIC',
      dynamicPlanId: 'dynamic-plan',
      customerEmail: 'rohan@example.com',
      secretKey: 'verified-test-key',
      sendProposalEmail: false,
    })
    const emailCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith(proposalPath))
    expect(emailCalls).toHaveLength(2)
    for (const [, init] of emailCalls) {
      expect(JSON.parse(String(init?.body))).toMatchObject({ paymentLink, salesName: 'Ankit Sharma' })
    }
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/sales/send-proposal'))).toBe(false)
  })

  it('blocks link generation for a package without a usable catalog price', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).includes('/api/sales/packages')) {
        return new Response(
          JSON.stringify({ success: true, data: [{ key: 'MONTHLY', label: 'Monthly Plan (₹50)' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('{}', { status: 500 })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<BuyPlanModal isOpen onClose={vi.fn()} lead={SAMPLE_LEAD} onSuccess={vi.fn()} />)

    await screen.findByRole('option', { name: 'Monthly Plan (₹50)' })
    await userEvent.type(screen.getByPlaceholderText('Enter /sales secret key'), 'verified-test-key')
    await userEvent.click(screen.getByRole('button', { name: 'Generate Payment Link' }))

    expect(screen.getByText(/selected package has no valid price/i)).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/sales/payment-link'))).toBe(false)
  })
})
