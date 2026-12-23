import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { updateLeadDetails, type LeadInfo } from '../../../api/leads.api'
import { known, phoneText } from '../utils/leadRow'
import { AuditDialog } from './AuditDialog'

const FIELDS = [
  { key: 'ownerName', label: 'Name', max: 255 },
  { key: 'businessName', label: 'Business', max: 255 },
  { key: 'city', label: 'City', max: 100 },
] as const

/** Name, business and city of a lead. Many leads come in with a number only. */
export function LeadNameDialog({ lead, onClose, onSaved }: { lead: LeadInfo; onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState({ ownerName: known(lead.ownerName), businessName: known(lead.businessName), city: known(lead.city) })
  const changed = FIELDS.filter(({ key }) => values[key].trim() && values[key].trim() !== known(lead[key]))
  const save = useMutation({
    mutationFn: () =>
      updateLeadDetails({ leadId: lead.leadId, ...Object.fromEntries(changed.map(({ key }) => [key, values[key].trim()])) }),
    onSuccess: () => { onSaved(); onClose() },
  })
  return (
    <AuditDialog title="Customer name" subtitle={phoneText(lead.contact)} onClose={onClose}>
      <form className="sp-dialog space-y-4 text-sm" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
        {FIELDS.map(({ key, label, max }, index) => (
          <label key={key} className="block space-y-1.5 font-medium text-slate-800">
            <span>{label}</span>
            <input
              autoFocus={index === 0} maxLength={max} value={values[key]}
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"
            />
          </label>
        ))}
        {save.error && <p role="alert" className="text-rose-700">{save.error.message}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="sp-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="sp-btn is-primary" disabled={!changed.length || save.isPending}>
            {save.isPending && <Loader2 size={16} className="animate-spin" />} Save
          </button>
        </div>
      </form>
    </AuditDialog>
  )
}
