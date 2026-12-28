import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { archiveLeads, bringBackLeads, fetchLeadArchives, previewLeadArchive, type LeadArchive } from '../../../api/lead-archives.api'
import type { MyLeadStatus } from '../../../api/my-leads.api'
import { formatDue, STATUS_LABEL } from '../../sales/utils/myLeads'

const KEY = ['lead-archives']
const number = (value: number) => value.toLocaleString('en-IN')
const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const today = () => new Date().toLocaleDateString('en-CA')
const BUTTON = 'cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50'

/** Moves old leads out of the sales pages for a fresh start, and brings them back. */
export function OldLeadsTab({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const client = useQueryClient()
  const [before, setBefore] = useState(today)
  const [keepWon, setKeepWon] = useState(true)
  const [typed, setTyped] = useState('')
  const archives = useQuery({ queryKey: KEY, queryFn: fetchLeadArchives })
  const preview = useQuery({ queryKey: [...KEY, 'preview', before, keepWon], queryFn: () => previewLeadArchive(before, keepWon), enabled: Boolean(before), staleTime: 0 })
  const done = (message: string) => (rows: LeadArchive[]) => {
    setTyped('')
    // Every page shows leads or numbers from them.
    void client.invalidateQueries()
    client.setQueryData(KEY, rows)
    onNotify(message)
  }
  const failed = (error: Error) => { void preview.refetch(); onNotify(error.message, 'error') }
  const move = useMutation({ mutationFn: (leads: number) => archiveLeads(before, keepWon, leads), onSuccess: done('The old leads are in the archive'), onError: failed })
  const back = useMutation({ mutationFn: bringBackLeads, onSuccess: done('The leads are back'), onError: failed })
  const busy = move.isPending || back.isPending
  const count = preview.data?.leads ?? 0

  return (
    <div className="max-w-3xl rounded-2xl border border-slate-200 bg-white text-sm shadow-sm">
      <p className="border-b border-slate-100 p-4 text-xs text-slate-600">
        Old leads leave all sales pages and reports. Nothing is deleted: you can bring them back here. Calls, recordings and customers stay.
        A lead with a payment or a payment link is never moved.
      </p>
      <form className="space-y-3 p-4" onSubmit={(event) => { event.preventDefault(); move.mutate(count) }}>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-xs text-slate-600">
            Leads added before
            <input type="date" required max={today()} value={before} onChange={(event) => { setBefore(event.target.value); setTyped('') }}
              className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <label className="flex cursor-pointer items-center gap-2 pb-2">
            <input type="checkbox" className="h-4 w-4" checked={keepWon} onChange={(event) => { setKeepWon(event.target.checked); setTyped('') }} /> Keep won leads
          </label>
        </div>
        {preview.isFetching ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" aria-label="Counting" />
          : preview.error ? <p role="alert" className="text-rose-700">{preview.error.message}</p>
          : preview.data && (
            <>
              <p><b>{number(count)} leads</b> would move, {number(preview.data.kept)} older ones stay.</p>
              {count > 0 && (
                <>
                  <p className="text-xs text-slate-600">
                    {Object.entries(preview.data.byStatus).map(([status, leads]) => `${STATUS_LABEL[status as MyLeadStatus] ?? status} ${number(leads)}`).join(' · ')}
                  </p>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-xs text-slate-600">
                      Type {count} to confirm
                      <input inputMode="numeric" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value.trim())}
                        className="mt-1 block w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
                    </label>
                    <button type="submit" disabled={busy || typed !== String(count)} className={`${BUTTON} bg-blue-600 text-white hover:bg-blue-700`}>Move to archive</button>
                  </div>
                </>
              )}
            </>
          )}
      </form>
      {(archives.data?.length ?? 0) > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {archives.data!.filter((archive) => archive.leads > 0).map((archive) => (
            <li key={archive.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span>
                <b>{number(archive.leads)} leads</b> added before {day(archive.addedBefore)}
                <small className="block text-slate-500">Moved {formatDue(archive.movedAt)} by {archive.movedBy}</small>
              </span>
              {archive.backAt ? <span className="text-xs text-slate-500">Brought back {formatDue(archive.backAt)}</span>
                : <button type="button" disabled={busy} className={`${BUTTON} border border-slate-300 hover:bg-slate-50`} onClick={() => back.mutate(archive.id)}>Bring back</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
