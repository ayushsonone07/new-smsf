import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link2, RefreshCw, Unlink, UserPlus } from 'lucide-react'
import { Modal } from '../../../components/ui/Modal'
import { useDebounce } from '../../../hooks/useDebounce'
import {
  createFieldSalesUser,
  getFieldSalesEmployees,
  linkFieldSalesEmployee,
  syncFieldSalesEmployees,
  unlinkFieldSalesEmployee,
  type FieldSalesEmployee,
} from '../../../api/field-sales.api'
import { getAdminDepartments } from '../../../api/admin-departments.api'
import { getDepartmentUsers } from '../../../api/department-users.api'
import { formatDateTime } from '../fieldSalesUtils'
import { SectionEmpty, SectionError, SectionLoading } from './FieldSalesUi'
import { btnDanger, btnPrimary, btnSecondary, errorMessage, inputClass, tdClass, thClass } from './fieldSalesStyles'

type Notify = (message: string, tone?: 'success' | 'error') => void

interface CrmUserOption {
  id: number
  label: string
}

function toUserId(value: unknown): number | null {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

/** Existing CRM users the employee can be linked to (admin: all users; head: own department). */
function useCrmUserOptions(enabled: boolean, isAdmin: boolean, search: string) {
  return useQuery({
    queryKey: ['field-sales', 'crm-user-options', isAdmin ? 'admin' : 'head', search],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<CrmUserOption[]> => {
      if (isAdmin) {
        const page = await getAdminDepartments({ page: 0, size: 50, searchTerm: search || undefined })
        return page.data
          .map((u) => {
            const id = toUserId((u as { id?: unknown }).id ?? u.departmentId)
            if (!id) return null
            const dept = u.departmentType ? ` · ${u.departmentType.replace(/_DEPARTMENT$/, '').replace(/_/g, ' ')}` : ''
            return { id, label: `${u.username || u.email} (${u.email})${dept}` }
          })
          .filter((u): u is CrmUserOption => u !== null)
      }
      const page = await getDepartmentUsers({ page: 0, size: 200, search: search || undefined })
      return page.data
        .map((u) => {
          const id = toUserId(u.id ?? u.departmentId)
          if (!id) return null
          return { id, label: `${u.username || u.email} (${u.email})` }
        })
        .filter((u): u is CrmUserOption => u !== null)
    },
  })
}

function LinkUserModal({
  employee,
  isAdmin,
  onClose,
  onNotify,
}: {
  employee: FieldSalesEmployee | null
  isAdmin: boolean
  onClose: () => void
  onNotify: Notify
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')
  const debouncedSearch = useDebounce(search, 350)

  const options = useCrmUserOptions(Boolean(employee), isAdmin, debouncedSearch.trim())

  const mutation = useMutation({
    mutationFn: (userId: number) => linkFieldSalesEmployee(employee!.empId, userId),
    onSuccess: () => {
      onNotify(`Linked ${employee?.name ?? 'employee'} to CRM user.`, 'success')
      void queryClient.invalidateQueries({ queryKey: ['field-sales'] })
      onClose()
    },
    onError: (error) => onNotify(errorMessage(error), 'error'),
  })

  const userId = toUserId(selected)

  return (
    <Modal
      open={Boolean(employee)}
      onClose={() => {
        if (!mutation.isPending) onClose()
      }}
      title="Link to CRM user"
      description={employee ? `${employee.name} (Emp ID ${employee.empId})` : undefined}
      size="md"
    >
      <form
        className="space-y-3 p-1"
        onSubmit={(event) => {
          event.preventDefault()
          if (userId && !mutation.isPending) mutation.mutate(userId)
        }}
      >
        <label className="block text-xs font-semibold text-slate-600">
          Search users
          <input
            className={inputClass}
            placeholder="Name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          CRM user
          <select
            className={inputClass}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            disabled={options.isPending}
          >
            <option value="">
              {options.isPending ? 'Loading users...' : options.isError ? 'Could not load users' : 'Select a user'}
            </option>
            {(options.data ?? []).map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          …or enter a CRM user ID
          <input
            className={inputClass}
            inputMode="numeric"
            placeholder="e.g. 42"
            value={selected}
            onChange={(e) => setSelected(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={!userId || mutation.isPending}>
            {mutation.isPending ? 'Linking...' : 'Link user'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CreateUserModal({
  employee,
  onClose,
  onNotify,
}: {
  employee: FieldSalesEmployee | null
  onClose: () => void
  onNotify: Notify
}) {
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const mutation = useMutation({
    mutationFn: () =>
      createFieldSalesUser(employee!.empId, { email: email.trim(), password: password || undefined }),
    onSuccess: (created) => {
      const login = created?.email ?? email.trim()
      if (created?.temporaryPassword) {
        // Shown once so the head can hand it over; the server keeps only the hash.
        window.alert(`Field Sales user created.\n\nLogin: ${login}\nTemporary password: ${created.temporaryPassword}\n\nCopy it now; it will not be shown again.`)
      }
      onNotify(`Created Field Sales user ${login}.`, 'success')
      void queryClient.invalidateQueries({ queryKey: ['field-sales'] })
      onClose()
    },
    onError: (error) => onNotify(errorMessage(error), 'error'),
  })

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  return (
    <Modal
      open={Boolean(employee)}
      onClose={() => {
        if (!mutation.isPending) onClose()
      }}
      title="Create CRM user"
      description={
        employee
          ? `Creates a Field Sales department user for ${employee.name} and links it to Emp ID ${employee.empId}.`
          : undefined
      }
      size="md"
    >
      <form
        className="space-y-3 p-1"
        onSubmit={(event) => {
          event.preventDefault()
          if (validEmail && !mutation.isPending) mutation.mutate()
        }}
      >
        <label className="block text-xs font-semibold text-slate-600">
          Email *
          <input
            className={inputClass}
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          Password (optional)
          <input
            className={inputClass}
            type="password"
            autoComplete="new-password"
            placeholder="Leave blank to let the server generate one"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={!validEmail || mutation.isPending}>
            {mutation.isPending ? 'Creating...' : 'Create user'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function FieldSalesEmployeesTab({ isAdmin, onNotify }: { isAdmin: boolean; onNotify: Notify }) {
  const queryClient = useQueryClient()
  const [linkTarget, setLinkTarget] = useState<FieldSalesEmployee | null>(null)
  const [createTarget, setCreateTarget] = useState<FieldSalesEmployee | null>(null)
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['field-sales', 'employees'],
    queryFn: getFieldSalesEmployees,
    staleTime: 60_000,
  })

  const syncMutation = useMutation({
    mutationFn: () => syncFieldSalesEmployees(7),
    onSuccess: (result) => {
      onNotify(
        `Synced from Lystloc: ${result.fetched} fetched, ${result.created} created, ${result.updated} updated, ${result.autoLinked} auto-linked.`,
        'success',
      )
      void queryClient.invalidateQueries({ queryKey: ['field-sales'] })
    },
    onError: (error) => onNotify(errorMessage(error), 'error'),
  })

  const unlinkMutation = useMutation({
    mutationFn: (empId: string) => unlinkFieldSalesEmployee(empId),
    onSuccess: () => {
      onNotify('Employee unlinked from CRM user.', 'success')
      void queryClient.invalidateQueries({ queryKey: ['field-sales'] })
    },
    onError: (error) => onNotify(errorMessage(error), 'error'),
  })

  const filtered = useMemo(() => {
    const list = query.data ?? []
    const term = search.trim().toLowerCase()
    if (!term) return list
    return list.filter((e) =>
      [e.name, e.empId, e.phone, e.branch, e.crmUserName, e.crmUserEmail]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term)),
    )
  }, [query.data, search])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          className={`${inputClass} max-w-xs`}
          placeholder="Search employees"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          type="button"
          className={btnPrimary}
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
          {syncMutation.isPending ? 'Syncing...' : 'Sync from Lystloc'}
        </button>
      </div>

      {query.isPending ? (
        <SectionLoading message="Loading employees..." />
      ) : query.isError ? (
        <SectionError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : filtered.length === 0 ? (
        <SectionEmpty
          message={
            (query.data ?? []).length === 0
              ? 'No Lystloc employees yet. Use "Sync from Lystloc" to import them.'
              : 'No employees match your search.'
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50">
              <tr>
                <th className={thClass}>Employee</th>
                <th className={thClass}>Phone</th>
                <th className={thClass}>Branch</th>
                <th className={thClass}>Reporting manager</th>
                <th className={thClass}>CRM user</th>
                <th className={thClass}>Last synced</th>
                <th className={thClass}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((employee) => {
                const linked = employee.crmUserId !== null && employee.crmUserId !== undefined
                const unlinking = unlinkMutation.isPending && unlinkMutation.variables === employee.empId
                return (
                  <tr key={employee.empId}>
                    <td className={tdClass}>
                      <div className="font-semibold text-slate-900">{employee.name || '—'}</div>
                      <div className="text-xs text-slate-500">Emp ID {employee.empId}</div>
                    </td>
                    <td className={tdClass}>{employee.phone || '—'}</td>
                    <td className={tdClass}>{employee.branch || '—'}</td>
                    <td className={tdClass}>{employee.reportingManager || '—'}</td>
                    <td className={tdClass}>
                      {linked ? (
                        <div>
                          <div className="font-semibold text-slate-900">{employee.crmUserName || `User #${employee.crmUserId}`}</div>
                          <div className="text-xs text-slate-500">{employee.crmUserEmail || ''}</div>
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-amber-600">Not linked</span>
                      )}
                    </td>
                    <td className={tdClass}>{formatDateTime(employee.lastSyncedAt)}</td>
                    <td className={tdClass}>
                      <div className="flex flex-wrap gap-1.5">
                        {linked ? (
                          <button
                            type="button"
                            className={btnDanger}
                            disabled={unlinkMutation.isPending}
                            onClick={() => {
                              if (window.confirm(`Unlink ${employee.name} from ${employee.crmUserEmail || 'the CRM user'}?`)) {
                                unlinkMutation.mutate(employee.empId)
                              }
                            }}
                          >
                            <Unlink className="h-3.5 w-3.5" />
                            {unlinking ? 'Unlinking...' : 'Unlink'}
                          </button>
                        ) : (
                          <>
                            <button type="button" className={btnSecondary} onClick={() => setLinkTarget(employee)}>
                              <Link2 className="h-3.5 w-3.5" /> Link to CRM user
                            </button>
                            <button type="button" className={btnPrimary} onClick={() => setCreateTarget(employee)}>
                              <UserPlus className="h-3.5 w-3.5" /> Create CRM user
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Keyed by employee so each opening starts with an empty form. */}
      <LinkUserModal key={`link-${linkTarget?.empId ?? ''}`} employee={linkTarget} isAdmin={isAdmin} onClose={() => setLinkTarget(null)} onNotify={onNotify} />
      <CreateUserModal key={`create-${createTarget?.empId ?? ''}`} employee={createTarget} onClose={() => setCreateTarget(null)} onNotify={onNotify} />
    </div>
  )
}
