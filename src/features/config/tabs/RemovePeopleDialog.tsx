import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { ORG_KEY, fetchPeopleWork, removePeople, type OrgStructure } from '../../../api/org.api'
import { AuditDialog } from '../../sales/components/AuditDialog'
import { INPUT, PLAIN } from '../../sales/utils/formStyles'
import { placeOf, teamOf } from '../teamTree'

/** Shows what these people still have. Their leads go to someone else before they are deleted. */
export function RemovePeopleDialog({ org, emails, onClose, onRemoved }: {
  org: OrgStructure
  emails: string[]
  onClose: () => void
  onRemoved: (count: number) => void
}) {
  const client = useQueryClient()
  const [giveTo, setGiveTo] = useState('')
  const { data: work, error } = useQuery({ queryKey: ['org', 'work', emails], queryFn: () => fetchPeopleWork(emails), staleTime: 0, gcTime: 0, retry: false })
  const remove = useMutation({
    mutationFn: () => removePeople(emails, giveTo || undefined),
    onSuccess: (saved) => {
      client.setQueryData(ORG_KEY, saved)
      void client.invalidateQueries({ queryKey: ['org', 'my-team'] })
      void client.invalidateQueries({ queryKey: ['sales-reports'] })
      onRemoved(emails.length)
    },
  })
  const going = new Set(emails.map((email) => email.toLowerCase()))
  const team = teamOf(org.people.find((person) => going.has(person.email.toLowerCase()))?.department ?? '')
  const takers = org.people.filter((person) => teamOf(person.department) === team && !going.has(person.email.toLowerCase()))
  const sum = (key: 'leads' | 'meetings' | 'people') => (work ?? []).reduce((total, row) => total + row[key], 0)
  const leads = sum('leads')
  const customers = (work ?? []).filter((row) => row.customers).map((row) => row.name)
  const problem = error ?? remove.error
  return (
    <AuditDialog title={emails.length === 1 ? 'Remove this person?' : `Remove ${emails.length} people?`} subtitle="Their login is deleted. This cannot be undone." onClose={() => { if (!remove.isPending) onClose() }}>
      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{problem.message}</p>}
      {!work ? !error && <p className="text-xs text-slate-500">Loading...</p> : (
        <>
          <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>{['Name', 'Leads', 'Open leads', 'Meetings planned', 'People below'].map((head) => <th key={head} className="px-3 py-2 font-semibold">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {work.map((row) => (
                  <tr key={row.email}>
                    <td className="px-3 py-2"><b className="text-slate-900">{row.name}</b><span className="block text-slate-500">{row.email}</span></td>
                    {[row.leads, row.open, row.meetings, row.people].map((value, index) => <td key={index} className="px-3 py-2 tabular-nums">{value}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {customers.length > 0 && <p role="alert" className="text-xs text-rose-600">Give the customers of {customers.join(', ')} to someone else first.</p>}
          {leads > 0 && (
            <label className="block text-xs font-semibold text-slate-700">
              <span className="mb-1 block">Give all {leads} leads to *</span>
              <select className={INPUT} value={giveTo} onChange={(event) => setGiveTo(event.target.value)}>
                <option value="">Choose who gets them</option>
                {takers.map((person) => <option key={person.email} value={person.email}>{person.name} ({placeOf(person, org.levels)})</option>)}
              </select>
            </label>
          )}
          <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600">
            {leads > 0 && <li>Sold and lost leads move too, so old sales are then counted for the new person.</li>}
            {sum('people') > 0 && <li>People below them move to the next leader above.</li>}
            {sum('meetings') > 0 && <li>Planned meetings stay on the lead. The new person opens the lead and sets the time again.</li>}
            {leads === 0 && <li>There are no leads to give away.</li>}
          </ul>
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" className={PLAIN} disabled={remove.isPending} onClick={onClose}>Cancel</button>
            <button
              type="button" disabled={remove.isPending || customers.length > 0 || (leads > 0 && !giveTo)} onClick={() => remove.mutate()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {remove.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {leads > 0 ? 'Give leads and remove' : 'Remove'}
            </button>
          </div>
        </>
      )}
    </AuditDialog>
  )
}
