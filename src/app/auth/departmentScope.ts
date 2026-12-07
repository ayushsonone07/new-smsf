import { getSession } from './session'

/**
 * Department a shared config page (Service Flows, Plan Management, Department Performance)
 * must be limited to: the head's own department, or null for an admin who sees everything.
 */
export function headDepartmentScope(): string | null {
  const user = getSession()?.user
  if (user?.role !== 'HEAD' || !user.departmentType) return null
  return user.departmentType
}

function canonicalDepartment(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_').replace(/_DEPARTMENT$/, '')
}

/** "AUTOWEBSION_DEPARTMENT", "autowebsion" and "Autowebsion" are the same department. */
export function isSameDepartment(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false
  return canonicalDepartment(a) === canonicalDepartment(b)
}
