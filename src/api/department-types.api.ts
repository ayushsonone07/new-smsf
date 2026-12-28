import { useQuery } from '@tanstack/react-query'
import { getSession } from '../app/auth/session'
import { getAdminDepartments, getAdminDepartmentUserCounts } from './admin-departments.api'
import { getDepartmentServiceStatuses } from './departments.api'

/** Only an admin may read who works where. The counts leave out the heads, and a department can have only its head. */
async function staffed() {
  const [counts, heads] = await Promise.all([getAdminDepartmentUserCounts(), getAdminDepartments({ isHead: true, size: 100 })])
  return [...counts.filter((row) => row.userCount > 0), ...heads.data]
}

/** The departments of the database: those that have a service or people. */
export function useDepartmentTypes(enabled = true) {
  const isAdmin = getSession()?.user?.role === 'ADMIN'
  return useQuery({
    queryKey: ['department-types', isAdmin],
    queryFn: async () => {
      const rows = (await Promise.all([getDepartmentServiceStatuses(), isAdmin ? staffed() : []])).flat()
      return [...new Set(rows.map((row) => (row.departmentType ?? '').trim()).filter(Boolean))].sort()
    },
    staleTime: 300_000,
    enabled,
  })
}

/** A saved department stays in its list, also when it has no service or people any more. */
export const withSaved = (types: string[] | undefined, saved?: string | null) =>
  !saved || types?.includes(saved) ? types ?? [] : [saved, ...(types ?? [])]

export const departmentName = (type: string) => type.replace(/_/g, ' ')
