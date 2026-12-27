import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { fetchSalesTeam, saveTeamMember, type TeamMember } from '../../../api/sales-reports.api'
import { ORG_KEY, fetchOrg } from '../../../api/org.api'
import { DashCard } from '../../../components/dash/Dash'
import { rupees } from '../utils/salesReports'
import { AuditDialog } from './AuditDialog'
import { ReportTable, type Column } from './SalesReportTables'

const INPUT =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500'
const LABEL = 'block text-xs font-semibold text-slate-700'

const leads = (member: TeamMember) => member.head || member.role.sees !== 'OWN'

function MemberForm({ member, team, seesSalary, onClose }: {
  member: TeamMember
  team: TeamMember[]
  seesSalary: boolean
  onClose: () => void
}) {
  const client = useQueryClient()
  const [city, setCity] = useState(member.city ?? '')
  const [role, setRole] = useState(member.role.code ?? '')
  const [reportsTo, setReportsTo] = useState(member.reportsTo ?? '')
  // The admin manages the levels and offices.
  const { data: org } = useQuery({ queryKey: ORG_KEY, queryFn: fetchOrg })
  const levels = org?.levels.filter((level) => level.active || level.code === member.role.code) ?? [member.role]
  const level = levels.find(({ code }) => code === role) ?? member.role
  const offices = [...new Set([...(org?.offices ?? []).filter((office) => office.active).map((office) => office.name), ...(member.city ? [member.city] : [])])]
  const [target, setTarget] = useState(member.target?.toString() ?? '')
  const [salary, setSalary] = useState(member.salary?.toString() ?? '')
  const save = useMutation({
    mutationFn: () =>
      saveTeamMember(member.email, {
        city: city.trim() || null,
        role,
        reportsTo: reportsTo || null,
        target: target ? Number(target) : null,
        salary: seesSalary && salary ? Number(salary) : null,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['sales-reports'] })
      onClose()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  return (
    <AuditDialog title={member.name} subtitle={member.email} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {save.error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {save.error.message || 'Could not save.'}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={LABEL}>
            <span className="mb-1 block">Level</span>
            <select className={INPUT} value={role} onChange={(event) => setRole(event.target.value)}>
              {levels.map(({ code, name }) => <option key={code} value={code!}>{name}</option>)}
            </select>
          </label>
          <label className={LABEL}>
            <span className="mb-1 block">Reports to</span>
            <select className={INPUT} value={reportsTo} onChange={(event) => setReportsTo(event.target.value)}>
              <option value="">Nobody</option>
              {team.filter((other) => other.email !== member.email && (other.head || leads(other) && other.role.order < level.order)).map((other) => (
                <option key={other.email} value={other.email}>
                  {other.name} ({other.head ? 'Department head' : other.role.name})
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            <span className="mb-1 block">Office</span>
            <select className={INPUT} value={city} onChange={(event) => setCity(event.target.value)}>
              <option value="">No office</option>
              {offices.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className={LABEL}>
            <span className="mb-1 block">Target per month (₹)</span>
            <input
              className={INPUT}
              type="number"
              min={0}
              step="any"
              placeholder={level.sees === 'OWN' ? 'No target' : 'Sum of the team'}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </label>
          {seesSalary && (
            <label className={LABEL}>
              <span className="mb-1 block">Salary per month (₹)</span>
              <input className={INPUT} type="number" min={0} step="any" value={salary} onChange={(event) => setSalary(event.target.value)} />
              <span className="mt-1 block font-normal text-slate-500">Only admins see this.</span>
            </label>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {level.sees === 'OWN'
            ? 'Sees only their own leads and target.'
            : level.sees === 'TEAM'
              ? 'Sees the leads and the dashboard of everyone below.'
              : 'Sees the leads and the dashboard of their team and of the lower levels in the same office.'}
        </p>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
            Cancel
          </button>
          <button
            type="submit"
            disabled={save.isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save
          </button>
        </div>
      </form>
    </AuditDialog>
  )
}

/** Who leads whom, with city, target and salary. */
export function SalesTeamPanel({ seesSalary }: { seesSalary: boolean }) {
  const { data, error } = useQuery({ queryKey: ['sales-reports', 'team'], queryFn: fetchSalesTeam })
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<TeamMember | null>(null)
  const term = search.trim().toLowerCase()
  const names = new Map(data?.map((member) => [member.email.toLowerCase(), member.name]))
  const people = (data ?? []).filter((member) =>
    !member.head && [member.name, member.email, member.city].some((text) => text?.toLowerCase().includes(term)))
  const columns: Array<Column<TeamMember>> = [
    { title: 'Name', text: true, strong: true, cell: (member) => <>{member.name}<small>{member.email}</small></> },
    { title: 'Level', text: true, cell: (member) => member.role.name },
    { title: 'Office', text: true, cell: (member) => member.city || '—' },
    {
      title: 'Reports to',
      text: true,
      cell: (member) => (member.reportsTo ? names.get(member.reportsTo.toLowerCase()) ?? member.reportsTo : '—'),
    },
    { title: 'Target per month', cell: (member) => rupees(member.target) },
    ...(seesSalary ? [{ title: 'Salary per month', cell: (member: TeamMember) => rupees(member.salary) }] : []),
    {
      title: '',
      cell: (member) => (
        <button type="button" className="sales-rep__link" aria-label={`Edit ${member.name}`} onClick={() => setEditing(member)}>
          Edit
        </button>
      ),
    },
  ]
  return (
    <DashCard
      title="Team setup"
      aside={
        <input
          type="search"
          aria-label="Search people"
          placeholder="Search name or office"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-52 max-w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
        />
      }
    >
      <ReportTable
        rows={people}
        columns={columns}
        rowKey={(member) => member.email}
        empty={error ? error.message : data ? 'Nobody found.' : 'Loading...'}
      />
      {editing && data && (
        <MemberForm member={editing} team={data} seesSalary={seesSalary} onClose={() => setEditing(null)} />
      )}
    </DashCard>
  )
}
