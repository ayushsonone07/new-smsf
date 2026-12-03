import { describe, expect, it } from 'vitest'
import { isFieldSalesDepartment, isSalesFamilyDepartment } from './departmentFamilies'

describe('isSalesFamilyDepartment', () => {
  it('accepts sales, telesales and field sales in any spelling', () => {
    expect(isSalesFamilyDepartment('SALES_DEPARTMENT')).toBe(true)
    expect(isSalesFamilyDepartment('TELESALES_DEPARTMENT')).toBe(true)
    expect(isSalesFamilyDepartment('FIELD_SALES_DEPARTMENT')).toBe(true)
    expect(isSalesFamilyDepartment('field_sales')).toBe(true)
    expect(isSalesFamilyDepartment('sales')).toBe(true)
  })

  it('rejects other departments and empty values', () => {
    expect(isSalesFamilyDepartment('ONBOARDING_DEPARTMENT')).toBe(false)
    expect(isSalesFamilyDepartment('MARKETING_DEPARTMENT')).toBe(false)
    expect(isSalesFamilyDepartment('')).toBe(false)
    expect(isSalesFamilyDepartment(undefined)).toBe(false)
    expect(isSalesFamilyDepartment(null)).toBe(false)
  })
})

describe('isFieldSalesDepartment', () => {
  it('only matches field sales', () => {
    expect(isFieldSalesDepartment('FIELD_SALES_DEPARTMENT')).toBe(true)
    expect(isFieldSalesDepartment('field_sales')).toBe(true)
    expect(isFieldSalesDepartment('Field Sales')).toBe(true)
    expect(isFieldSalesDepartment('SALES_DEPARTMENT')).toBe(false)
    expect(isFieldSalesDepartment(undefined)).toBe(false)
  })
})
