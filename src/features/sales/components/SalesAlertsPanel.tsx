import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import {
  fetchAlerts, previewAlerts, saveAlerts, sendTestAlert,
  type AlertBasis, type AlertConfig, type AlertRule,
} from '../../../api/sales-reports.api'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import { DashCard } from '../../../components/dash/Dash'
import { fmt } from '../../../components/dash/format'
import { INPUT, LINK, PLAIN, PRIMARY } from '../utils/formStyles'
import { plural } from '../utils/leadImport'
import { STATUS_LABEL, needsDate } from '../utils/myLeads'
import { ReportTable } from './SalesReportTables'

const BASIS: Record<AlertBasis, string> = {
  LEAD_AGE: 'days since the lead was given',
  IN_STATUS: 'days in the same status',
  CALL_LATE: 'days after the planned call',
}
const OPEN_STATUSES = (Object.keys(STATUS_LABEL) as MyLeadStatus[]).filter((status) => status !== 'DONE' && status !== 'NOT_INTERESTED')
const NEW_RULE: AlertRule = {
  enabled: true, name: '', status: null, basis: 'IN_STATUS', days: 7, toAgent: true, toManager: false, toCityHead: false,
}
const PEOPLE = [
  { key: 'toAgent', label: 'Agent' },
  { key: 'toManager', label: 'Manager and team leader' },
  { key: 'toCityHead', label: 'City head' },
] as const

