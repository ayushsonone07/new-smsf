import { describe, expect, it } from 'vitest'
import {
  formatGstAddress,
  fullAddress,
  gstAddressFrom,
  gstAutofillFrom,
  isValidGstin,
  mergeAutofill,
  stateFromGstin,
} from './gstAutofill'

/* Shape of a real provider reply: city and district are null, the top-level city is "Locality, City". */
const details = {
  gstin: '23ABCDE1234F1Z5',
  legal_name: 'ASHA VERMA',
  trade_name: null,
  address: null,
  city: 'Napier Town, Jabalpur',
  pincode: '482001',
  address_details: {
    building_number: '12',
    building_name: null,
    street: 'Station Road',
    locality: 'Napier Town, Jabalpur',
    district: null,
    city: null,
    state: 'Madhya Pradesh',
    pincode: null,
  },
}

describe('gstAutofill', () => {
  it('validates the GSTIN format', () => {
    expect(isValidGstin('23ABCDE1234F1Z5')).toBe(true)
    expect(isValidGstin('23ABCDE1234F1X5')).toBe(false)
    expect(isValidGstin('23ABCDE1234F1Z')).toBe(false)
  })

  it('falls back to the legal name and the top-level city', () => {
    expect(gstAutofillFrom(details)).toEqual({
      ownerName: 'ASHA VERMA',
      businessName: 'ASHA VERMA',
      city: 'Jabalpur',
      state: 'Madhya Pradesh',
      pincode: '482001',
      completeAddress: '12, Station Road, Napier Town, Jabalpur, Madhya Pradesh, 482001',
    })
  })

  it('uses the district when the city is missing', () => {
    const withDistrict = {
      ...details,
      address_details: { ...details.address_details, district: 'Katni' },
    }
    expect(gstAutofillFrom(withDistrict).city).toBe('Katni')
  })

  it('adds the missing city, state and PIN to the saved address', () => {
    expect(fullAddress('5 Thane Belapur Road, Navi Mumbai', 'Navi Mumbai', 'Maharashtra', '400701')).toBe(
      '5 Thane Belapur Road, Navi Mumbai, Maharashtra, 400701',
    )
    expect(fullAddress('', 'Jabalpur', 'Madhya Pradesh', '')).toBe('Jabalpur, Madhya Pradesh')
  })

  it('keeps edits made to the fetched address', () => {
    const edited = { ...gstAddressFrom(details), buildingNumber: '14-B' }
    expect(formatGstAddress(edited)).toBe(
      '14-B, Station Road, Napier Town, Jabalpur, Madhya Pradesh, 482001',
    )
  })

  it('replaces old auto-filled values but never what the user typed', () => {
    expect(mergeAutofill('', '', 'New')).toBe('New')
    expect(mergeAutofill('Old GST', 'Old GST', 'New')).toBe('New')
    expect(mergeAutofill('Old GST', 'Old GST', '')).toBe('')
    expect(mergeAutofill('Typed by user', 'Old GST', 'New')).toBe('Typed by user')
  })
})

describe('stateFromGstin', () => {
  it('reads the state from the first two digits', () => {
    expect(stateFromGstin('23AAAAA0000A1Z5')).toBe('Madhya Pradesh')
    expect(stateFromGstin('99AAAAA0000A1Z5')).toBe('')
  })
})
