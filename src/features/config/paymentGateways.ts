import type { GatewayField, GatewayId } from '../../api/payment-gateways.api'

/** All keys are saved in the same way, but each group has a tab of its own. */
export type KeyGroup = 'payments' | 'calls' | 'meetings'
export const keyGroup = (id: GatewayId): KeyGroup =>
  id === 'BACKBLAZE' || id === 'GROQ' || id === 'OPENAI' ? 'calls' : id === 'ZOHO_MEETING' ? 'meetings' : 'payments'

/** Where Zoho sends the browser back to, on the server. */
export const ZOHO_CALLBACK = '/api/oauth/zoho/callback'
export const ZOHO_REGIONS = [
  ['in', 'India (zoho.in)'], ['com', 'United States (zoho.com)'], ['eu', 'Europe (zoho.eu)'],
  ['com.au', 'Australia (zoho.com.au)'], ['jp', 'Japan (zoho.jp)'], ['sa', 'Saudi Arabia (zoho.sa)'],
]

/** The gateway posts the result to this address, so it must be the server and not a page of the website. */
export const returnsToServer = (address: string) => address.includes('/api/')

/** Where the gateway must send the customer back to. */
export const callbackAddress = (apiBase: string, gateway: GatewayId, field: string) =>
  `${apiBase.replace(/\/$/, '')}/api/${gateway.toLowerCase()}/${field === 'failureUrl' ? 'failure' : 'success'}`

/** Only what was really changed; an empty secret box means "keep the saved one". */
export function changedValues(fields: GatewayField[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = values[field.name]?.trim()
      return value && value !== (field.value ?? '') ? [[field.name, value]] : []
    }),
  )
}
