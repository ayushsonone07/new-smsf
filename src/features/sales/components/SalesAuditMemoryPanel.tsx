import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, Loader2, Mail, Pencil, Plus, Save } from 'lucide-react'
import {
  backfillRecentCalls,
  fetchAuditMemory,
  fetchAuditSettings,
  fetchCallIntelligence,
  saveAuditMemory,
  saveAuditSettings,
  saveCallIntelligence,
  sendTodayReport,
  type CallIntelligenceConfig,
  type SalesAuditMemory,
  type SalesAuditMemoryInput,
  type SalesAuditSettings,
  type Severity,
} from '../../../api/sales-audit.api'
import { AuditDialog } from './AuditDialog'

const FIELD =
  'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500'
const PRIMARY =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50'

const EMPTY: Record<SalesAuditMemory['kind'], SalesAuditMemoryInput> = {
  RULE: { kind: 'RULE', title: '', content: '', severity: 'HIGH', active: true },
  KNOWLEDGE: { kind: 'KNOWLEDGE', title: '', content: '', severity: 'MEDIUM', active: true },
}

const toInput = ({ kind, title, content, severity, active }: SalesAuditMemory): SalesAuditMemoryInput => ({
  kind,
  title,
  content,
  severity,
  active,
})

function MemoryEditor({
  initial,
  id,
  onClose,
}: {
  initial: SalesAuditMemoryInput
  id?: number
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(initial)
  const isRule = form.kind === 'RULE'
  const save = useMutation({
    mutationFn: () => saveAuditMemory(form, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sales-audit', 'memory'] })
      onClose()
    },
  })

  return (
    <AuditDialog title={`${id === undefined ? 'Add' : 'Edit'} ${isRule ? 'rule' : 'knowledge'}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
        className="space-y-3 text-xs font-semibold text-slate-700"
      >
        <label className="block">
          Title
          <input
            required
            maxLength={200}
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            placeholder={isRule ? 'Example: Ask for the customer’s city' : 'Example: Package prices'}
            className={FIELD}
          />
        </label>
        <label className="block">
          {isRule ? 'What must the agent do?' : 'What should the AI know?'}
          <textarea
            required
            maxLength={20_000}
            rows={isRule ? 4 : 10}
            value={form.content}
            onChange={(event) => setForm({ ...form, content: event.target.value })}
            className={FIELD}
          />
        </label>
        {isRule && (
          <label className="block">
            How important is it for the score?
            <select
              value={form.severity}
              onChange={(event) => setForm({ ...form, severity: event.target.value as Severity })}
              className={FIELD}
            >
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </label>
        )}
        {save.error && <p role="alert" className="font-normal text-rose-600">{(save.error as Error).message}</p>}
        <button type="submit" disabled={save.isPending} className={PRIMARY}>
          {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
        </button>
      </form>
    </AuditDialog>
  )
}

function MemoryList({
  kind,
  title,
  hint,
  items,
}: {
  kind: SalesAuditMemory['kind']
  title: string
  hint: string
  items: SalesAuditMemory[]
}) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<{ id?: number; form: SalesAuditMemoryInput } | null>(null)
  const toggle = useMutation({
    mutationFn: (item: SalesAuditMemory) =>
      saveAuditMemory({ ...toInput(item), active: !item.active }, item.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sales-audit', 'memory'] }),
  })

  return (
    <section className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
        </div>
        <button type="button" onClick={() => setEditing({ form: EMPTY[kind] })} className={PRIMARY}>
          <Plus className="h-3.5 w-3.5" /> Add {kind === 'RULE' ? 'rule' : 'knowledge'}
        </button>
      </div>
      {toggle.error && (
        <p role="alert" className="px-4 pt-3 text-xs text-rose-600">{(toggle.error as Error).message}</p>
      )}
      {items.length === 0 && <p className="p-4 text-xs text-slate-500">Nothing added yet.</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((item) => (
          <li key={item.id} className={`flex items-start justify-between gap-4 p-4 ${item.active ? '' : 'bg-slate-50'}`}>
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-slate-900">
                {item.title}
                {kind === 'RULE' && (
                  <span className="ml-2 font-normal text-slate-500">
                    {item.severity.charAt(0) + item.severity.slice(1).toLowerCase()} importance
                  </span>
                )}
                {!item.active && <span className="ml-2 font-normal text-slate-500">Off</span>}
              </p>
              <p className="mt-1 line-clamp-3 whitespace-pre-line text-slate-600">{item.content}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setEditing({ id: item.id, form: toInput(item) })}
                aria-label={`Edit ${item.title}`}
                className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={toggle.isPending}
                onClick={() => toggle.mutate(item)}
                className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                {item.active ? 'Turn off' : 'Turn on'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editing && <MemoryEditor initial={editing.form} id={editing.id} onClose={() => setEditing(null)} />}
    </section>
  )
}

function EmailSettings({ initial }: { initial: SalesAuditSettings }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    founderEmails: initial.founderEmails ?? '',
    repeatLimit: String(initial.repeatLimit),
    windowDays: String(initial.windowDays),
    repeatDays: String(initial.repeatDays),
    leadMistakeLimit: String(initial.leadMistakeLimit),
    coachingEnabled: initial.coachingEnabled,
    coachingHour: initial.coachingHour,
  })
  const save = useMutation({
    mutationFn: () =>
      saveAuditSettings({
        founderEmails: form.founderEmails,
        repeatLimit: Number(form.repeatLimit),
        windowDays: Number(form.windowDays),
        repeatDays: Number(form.repeatDays),
        leadMistakeLimit: Number(form.leadMistakeLimit),
        coachingEnabled: form.coachingEnabled,
        coachingHour: form.coachingHour,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sales-audit', 'settings'] }),
  })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
      className="rounded-2xl border border-slate-200 bg-white p-4"
    >
      <h3 className="text-sm font-bold text-slate-900">Mistake email</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        The founder and the agent’s manager get an email when one lead’s call and meeting together have more mistakes
        than the limit, or when an agent makes the same mistake on that many days or that many times. The agent sees it too.
      </p>
      <div className="mt-3 grid gap-3 text-xs font-semibold text-slate-700 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr] lg:items-end">
        <label>
          Founder email
          <input
            value={form.founderEmails}
            maxLength={500}
            onChange={(event) => setForm({ ...form, founderEmails: event.target.value })}
            placeholder="Separate more than one with a comma"
            className={FIELD}
          />
        </label>
        <label>
          Mistakes on one lead, more than
          <input
            type="number"
            min={1}
            max={40}
            required
            value={form.leadMistakeLimit}
            onChange={(event) => setForm({ ...form, leadMistakeLimit: event.target.value })}
            className={FIELD}
          />
        </label>
        <label>
          Same mistake, days
          <input
            type="number"
            min={2}
            max={30}
            required
            value={form.repeatDays}
            onChange={(event) => setForm({ ...form, repeatDays: event.target.value })}
            className={FIELD}
          />
        </label>
        <label>
          Same mistake, times
          <input
            type="number"
            min={2}
            max={20}
            required
            value={form.repeatLimit}
            onChange={(event) => setForm({ ...form, repeatLimit: event.target.value })}
            className={FIELD}
          />
        </label>
        <label>
          Within days
          <input
            type="number"
            min={1}
            max={365}
            required
            value={form.windowDays}
            onChange={(event) => setForm({ ...form, windowDays: event.target.value })}
            className={FIELD}
          />
        </label>
      </div>
      {!initial.founderEmails && (
        <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
          No founder email is set, so only the manager gets the email.
        </p>
      )}

      <h3 className="mt-5 border-t border-slate-100 pt-4 text-sm font-bold text-slate-900">Daily coaching email</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Each agent gets one email a day about their own checked calls: the score, the mistakes to work on and what to
        say instead. No checked calls, no email.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-semibold text-slate-700">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={form.coachingEnabled}
            onChange={(event) => setForm({ ...form, coachingEnabled: event.target.checked })}
            className="h-4 w-4"
          />
          Send it every day
        </label>
        <label className="flex items-center gap-2">
          After
          <select
            value={form.coachingHour}
            onChange={(event) => setForm({ ...form, coachingHour: Number(event.target.value) })}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-normal text-slate-800"
          >
            {Array.from({ length: 24 }, (_, hour) => (
              <option key={hour} value={hour}>{`${hour % 12 || 12}:00 ${hour < 12 ? 'am' : 'pm'}`}</option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" disabled={save.isPending} className={`${PRIMARY} mt-4`}>Save</button>
      {save.error && <p role="alert" className="mt-2 text-xs text-rose-600">{(save.error as Error).message}</p>}
      {save.isSuccess && <p role="status" className="mt-2 text-xs text-emerald-700">Saved.</p>}
    </form>
  )
}

/** Super admin only: Call Intelligence prompt, dispositions, backfill & report triggers. */
function CallIntelligenceCard({ initial }: { initial: CallIntelligenceConfig }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(initial)
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => saveCallIntelligence(form),
    onSuccess: (saved) => {
      setForm(saved)
      setActionMsg(null)
      void queryClient.invalidateQueries({ queryKey: ['sales-audit', 'intelligence'] })
    },
  })

  const backfill = useMutation({
    mutationFn: () => backfillRecentCalls(),
    onSuccess: (res) =>
      setActionMsg(res.queued > 0 ? `Queued ${res.queued} recording(s) for re-check.` : 'No failed recordings to backfill.'),
  })

  const sendReport = useMutation({
    mutationFn: () => sendTodayReport(),
    onSuccess: (res) =>
      setActionMsg(res.sent > 0 ? `Triggered daily report for ${res.sent} agent(s).` : 'No pending daily reports to send today.'),
  })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Call Intelligence (AI)</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Configure allowed call dispositions, custom judging prompt, backfill failed recordings, or send today&apos;s coaching report.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3 text-xs font-semibold text-slate-700">
        <label className="block">
          Dispositions (comma-separated)
          <input
            value={form.dispositions}
            onChange={(event) => setForm({ ...form, dispositions: event.target.value })}
            placeholder="FOLLOW_UP,NOT_INTERESTED,CLOSED_WON,INTERESTED,NO_ANSWER"
            className={FIELD}
          />
        </label>
        <label className="block">
          Analysis prompt — how the AI should judge a conversation (optional override)
          <textarea
            rows={4}
            value={form.analysisPrompt}
            onChange={(event) => setForm({ ...form, analysisPrompt: event.target.value })}
            placeholder="Leave blank to use the default sales QA coach prompt, or enter custom instructions (e.g. Hindi/Hinglish focus, pitch, objection handling, closing)..."
            className={FIELD}
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={save.isPending} className={PRIMARY}>
          <Save className="h-3.5 w-3.5" />
          {save.isPending ? 'Saving...' : 'Save Call Intelligence'}
        </button>
        <button
          type="button"
          disabled={backfill.isPending}
          onClick={() => backfill.mutate()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <History className="h-3.5 w-3.5" />
          {backfill.isPending ? 'Backfilling...' : 'Backfill recent calls'}
        </button>
        <button
          type="button"
          disabled={sendReport.isPending}
          onClick={() => sendReport.mutate()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Mail className="h-3.5 w-3.5" />
          {sendReport.isPending ? 'Sending...' : "Send today's report"}
        </button>
      </div>

      {(save.error || backfill.error || sendReport.error) && (
        <p role="alert" className="mt-2 text-xs text-rose-600">
          {((save.error || backfill.error || sendReport.error) as Error).message}
        </p>
      )}
      {save.isSuccess && !actionMsg && <p role="status" className="mt-2 text-xs text-emerald-700">Call Intelligence saved.</p>}
      {actionMsg && <p role="status" className="mt-2 text-xs text-emerald-700">{actionMsg}</p>}
    </form>
  )
}

/** Super admin only: what the AI knows, what it scores, and who is told about repeated mistakes. */
export function SalesAuditMemoryPanel() {
  const memory = useQuery({ queryKey: ['sales-audit', 'memory'], queryFn: fetchAuditMemory })
  const settings = useQuery({ queryKey: ['sales-audit', 'settings'], queryFn: fetchAuditSettings })
  const intelligence = useQuery({ queryKey: ['sales-audit', 'intelligence'], queryFn: fetchCallIntelligence })
  const error = memory.error || settings.error || intelligence.error

  if (error) return <p role="alert" className="text-xs text-rose-600">{(error as Error).message}</p>
  if (!memory.data || !settings.data || !intelligence.data) {
    return (
      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
      </p>
    )
  }
  return (
    <div className="space-y-4">
      <CallIntelligenceCard initial={intelligence.data} />
      <EmailSettings initial={settings.data} />
      <MemoryList
        kind="KNOWLEDGE"
        title="Knowledge"
        hint="Facts the AI needs: company, packages, prices, offers, common questions. It checks how much of this the customer was told."
        items={memory.data.filter((item) => item.kind === 'KNOWLEDGE')}
      />
      <MemoryList
        kind="RULE"
        title="Rules"
        hint="Every call and meeting is scored on each of these. A rule the agent breaks is a mistake."
        items={memory.data.filter((item) => item.kind === 'RULE')}
      />
    </div>
  )
}