const hourLabel = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? 'am' : 'pm'}`

function RuleRow({ rule, number, onChange, onRemove }: {
  rule: AlertRule
  number: number
  onChange: (rule: AlertRule) => void
  onRemove: () => void
}) {
  const statuses = rule.basis === 'CALL_LATE' ? OPEN_STATUSES.filter(needsDate) : OPEN_STATUSES
  const field = (label: string) => `Rule ${number}: ${label}`
  return (
    <li className={`space-y-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-700 ${rule.enabled ? '' : 'bg-slate-50'}`}>
      <div className="flex items-center gap-3">
        <input type="checkbox" aria-label={field('on')} checked={rule.enabled} onChange={(event) => onChange({ ...rule, enabled: event.target.checked })} />
        <input
          className={`${INPUT} font-semibold`}
          aria-label={field('name')}
          maxLength={150}
          placeholder="Name of the rule, shown in the email"
          value={rule.name}
          onChange={(event) => onChange({ ...rule, name: event.target.value })}
        />
        <button type="button" className={LINK} aria-label={field('remove')} onClick={onRemove}>Remove</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem_1.4fr]">
        <select
          className={INPUT}
          aria-label={field('status')}
          value={rule.status ?? ''}
          onChange={(event) => onChange({ ...rule, status: (event.target.value || null) as MyLeadStatus | null })}
        >
          <option value="">All open leads</option>
          {statuses.map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
        </select>
        <input
          className={INPUT}
          type="number"
          min={1}
          max={365}
          aria-label={field('days')}
          value={rule.days || ''}
          onChange={(event) => onChange({ ...rule, days: Number(event.target.value) })}
        />
        <select
          className={INPUT}
          aria-label={field('counted')}
          value={rule.basis}
          onChange={(event) => {
            const basis = event.target.value as AlertBasis
            // Only follow-ups and meetings have a planned call.
            onChange({ ...rule, basis, status: basis === 'CALL_LATE' && rule.status && !needsDate(rule.status) ? null : rule.status })
          }}
        >
          {Object.entries(BASIS).map(([id, label]) => <option key={id} value={id}>or more {label}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-semibold">Send to</span>
        {PEOPLE.map(({ key, label }) => (
          <label key={key} className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" aria-label={field(label)} checked={rule[key]} onChange={(event) => onChange({ ...rule, [key]: event.target.checked })} />
            {label}
          </label>
        ))}
        <input
          className={`${INPUT} min-w-52 flex-1`}
          aria-label={field('also send to')}
          placeholder="Also send all of them to (emails)"
          value={rule.extraEmails ?? ''}
          onChange={(event) => onChange({ ...rule, extraEmails: event.target.value })}
        />
      </div>
    </li>
  )
}

function AlertsForm({ saved }: { saved: AlertConfig }) {
  const client = useQueryClient()
  const [enabled, setEnabled] = useState(saved.enabled)
  const [hour, setHour] = useState(saved.hour)
  // The key keeps each row's typing in place when a rule above it is removed.
  const [rows, setRows] = useState(() => saved.rules.map((rule, index) => ({ key: index, rule })))
  const rules = rows.map((row) => row.rule)
  const changed = JSON.stringify([enabled, hour, rules]) !== JSON.stringify([saved.enabled, saved.hour, saved.rules])
  const preview = useMutation({ mutationFn: () => previewAlerts(rules) })
  const test = useMutation({ mutationFn: sendTestAlert })
  const save = useMutation({
    mutationFn: () => saveAlerts({ enabled, hour, rules }),
    onSuccess: (config) => {
      setRows(config.rules.map((rule, index) => ({ key: index, rule })))
      client.setQueryData(['sales-reports', 'alerts'], config)
    },
  })
  const error = save.error ?? preview.error ?? test.error
  const edit = () => {
    save.reset()
    preview.reset()
    test.reset()
  }

  return (
    <>
      <DashCard title="Daily alert email" aside={saved.enabled && <span>Today: {fmt(saved.sentToday)} sent{saved.failedToday > 0 && `, ${fmt(saved.failedToday)} failed`}</span>}>
        <form
          className="space-y-4 text-xs text-slate-700"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
              <input type="checkbox" checked={enabled} onChange={(event) => { edit(); setEnabled(event.target.checked) }} />
              Send alert emails every day
            </label>
            <label className="inline-flex items-center gap-2">
              at
              <select className={INPUT} aria-label="Hour" value={hour} onChange={(event) => { edit(); setHour(Number(event.target.value)) }}>
                {Array.from({ length: 24 }, (_, value) => <option key={value} value={value}>{hourLabel(value)}</option>)}
              </select>
            </label>
          </div>
          <p className="text-slate-500">
            Each person gets one email a day with only their own leads or their team's. Nobody gets an email when no lead is waiting.
            {enabled && !saved.enabled && ' If this hour has already passed, today\'s emails go out within a few minutes of saving.'}
          </p>
          <ul className="space-y-3">
            {rows.map((row, index) => (
              <RuleRow
                key={row.key}
                rule={row.rule}
                number={index + 1}
                onChange={(rule) => { edit(); setRows(rows.map((other) => (other === row ? { ...row, rule } : other))) }}
                onRemove={() => { edit(); setRows(rows.filter((other) => other !== row)) }}
              />
            ))}
          </ul>
          <button
            type="button"
            className={LINK}
            onClick={() => { edit(); setRows([...rows, { key: Math.max(-1, ...rows.map((row) => row.key)) + 1, rule: NEW_RULE }]) }}
          >
            <Plus className="h-3.5 w-3.5" /> Add a rule
          </button>
          {error && <p role="alert" className="text-rose-600">{error.message}</p>}
          {save.isSuccess && !changed && <p role="status" className="text-emerald-700">Saved.</p>}
          {test.isSuccess && <p role="status" className="text-emerald-700">Test email sent to you with {plural(test.data, 'lead')}.</p>}
          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" className={PLAIN} disabled={changed || test.isPending} title={changed ? 'Save first' : undefined} onClick={() => test.mutate()}>
              {test.isPending ? 'Sending…' : 'Send me a test'}
            </button>
            <button type="button" className={PLAIN} disabled={preview.isPending} onClick={() => preview.mutate()}>
              {preview.isPending ? 'Checking…' : 'Who would get it now'}
            </button>
            <button type="submit" className={PRIMARY} disabled={!changed || save.isPending}>
              {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
            </button>
          </div>
        </form>
      </DashCard>
      {preview.data && (
        <DashCard title="Who would get it now" aside={<span>{plural(preview.data.people.length, 'email')}</span>}>
          <p className="sales-rep__note">
            {preview.data.rules.map((item) => `${item.rule}: ${plural(item.leads, 'lead')}`).join(' · ') || 'No rule is on.'}
          </p>
          <ReportTable
            rows={preview.data.people}
            columns={[
              { title: 'Name', text: true, strong: true, cell: (person) => <>{person.name || person.email}<small>{person.email}</small></> },
              { title: 'Leads', cell: (person) => fmt(person.leads) },
            ]}
            rowKey={(person) => person.email}
            empty="Nobody: no lead matches, or the team is not set up yet."
          />
        </DashCard>
      )}
    </>
  )
}

/** Which waiting leads are emailed every day, and to whom. */
export function SalesAlertsPanel() {
  const { data, error } = useQuery({ queryKey: ['sales-reports', 'alerts'], queryFn: fetchAlerts, refetchOnWindowFocus: false })
  if (!data) return <DashCard title="Daily alert email"><p className="dash-empty">{error ? error.message : 'Loading...'}</p></DashCard>
  return <AlertsForm saved={data} />
}
