import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { fetchSendProblems, saveSendProblemEmails, type SendProblem } from '../../../api/send-problems.api'
import { formatDue } from '../../sales/utils/myLeads'

const KEY = ['send-problems']
const CHANNEL: Record<SendProblem['channel'], string> = { MAIL: 'Mail', WHATSAPP: 'WhatsApp', APP: 'App' }

function Emails({ saved, onNotify }: { saved: string[]; onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const client = useQueryClient()
  const [text, setText] = useState(saved.join(', '))
  const save = useMutation({
    mutationFn: () => saveSendProblemEmails(text.split(/[\s,;]+/).filter(Boolean)),
    onSuccess: (data) => {
      client.setQueryData(KEY, data)
      setText(data.emails.join(', '))
      onNotify('Mail addresses saved')
    },
    onError: (error: Error) => onNotify(error.message, 'error'),
  })
  return (
    <form className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-4" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
      <label className="min-w-60 flex-1 text-xs text-slate-600">
        Send a mail about them to
        <input required value={text} onChange={(event) => setText(event.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
      </label>
      <button type="submit" disabled={save.isPending} className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Save</button>
    </form>
  )
}

/** Mails, WhatsApp and app messages that did not go out in the last 7 days. */
export function SendProblemsTab({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const { data, error } = useQuery({ queryKey: KEY, queryFn: fetchSendProblems })
  if (!data) {
    return error ? <p role="alert" className="text-sm text-rose-700">{error.message}</p> : <Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-label="Loading" />
  }
  return (
    <div className="w-full rounded-2xl border border-slate-200 bg-white shadow-sm">
      <Emails saved={data.emails} onNotify={onNotify} />
      {data.problems.length === 0 ? <p className="p-4 text-sm text-slate-600">Every message of the last 7 days went out.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>{['What', 'To', 'Message', 'Reason', 'When', 'Now'].map((name) => <th key={name} className="px-4 py-2 font-medium whitespace-nowrap">{name}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-middle">
              {data.problems.map((problem) => (
                <tr key={problem.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 whitespace-nowrap">{CHANNEL[problem.channel]}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap font-medium text-slate-800">{problem.recipient}</td>
                  <td className="min-w-[160px] max-w-[240px] px-4 py-2.5">{problem.subject}</td>
                  <td className="max-w-[260px] px-4 py-2.5 text-xs text-slate-600">
                    <div className="truncate cursor-help" title={problem.reason}>
                      {problem.reason}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDue(problem.lastAt)}{problem.times > 1 && <small className="block text-slate-500">{problem.times} times</small>}</td>
                  <td className={`px-4 py-2.5 whitespace-nowrap font-medium ${problem.solvedAt ? 'text-emerald-700' : 'text-rose-700'}`}>{problem.solvedAt ? 'Sent later' : 'Not sent'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
