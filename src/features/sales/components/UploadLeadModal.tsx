import { useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import {
  fetchLeadChoices,
  importAttendance,
  importLeads,
  type AttendanceResult,
  type LeadAssignMode,
  type LeadImportResult,
} from '../../../api/lead-import.api'
import type { AssignableUser } from '../../../api/leads.api'
import { downloadCsv, SAMPLE_LEADS } from '../utils/leadImport'
import { AuditDialog } from './AuditDialog'

interface Props {
  onClose: () => void
  onImported: () => void
  funnelNames: string[]
  leadTypes: string[]
  assignableUsers: AssignableUser[]
}

type Kind = 'leads' | 'attendance'

const INPUT =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500'
const PRIMARY =
  'inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300'
const PLAIN =
  'cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50'
const LINK = 'inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline'
const SHOWN_ROWS = 50

const MODES: Array<{ value: LeadAssignMode; title: string; text: string }> = [
  { value: 'AUTO', title: 'Automatic', text: 'Shared equally by city and lead group' },
  { value: 'AGENT', title: 'One agent', text: 'All leads go to the agent you choose' },
  { value: 'FILE', title: 'As in the file', text: 'Leads without an agent stay unassigned' },
]

const plural = (count: number, word: string) => `${count.toLocaleString('en-IN')} ${word}${count === 1 ? '' : 's'}`

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block font-normal text-slate-500">{hint}</span>}
    </label>
  )
}

function Options({ id, values }: { id: string; values: string[] }) {
  return (
    <datalist id={id}>
      {values.map((value) => <option key={value} value={value} />)}
    </datalist>
  )
}

function Numbers({ items }: { items: Array<{ label: string; value: number }> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl border border-slate-200 px-3 py-2.5">
          <dt className="text-xs text-slate-500">{item.label}</dt>
          <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{item.value.toLocaleString('en-IN')}</dd>
        </div>
      ))}
    </dl>
  )
}

