import { useEffect, useState } from 'react'
import { PhoneOutgoing, Save } from 'lucide-react'
import { getClickToCallNumber, updateClickToCallNumber } from '../../../api/airtel.api'
import { LoadFailed } from './TabState'

export function CallNumberTab({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const [saved, setSaved] = useState<string | null>(null)
  const [number, setNumber] = useState('')
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  async function load() {
    setFailed(false)
    try {
      const current = await getClickToCallNumber()
      setSaved(current)
      setNumber(current)
    } catch {
      setFailed(true)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function save(next: string) {
    const digits = next.replace(/[\s+()-]/g, '')
    if (digits && !/^\d{10,15}$/.test(digits)) {
      onNotify('Enter a phone number of 10 to 15 digits.', 'error')
      return
    }
    setSaving(true)
    try {
      const current = await updateClickToCallNumber(digits)
      setSaved(current)
      setNumber(current)
      onNotify(current ? 'Click-to-call number saved.' : 'Back to the server number.', 'success')
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'The number was not saved.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (failed) return <LoadFailed what="The click-to-call number" onRetry={() => void load()} />
  if (saved === null) return <p className="p-6 text-center text-xs text-slate-500">Loading...</p>

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save(number)
      }}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
          <PhoneOutgoing className="h-5 w-5" />
        </span>
        <div>
          <h2 className="m-0 text-base font-bold text-slate-900">Click-to-Call Number</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            The Airtel number that click-to-call uses as caller ID. It must be a number Airtel has given to your account,
            or calls will fail.
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-600">
        In use: <strong>{saved || 'the number set on the server'}</strong>
      </p>

      <label className="block max-w-sm text-xs font-semibold text-slate-700">
        New number
        <input
          type="tel"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="10-digit Airtel number"
          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal focus:border-indigo-500 focus:outline-none"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving || !number.trim() || number.trim() === saved}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save number'}
        </button>
        {saved && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void save('')}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Use the server number
          </button>
        )}
      </div>
    </form>
  )
}
