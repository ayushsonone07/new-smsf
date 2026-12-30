import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  fetchDailyReport, fetchDailyReportPreview, saveDailyReport, sendDailyReportToMe, type DailyReportConfig,
} from '../../../api/daily-report.api'
import { departmentName } from '../teamTree'
import { CHECK, INPUT, PLAIN, PRIMARY } from './limitStyles'
import { RoundCheck } from './RoundCheck'
import { LoadFailed } from './TabState'

type Notify = (msg: string, type?: 'success' | 'error') => void

const KEY = ['daily-report']
const CARD = 'rounded-2xl border border-slate-200 bg-white shadow-sm'
const HEAD = 'text-xs font-semibold text-slate-800'
const split = (text: string) => text.split(/[\s,;]+/).filter(Boolean)
const isoDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
const yesterday = () => {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  return isoDay(date)
}

interface ReportPair {
  key: string
  value: string
  details?: Array<{ key: string; value: string }>
}

interface ReportSection {
  title: string
  pairs: ReportPair[]
}

const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text)

const splitTopLevel = (text: string) => {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '(') depth += 1
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if (ch === ',' && depth === 0 && text[i + 1] === ' ' && /[A-Za-z]/.test(text[i + 2] ?? '')) {
      parts.push(text.slice(start, i).trim())
      start = i + 2
      i += 1
    }
  }
  const rest = text.slice(start).trim()
  if (rest) parts.push(rest)
  return parts
}

const parsePair = (raw: string): ReportPair | null => {
  const detailMatch = /^([^(]+?)\s*\(([^)]+)\)$/.exec(raw.trim())
  const main = detailMatch ? detailMatch[1].trim() : raw.trim()
  const valueMatch = /^(.+?)\s+((?:Rs\s*)?[\d,]+(?:\.\d+)?)$/.exec(main)
  if (!valueMatch) return null
  const details = detailMatch
    ? splitTopLevel(detailMatch[2])
        .map((item) => {
          const inner = /^(.+?)\s+((?:Rs\s*)?[\d,]+(?:\.\d+)?)$/.exec(item)
          return inner ? { key: capitalize(inner[1].trim()), value: inner[2].trim() } : null
        })
        .filter((item): item is { key: string; value: string } => item !== null)
    : undefined
  return {
    key: capitalize(valueMatch[1].trim()),
    value: valueMatch[2].trim(),
    ...(details && details.length > 0 ? { details } : {}),
  }
}

/** Parse the single-line WhatsApp summary into titled key–value sections. */
function parseWhatsAppLine(line: string): ReportSection[] | null {
  const cleaned = line.trim().replace(/\.+$/, '')
  if (!cleaned) return null
  const sentences = cleaned.split(/\.\s+/).map((s) => s.trim()).filter(Boolean)
  const sections: ReportSection[] = []
  for (const sentence of sentences) {
    const titled = /^([^:]+):\s*(.+)$/.exec(sentence)
    const body = titled ? titled[2].trim() : sentence
    const pairs = splitTopLevel(body).map(parsePair)
    if (pairs.length === 0 || pairs.some((pair) => pair === null)) return null
    const title = titled
      ? capitalize(titled[1].trim())
      : /^New leads\b/i.test(body)
        ? 'Today'
        : 'Work'
    sections.push({ title, pairs: pairs as ReportPair[] })
  }
  return sections.length > 0 ? sections : null
}

