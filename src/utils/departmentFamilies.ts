import { normalizeDepartmentTypeName } from '../api/dynamic-permission.api'

export const SALES_DEPARTMENT = 'SALES_DEPARTMENT'
export const TELESALES_DEPARTMENT = 'TELESALES_DEPARTMENT'
export const FIELD_SALES_DEPARTMENT = 'FIELD_SALES_DEPARTMENT'

/**
 * Departments that get the Sales feature set (leads management, sales summary,
 * customer payments, Airtel calls, assign-to-sales-user pickers, ...).
 */
export const SALES_FAMILY_DEPARTMENTS = [
  SALES_DEPARTMENT,
  TELESALES_DEPARTMENT,
  FIELD_SALES_DEPARTMENT,
] as const

/** Departments whose users can be picked as the "sales user" a lead is assigned to. */
export const LEAD_ASSIGNABLE_SALES_DEPARTMENTS = [
  SALES_DEPARTMENT,
  FIELD_SALES_DEPARTMENT,
] as const

function normalize(dept?: string | null): string {
  return dept ? normalizeDepartmentTypeName(dept) : ''
}

/** SALES, TELESALES or FIELD_SALES (accepts slugs like `field_sales` too). */
export function isSalesFamilyDepartment(dept?: string | null): boolean {
  const normalized = normalize(dept)
  return (SALES_FAMILY_DEPARTMENTS as readonly string[]).includes(normalized)
}

/** FIELD_SALES_DEPARTMENT (accepts `field_sales`, `FIELD_SALES`, ...). */
export function isFieldSalesDepartment(dept?: string | null): boolean {
  return normalize(dept) === FIELD_SALES_DEPARTMENT
}
