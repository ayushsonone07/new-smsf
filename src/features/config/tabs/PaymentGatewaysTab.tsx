import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CreditCard, History, Loader2, PhoneCall, ShieldCheck, Video } from 'lucide-react'
import { ACTIVE_API_BASE_URL } from '../../../config/api.config'
import {
  askGatewayChange,
  checkGateway,
  confirmGatewayChange,
  fetchGatewaySettings,
  type GatewayChange,
  type GatewayCheck,
  type GatewayCodeSent,
  type GatewayField,
  type GatewaySettings,
} from '../../../api/payment-gateways.api'
import { callbackAddress, changedValues, keyGroup, returnsToServer, ZOHO_REGIONS, type KeyGroup } from '../paymentGateways'
import { ZohoMeetingSetup } from './ZohoMeetingSetup'
import { formatApiDate } from '../../../utils/displayDate'

interface PaymentGatewaysTabProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void
  group?: KeyGroup
}

const GROUP = {
  payments: { title: 'Payment gateways', icon: CreditCard, column: 'Gateway' },
  calls: { title: 'Call recording and score', icon: PhoneCall, column: 'Service' },
  meetings: { title: 'Zoho Meeting', icon: Video, column: 'Service' },
}

/** What each of the other services does. */
const ABOUT: Partial<Record<GatewaySettings['id'], string>> = {
  BACKBLAZE: 'Keeps the recordings of all calls in your private bucket.',
  GROQ: 'Writes down every connected call, gives it a score and says what to improve. The recordings are sent to Groq for this.',
  OPENAI: 'Scores the meetings and says what to improve. The transcripts are sent to OpenAI for this. The other AI texts in the CRM use it too.',
  ZOHO_MEETING: 'Sales people make their meetings from the lead. Each meeting is saved with its lead, so meetings never get mixed up.',
}

const KEY = ['payment-gateways', 'settings']
const API_BASE = import.meta.env.VITE_API_BASE_URL || ACTIVE_API_BASE_URL
const card = 'bg-white rounded-2xl border border-slate-200 shadow-sm'
const input =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
const secondary =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
const primary =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50'

const ACTION: Record<GatewayChange['action'], string> = {
  ASKED: 'Asked for a code',
  CHANGED: 'Changed',
  RESET: 'Back to the server keys',
  WRONG_CODE: 'Wrong code',
}
const ANSWER_TONE: Record<GatewayCheck['answer'], string> = {
  WORKING: 'text-emerald-700',
  REFUSED: 'text-rose-700',
  NOT_SET: 'text-rose-700',
  NOT_SURE: 'text-amber-800',
}

function Status({ gateway }: { gateway: GatewaySettings }) {
  const group = keyGroup(gateway.id)
  const [text, tone] = !gateway.ready
    ? [group === 'meetings' ? 'Not connected' : 'Not set up', 'bg-rose-50 text-rose-700 border-rose-200']
    : group !== 'payments'
      ? [group === 'meetings' ? 'Connected' : 'On', 'bg-emerald-50 text-emerald-700 border-emerald-200']
    : gateway.test
      ? ['Test mode', 'bg-amber-50 text-amber-800 border-amber-200']
      : ['Live', 'bg-emerald-50 text-emerald-700 border-emerald-200']
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{text}</span>
}

