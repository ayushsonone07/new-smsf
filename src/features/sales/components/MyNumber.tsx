import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getCurrentPhoneNumber, updateSessionPhoneNumber } from '../../../app/auth/session'
import { updateOwnPhoneNumber } from '../../../api/department-users.api'
import type { ReportSetup } from '../../../api/sales-reports.api'
import { useReportSetup } from '../pipeline/useReportSetup'
import { INPUT, PRIMARY } from '../utils/formStyles'
import { AuditDialog } from './AuditDialog'

export const NUMBER_NEEDED = 'Update your number so you can place the call.'
/** For a call button that cannot call yet. It still takes the click, to say why. */
export const FADED = 'opacity-50 blur-[0.6px] hover:blur-none'

/** Airtel rings the own phone first. True only when the server says that no number is saved, and the login has none either. */
export function useNumberMissing() {
  const { data } = useReportSetup()
  return data?.myPhone === '' && getCurrentPhoneNumber().replace(/\D/g, '').length < 10
}

/** The same number as in Profile, asked for where it is missing. */
export function MyNumberDialog({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const [phone, setPhone] = useState('')
  const save = useMutation({
    mutationFn: async () => {
      if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Enter a 10-digit mobile number.')
      await updateOwnPhoneNumber(phone)
    },
    onSuccess: () => {
      updateSessionPhoneNumber(phone)
      client.setQueryData<ReportSetup>(['sales-reports', 'setup'], (setup) => setup && { ...setup, myPhone: phone })
      void client.invalidateQueries({ queryKey: ['my-leads', 'list'] })
      onClose()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // The dialog can be open inside another form of the page.
    event.stopPropagation()
    save.mutate()
  }
  return (
    <AuditDialog title={NUMBER_NEEDED} subtitle="Your phone rings first, then the customer's." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs font-semibold text-slate-700">
          <span className="mb-1 block">Your mobile number</span>
          <input className={INPUT} type="tel" inputMode="numeric" autoFocus maxLength={10} placeholder="10 digits" value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} />
          <span className="mt-1 block font-normal text-slate-500">It is saved in your profile. You can change it there later.</span>
        </label>
        {save.error && <p role="alert" className="text-xs text-rose-600">{save.error.message}</p>}
        <div className="flex justify-end">
          <button type="submit" className={PRIMARY} disabled={save.isPending}>{save.isPending ? 'Saving...' : 'Save number'}</button>
        </div>
      </form>
    </AuditDialog>
  )
}
