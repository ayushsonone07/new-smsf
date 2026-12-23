import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Link2, X } from 'lucide-react'
import { getSalesPackages } from '../../../api/sales-proposal.api'
import { updateLeadStatus } from '../../../api/leads.api'
import { toServerTime } from '../utils/myLeads'

interface Props { isOpen: boolean; onClose: () => void; leadId: string; leadName?: string; currentStatus: string; newStatus: string; onSuccess: () => void }
const STATUSES = [['PENDING','PENDING'],['CONNECTED','CONNECTED'],['FOLLOW_UP','FOLLOW UP'],['MEETING_SCHEDULED_AT','MEETING SCHEDULED AT'],['NOT_CONNECTED','NOT CONNECTED'],['NOT_INTERESTED','NOT INTERESTED'],['DONE','SALE WON']] as const
const field = 'w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none'

export const UpdateLeadStatusModal: React.FC<Props> = ({ isOpen, onClose, leadId, leadName, currentStatus, newStatus, onSuccess }) => {
  const [status, setStatus] = useState(newStatus)
  const [meetingLink, setMeetingLink] = useState('')
  const [leadTag, setLeadTag] = useState('HOT')
  const [paid, setPaid] = useState(false)
  const [amount, setAmount] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [notes, setNotes] = useState('')
  const [nextDate, setNextDate] = useState('')
  const [address, setAddress] = useState('')
  const [proof, setProof] = useState('')
  const [months, setMonths] = useState('12')
  const [website, setWebsite] = useState<'YES'|'NO'>('NO')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string|null>(null)

  // Same package names from everyone, so the package report can add them up. Another name can still be typed.
  const { data: packages } = useQuery({ queryKey: ['sales-packages'], queryFn: getSalesPackages, enabled: isOpen && status === 'DONE', staleTime: 600_000 })

  if (!isOpen) return null
  const won = status === 'DONE'
  const scheduled = status === 'FOLLOW_UP' || status === 'MEETING_SCHEDULED_AT'
  const label = status === 'DONE' ? 'SALE WON' : status.replace(/_/g, ' ')

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null)
    if (won && !meetingLink.trim()) return setError('Meeting link is required for SALE WON.')
    if (won && !amount.trim()) return setError('Package / plan details are required for SALE WON.')
    if (won && !amountPaid.trim()) return setError('Amount paid by customer is required for SALE WON.')
    if (won && (!address.trim() || !proof.trim() || !months.trim())) return setError('Billing address, payment proof link, and service months are required for SALE WON.')
    if (scheduled && !nextDate) return setError('Next follow-up date and time is required for this status.')
    setLoading(true)
    try {
      await updateLeadStatus({ leadId, newLeadStatus: status, oldStatus: currentStatus, meetingLink: meetingLink.trim() || undefined, leadTag,
        isPaymentDone: paid ? 'true' : 'false', packageDescription: amount.trim() || undefined, amountPaid: amountPaid.trim() || undefined, description: notes.trim() || undefined,
        nextDate: scheduled ? toServerTime(nextDate) : undefined, billingAddress: won ? address.trim() : undefined,
        paymentLinkSS: won ? proof.trim() : undefined, serviceExpiration: won ? months : undefined, isWebsiteWithSEO: won ? website : undefined })
      onSuccess(); onClose()
    } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Failed to update lead status.') } finally { setLoading(false) }
  }

  return <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-100 overflow-hidden max-h-[92vh] flex flex-col">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <div><h3 className="text-base font-bold text-slate-900">Update Lead Status: {label}</h3><p className="text-xs text-slate-500 mt-0.5">Confirm status change for {leadName || `Lead #${leadId}`}</p></div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-4 h-4"/></button>
      </div>
      <form onSubmit={submit} className="p-6 space-y-4 text-xs overflow-y-auto">
        {error && <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}
        <F label="Status" required><select value={status} onChange={e=>setStatus(e.target.value)} className={field}>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></F>
        {scheduled && <F label="Next Follow-up" required><input type="datetime-local" value={nextDate} onChange={e=>setNextDate(e.target.value)} className={field}/></F>}
        <F label="Lead Tag" required><select value={leadTag} onChange={e=>setLeadTag(e.target.value)} className={field}><option value="HOT">Hot Lead</option><option value="COLD">Cold Lead</option></select></F>
        <F label="Meeting / Recording Link" required={won}><div className="relative"><Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"/><input type="url" placeholder="https://..." value={meetingLink} onChange={e=>setMeetingLink(e.target.value)} className={`${field} pl-9`}/></div></F>
        {won && <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
          <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700"><input type="checkbox" checked={paid} onChange={e=>setPaid(e.target.checked)} className="w-4 h-4"/>Payment Completed</label>
          <F label="Package / Plan Details" required><input value={amount} onChange={e=>setAmount(e.target.value)} placeholder="e.g. Google + Website" list="sale-won-packages" maxLength={255} className={field}/><datalist id="sale-won-packages">{packages?.map(({ key, label }) => <option key={key} value={label}/>)}</datalist></F>
          <F label="Amount Paid by Customer" required><input type="number" min="0" step="0.01" value={amountPaid} onChange={e=>setAmountPaid(e.target.value)} placeholder="e.g. 5000" className={field}/></F>
          <F label="Billing Address" required><textarea rows={2} value={address} onChange={e=>setAddress(e.target.value)} className={`${field} resize-none`}/></F>
          <F label="Payment Proof Link" required><input type="url" placeholder="https://..." value={proof} onChange={e=>setProof(e.target.value)} className={field}/></F>
          <div className="grid grid-cols-2 gap-3"><F label="Service Months" required><input type="number" min="1" value={months} onChange={e=>setMonths(e.target.value)} className={field}/></F><F label="Website Included"><select value={website} onChange={e=>setWebsite(e.target.value as 'YES'|'NO')} className={field}><option value="NO">No</option><option value="YES">Yes</option></select></F></div>
        </div>}
        <F label="Remarks / Notes"><textarea rows={2} placeholder="Add internal remarks about this customer..." value={notes} onChange={e=>setNotes(e.target.value)} className={`${field} resize-none`}/></F>
        <div className="pt-4 border-t border-slate-100 flex justify-end gap-3"><button type="button" onClick={onClose} disabled={loading} className="px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 rounded-xl">Cancel</button><button type="submit" disabled={loading} className="px-5 py-2 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl flex items-center gap-2 disabled:opacity-60">{loading&&<Loader2 className="w-3.5 h-3.5 animate-spin"/>}{loading?'Updating...':'Confirm Update'}</button></div>
      </form>
    </div>
  </div>
}

const F: React.FC<{label:string;required?:boolean;children:React.ReactNode}> = ({label,required,children}) => <div><label className="block font-semibold text-slate-700 mb-1.5">{label} {required&&<span className="text-rose-500">*</span>}</label>{children}</div>
