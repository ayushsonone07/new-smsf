import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  fetchLeadAgents,
  fetchLeadChoices,
  fetchLeadImports,
  saveLeadAgent,
  type LeadAgent,
} from '../../../api/lead-import.api'
import { uniqueNames, useCrmLists } from '../utils/crmLists'
import { INPUT, PRIMARY } from '../utils/formStyles'
import { splitList } from '../utils/leadImport'
import { formatAuditTime } from '../utils/salesAudit'
import { AuditDialog } from './AuditDialog'
import { OldSheetModal } from './OldSheetModal'
import { TablePagination } from '../../../components/ui/TablePagination'

const TH = 'px-4 py-2.5 text-left text-xs font-semibold text-slate-500'
const TD = 'px-4 py-3 text-xs text-slate-700'
const KIND = { LEADS: 'New leads', ATTENDANCE: 'Attendance', OLD_SHEET: 'Old Google Sheet' }

/** A text box for several values, with the ones already used on leads as buttons under it. */
function ListField({ label, hint, value, known, onChange }: {
  label: string
  hint: string
  value: string
  known: string[]
  onChange: (value: string) => void
}) {
  const chosen = splitList(value)
  const has = (item: string) => chosen.some((part) => part.toLowerCase() === item.toLowerCase())
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-700">
        <span className="mb-1 block">{label}</span>
        <input className={INPUT} value={value} onChange={(event) => onChange(event.target.value)} />
        <span className="mt-1 block font-normal text-slate-500">{hint}</span>
      </label>
      {known.length > 0 && (
        <div className="mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
          {known.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={has(item)}
              onClick={() =>
                onChange(
                  (has(item)
                    ? chosen.filter((part) => part.toLowerCase() !== item.toLowerCase())
                    : [...chosen, item]
                  ).join(', '),
                )
              }
              className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${
                has(item) ? 'border-blue-500 bg-blue-50 font-semibold text-blue-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AgentForm({ agent, onClose }: { agent: LeadAgent; onClose: () => void }) {
  const client = useQueryClient()
  const { data: choices } = useQuery({ queryKey: ['lead-import', 'choices'], queryFn: fetchLeadChoices })
  const lists = useCrmLists()
  const [autoAssign, setAutoAssign] = useState(agent.autoAssign)
  const [cities, setCities] = useState(agent.cities.join(', '))
  const [groups, setGroups] = useState(agent.leadGroups.join(', '))
  const [limit, setLimit] = useState(agent.dailyLimit ? String(agent.dailyLimit) : '')
  const save = useMutation({
    mutationFn: () =>
      saveLeadAgent(agent.email, {
        autoAssign,
        cities: splitList(cities),
        leadGroups: splitList(groups),
        dailyLimit: limit ? Number(limit) : null,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['lead-import', 'agents'] })
      onClose()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  return (
    <AuditDialog title={agent.name || agent.email} subtitle={agent.email} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {save.error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {save.error.message || 'Could not save.'}
          </p>
        )}
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
          <input type="checkbox" checked={autoAssign} onChange={(event) => setAutoAssign(event.target.checked)} />
          Gets leads automatically
        </label>
        <ListField
          label="Cities"
          hint="Separate with commas. Empty: any city no other agent covers."
          value={cities}
          known={choices?.cities ?? []}
          onChange={setCities}
        />
        <ListField
          label="Lead groups"
          hint="For example 999, 299. Empty: every group."
          value={groups}
          known={uniqueNames([...lists.filters.groups, ...(choices?.leadGroups ?? [])])}
          onChange={setGroups}
        />
        <label className="block text-xs font-semibold text-slate-700">
          <span className="mb-1 block">Most leads in one day</span>
          <input
            className={INPUT}
            type="number"
            min={1}
            max={1000}
            placeholder="No limit"
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
          />
        </label>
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

function RecentImports() {
  const { data } = useQuery({ queryKey: ['lead-import', 'history'], queryFn: fetchLeadImports })
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  if (!data?.length) return null
  const totalPages = Math.max(1, Math.ceil(data.length / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const pagedImports = data.slice(safePage * pageSize, (safePage + 1) * pageSize)
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <h2 className="border-b border-slate-100 p-4 text-sm font-bold text-slate-900">Recent imports</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead>
            <tr className="border-b border-slate-100">
              {['File', 'What', 'By', 'When', 'Rows', 'Saved', 'Already there', 'Not used', 'No agent'].map((name) => (
                <th key={name} className={TH}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pagedImports.map((item) => (
              <tr key={item.id}>
                <td className={`${TD} max-w-[220px] truncate`} title={item.fileName ?? ''}>{item.fileName || '—'}</td>
                <td className={TD}>{KIND[item.kind]}</td>
                <td className={TD}>{item.uploadedBy}</td>
                <td className={TD}>{formatAuditTime(item.createdAt)}</td>
                {[item.totalRows, item.savedRows, item.duplicateRows, item.rejectedRows, item.unassignedRows].map((value, index) => (
                  <td key={index} className={`${TD} tabular-nums`}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.length > pageSize && (
        <TablePagination
          page={safePage}
          pageSize={pageSize}
          totalResults={data.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(0) }}
          pageSizeOptions={[10, 20, 50]}
        />
      )}
    </section>
  )
}

/** Admins and heads: which agent gets which leads automatically, and what was imported. */
export function LeadAgentsView() {
  const { data, isLoading, error } = useQuery({ queryKey: ['lead-import', 'agents'], queryFn: fetchLeadAgents })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [editing, setEditing] = useState<LeadAgent | null>(null)
  const [oldSheet, setOldSheet] = useState(false)
  const term = search.trim().toLowerCase()
  const agents = (data ?? []).filter((agent) =>
    [agent.name, agent.email, ...agent.cities, ...agent.leadGroups].some((text) => text?.toLowerCase().includes(term)),
  )
  const totalPages = Math.max(1, Math.ceil(agents.length / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const pagedAgents = agents.slice(safePage * pageSize, (safePage + 1) * pageSize)
  const active = data?.filter((agent) => agent.autoAssign).length ?? 0

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Old Google Sheet</h2>
          <p className="mt-0.5 text-xs text-slate-500">Bring the sheet's leads over with their dates, status and sales.</p>
        </div>
        <button type="button" className={PRIMARY} onClick={() => setOldSheet(true)}>Import the sheet</button>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Automatic leads</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {active === 0 ? 'No agent is turned on yet.' : `${active} of ${data?.length} agents get leads automatically.`}
            </p>
          </div>
          <input
            type="search"
            aria-label="Search agents"
            placeholder="Search name, city or group"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(0)
            }}
            className="w-64 max-w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
          />
        </div>
        {agents.length === 0 ? (
          <p className="p-6 text-xs text-slate-500" role={error ? 'alert' : undefined}>
            {isLoading ? 'Loading...' : error ? error.message || 'Could not load.' : 'No agents found.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Agent', 'Automatic', 'Cities', 'Lead groups', 'Leads today', ''].map((name) => (
                    <th key={name} className={TH}>{name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedAgents.map((agent) => (
                  <tr key={agent.email}>
                    <td className={TD}>
                      <span className="block font-semibold text-slate-900">{agent.name || agent.email}</span>
                      <span className="block text-slate-500">{agent.email}</span>
                    </td>
                    <td className={TD}>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${
                          agent.autoAssign && agent.available ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {!agent.autoAssign ? 'Off' : agent.available ? 'On' : 'On, absent today'}
                      </span>
                    </td>
                    <td className={TD}>{agent.cities.join(', ') || 'Any'}</td>
                    <td className={TD}>{agent.leadGroups.join(', ') || 'All'}</td>
                    <td className={`${TD} tabular-nums`}>
                      {agent.leadsToday}{agent.dailyLimit ? ` of ${agent.dailyLimit}` : ''}
                    </td>
                    <td className={`${TD} sticky right-0 bg-white text-right`}>
                      <button
                        type="button"
                        onClick={() => setEditing(agent)}
                        aria-label={`Edit ${agent.name || agent.email}`}
                        className="cursor-pointer font-semibold text-blue-600 hover:underline"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {agents.length > 0 && (
          <TablePagination
            page={safePage}
            pageSize={pageSize}
            totalResults={agents.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(0)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
          />
        )}
      </section>
      <RecentImports />
      {oldSheet && <OldSheetModal agents={data ?? []} onClose={() => setOldSheet(false)} />}
      {editing && <AgentForm agent={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
