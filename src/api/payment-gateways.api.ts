import { authedApiRequest } from './client'

export type GatewayId = 'RAZORPAY' | 'PAYU' | 'EASEBUZZ' | 'CASHFREE' | 'BACKBLAZE' | 'GROQ' | 'OPENAI' | 'ZOHO_MEETING'

export interface GatewayField {
  name: string
  label: string
  /** MODE is LIVE or TEST. A SECRET never comes back from the server, only a hint of it. Nobody types a CONNECTION. */
  kind: 'PLAIN' | 'SECRET' | 'MODE' | 'URL' | 'CONNECTION'
  required: boolean
  set: boolean
  /** Saved in this screen; otherwise the value comes from the server's own settings. */
  savedHere: boolean
  value?: string | null
  hint?: string | null
}

export interface GatewaySettings {
  id: GatewayId
  name: string
  ready: boolean
  test: boolean
  savedHere: boolean
  problem?: string | null
  fields: GatewayField[]
}

export interface GatewayChange {
  gateway: GatewayId
  fields: string
  action: 'ASKED' | 'CHANGED' | 'RESET' | 'WRONG_CODE'
  username: string
  at: string
}

export interface GatewaySettingsView {
  gateways: GatewaySettings[]
  changes: GatewayChange[]
  ownerEmail: string
  canSave: boolean
}

export interface GatewayCodeSent {
  requestId: string
  sentTo: string
  minutes: number
  fields: string[]
}

export interface GatewayCheck {
  gateway: GatewayId
  answer: 'WORKING' | 'REFUSED' | 'NOT_SET' | 'NOT_SURE'
  message: string
}

export interface GatewayChoice {
  id: GatewayId
  name: string
  ready: boolean
  test: boolean
}

const ADMIN = '/api/auth/admin/payment-gateways'

const get = async <T>(path: string) => (await authedApiRequest<{ data: T }>(path)).data
const post = async <T>(path: string, body?: unknown) =>
  (await authedApiRequest<{ data: T }>(path, { method: 'POST', body: JSON.stringify(body ?? {}) })).data

export const fetchGatewaySettings = () => get<GatewaySettingsView>(ADMIN)
/** Changes nothing yet: the server emails a code to the owner first. */
export const askGatewayChange = (gateway: GatewayId, change: { values: Record<string, string>; reset: boolean }) =>
  post<GatewayCodeSent>(`${ADMIN}/${gateway}/change`, change)
export const confirmGatewayChange = (requestId: string, code: string) =>
  post<GatewaySettingsView>(`${ADMIN}/confirm`, { requestId, code })
export const checkGateway = (gateway: GatewayId) => post<GatewayCheck>(`${ADMIN}/${gateway}/check`)
/** For the payment link popup: which gateways can be used now. */
export const fetchGatewayChoices = () => get<GatewayChoice[]>('/api/payment/gateways')
