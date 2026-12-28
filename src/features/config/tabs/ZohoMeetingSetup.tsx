import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Link2, Loader2, Users } from 'lucide-react'
import type { GatewaySettings } from '../../../api/payment-gateways.api'
import { fetchZohoPeople, linkZohoPerson, startZohoConnect } from '../../../api/zoho-meetings.api'
import { ACTIVE_API_BASE_URL } from '../../../config/api.config'
import { ZOHO_CALLBACK } from '../paymentGateways'

const card = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4'
const button =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
const primary =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50'
const SERVER = (import.meta.env.VITE_API_BASE_URL || ACTIVE_API_BASE_URL).replace(/\/$/, '')

function Connect({ zoho }: { zoho: GatewaySettings }) {
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)
  const back = SERVER + ZOHO_CALLBACK
  const saved = ['clientId', 'clientSecret', 'region'].every((name) => zoho.fields.find((field) => field.name === name)?.set)
  const connect = useMutation({
    mutationFn: async () => {
      // Opened with the click; a window that opens later is stopped by the browser.
      const page = window.open('', '_blank')
      try {
        const url = await startZohoConnect(back)
        if (!page) throw new Error('The browser stopped the new window. Allow windows for this page and try again.')
        page.opener = null
        page.location.href = url
      } catch (error) {
        page?.close()
        throw error
      }
    },
  })
  const waiting = connect.isSuccess
  useEffect(() => {
    if (!waiting) return
    const look = () => void queryClient.invalidateQueries({ queryKey: ['payment-gateways', 'settings'] })
    window.addEventListener('focus', look)
    return () => window.removeEventListener('focus', look)
  }, [waiting, queryClient])
  return (
    <section className={card} aria-label="Connection">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Link2 className="h-4 w-4 text-slate-500" /> Connection</h3>
        <button type="button" className={zoho.ready ? button : primary} disabled={!saved || connect.isPending} onClick={() => connect.mutate()}>
          {connect.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {zoho.ready ? 'Connect again' : 'Connect Zoho'}
        </button>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>Open the Zoho API console, add a client of the type "Server-based Applications" and give it this redirect address:</li>
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-800">{back}</code>
        <button
          type="button" className={button}
          onClick={() => void navigator.clipboard.writeText(back).then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2000)
          })}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <ol start={2} className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>Save its client ID and client secret above, with the region your Zoho account is in.</li>
        <li>Press Connect Zoho, sign in as the Zoho admin and press Accept.</li>
        <li>For recordings, turn on automatic recording in Zoho Meeting under Settings, Organization, Recording. This needs a paid Zoho plan. The videos are kept in the Backblaze bucket of the Call recording page.</li>
      </ol>
      {waiting && !zoho.ready && <p role="status" className="text-xs font-medium text-slate-700">Finish in the Zoho window, then come back here.</p>}
      {connect.error && <p role="alert" className="text-xs font-medium text-rose-700">{connect.error.message}</p>}
    </section>
  )
}

function People({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const queryClient = useQueryClient()
  const key = ['zoho', 'people']
  const { data, error, refetch } = useQuery({ queryKey: key, queryFn: fetchZohoPeople, retry: false })
  const link = useMutation({
    mutationFn: ({ email, id }: { email: string; id: string }) => linkZohoPerson(email, id),
    onSuccess: (people) => { queryClient.setQueryData(key, people); onNotify('Saved.') },
    onError: (problem) => onNotify(problem.message, 'error'),
  })
  const missing = data?.people.filter((person) => !person.zohoUserId).length ?? 0
  return (
    <section className={card} aria-label="Sales people">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Users className="h-4 w-4 text-slate-500" /> Sales people and their Zoho user</h3>
      <p className="text-sm text-slate-600">
        A person with the same email in Zoho is linked by itself. For the others choose the Zoho user here.
        {missing > 0 && <b className="font-semibold text-rose-700"> {missing} cannot make a meeting yet.</b>}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-rose-700">{error.message} <button type="button" className="cursor-pointer font-semibold text-blue-700" onClick={() => void refetch()}>Try again</button></p>
      ) : !data ? <p className="text-sm text-slate-500">Loading...</p> : (
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>{['Person', 'Zoho user'].map((title) => <th key={title} scope="col" className="border-b border-slate-200 py-2 pr-4 font-medium">{title}</th>)}</tr>
            </thead>
            <tbody>
              {data.people.map((person) => (
                <tr key={person.email} className="border-b border-slate-100 last:border-0">
                  <td className="break-words py-2 pr-4 text-slate-900">{person.name}<span className="block break-all text-xs text-slate-500">{person.email}</span></td>
                  <td className="py-2">
                    <select
                      aria-label={`Zoho user of ${person.name}`}
                      className={`w-full max-w-72 rounded-lg border bg-white px-2 py-1.5 text-sm text-slate-900 ${person.zohoUserId ? 'border-slate-300' : 'border-rose-300'}`}
                      disabled={link.isPending}
                      value={person.byHand ? person.zohoUserId ?? '' : ''}
                      onChange={(event) => link.mutate({ email: person.email, id: event.target.value })}
                    >
                      <option value="">{person.byHand ? 'Same email' : person.zohoUserId ? 'Same email: linked' : 'Not linked'}</option>
                      {data.users.map((user) => (
                        <option key={user.id} value={user.id}>{user.name || user.email} ({user.email}){user.licensed ? '' : ' - no meeting licence'}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Below the Zoho keys: connecting the account, and who holds meetings with which Zoho user. */
export function ZohoMeetingSetup({ zoho, onNotify }: {
  zoho: GatewaySettings
  onNotify: (msg: string, type?: 'success' | 'error') => void
}) {
  return <><Connect zoho={zoho} />{zoho.ready && <People onNotify={onNotify} />}</>
}
