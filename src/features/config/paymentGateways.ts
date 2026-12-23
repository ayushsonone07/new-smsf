import type { GatewayField, GatewayId } from '../../api/payment-gateways.api'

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