function WhatsAppSummary({ line }: { line: string }) {
  const sections = parseWhatsAppLine(line)
  if (!sections) {
    return (
      <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-600">
        <span className="font-bold text-slate-900">WhatsApp:</span> {line}
      </p>
    )
  }
  return (
    <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">WhatsApp</div>
      <dl className="divide-y divide-slate-200/70">
        {sections.map((section) => (
          <div key={section.title} className="grid gap-2 py-2 first:pt-0 last:pb-0 sm:grid-cols-[136px_1fr] sm:items-start">
            <dt className="text-xs font-bold text-slate-800">{section.title}</dt>
            <dd className="space-y-1.5">
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {section.pairs.map((pair) => (
                  <div
                    key={pair.key}
                    className="inline-flex items-baseline gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <span className="font-bold text-slate-900">{pair.key}:</span>
                    <span className="font-medium tabular-nums text-slate-600">{pair.value}</span>
                  </div>
                ))}
              </div>
              {section.pairs.some((pair) => pair.details?.length) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-1 text-[11px] text-slate-600">
                  {section.pairs.flatMap((pair) =>
                    (pair.details ?? []).map((detail) => (
                      <span key={`${pair.key}-${detail.key}`} className="inline-flex items-baseline gap-1">
                        <span className="font-bold text-slate-700">{detail.key}:</span>
                        <span className="tabular-nums text-slate-600">{detail.value}</span>
                      </span>
                    )),
                  )}
                </div>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function ReportForm({ saved, onNotify }: { saved: DailyReportConfig; onNotify: Notify }) {
  const client = useQueryClient()
  const [form, setForm] = useState(saved)
  const [emails, setEmails] = useState(saved.founderEmails.join(', '))
  const [phones, setPhones] = useState(saved.founderPhones.join(', '))
  const change = (part: Partial<DailyReportConfig>) => setForm({ ...form, ...part })
  const save = useMutation({
    // A phone number may be written with spaces, so only a comma or a new line ends it.
    mutationFn: () => saveDailyReport({ ...form, founderEmails: split(emails), founderPhones: phones.split(/[,;\n]+/).map((phone) => phone.trim()).filter(Boolean) }),
    onSuccess: (next) => {
      client.setQueryData(KEY, next)
      void client.invalidateQueries({ queryKey: ['daily-report-preview'] })
      setForm(next)
      setEmails(next.founderEmails.join(', '))
      setPhones(next.founderPhones.join(', '))
      onNotify(next.enabled ? `Saved. The report goes out every day at ${next.at}.` : 'Saved. The daily report is off.')
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
  return (
    <form className={CARD} onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-slate-100 p-4">
        <button type="submit" disabled={save.isPending} className={PRIMARY}>{save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save</button>
        <label className={`${CHECK} font-semibold`}>
          <RoundCheck checked={form.enabled} onChange={(checked) => change({ enabled: checked })} />
          Send the report every day
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          at <input type="time" required className={INPUT} value={form.at} onChange={(event) => change({ at: event.target.value })} />
        </label>
        <span className="text-xs text-slate-500">
          {saved.enabled && saved.lastDay && saved.sent + saved.failed > 0
            ? `Last sent on ${saved.lastDay}: ${saved.sent} ${saved.sent === 1 ? 'mail' : 'mails'}${saved.failed ? `, ${saved.failed} not sent` : ''}.`
            : 'It shows the day before. Turned on after this time, it starts the next day.'}
        </span>
      </div>
      <div className="grid gap-x-8 gap-y-5 p-4 md:grid-cols-2">
        <fieldset>
          <legend className={HEAD}>Leaders who get the report of their own team</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {form.levels.map((level) => (
              <label key={level.code} className={CHECK}>
                <RoundCheck
                  checked={level.gets}
                  onChange={(checked) => change({ levels: form.levels.map((one) => (one.code === level.code ? { ...one, gets: checked } : one)) })}
                />
                {level.name}
              </label>
            ))}
            <label className={CHECK}>
              <RoundCheck checked={form.toHeads} onChange={(checked) => change({ toHeads: checked })} />
              Department head
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">Who leads whom comes from Team Structure.</p>
        </fieldset>
        <fieldset>
          <legend className={HEAD}>An account is delivered when these departments are finished</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {form.departments.map((department) => (
              <label key={department.code} className={CHECK}>
                <RoundCheck
                  checked={department.counts}
                  onChange={(checked) => change({ departments: form.departments.map((one) => (one.code === department.code ? { ...one, counts: checked } : one)) })}
                />
                {departmentName(department.code)}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Or when the service delivery was sent to the customer.</p>
        </fieldset>
        <label className={HEAD}>
          Report of all departments: mail to
          <input className={`${INPUT} mt-2 block w-full font-normal`} placeholder="founder@company.com" value={emails} onChange={(event) => setEmails(event.target.value)} />
        </label>
        <label className={HEAD}>
          Report of all departments: WhatsApp to
          <input className={`${INPUT} mt-2 block w-full font-normal`} inputMode="tel" placeholder="10 digit numbers, with a comma between" value={phones} onChange={(event) => setPhones(event.target.value)} />
        </label>
      </div>
      <p className={`border-t border-slate-100 px-4 py-3 text-xs ${saved.whatsAppOn ? 'text-emerald-700' : 'text-slate-500'}`}>
        {saved.whatsAppOn
          ? 'WhatsApp is on. Leaders get it on the mobile number of their profile.'
          : 'WhatsApp is off, so only mails go out. Get the template "daily_team_report" approved, then turn it on in Communication > WhatsApp.'}
      </p>
    </form>
  )
}

function Preview({ onNotify }: { onNotify: Notify }) {
  const [day, setDay] = useState(yesterday)
  const [person, setPerson] = useState('')
  const { data, error, isFetching } = useQuery({
    queryKey: ['daily-report-preview', day, person], queryFn: () => fetchDailyReportPreview(day, person),
    placeholderData: keepPreviousData, refetchOnWindowFocus: false, retry: false,
  })
  const send = useMutation({
    mutationFn: () => sendDailyReportToMe(day, person),
    onSuccess: (email) => onNotify(`Report sent to ${email}`),
    onError: (problem: Error) => onNotify(problem.message, 'error'),
  })
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
        <h3 className="mr-2 text-sm font-bold text-slate-800">See a report</h3>
        <select aria-label="Report" className={INPUT} value={person} onChange={(event) => setPerson(event.target.value)}>
          <option value="">All departments (founder)</option>
          {data?.readers.map((reader) => <option key={reader.email} value={reader.email}>{reader.name}: {reader.team}</option>)}
        </select>
        <input type="date" aria-label="Day" className={INPUT} max={yesterday()} value={day} onChange={(event) => event.target.value && setDay(event.target.value)} />
        <button type="button" className={PLAIN} disabled={!data || isFetching || send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? 'Sending...' : 'Send it to me'}
        </button>
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Loading" />}
      </div>
      {error ? <p role="alert" className="p-4 text-xs text-rose-600">{error.message}</p> : data && (
        <>
          {data.readers.length === 0 && (
            <p className="border-b border-slate-100 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              No leader gets a report yet. Give people a level and a leader in People and Teams &gt; Team Structure, then choose the levels above.
            </p>
          )}
          <WhatsAppSummary line={data.line} />
          {/* No scripts and no access to this page: it is only shown. */}
          <iframe title={data.subject} sandbox="" srcDoc={data.html} className="h-[70vh] w-full rounded-b-2xl bg-white" />
        </>
      )}
      {day !== yesterday() && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Pending work and late calls are always as of now.</p>}
    </section>
  )
}

/** Super admin only: who gets the report of the morning, when, and what it says. */
export function DailyReportTab({ onNotify }: { onNotify: Notify }) {
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: fetchDailyReport, refetchOnWindowFocus: false })
  if (!data) {
    return error ? <LoadFailed what="The daily report" onRetry={() => void refetch()} /> : <Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-label="Loading" />
  }
  return (
    <div className="max-w-6xl space-y-4">
      <ReportForm saved={data} onNotify={onNotify} />
      <Preview onNotify={onNotify} />
    </div>
  )
}
