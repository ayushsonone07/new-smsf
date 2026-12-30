import { useQuery } from '@tanstack/react-query'
import { getSession } from '../app/auth/session'
import { getAdminDepartments, getAdminDepartmentUserCounts } from './admin-departments.api'
import { getDepartmentServiceStatuses } from './departments.api'

/** Only an admin may read who works where. The counts leave out the heads, and a department can have only its head. */
async function staffed() {
  const [counts, heads] = await Promise.all([getAdminDepartmentUserCounts(), getAdminDepartments({ isHead: true, size: 100 })])
  return [...counts.filter((row) => row.userCount > 0), ...heads.data]
}

/** The departments of the database: those that have an active service or people (excluding toggled-off departments). */
export function useDepartmentTypes(enabled = true) {
  const isAdmin = getSession()?.user?.role === 'ADMIN'
  return useQuery({
    queryKey: ['department-types', isAdmin],
    queryFn: async () => {
      const [serviceStatuses, staffedRows] = await Promise.all([
        getDepartmentServiceStatuses(),
        isAdmin ? staffed() : Promise.resolve([]),
      ])

      const deptStatusMap = new Map<string, boolean>()
      for (const item of serviceStatuses) {
        const key = (item.departmentType ?? '').trim().toUpperCase()
        if (!key) continue
        deptStatusMap.set(key, (deptStatusMap.get(key) ?? false) || item.isActive)
      }

      const inactiveDepts = new Set(
        Array.from(deptStatusMap.entries())
          .filter(([, anyActive]) => !anyActive)
          .map(([key]) => key),
      )

      const rows = [
        ...serviceStatuses.filter((item) => item.isActive),
        ...staffedRows,
      ]
      return [...new Set(rows.map((row) => (row.departmentType ?? '').trim()).filter(Boolean))]
        .filter((dept) => !inactiveDepts.has(dept.toUpperCase()))
        .sort()
    },
    staleTime: 300_000,
    enabled,
  })
}

/** A saved department stays in its list, also when it has no service or people any more. */
export const withSaved = (types: string[] | undefined, saved?: string | null) =>
  !saved || types?.includes(saved) ? types ?? [] : [saved, ...(types ?? [])]

export const departmentName = (type: string) => type.replace(/_/g, ' ')