function Rows({ title, head, rows, fileName }: {
  title: string
  head: string[]
  rows: Array<Array<string | number | null | undefined>>
  fileName: string
}) {
  if (rows.length === 0) return null
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h4 className="text-xs font-bold text-slate-900">{title}</h4>
        <button type="button" className={LINK} onClick={() => downloadCsv(fileName, [head, ...rows])}>
          <Download className="h-3.5 w-3.5" /> Download list
        </button>
      </div>
      <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-slate-50 text-left text-slate-500">
            <tr>{head.map((name) => <th key={name} className="px-3 py-2 font-semibold">{name}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {rows.slice(0, SHOWN_ROWS).map((row, index) => (
              <tr key={index}>
                {row.map((value, column) => <td key={column} className="px-3 py-2">{value ?? '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN_ROWS && (
        <p className="mt-1 text-xs text-slate-500">Showing {SHOWN_ROWS} of {rows.length}. Download the list to see all.</p>
      )}
    </section>
  )
}

function LeadsOutcome({ result }: { result: LeadImportResult }) {
  return (
    <>
      <Numbers
        items={[
          { label: result.saved ? 'Added' : 'Ready to add', value: result.ready },
          { label: 'Already there', value: result.duplicates },
          { label: 'Need fixing', value: result.rejected },
          { label: 'Without an agent', value: result.unassigned },
        ]}
      />
      {result.shares.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-bold text-slate-900">Who gets the leads</h4>
          <ul className="max-h-44 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200 text-xs text-slate-700">
            {result.shares.map((share) => (
              <li key={share.agentEmail} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="truncate" title={share.agentEmail}>{share.agentName || share.agentEmail}</span>
                <span className="font-semibold tabular-nums">{share.leads}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result.unassignedReasons.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <h4 className="font-bold">These leads get no agent</h4>
          {result.unassignedReasons.map((item) => (
            <p key={item.reason} className="mt-1">{item.reason}: {plural(item.leads, 'lead')}</p>
          ))}
        </section>
      )}
      <Rows
        title="Rows that are not added"
        head={['Row', 'Name', 'Phone', 'Reason']}
        rows={result.issues.map((issue) => [issue.row, issue.name, issue.phone, issue.reason])}
        fileName="leads-not-added.csv"
      />
    </>
  )
}

function AttendanceOutcome({ result }: { result: AttendanceResult }) {
  return (
    <>
      <Numbers
        items={[
          { label: 'People who attended', value: result.attended },
          { label: result.saved ? 'Leads updated' : 'Leads matched', value: result.leadsUpdated },
          { label: 'Marked not attended', value: result.leadsAbsent },
          { label: 'Not in your leads', value: result.notFound.length },
        ]}
      />
      {result.skippedRows > 0 && (
        <p className="text-xs text-slate-500">
          {plural(result.skippedRows, 'row')} had no email or phone, so nobody could be matched.
        </p>
      )}
      <Rows
        title="Attended, but not in your leads"
        head={['Row', 'Name', 'Email', 'Phone', 'Minutes']}
        rows={result.notFound.map((person) => [person.row, person.name, person.email, person.phone, person.minutes])}
        fileName="attendees-not-in-leads.csv"
      />
    </>
  )
}

/** Checks the file first and shows what would happen; nothing is saved until the second step. */
export function UploadLeadModal({ onClose, onImported, funnelNames, leadTypes, assignableUsers }: Props) {
  const [kind, setKind] = useState<Kind>('leads')
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState<LeadAssignMode>('AUTO')
  const [agentEmail, setAgentEmail] = useState('')
  const [values, setValues] = useState({ leadType: '', funnelType: '', leadPrice: '', leadGroup: '', city: '', webinarMinutes: '' })
  const [leadResult, setLeadResult] = useState<LeadImportResult | null>(null)
  const [attendance, setAttendance] = useState<AttendanceResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const { data: choices } = useQuery({ queryKey: ['lead-import', 'choices'], queryFn: fetchLeadChoices })

  const result = kind === 'leads' ? leadResult : attendance
  const saved = result?.saved ?? false
  const count = kind === 'leads' ? leadResult?.ready ?? 0 : (attendance?.leadsUpdated ?? 0) + (attendance?.leadsAbsent ?? 0)
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => {
    const { value } = event.target
    setValues((current) => ({ ...current, [key]: value }))
  }

  const back = () => {
    setLeadResult(null)
    setAttendance(null)
    setError(null)
  }

  const choose = (chosen?: File) => {
    if (!chosen) return
    if (!/\.(xlsx|xls|csv)$/i.test(chosen.name)) {
      setError('Choose an Excel (.xlsx, .xls) or CSV file.')
      return
    }
    setError(null)
    setFile(chosen)
  }

  const send = async (preview: boolean) => {
    if (!file) return setError('Choose a file first.')
    if (kind === 'leads' && mode === 'AGENT' && !agentEmail) return setError('Choose the agent who gets these leads.')
    setBusy(true)
    setError(null)
    try {
      if (kind === 'leads') {
        const { leadType, funnelType, leadPrice, leadGroup, city } = values
        const agent = mode === 'AGENT' ? agentEmail : undefined
        setLeadResult(
          await importLeads(file, { mode, agentEmail: agent, leadType, funnelType, leadPrice, leadGroup, city }, preview),
        )
      } else {
        setAttendance(
          await importAttendance(file, { funnelType: values.funnelType, webinarMinutes: values.webinarMinutes }, preview),
        )
      }
      if (!preview) onImported()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'The file could not be sent. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    choose(event.dataTransfer.files[0])
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void send(true)
  }

  return (
    <AuditDialog
      title="Import leads"
      subtitle={result ? file?.name : 'The file is checked first. Nothing is saved until you confirm.'}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{error}</p>
      )}

      {result ? (
        <>
          {saved && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              {kind === 'leads' ? `${plural(count, 'lead')} added.` : 'Attendance saved.'}
            </p>
          )}
          {leadResult && kind === 'leads' && <LeadsOutcome result={leadResult} />}
          {attendance && kind === 'attendance' && <AttendanceOutcome result={attendance} />}
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            {saved ? (
              <button type="button" className={PRIMARY} onClick={onClose}>Done</button>
            ) : (
              <>
                <button type="button" className={PLAIN} disabled={busy} onClick={back}>Back</button>
                <button type="button" className={PRIMARY} disabled={busy || count === 0} onClick={() => void send(false)}>
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {busy ? 'Saving…' : kind === 'leads' ? `Add ${plural(count, 'lead')}` : `Update ${plural(count, 'lead')}`}
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div role="group" aria-label="What is in the file" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {([['leads', 'New leads'], ['attendance', 'Webinar attendance']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => {
                  setKind(value)
                  setError(null)
                }}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  kind === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={drop}
              className="flex w-full cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-200 p-6 text-center hover:border-blue-400 hover:bg-slate-50"
            >
              <FileSpreadsheet className="mb-2 h-6 w-6 text-blue-600" />
              <span className="text-sm font-semibold text-slate-800">{file ? file.name : 'Choose a file or drop it here'}</span>
              <span className="mt-0.5 text-xs text-slate-500">.xlsx, .xls or .csv, up to 10,000 rows</span>
            </button>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.xls,.csv"
              aria-label="Lead file"
              className="hidden"
              onChange={(event) => {
                choose(event.target.files?.[0])
                event.target.value = '' // the same file can be chosen again after it is corrected
              }}
            />
            {kind === 'leads' ? (
              <p className="mt-2 text-xs text-slate-500">
                Name and phone are needed; the columns can be in any order.{' '}
                <button type="button" className={LINK} onClick={() => downloadCsv('lead-import-sample.csv', SAMPLE_LEADS)}>
                  Download a sample
                </button>
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Use the participant report from Zoho Meeting. People are matched to leads by email or phone.
              </p>
            )}
          </div>

          {kind === 'leads' ? (
            <>
              <fieldset>
                <legend className="mb-1.5 text-xs font-semibold text-slate-700">Who gets the leads</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {MODES.map((item) => (
                    <label
                      key={item.value}
                      className={`cursor-pointer rounded-xl border px-3 py-2.5 text-xs ${
                        mode === item.value ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-900">
                        <input
                          type="radio"
                          name="lead-assign-mode"
                          checked={mode === item.value}
                          onChange={() => setMode(item.value)}
                        />
                        {item.title}
                      </span>
                      <span className="mt-1 block text-slate-600">{item.text}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {mode === 'AGENT' && (
                <Field label="Agent">
                  <select className={INPUT} value={agentEmail} onChange={(event) => setAgentEmail(event.target.value)}>
                    <option value="">Choose an agent</option>
                    {assignableUsers.map((user) => (
                      <option key={user.email} value={user.email}>{user.username} ({user.email})</option>
                    ))}
                  </select>
                </Field>
              )}
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700">For rows where the file leaves it empty</legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <Field label="Lead type">
                    <input className={INPUT} list="lead-import-types" value={values.leadType} onChange={set('leadType')} />
                  </Field>
                  <Field label="Funnel type">
                    <input className={INPUT} list="lead-import-funnels" value={values.funnelType} onChange={set('funnelType')} />
                  </Field>
                  <Field label="Lead price (₹)" hint="What the lead paid to join, for example 999">
                    <input className={INPUT} inputMode="decimal" value={values.leadPrice} onChange={set('leadPrice')} />
                  </Field>
                  <Field label="Lead group" hint="Empty: the lead price is used as the group">
                    <input className={INPUT} list="lead-import-groups" value={values.leadGroup} onChange={set('leadGroup')} />
                  </Field>
                  <Field label="City">
                    <input className={INPUT} list="lead-import-cities" value={values.city} onChange={set('city')} />
                  </Field>
                </div>
              </fieldset>
            </>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Webinar (funnel type)" hint="Leads of this funnel who are not in the file are marked as not attended">
                <select className={INPUT} value={values.funnelType} onChange={set('funnelType')}>
                  <option value="">All leads</option>
                  {funnelNames.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </Field>
              <Field label="Webinar length (minutes)" hint="Used to work out how much of it each person watched">
                <input className={INPUT} type="number" min={1} max={1440} value={values.webinarMinutes} onChange={set('webinarMinutes')} />
              </Field>
            </div>
          )}
          <Options id="lead-import-types" values={leadTypes} />
          <Options id="lead-import-funnels" values={funnelNames} />
          <Options id="lead-import-groups" values={choices?.leadGroups ?? []} />
          <Options id="lead-import-cities" values={choices?.cities ?? []} />

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" className={PLAIN} disabled={busy} onClick={onClose}>Cancel</button>
            <button type="submit" className={PRIMARY} disabled={!file || busy}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {busy ? 'Checking…' : 'Check file'}
            </button>
          </div>
        </form>
      )}
    </AuditDialog>
  )
}
