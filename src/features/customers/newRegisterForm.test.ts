import { describe, expect, it } from 'vitest'
import { findFormErrors, type NewRegisterForm } from './newRegisterForm'

const valid: NewRegisterForm = {
  billUsing: 'address',
  gstin: '',
  ownerName: 'Test Owner',
  businessName: 'Test Shop',
  email: 'test@example.com',
  phoneNumber: '9000000001',
  completeAddress: '9 Station Road',
  city: 'Jabalpur',
  state: 'Madhya Pradesh',
  zipCode: '',
  salesPersonPhone: '',
}

describe('findFormErrors', () => {
  it('accepts a complete form without PIN code and sales person', () => {
    expect(findFormErrors(valid)).toEqual({})
  })

  it('needs the GSTIN only when billing by GSTIN', () => {
    const byGstin = { ...valid, billUsing: 'gstin' as const, completeAddress: '' }
    expect(Object.keys(findFormErrors(byGstin))).toEqual(['gstin'])
    expect(findFormErrors({ ...byGstin, gstin: '27AAPFU0939F1ZV' })).toEqual({})
  })

  it('needs the address when billing by address', () => {
    expect(Object.keys(findFormErrors({ ...valid, completeAddress: ' ' }))).toEqual(['completeAddress'])
  })

  it('checks the optional fields once they are filled', () => {
    const errors = findFormErrors({ ...valid, zipCode: '4820', salesPersonPhone: '12345' })
    expect(Object.keys(errors)).toEqual(['zipCode', 'salesPersonPhone'])
  })

  it('reports errors in page order', () => {
    const errors = findFormErrors({ ...valid, state: '', ownerName: '', phoneNumber: '1234567890' })
    expect(Object.keys(errors)).toEqual(['ownerName', 'phoneNumber', 'state'])
  })
})