function FieldInput({ gateway, field, value, onChange }: {
  gateway: GatewaySettings
  field: GatewayField
  value: string
  onChange: (value: string) => void
}) {
  const id = `${gateway.id}-${field.name}`
  if (field.kind === 'MODE') {
    return (
      <select id={id} className={input} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="LIVE">Live</option>
        <option value="TEST">Test</option>
      </select>
    )
  }
  if (gateway.id === 'ZOHO_MEETING' && field.name === 'region') {
    return (
      <select id={id} className={input} value={value} onChange={(event) => onChange(event.target.value)}>
        {ZOHO_REGIONS.map(([region, label]) => <option key={region} value={region}>{label}</option>)}
      </select>
    )
  }
  return (
    <input
      id={id}
      className={input}
      type={field.kind === 'SECRET' ? 'password' : field.kind === 'URL' ? 'url' : 'text'}
      autoComplete={field.kind === 'SECRET' ? 'new-password' : 'off'}
      spellCheck={false}
      value={value}
      placeholder={field.kind === 'SECRET' ? (field.set ? 'Leave empty to keep the saved one' : 'Not set') : ''}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

/** The code goes to the owner, not to the person who asks for the change. */
function CodeForm({ sent, onDone, onCancel }: {
  sent: GatewayCodeSent
  onDone: () => void
  onCancel: () => void
}) {
  const queryClient = useQueryClient()
  const [code, setCode] = useState('')
  const confirm = useMutation({
    mutationFn: () => confirmGatewayChange(sent.requestId, code),
    onSuccess: (view) => {
      queryClient.setQueryData(KEY, view)
      void queryClient.invalidateQueries({ queryKey: ['payment-gateways', 'choices'] })
      onDone()
    },
  })
  return (
    <form
      className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4"
      onSubmit={(event) => { event.preventDefault(); confirm.mutate() }}
    >
      <p className="text-sm text-slate-800">
        A 6-digit code was sent to <b>{sent.sentTo}</b>. Nothing changes until the code is entered. It works for {sent.minutes} minutes.
      </p>
      <p className="text-xs text-slate-600">Will change: {sent.fields.join(', ')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Code from the email"
          className={`${input} max-w-40 tracking-widest`}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        />
        <button type="submit" className={primary} disabled={code.length !== 6 || confirm.isPending}>
          {confirm.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Confirm change
        </button>
        <button type="button" className={secondary} onClick={onCancel}>Cancel</button>
      </div>
      {confirm.error && <p role="alert" className="text-xs font-medium text-rose-700">{confirm.error.message}</p>}
    </form>
  )
}

function GatewayCard({ gateway, canSave, onNotify }: {
  gateway: GatewaySettings
  canSave: boolean
  onNotify: PaymentGatewaysTabProps['onNotify']
}) {
  const group = keyGroup(gateway.id)
  const fields = gateway.fields.filter((field) => field.kind !== 'CONNECTION')
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [sent, setSent] = useState<GatewayCodeSent | null>(null)
  const check = useMutation({ mutationFn: () => checkGateway(gateway.id) })
  const ask = useMutation({
    mutationFn: (reset: boolean) =>
      askGatewayChange(gateway.id, { values: reset ? {} : changedValues(gateway.fields, values), reset }),
    onSuccess: setSent,
  })
  const wrongAddresses = gateway.fields.filter((field) => field.kind === 'URL' && field.value && !returnsToServer(field.value))
  const nothingChanged = Object.keys(changedValues(gateway.fields, values)).length === 0

  const open = (start: Record<string, string> = {}) => {
    setValues(start)
    setSent(null)
    ask.reset()
    setEditing(true)
  }
  const close = () => {
    setEditing(false)
    setSent(null)
    setValues({})
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    ask.mutate(false)
  }

  return (
    <section className={`${card} p-5 space-y-4`} aria-label={gateway.name}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-semibold text-slate-900">{gateway.name}</h3>
          <Status gateway={gateway} />
          <span className="text-xs text-slate-500">{gateway.savedHere ? 'Keys saved here' : group !== 'payments' ? 'Nothing saved here' : 'Keys from the server settings'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={check.isPending} onClick={() => check.mutate()}>
            {check.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Check keys
          </button>
          {!editing && !sent && (
            <button type="button" className={secondary} disabled={!canSave} onClick={() => open(group === 'meetings' ? { region: fields.find((field) => field.name === 'region')?.value || 'in' } : {})}>Change</button>
          )}
        </div>
      </div>

      {ABOUT[gateway.id] && <p className="text-sm text-slate-600">{ABOUT[gateway.id]}</p>}
      {check.data && <p role="status" className={`text-xs font-medium ${ANSWER_TONE[check.data.answer]}`}>{check.data.message}</p>}
      {check.error && <p role="alert" className="text-xs font-medium text-rose-700">{check.error.message}</p>}
      {gateway.problem && <p role="alert" className="text-xs font-medium text-rose-700">{gateway.problem}</p>}

      {wrongAddresses.length > 0 && !editing && !sent && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
            After paying, {gateway.name} sends the customer to a website address and not to the server, so the payment
            does not become Paid here.
          </span>
          <button
            type="button"
            className={secondary}
            disabled={!canSave}
            onClick={() => open(Object.fromEntries(wrongAddresses.map((field) =>
              [field.name, callbackAddress(API_BASE, gateway.id, field.name)])))}
          >
            Use the right addresses
          </button>
        </div>
      )}

      {sent ? (
        <CodeForm
          sent={sent}
          onCancel={close}
          onDone={() => { close(); onNotify(`${gateway.name}: the change is saved.`) }}
        />
      ) : editing ? (
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid gap-4 md:grid-cols-2">
            {fields.map((field) => (
              <div key={field.name} className={field.kind === 'URL' ? 'md:col-span-2' : undefined}>
                <label htmlFor={`${gateway.id}-${field.name}`} className="mb-1 block text-xs font-medium text-slate-700">
                  {field.label}{!field.required && ' (optional)'}
                </label>
                <FieldInput
                  gateway={gateway}
                  field={field}
                  value={values[field.name] ?? (field.kind === 'SECRET' ? '' : field.value ?? '')}
                  onChange={(value) => setValues((old) => ({ ...old, [field.name]: value }))}
                />
              </div>
            ))}
          </div>
          {group === 'meetings' && gateway.ready && <p className="text-xs text-slate-500">With another client ID or region you have to connect Zoho again.</p>}
          {group === 'payments' && <p className="text-xs text-slate-500">
            Payments that are open right now were made with the old keys. Change keys when nobody is paying.
          </p>}
          {ask.error && <p role="alert" className="text-xs font-medium text-rose-700">{ask.error.message}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={nothingChanged || ask.isPending}>
              {ask.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Send code to the owner
            </button>
            <button type="button" className={secondary} onClick={close}>Cancel</button>
            {gateway.savedHere && (
              <button type="button" className={secondary} disabled={ask.isPending} onClick={() => ask.mutate(true)}>
                {group === 'meetings' ? 'Remove the saved keys' : 'Go back to the server keys'}
              </button>
            )}
          </div>
        </form>
      ) : (
        <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
          {fields.map((field) => (
            <div key={field.name} className={field.kind === 'URL' ? 'md:col-span-2' : undefined}>
              <dt className="text-xs text-slate-500">{field.label}</dt>
              <dd className="break-all font-medium text-slate-900">
                {!field.set
                  ? <span className="font-normal text-slate-400">{field.required ? 'Not set' : 'Not set (optional)'}</span>
                  : field.kind === 'MODE' ? (field.value === 'TEST' ? 'Test' : 'Live')
                    : ZOHO_REGIONS.find(([region]) => field.name === 'region' && region === field.value)?.[1] || field.value || field.hint || 'Set'}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

export function PaymentGatewaysTab({ onNotify, group = 'payments' }: PaymentGatewaysTabProps) {
  const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: fetchGatewaySettings })
  if (error) {
    return (
      <div className={`${card} p-6 text-sm text-slate-700`} role="alert">
        {error.message}{' '}
        <button type="button" className="cursor-pointer font-semibold text-blue-700" onClick={() => void refetch()}>Try again</button>
      </div>
    )
  }
  if (!data) return <div className={`${card} p-6 text-sm text-slate-500`}>Loading...</div>
  const gateways = data.gateways.filter((gateway) => keyGroup(gateway.id) === group)
  const changes = data.changes.filter((change) => keyGroup(change.gateway) === group)
  const { title, icon: Icon, column } = GROUP[group]
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className={`${card} flex items-start gap-3 p-5`}>
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon className="h-5 w-5" />
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="flex items-start gap-1.5 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 flex-none text-emerald-600" />
            Every change needs a code that is emailed to {data.ownerEmail}. Secrets are stored encrypted and never shown again.
          </p>
          {!data.canSave && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              Keys cannot be saved here yet: the server has no PAYMENT_REF_SECRET.
            </p>
          )}
        </div>
      </div>

      {gateways.length === 0 && <p role="alert" className={`${card} p-5 text-sm text-slate-700`}>The server needs an update before these keys can be saved.</p>}
      {gateways.map((gateway) => (
        <GatewayCard key={gateway.id} gateway={gateway} canSave={data.canSave} onNotify={onNotify} />
      ))}
      {group === 'meetings' && gateways.map((zoho) => <ZohoMeetingSetup key={zoho.id} zoho={zoho} onNotify={onNotify} />)}

      <section className={`${card} p-5`}>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <History className="h-4 w-4 text-slate-500" /> Last changes
        </h3>
        {changes.length === 0 ? (
          <p className="text-sm text-slate-500">No changes yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>{['When', column, 'What', 'Fields', 'Who'].map((title) => (
                  <th key={title} scope="col" className="border-b border-slate-200 py-2 pr-4 font-medium">{title}</th>
                ))}</tr>
              </thead>
              <tbody className="text-slate-700">
                {changes.map((change, index) => (
                  <tr key={index} className="border-b border-slate-100 last:border-0">
                    <td className="whitespace-nowrap py-2 pr-4">
                      {formatApiDate(change.at, true)}
                    </td>
                    <td className="py-2 pr-4">{data.gateways.find((gateway) => gateway.id === change.gateway)?.name}</td>
                    <td className={`whitespace-nowrap py-2 pr-4 ${change.action === 'WRONG_CODE' ? 'font-medium text-rose-700' : ''}`}>
                      {ACTION[change.action]}
                    </td>
                    <td className="py-2 pr-4">{change.fields}</td>
                    <td className="py-2">{change.username}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
