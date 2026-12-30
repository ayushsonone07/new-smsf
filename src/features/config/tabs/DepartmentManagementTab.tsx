import { useState, useEffect } from 'react'
import {
  Building2,
  Search,
  RefreshCw,
} from 'lucide-react'
import {
  getServiceCompletionMethods,
  updateServiceCompletionMethod,
} from '../../../api/config.api'
import { departmentName, useDepartmentTypes } from '../../../api/department-types.api'
import { LoadFailed, NextSteps } from './TabState'

interface DepartmentManagementTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
}

export function DepartmentManagementTab({ onNotify }: DepartmentManagementTabProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [completionConfigs, setCompletionConfigs] = useState<Record<string, boolean>>({})
  const departments = useDepartmentTypes()
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [savingKey, setSavingKey] = useState<string | null>(null)

  const loadConfigs = async () => {
    setLoading(true)
    try {
      const data = await getServiceCompletionMethods()
      const saved = Object.entries(data).filter(([, config]) => config?.iSendEmail != null)
      setCompletionConfigs(Object.fromEntries(saved.map(([dept, config]) => [dept, !!config.iSendEmail])))
      setFailed(false)
    } catch {
      setFailed(true)
      onNotify('Failed to load department configurations', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfigs()
  }, [])

  const handleToggleCompletion = async (dept: string) => {
    const current = !!completionConfigs[dept]
    const nextVal = !current
    setSavingKey(dept)
    try {
      await updateServiceCompletionMethod(dept, nextVal)
      setCompletionConfigs((prev) => ({ ...prev, [dept]: nextVal }))
      onNotify(`Service completion email for ${dept.replace(/_/g, ' ')} ${nextVal ? 'enabled' : 'disabled'}`, 'success')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update department config'
      onNotify(msg, 'error')
    } finally {
      setSavingKey(null)
    }
  }

  const reload = () => {
    void loadConfigs()
    void departments.refetch()
  }

  const deptList = departments.data ?? []
  const filteredDepts = deptList.filter((d) =>
    d.toLowerCase().includes(searchTerm.toLowerCase().replace(/\s+/g, '_')),
  )

  return (
    <div className="w-full space-y-6">
      {/* Analytics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Departments</span>
          <div className="mt-1 text-2xl font-bold text-slate-900">{deptList.length}</div>
          <span className="text-[11px] text-slate-500">Configured policies</span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Showing</span>
          <div className="mt-1 text-2xl font-bold text-blue-600">{filteredDepts.length}</div>
          <span className="text-[11px] text-slate-500">Matching search</span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Completion Mail ON</span>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {deptList.filter((d) => completionConfigs[d]).length}
          </div>
          <span className="text-[11px] text-slate-500">Auto-notify active</span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Completion Mail OFF</span>
          <div className="mt-1 text-2xl font-bold text-amber-600">
            {deptList.filter((d) => !completionConfigs[d]).length}
          </div>
          <span className="text-[11px] text-slate-500">Notifications paused</span>
        </div>
      </div>

      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Department Configuration Policies</h3>
            <p className="text-xs text-slate-500">
              Which departments want a mail to the customer when a service is completed
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search departments..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={reload}
            aria-label="Reload"
            disabled={loading}
            className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        The choice is saved here, but the system does not send a completion mail from it yet.
      </p>

      {/* Department Cards Grid */}
      {loading || departments.isPending ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-600 font-medium">Loading department settings...</p>
        </div>
      ) : failed || departments.isError ? (
        <LoadFailed what="The departments" onRetry={reload} />
      ) : departments.data.length === 0 ? (
        <NextSteps
          title="Waiting for departments"
          note="No department has people or a service in the database yet."
          steps={['Add a department and its people in Department.', 'Come back here and choose which departments send a mail.']}
        />
      ) : filteredDepts.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">No department matches this search.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filteredDepts.map((dept) => {
            const isSaving = savingKey === dept
            const saved = completionConfigs[dept]
            const active = !!saved

            return (
              <li
                key={dept}
                className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`shrink-0 rounded-lg p-2 ${
                      active ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Building2 size={18} />
                  </span>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-bold text-slate-900">{departmentName(dept)}</h4>
                    <span
                      className={`text-xs block mt-0.5 ${
                        saved === undefined
                          ? 'text-slate-400'
                          : active
                            ? 'font-medium text-emerald-600'
                            : 'text-slate-500'
                      }`}
                    >
                      {saved === undefined ? 'Not set yet' : active ? 'Completion mail is On' : 'Completion mail is Off'}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`hidden sm:inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      saved === undefined
                        ? 'bg-slate-100 text-slate-500'
                        : active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {saved === undefined ? 'Not set' : active ? 'On' : 'Off'}
                  </span>
                  <button
                    type="button"
                    disabled={isSaving}
                    role="switch"
                    aria-checked={active}
                    aria-label={`Completion mail for ${departmentName(dept)}`}
                    onClick={() => void handleToggleCompletion(dept)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      active ? 'bg-blue-600' : 'bg-slate-200'
                    } disabled:opacity-50`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        active ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
