import type { GstinDetails } from '../../api/register-business.api'
import type { GstAddressDetails } from './types/register-business.types'

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

export const isValidGstin = (gstin: string): boolean => GSTIN_PATTERN.test(gstin)

/** Form values taken from one GST lookup. */
export interface GstAutofill {
  ownerName: string
  businessName: string
  city: string
  state: string
  pincode: string
  completeAddress: string
}

export const EMPTY_GST_AUTOFILL: GstAutofill = {
  ownerName: '',
  businessName: '',
  city: '',
  state: '',
  pincode: '',
  completeAddress: '',
}

/* The first two digits of a GSTIN are the state code. */
const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Dadra and Nagar Haveli and Daman and Diu',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
}

export const stateFromGstin = (gstin: string): string => GST_STATE_CODES[gstin.slice(0, 2)] ?? ''

const clean = (value?: string | null): string => (value ?? '').trim()

/** The portal often leaves the city empty and puts "Locality, City" in the top-level field. */
function cityFrom(details: GstinDetails): string {
  const address = details.address_details
  return (
    clean(address?.city) ||
    clean(address?.district) ||
    clean(clean(details.city).split(',').pop())
  )
}

export function gstAddressFrom(details: GstinDetails): GstAddressDetails {
  const a = details.address_details
  return {
    buildingNumber: clean(a?.building_number),
    buildingName: clean(a?.building_name),
    floor: clean(a?.floor),
    street: clean(a?.street),
    locality: clean(a?.locality),
    district: clean(a?.district),
    city: cityFrom(details),
    state: clean(a?.state),
    pincode: clean(a?.pincode) || clean(details.pincode),
    landmark: clean(a?.landmark),
  }
}

/** One line for the invoice, without repeating a part that the line already ends with. */
export function formatGstAddress(a: GstAddressDetails): string {
  return [
    a.buildingNumber,
    a.floor,
    a.buildingName,
    a.street,
    a.landmark,
    a.locality,
    a.city,
    a.district,
    a.state,
    a.pincode,
  ]
    .map(clean)
    .filter(Boolean)
    .reduce(
      (line, part) =>
        !line || !`, ${line}`.toLowerCase().endsWith(`, ${part.toLowerCase()}`)
          ? line
            ? `${line}, ${part}`
            : part
          : line,
      '',
    )
}

export function gstAutofillFrom(details: GstinDetails): GstAutofill {
  const address = gstAddressFrom(details)
  const legalName = clean(details.legal_name)
  return {
    ownerName: legalName,
    businessName: clean(details.trade_name) || legalName,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    completeAddress: clean(details.address) || formatGstAddress(address),
  }
}

/** The address with city, state and PIN added at the end, unless the text already has them. */
export function fullAddress(address: string, city: string, state: string, pincode: string): string {
  return [city, state, pincode].map(clean).reduce((line, part) => {
    if (!part || line.toLowerCase().includes(part.toLowerCase())) return line
    return line ? `${line}, ${part}` : part
  }, clean(address))
}

/** Replaces an empty field or the last auto-filled value; anything the user typed stays. */
export const mergeAutofill = (current: string, previous: string, next: string): string =>
  !current.trim() || current === previous ? next : current
