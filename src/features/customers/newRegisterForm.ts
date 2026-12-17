import { isValidGstin } from './gstAutofill'

export interface NewRegisterForm {
  billUsing: 'gstin' | 'address'
  gstin: string
  ownerName: string
  businessName: string
  email: string
  phoneNumber: string
  completeAddress: string
  city: string
  state: string
  zipCode: string
  salesPersonPhone: string
}

export type NewRegisterErrors = Partial<Record<keyof NewRegisterForm, string>>

const MOBILE_PATTERN = /^[6-9]\d{9}$/

/** Errors in the order the fields appear on the page, so the first one can be focused. */
export function findFormErrors(form: NewRegisterForm): NewRegisterErrors {
  const errors: NewRegisterErrors = {}
  if (form.billUsing === 'gstin' && !isValidGstin(form.gstin.trim().toUpperCase())) {
    errors.gstin = 'Enter a valid 15-character GSTIN.'
  }
  if (!form.ownerName.trim()) errors.ownerName = 'Enter the owner or client name.'
  if (!form.businessName.trim()) errors.businessName = 'Enter the registered business name.'
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.'
  if (!MOBILE_PATTERN.test(form.phoneNumber)) errors.phoneNumber = 'Enter a 10-digit mobile number.'
  if (form.billUsing === 'address' && !form.completeAddress.trim()) {
    errors.completeAddress = 'Enter the complete address.'
  }
  if (!form.city.trim()) errors.city = 'Enter the city.'
  if (!form.state) errors.state = 'Select the state.'
  if (form.zipCode && !/^[1-9]\d{5}$/.test(form.zipCode)) errors.zipCode = 'Enter a 6-digit PIN code.'
  if (form.salesPersonPhone && !MOBILE_PATTERN.test(form.salesPersonPhone)) {
    errors.salesPersonPhone = 'Enter a 10-digit number, or leave it empty.'
  }
  return errors
}
