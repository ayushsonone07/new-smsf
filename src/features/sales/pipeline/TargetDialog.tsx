import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { saveLeadTarget, type LeadTarget } from '../../../api/sales-reports.api'
import { AuditDialog } from '../components/AuditDialog'

/** How many leads of each type are expected in a month. */
export function TargetDialog({ targets, onClose }: { targets: LeadTarget[]; onClose: () => void }) {
  const client = useQueryClient()
  const [values, setValues] = useState(() => Object.fromEntries(targets.map((row) => [row.leadType, row.monthly ? String(row.monthly) : ''])))
  const changed = targets.filter((row) => Number(values[row.leadType] || 0) !== row.monthly)
  const save = useMutation({
    mutationFn: async () => {
      for (const row of changed) await saveLeadTarget({ leadType: row.leadType, monthly: Number(values[row.leadType] || 0) })
    },
    onSuccess: onClose,
    // Some can be saved before one is refused.
    onSettled: () => client.invalidateQueries({ queryKey: ['sales-reports', 'pipeline'] }),
  })
  return (
    <AuditDialog title="Lead targets" subtitle="Leads expected in a month. Leave empty for no target." onClose={onClose}>
      <form className="sp-dialog space-y-4 text-sm" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
        {targets.map((row) => (
          <label key={row.leadType} className="flex items-center justify-between gap-4 font-medium text-slate-800">
            {row.leadType}
            <input
              type="number" inputMode="numeric" min={0} max={1_000_000} step={1}
              value={values[row.leadType]}
              onChange={(event) => setValues({ ...values, [row.leadType]: event.target.value })}
              className="h-10 w-32 rounded-lg border border-slate-300 px-3 text-right"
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
