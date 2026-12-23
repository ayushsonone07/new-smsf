import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { importOldSheet, type LeadAgent, type OldSheetResult } from '../../../api/lead-import.api'
import { INPUT, PLAIN, PRIMARY } from '../utils/formStyles'
import { plural } from '../utils/leadImport'
import { rupees } from '../utils/salesReports'
import { AuditDialog } from './AuditDialog'
import { Field, Numbers, Rows } from './ImportParts'

/** The first time somebody is not found, their choice is empty: open leads then wait without an agent. */
function AgentChoices({ result, agents, chosen, onChoose }: {
  result: OldSheetResult
  agents: LeadAgent[]
  chosen: Record<string, string>
  onChoose: (name: string, email: string) => void
}) {
  const open = result.agents.filter((agent) => !agent.email || chosen[agent.name] !== undefined)
  const found = result.agents.length - open.length
  return (
    <section>
      <h4 className="mb-1 text-xs font-bold text-slate-900">Agents</h4>
      <p className="mb-2 text-xs text-slate-500">
        {found > 0 && `${plural(found, 'agent')} found by name. `}
        {open.length > 0 && 'These names are not in TaskCRM. Choose who takes their leads. Left empty, open leads get no agent, and closed leads keep the old name in the reports.'}
      </p>
      {open.length > 0 && (
        <ul className="max-h-60 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200 text-xs text-slate-700">
          {open.map((agent) => (
            <li key={agent.name} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                <b className="text-slate-900">{agent.name}</b>
                <span className="block text-slate-500">{agent.open} open, {agent.sales} won, {agent.leads} in all</span>
              </span>
              <select
                className={`${INPUT} sm:w-60`}
                aria-label={`Who takes the leads of ${agent.name}`}
                value={chosen[agent.name] ?? ''}
                onChange={(event) => onChoose(agent.name, event.target.value)}
              >
                <option value="">Nobody</option>
                {agents.map((choice) => <option key={choice.email} value={choice.email}>{choice.name || choice.email} ({choice.email})</option>)}
              </select>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Checks the sheet first. The same sheet can be sent again: leads changed in TaskCRM are left alone. */
export function OldSheetModal({ agents, onClose }: { agents: LeadAgent[]; onClose: () => void }) {
  const client = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [funnelType, setFunnelType] = useState('Google Sheet')
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [result, setResult] = useState<OldSheetResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (preview: boolean) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const picked = Object.fromEntries(Object.entries(chosen).filter(([, email]) => email))
      setResult(await importOldSheet(file, { funnelType, agents: picked }, preview))
      if (!preview) void client.invalidateQueries()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'The file could not be sent. Try again.')
    } finally {
      setBusy(false)
    }
  }
  const changes = (result?.added ?? 0) + (result?.updated ?? 0)

  return (
    <AuditDialog
      title="Import the old Google Sheet"
      subtitle={result ? file?.name : 'The file is checked first. Nothing is saved until you confirm.'}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{error}</p>}
      {result ? (
        <>
          {result.saved && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              {plural(result.added, 'lead')} added, {result.updated.toLocaleString('en-IN')} updated.
            </p>
          )}
          <Numbers
            items={[
              { label: result.saved ? 'Added' : 'New', value: result.added },
              { label: result.saved ? 'Updated' : 'To update', value: result.updated },
              { label: 'Already in TaskCRM', value: result.alreadyThere },
              { label: 'Need fixing', value: result.rejected },
            ]}
          />
          <p className="text-xs text-slate-600">
            The file has <b>{plural(result.sales, 'sale')}</b> worth <b>{rupees(result.revenue)}</b>. Compare this with the sheet.
            {result.same > 0 && ` ${plural(result.same, 'lead')} did not change.`}
            {result.changedHere > 0 && ` ${plural(result.changedHere, 'lead')} changed in TaskCRM and will stay as they are.`}
          </p>
          {!result.saved && (
            <AgentChoices result={result} agents={agents} chosen={chosen} onChoose={(name, email) => setChosen({ ...chosen, [name]: email })} />
          )}
          <Rows
            title="Rows that are not taken"
            head={['Row', 'Name', 'Phone', 'Reason']}
            rows={result.issues.map((issue) => [issue.row, issue.name, issue.phone, issue.reason])}
            fileName="sheet-leads-not-taken.csv"
          />
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            {result.saved ? (
              <button type="button" className={PRIMARY} onClick={onClose}>Done</button>
            ) : (
              <>
                <button type="button" className={PLAIN} disabled={busy} onClick={() => setResult(null)}>Back</button>
                <button type="button" className={PRIMARY} disabled={busy || changes === 0} onClick={() => void send(false)}>
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {busy ? 'Saving…' : `Import ${plural(changes, 'lead')}`}
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void send(true)
          }}
        >
          <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-700">
            <li>In the Google Sheet open the tab <b>Master_Leads_DB</b>.</li>
            <li>Choose File, Download, <b>Comma-separated values (.csv)</b>.</li>
            <li>Choose that file here.</li>
          </ol>
          <Field label="File">
            <input className={INPUT} type="file" accept=".csv,.xlsx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </Field>
          <Field label="Funnel type" hint="Written on every lead, so you can find them later">
            <input className={INPUT} maxLength={255} value={funnelType} onChange={(event) => setFunnelType(event.target.value)} />
          </Field>
          <p className="text-xs text-slate-500">
            You can import again while the sheet is still in use: leads are updated until someone changes them in TaskCRM.
            An open lead with a next follow-up date comes in as Follow-up. Won leads are not registered as customers.
          </p>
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
