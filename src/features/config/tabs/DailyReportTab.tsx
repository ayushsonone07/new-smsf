import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  fetchDailyReport, fetchDailyReportPreview, saveDailyReport, sendDailyReportToMe, type DailyReportConfig,
} from '../../../api/daily-report.api'
import { departmentName } from '../teamTree'
import { CHECK, INPUT, PLAIN, PRIMARY } from './limitStyles'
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
          <input type="checkbox" className="h-4 w-4" checked={form.enabled} onChange={(event) => change({ enabled: event.target.checked })} />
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
                <input
                  type="checkbox" className="h-4 w-4" checked={level.gets}
                  onChange={(event) => change({ levels: form.levels.map((one) => (one.code === level.code ? { ...one, gets: event.target.checked } : one)) })}
                />
                {level.name}
              </label>
            ))}
            <label className={CHECK}>
              <input type="checkbox" className="h-4 w-4" checked={form.toHeads} onChange={(event) => change({ toHeads: event.target.checked })} />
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
                <input
                  type="checkbox" className="h-4 w-4" checked={department.counts}
                  onChange={(event) => change({ departments: form.departments.map((one) => (one.code === department.code ? { ...one, counts: event.target.checked } : one)) })}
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
          <p className="border-b border-slate-100 px-4 py-3 text-xs text-slate-600"><b>WhatsApp:</b> {data.line}</p>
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
